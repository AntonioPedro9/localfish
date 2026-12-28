import { resolveAnalysisDepth } from "@shared/constants/analysisPresets";
import { createAppError } from "@shared/errors";

import { DEFAULT_MULTI_PV } from "../engine/stockfishConfig";
import { UciEngineClient } from "../engine/uciEngineClient";
import { AsyncMutex } from "../utils/asyncMutex";
import { GameReviewPipeline, prepareSanitizedReviewInput } from "./gameReviewPipeline";
import { LiveAnalysisCoordinator } from "./liveAnalysisCoordinator";
import { PositionEvaluationCache } from "./positionEvaluationCache";

import type { GameReviewReport } from "@shared/types/analysis";
import type { GameReviewProgressEvent, GameReviewRequest, LiveAnalysisRequest } from "@shared/types/ipc";
import type { EngineSearchClient, ErrorListener, SnapshotListener } from "../engine/engineSearchClient";

export class StockfishEngineService {
  private readonly client: EngineSearchClient = new UciEngineClient();
  private readonly mutex = new AsyncMutex();
  private readonly evaluationCache = new PositionEvaluationCache();
  private readonly reviewPipeline: GameReviewPipeline;
  private readonly liveCoordinator: LiveAnalysisCoordinator;

  private isDisposed = false;
  private activeReviewAbortController: AbortController | null = null;

  public constructor() {
    this.reviewPipeline = new GameReviewPipeline(this.client, this.evaluationCache);
    this.liveCoordinator = new LiveAnalysisCoordinator({
      client: this.client,
      mutex: this.mutex,
      evaluationCache: this.evaluationCache,
      canRunLiveAnalysis: () => !this.isDisposed && !this.isGameReviewActive(),
    });
  }

  public startLiveAnalysis(request: LiveAnalysisRequest, onUpdate: SnapshotListener, onError?: ErrorListener): void {
    this.liveCoordinator.enqueue({
      fen: request.fen,
      initialFen: request.initialFen,
      movesUci: request.movesUci,
      depth: resolveAnalysisDepth(request.depthPreset),
      multiPv: DEFAULT_MULTI_PV,
      jobId: request.jobId,
      onUpdate,
      onError,
    });
  }

  public async stopLiveAnalysis(): Promise<void> {
    await this.liveCoordinator.stop(this.isGameReviewActive());
  }

  public async stopGameReview(): Promise<void> {
    this.cancelActiveReviewSignal();
    await this.mutex.runExclusive(() => this.client.stopActiveSearch());
  }

  public async resetGameEngineState(): Promise<void> {
    if (this.isDisposed) {
      return;
    }

    this.abortAll();
    await this.mutex.runExclusive(async () => {
      if (!this.isDisposed) {
        await this.client.resetNewGame();
      }
    });
  }

  public abortAll(): void {
    this.liveCoordinator.abortPendingAndActive();
    this.cancelActiveReviewSignal();
  }

  public async reviewGame(
    request: GameReviewRequest,
    onProgress: (event: GameReviewProgressEvent) => void
  ): Promise<GameReviewReport> {
    if (this.isDisposed) {
      throw createAppError("ENGINE_REVIEW_CANCELLED");
    }

    const preparedInput = prepareSanitizedReviewInput(request);
    this.abortAll();

    const abortController = new AbortController();
    this.activeReviewAbortController = abortController;

    try {
      return await this.mutex.runExclusive(() =>
        this.reviewPipeline.execute({
          input: preparedInput,
          depth: resolveAnalysisDepth(request.depthPreset),
          multiPv: DEFAULT_MULTI_PV,
          signal: abortController.signal,
          onProgress,
        })
      );
    } finally {
      if (this.activeReviewAbortController === abortController) {
        this.activeReviewAbortController = null;
      }
    }
  }

  public shutdownEngine(): void {
    this.abortAll();
    this.client.shutdownProcess();
  }

  public dispose(immediate = false): void {
    this.isDisposed = true;
    this.abortAll();
    this.evaluationCache.clear();
    this.client.dispose(immediate);
  }

  private isGameReviewActive(): boolean {
    return this.activeReviewAbortController !== null && !this.activeReviewAbortController.signal.aborted;
  }

  private cancelActiveReviewSignal(): void {
    this.activeReviewAbortController?.abort();
    this.client.requestStopIfSearching();
  }
}
