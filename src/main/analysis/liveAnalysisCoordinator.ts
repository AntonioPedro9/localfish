import { getUserErrorMessage, isAppError, isCancellationError } from "@shared/errors";
import { isValidUciMove, sanitizeAndValidateFen } from "@shared/utils/chessMoveUtils";

import { MAIN_IPC_ANALYSIS_THROTTLE_MS } from "../engine/stockfishConfig";

import type { EngineAnalysisSnapshot } from "@shared/types/analysis";
import type { EngineSearchClient, ErrorListener, SnapshotListener } from "../engine/engineSearchClient";
import type { AsyncMutex } from "../utils/asyncMutex";
import type { PositionEvaluationCache, PositionEvaluationCacheKeyParams } from "./positionEvaluationCache";

interface LiveAnalysisCoordinatorOptions {
  client: EngineSearchClient;
  mutex: AsyncMutex;
  canRunLiveAnalysis: () => boolean;
  evaluationCache: PositionEvaluationCache;
}

interface LiveAnalysisExecutionRequest {
  fen: string;
  initialFen?: string;
  movesUci?: readonly string[];
  depth: number;
  multiPv: number;
  jobId?: number;
  onUpdate: SnapshotListener;
  onError?: ErrorListener;
}

interface PendingLiveAnalysis {
  sessionId: number;
  jobId?: number;
  fen: string;
  initialFen?: string;
  movesUci?: string[];
  depth: number;
  multiPv: number;
  onUpdate: SnapshotListener;
  onError?: ErrorListener;
}

export class LiveAnalysisCoordinator {
  private readonly client: EngineSearchClient;
  private readonly mutex: AsyncMutex;
  private readonly canRunLiveAnalysis: () => boolean;
  private readonly evaluationCache: PositionEvaluationCache;

  private searchCounter = 0;
  private isWorkerScheduled = false;
  private pendingRequest: PendingLiveAnalysis | null = null;
  private activeAbortController: AbortController | null = null;

  public constructor(options: LiveAnalysisCoordinatorOptions) {
    this.client = options.client;
    this.mutex = options.mutex;
    this.canRunLiveAnalysis = options.canRunLiveAnalysis;
    this.evaluationCache = options.evaluationCache;
  }

  public enqueue(request: LiveAnalysisExecutionRequest): void {
    if (!this.canRunLiveAnalysis()) {
      return;
    }

    const sanitizedFen = sanitizeAndValidateFen(request.fen);
    const sanitizedInitialFen = request.initialFen ? sanitizeAndValidateFen(request.initialFen) : undefined;
    const sanitizedMovesUci = sanitizeOptionalUciHistory(request.movesUci);

    this.pendingRequest = {
      sessionId: ++this.searchCounter,
      jobId: request.jobId,
      fen: sanitizedFen,
      initialFen: sanitizedInitialFen,
      movesUci: sanitizedMovesUci,
      depth: request.depth,
      multiPv: request.multiPv,
      onUpdate: request.onUpdate,
      onError: request.onError,
    };

    this.activeAbortController?.abort();
    this.client.requestStopIfSearching();
    this.scheduleWorker();
  }

  public abortPendingAndActive(): void {
    this.searchCounter += 1;
    this.pendingRequest = null;
    this.activeAbortController?.abort();
  }

  public async stop(isBlockedByExclusiveTask: boolean): Promise<void> {
    this.abortPendingAndActive();

    if (isBlockedByExclusiveTask) {
      return;
    }

    this.client.requestStopIfSearching();
    await this.mutex.runExclusive(() => this.client.stopActiveSearch());
  }

  private scheduleWorker(): void {
    if (this.isWorkerScheduled) {
      return;
    }

    this.isWorkerScheduled = true;
    void this.mutex.runExclusive(async () => {
      try {
        await this.drainPendingRequests();
      } finally {
        this.isWorkerScheduled = false;
        if (this.pendingRequest !== null && this.canRunLiveAnalysis()) {
          this.scheduleWorker();
        }
      }
    });
  }

  private async drainPendingRequests(): Promise<void> {
    while (this.pendingRequest !== null && this.canRunLiveAnalysis()) {
      const request = this.pendingRequest;
      this.pendingRequest = null;

      if (request.sessionId !== this.searchCounter) {
        continue;
      }

      await this.executeSingleRequest(request);
    }
  }

  private async executeSingleRequest(request: PendingLiveAnalysis): Promise<void> {
    const isCurrentRequest = () => request.sessionId === this.searchCounter && this.canRunLiveAnalysis();
    const cacheKey = {
      fen: request.fen,
      initialFen: request.initialFen,
      movesUci: request.movesUci,
      depth: request.depth,
      multiPv: request.multiPv,
    };

    const cachedSnapshot = this.evaluationCache.get(cacheKey, request.jobId);
    if (cachedSnapshot) {
      if (isCurrentRequest()) {
        request.onUpdate(cachedSnapshot);
      }
      return;
    }

    await this.runUncachedLiveSearch(request, cacheKey, isCurrentRequest);
  }

  private async runUncachedLiveSearch(
    request: PendingLiveAnalysis,
    cacheKey: PositionEvaluationCacheKeyParams,
    isCurrentRequest: () => boolean
  ): Promise<void> {
    const abortController = new AbortController();
    this.activeAbortController = abortController;

    let lastEmittedSnapshot: EngineAnalysisSnapshot | null = null;

    const throttler = createThrottledSnapshotEmitter((snapshot) => {
      if (isCurrentRequest()) {
        lastEmittedSnapshot = snapshot;
        request.onUpdate(snapshot);
      }
    }, MAIN_IPC_ANALYSIS_THROTTLE_MS);

    try {
      const finalSnapshot = await this.client.executeSearch({
        fen: request.fen,
        initialFen: request.initialFen,
        movesUci: request.movesUci,
        depth: request.depth,
        multiPv: request.multiPv,
        jobId: request.jobId,
        signal: abortController.signal,
        onUpdate: throttler.enqueue,
      });

      if (!abortController.signal.aborted) {
        this.evaluationCache.set(cacheKey, finalSnapshot);
      }

      if (isCurrentRequest() && lastEmittedSnapshot !== finalSnapshot) {
        throttler.emitImmediate(finalSnapshot);
      }
    } catch (error) {
      if (isCurrentRequest() && !isCancellationError(error)) {
        const message = getUserErrorMessage(error, "ENGINE_LIVE_ANALYSIS_FAILED", "en-US");
        const code = isAppError(error) ? error.code : "ENGINE_LIVE_ANALYSIS_FAILED";
        const params = isAppError(error) ? error.params : undefined;
        request.onError?.(message, code, params);
      }
    } finally {
      throttler.dispose();
      if (this.activeAbortController === abortController) {
        this.activeAbortController = null;
      }
    }
  }
}

function createThrottledSnapshotEmitter(onEmit: SnapshotListener, intervalMs: number) {
  let pendingSnapshot: EngineAnalysisSnapshot | null = null;
  let timerId: NodeJS.Timeout | null = null;
  let lastEmitTimestamp = 0;

  const clearPendingTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const emitImmediate = (snapshot: EngineAnalysisSnapshot) => {
    clearPendingTimer();
    pendingSnapshot = null;
    lastEmitTimestamp = Date.now();
    onEmit(snapshot);
  };

  const enqueue = (snapshot: EngineAnalysisSnapshot) => {
    const elapsed = Date.now() - lastEmitTimestamp;
    const shouldEmitImmediately = lastEmitTimestamp === 0 || elapsed >= intervalMs;
    if (shouldEmitImmediately) {
      emitImmediate(snapshot);
      return;
    }

    pendingSnapshot = snapshot;
    if (timerId === null) {
      timerId = setTimeout(() => {
        timerId = null;
        if (pendingSnapshot) {
          emitImmediate(pendingSnapshot);
        }
      }, intervalMs - elapsed);
    }
  };

  const dispose = () => {
    clearPendingTimer();
    pendingSnapshot = null;
  };

  return { enqueue, emitImmediate, dispose };
}

function sanitizeOptionalUciHistory(movesUci?: readonly string[]): string[] | undefined {
  if (!isValidUciHistory(movesUci)) {
    return undefined;
  }
  return movesUci.map((move) => move.trim().toLowerCase());
}

function isValidUciHistory(movesUci?: readonly string[]): movesUci is readonly string[] {
  return Array.isArray(movesUci) && movesUci.length > 0 && movesUci.every(isValidUciMove);
}
