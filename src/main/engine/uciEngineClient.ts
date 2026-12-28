import { createAppError } from "@shared/errors";
import { extractTurnFromFen } from "@shared/utils/chessMoveUtils";

import { PositionHistoryValidator } from "./positionHistoryValidator";
import {
  DEFAULT_READY_TIMEOUT_MS,
  HALT_SEARCH_TIMEOUT_MS,
  resolveAvailableThreadCount,
  resolveOptimalHashSizeMb,
  UCI_HANDSHAKE_TIMEOUT_MS,
} from "./stockfishConfig";
import { UciCommandQueue } from "./uciCommandQueue";
import { parseUciBestMoveLine, parseUciInfoLine } from "./uciOutputParser";
import { StockfishProcessTransport } from "./uciProcessTransport";

import type { EngineAnalysisSnapshot, EnginePrincipalVariation } from "@shared/types/analysis";
import type { PlayerColor } from "@shared/types/chess";
import type { EngineSearchClient, SearchExecutionParams } from "./engineSearchClient";

type EngineOperationalState = "uninitialized" | "initializing" | "idle" | "searching" | "stopping" | "disposed";

interface ActiveSearchSession {
  sessionId: number;
  jobId?: number;
  fen: string;
  turn: PlayerColor;
  maxMultiPv: number;
  linesByMultiPv: Map<number, EnginePrincipalVariation>;
  isCancelled: boolean;
  onUpdate?: (snapshot: EngineAnalysisSnapshot) => void;
  onResolve: (snapshot: EngineAnalysisSnapshot) => void;
  onReject: (error: Error) => void;
}

export class UciEngineClient implements EngineSearchClient {
  private readonly configuredThreadCount = resolveAvailableThreadCount();
  private readonly configuredHashSizeMb = resolveOptimalHashSizeMb();
  private readonly transport = new StockfishProcessTransport();
  private readonly positionValidator = new PositionHistoryValidator();
  private readonly commandQueue = new UciCommandQueue();

  private operationalState: EngineOperationalState = "uninitialized";
  private isPermanentlyDisposed = false;
  private currentMultiPv: number | null = null;
  private processGeneration = 0;
  private searchCounter = 0;

  private startupPromise: Promise<void> | null = null;
  private stoppingPromise: Promise<void> | null = null;
  private activeSearchSession: ActiveSearchSession | null = null;

  public async executeSearch(params: SearchExecutionParams): Promise<EngineAnalysisSnapshot> {
    const { fen, initialFen, movesUci, depth, multiPv, jobId, signal, onUpdate } = params;
    const turn = extractTurnFromFen(fen);

    if (signal?.aborted) {
      return createEmptyAbortedSnapshot(fen, jobId);
    }
    if (this.isPermanentlyDisposed) {
      throw createAppError("ENGINE_DISPOSED");
    }

    const positionState = this.positionValidator.evaluate({ fen, initialFen, movesUci, turn, jobId });
    if (positionState.terminalSnapshot) {
      onUpdate?.(positionState.terminalSnapshot);
      return positionState.terminalSnapshot;
    }

    const isReadyToSearch = await this.prepareEngineForSearch(multiPv, signal);
    if (!isReadyToSearch) {
      return createEmptyAbortedSnapshot(fen, jobId);
    }

    const positionCommand = buildPositionCommand(fen, initialFen, movesUci, positionState.hasConsistentHistory);

    return this.runSearchSession({
      fen,
      turn,
      depth,
      maxMultiPv: multiPv,
      positionCommand,
      jobId,
      signal,
      onUpdate,
    });
  }

  public requestStopIfSearching(): void {
    const canStopActiveSearch = this.operationalState === "searching" && this.transport.isWritable();
    if (canStopActiveSearch) {
      this.initiateStopAndDrain();
    }
  }

  public async stopActiveSearch(): Promise<void> {
    this.requestStopIfSearching();

    if (this.stoppingPromise) {
      await this.stoppingPromise;
    }

    const canSynchronizeIdleEngine = this.transport.isWritable() && this.operationalState === "idle";
    if (canSynchronizeIdleEngine) {
      try {
        await this.waitForReadyOk();
      } catch {
        this.terminateActiveProcess(createAppError("ENGINE_DESYNC_ON_STOP"), false);
      }
    }
  }

  public async resetNewGame(): Promise<void> {
    await this.ensureStarted();
    await this.stopActiveSearch();

    if (!this.isProcessOperational()) {
      await this.ensureStarted();
    }

    this.transport.writeLine("ucinewgame");
    this.transport.writeLine("setoption name Clear Hash");
    await this.waitForReadyOk();
  }

  public shutdownProcess(): void {
    this.terminateActiveProcess(createAppError("ENGINE_DISPOSED"), false);
  }

  public dispose(immediate: boolean): void {
    this.isPermanentlyDisposed = true;
    this.positionValidator.reset();
    this.terminateActiveProcess(createAppError("ENGINE_DISPOSED"), immediate);
  }

  private async prepareEngineForSearch(multiPv: number, signal?: AbortSignal): Promise<boolean> {
    await this.ensureStarted();
    if (signal?.aborted) {
      return false;
    }

    if (this.isBusy()) {
      await this.stopActiveSearch();
      if (signal?.aborted) {
        return false;
      }
    }

    if (!this.isProcessOperational()) {
      await this.ensureStarted();
      if (signal?.aborted) {
        return false;
      }
    }

    await this.synchronizeMultiPvOption(multiPv);
    return !signal?.aborted;
  }

  private async ensureStarted(): Promise<void> {
    if (this.isPermanentlyDisposed) {
      throw createAppError("ENGINE_DISPOSED");
    }
    if (this.startupPromise) {
      return this.startupPromise;
    }
    if (this.isProcessOperational()) {
      return;
    }

    this.operationalState = "initializing";
    this.startupPromise = this.spawnAndInitializeEngine().finally(() => {
      this.startupPromise = null;
    });

    return this.startupPromise;
  }

  private isBusy(): boolean {
    return this.operationalState === "searching" || this.operationalState === "stopping";
  }

  private isProcessOperational(): boolean {
    const isActiveLifecycleState =
      this.operationalState !== "uninitialized" &&
      this.operationalState !== "initializing" &&
      this.operationalState !== "disposed";

    return this.transport.isWritable() && isActiveLifecycleState;
  }

  private terminateActiveProcess(reason: Error, immediate: boolean): void {
    this.processGeneration += 1;

    if (this.transport.isWritable()) {
      this.transport.writeLine("quit");
    }

    this.transport.detachAndTerminate(immediate);
    this.cleanupAfterProcessExit(reason);
  }

  private async spawnAndInitializeEngine(): Promise<void> {
    if (this.isPermanentlyDisposed) {
      this.operationalState = "disposed";
      throw createAppError("ENGINE_DISPOSED");
    }

    const generation = ++this.processGeneration;
    this.currentMultiPv = null;

    try {
      this.transport.start({
        onStdoutLine: (line) => {
          if (this.processGeneration === generation) {
            this.handleStdoutLine(line);
          }
        },
        onProcessTermination: (error) => {
          if (this.processGeneration === generation) {
            this.cleanupAfterProcessExit(error);
          }
        },
      });
    } catch (error) {
      this.operationalState = this.isPermanentlyDisposed ? "disposed" : "uninitialized";
      throw error;
    }

    try {
      this.transport.writeLine("uci");
      await this.waitForUciOk(UCI_HANDSHAKE_TIMEOUT_MS);

      if (!this.isCurrentActiveGeneration(generation)) {
        throw createAppError("ENGINE_DISPOSED");
      }

      this.transport.writeLine(`setoption name Threads value ${this.configuredThreadCount}`);
      this.transport.writeLine(`setoption name Hash value ${this.configuredHashSizeMb}`);
      await this.waitForReadyOk(UCI_HANDSHAKE_TIMEOUT_MS);

      if (this.isCurrentActiveGeneration(generation)) {
        this.operationalState = "idle";
      }
    } catch (error) {
      if (this.processGeneration === generation) {
        this.terminateActiveProcess(createAppError("ENGINE_STARTUP_FAILED", { cause: error }), true);
      }
      throw error;
    }
  }

  private isCurrentActiveGeneration(generation: number): boolean {
    return this.processGeneration === generation && !this.isPermanentlyDisposed;
  }

  private async synchronizeMultiPvOption(targetMultiPv: number): Promise<void> {
    if (this.currentMultiPv === targetMultiPv) {
      return;
    }
    if (!this.transport.isWritable()) {
      throw createAppError("ENGINE_UNAVAILABLE_MULTIPV");
    }

    this.transport.writeLine(`setoption name MultiPV value ${targetMultiPv}`);
    await this.waitForReadyOk();
    this.currentMultiPv = targetMultiPv;
  }

  private runSearchSession(params: {
    fen: string;
    turn: PlayerColor;
    depth: number;
    maxMultiPv: number;
    positionCommand: string;
    jobId?: number;
    signal?: AbortSignal;
    onUpdate?: (snapshot: EngineAnalysisSnapshot) => void;
  }): Promise<EngineAnalysisSnapshot> {
    const { fen, turn, depth, maxMultiPv, positionCommand, jobId, signal, onUpdate } = params;
    const sessionId = ++this.searchCounter;

    return new Promise<EngineAnalysisSnapshot>((resolve, reject) => {
      if (signal?.aborted) {
        resolve(createEmptyAbortedSnapshot(fen, jobId));
        return;
      }
      if (!this.transport.isWritable()) {
        reject(createAppError("ENGINE_NOT_READY_FOR_SEARCH"));
        return;
      }

      let isSettled = false;

      const handleAbortSignal = () => {
        if (this.activeSearchSession?.sessionId === sessionId) {
          this.requestStopIfSearching();
        }
      };

      const settle = (outcome: () => void) => {
        if (isSettled) {
          return;
        }
        isSettled = true;
        signal?.removeEventListener("abort", handleAbortSignal);
        this.clearSessionIfCurrent(sessionId);
        outcome();
      };

      const session: ActiveSearchSession = {
        sessionId,
        jobId,
        fen,
        turn,
        maxMultiPv,
        linesByMultiPv: new Map(),
        isCancelled: false,
        onUpdate,
        onResolve: (snapshot) => settle(() => resolve(snapshot)),
        onReject: (error) => settle(() => reject(error)),
      };

      signal?.addEventListener("abort", handleAbortSignal, { once: true });

      this.activeSearchSession = session;
      this.operationalState = "searching";
      this.transport.writeLine(positionCommand);
      this.transport.writeLine(`go depth ${depth}`);
    });
  }

  private initiateStopAndDrain(): void {
    if (this.stoppingPromise) {
      return;
    }
    if (this.activeSearchSession) {
      this.activeSearchSession.isCancelled = true;
    }

    this.operationalState = "stopping";
    const stopPromise = this.commandQueue.registerStopWaiter(
      HALT_SEARCH_TIMEOUT_MS,
      () => this.terminateActiveProcess(createAppError("ENGINE_TIMEOUT_STOP"), true),
      () => {
        if (this.stoppingPromise === stopPromise) {
          this.stoppingPromise = null;
        }
      }
    );

    this.stoppingPromise = stopPromise;
    this.transport.writeLine("stop");
  }

  private handleStdoutLine(rawLine: string): void {
    const line = rawLine.trim();
    if (!line) {
      return;
    }

    if (line === "uciok") {
      this.commandQueue.resolveUciOk();
      return;
    }
    if (line === "readyok") {
      this.commandQueue.resolveReadyOk();
      return;
    }

    const parsedBestMove = parseUciBestMoveLine(line);
    if (parsedBestMove) {
      this.handleBestMoveEvent(parsedBestMove.bestMoveUci);
      return;
    }

    const currentSession = this.activeSearchSession;
    const shouldIgnoreInfoLine = !currentSession || currentSession.isCancelled || this.operationalState !== "searching";
    if (shouldIgnoreInfoLine) {
      return;
    }

    const parsedInfo = parseUciInfoLine(line, currentSession.turn);
    const isWithinConfiguredMultiPv = parsedInfo !== null && parsedInfo.multipv <= currentSession.maxMultiPv;
    if (isWithinConfiguredMultiPv) {
      currentSession.linesByMultiPv.set(parsedInfo.multipv, parsedInfo);
      currentSession.onUpdate?.(buildSnapshotFromSession(currentSession, null));
    }
  }

  private handleBestMoveEvent(bestMoveUci: string | null): void {
    const isStoppingSearch = this.operationalState === "stopping" || this.commandQueue.hasPendingStopWaiters();
    if (isStoppingSearch) {
      const cancelledSession = this.activeSearchSession;
      this.activeSearchSession = null;
      this.operationalState = "idle";
      this.commandQueue.flushStopWaiters();
      cancelledSession?.onResolve(buildSnapshotFromSession(cancelledSession, null));
      return;
    }

    const currentSession = this.activeSearchSession;
    if (!currentSession || currentSession.isCancelled) {
      return;
    }

    this.activeSearchSession = null;
    this.operationalState = "idle";

    const finalSnapshot = buildSnapshotFromSession(currentSession, bestMoveUci);
    currentSession.onUpdate?.(finalSnapshot);
    currentSession.onResolve(finalSnapshot);
  }

  private waitForUciOk(timeoutMs: number): Promise<void> {
    if (!this.transport.isWritable()) {
      return Promise.reject(createAppError("ENGINE_UNAVAILABLE_HANDSHAKE"));
    }
    return this.commandQueue.waitForUciOk(timeoutMs, (error) => this.terminateActiveProcess(error, true));
  }

  private waitForReadyOk(timeoutMs = DEFAULT_READY_TIMEOUT_MS): Promise<void> {
    if (!this.transport.isWritable()) {
      return Promise.reject(createAppError("ENGINE_UNAVAILABLE_READY"));
    }
    const readyPromise = this.commandQueue.waitForReadyOk(timeoutMs, (error) =>
      this.terminateActiveProcess(error, true)
    );
    this.transport.writeLine("isready");
    return readyPromise;
  }

  private clearSessionIfCurrent(sessionId: number): void {
    if (this.activeSearchSession?.sessionId !== sessionId) {
      return;
    }
    this.activeSearchSession = null;
    if (this.operationalState === "searching") {
      this.operationalState = "idle";
    }
  }

  private cleanupAfterProcessExit(reason: Error): void {
    this.operationalState = this.isPermanentlyDisposed ? "disposed" : "uninitialized";
    this.currentMultiPv = null;

    this.commandQueue.rejectAllPending(reason);

    const activeSession = this.activeSearchSession;
    this.activeSearchSession = null;
    if (!activeSession) {
      return;
    }

    if (activeSession.isCancelled) {
      activeSession.onResolve(buildSnapshotFromSession(activeSession, null));
      return;
    }

    activeSession.onReject(reason);
  }
}

function buildPositionCommand(
  fen: string,
  initialFen: string | undefined,
  movesUci: readonly string[] | undefined,
  hasConsistentHistory: boolean
): string {
  if (!hasConsistentHistory) {
    return `position fen ${fen}`;
  }

  if (!initialFen || !isNonEmptyUciMoveList(movesUci)) {
    return `position fen ${fen}`;
  }

  return `position fen ${initialFen} moves ${movesUci.join(" ")}`;
}

function isNonEmptyUciMoveList(movesUci: readonly string[] | undefined): movesUci is readonly string[] {
  return Array.isArray(movesUci) && movesUci.length > 0;
}

function createEmptyAbortedSnapshot(fen: string, jobId?: number): EngineAnalysisSnapshot {
  return { fen, bestMoveUci: null, lines: [], jobId };
}

function buildSnapshotFromSession(session: ActiveSearchSession, bestMoveUci: string | null): EngineAnalysisSnapshot {
  const sortedLines = deduplicateAndSortPvLines(session.linesByMultiPv);
  return {
    fen: session.fen,
    bestMoveUci: bestMoveUci ?? sortedLines[0]?.pvUciMoves[0] ?? null,
    lines: sortedLines,
    jobId: session.jobId,
  };
}

function deduplicateAndSortPvLines(linesByMultiPv: Map<number, EnginePrincipalVariation>): EnginePrincipalVariation[] {
  const sorted = Array.from(linesByMultiPv.values()).sort((first, second) => first.multipv - second.multipv);
  const seenFirstMoves = new Set<string>();
  const deduplicated: EnginePrincipalVariation[] = [];

  for (const line of sorted) {
    const firstMove = line.pvUciMoves[0]?.toLowerCase();
    if (firstMove && seenFirstMoves.has(firstMove)) {
      continue;
    }
    if (firstMove) {
      seenFirstMoves.add(firstMove);
    }
    deduplicated.push(line);
  }

  return deduplicated;
}
