import { DEFAULT_POSITION } from "chess.js";
import { describe, expect, it, vi } from "vitest";

import { GameReviewPipeline, prepareSanitizedReviewInput } from "@main/analysis/gameReviewPipeline";
import { LiveAnalysisCoordinator } from "@main/analysis/liveAnalysisCoordinator";
import { PositionEvaluationCache } from "@main/analysis/positionEvaluationCache";
import { AsyncMutex } from "@main/utils/asyncMutex";
import { createAppError, isAppError } from "@shared/errors";

import { parseImportedChessInput } from "@/features/import/utils/chessNotationParser";
import { createSnapshot, FakeEngineSearchClient } from "./helpers/fakeEngineSearchClient";

import type { EngineAnalysisSnapshot } from "@shared/types/analysis";
import type { GameReviewProgressEvent } from "@shared/types/ipc";

describe("PositionEvaluationCache", () => {
  it("isolates cached evaluations by depth, multiPv, and history and returns isolated clones", () => {
    const cache = new PositionEvaluationCache();
    const original = createSnapshot({ fen: DEFAULT_POSITION, bestMoveUci: "e2e4", cp: 25, jobId: 1 });

    cache.set({ fen: DEFAULT_POSITION, depth: 12, multiPv: 2 }, original);
    original.lines[0].score.value = 999;

    const hitSameDepth = cache.get({ fen: DEFAULT_POSITION, depth: 12, multiPv: 2 }, 42);
    const missDifferentDepth = cache.get({ fen: DEFAULT_POSITION, depth: 18, multiPv: 2 }, 42);
    const missDifferentMultiPv = cache.get({ fen: DEFAULT_POSITION, depth: 12, multiPv: 3 }, 42);
    const missDifferentHistory = cache.get(
      {
        fen: DEFAULT_POSITION,
        initialFen: DEFAULT_POSITION,
        movesUci: ["g1f3", "g8f6", "f3g1", "f6g8"],
        depth: 12,
        multiPv: 2,
      },
      42
    );

    expect(hitSameDepth?.lines[0]?.score.value).toBe(25);
    expect(hitSameDepth?.jobId).toBe(42);
    expect(missDifferentDepth).toBeNull();
    expect(missDifferentMultiPv).toBeNull();
    expect(missDifferentHistory).toBeNull();
  });
});

describe("GameReviewPipeline", () => {
  it("classifies moves sequentially, exits book irreversibly, emits progress, and reuses cache", async () => {
    const parsed = parseImportedChessInput("1. e4 e5 2. Qh5");
    const evalsByFen = new Map<string, EngineAnalysisSnapshot>([
      [parsed.initialFen, createSnapshot({ fen: parsed.initialFen, bestMoveUci: "e2e4", cp: 20, secondCp: 15 })],
      [
        parsed.moves[0].fenAfter,
        createSnapshot({ fen: parsed.moves[0].fenAfter, bestMoveUci: "e7e5", cp: 20, secondCp: 10 }),
      ],
      [
        parsed.moves[1].fenAfter,
        createSnapshot({ fen: parsed.moves[1].fenAfter, bestMoveUci: "g1f3", cp: 25, secondCp: 15 }),
      ],
      [
        parsed.moves[2].fenAfter,
        createSnapshot({ fen: parsed.moves[2].fenAfter, bestMoveUci: "b8c6", cp: -180, secondCp: -100 }),
      ],
    ]);

    const fakeClient = new FakeEngineSearchClient((params) => {
      return evalsByFen.get(params.fen) ?? createSnapshot({ fen: params.fen, cp: 0 });
    });
    const cache = new PositionEvaluationCache();
    const pipeline = new GameReviewPipeline(fakeClient, cache);

    const progressEvents: GameReviewProgressEvent[] = [];
    const input = prepareSanitizedReviewInput({
      initialFen: parsed.initialFen,
      moves: parsed.moves,
      jobId: 10,
    });

    const report = await pipeline.execute({
      input,
      depth: 14,
      multiPv: 2,
      signal: new AbortController().signal,
      onProgress: (event) => progressEvents.push(event),
    });

    expect(fakeClient.resetNewGameCalls).toBe(1);
    expect(fakeClient.searchCalls).toHaveLength(4);
    expect(report.moves.map((move) => move.classification)).toEqual(["book", "book", "mistake"]);
    expect(progressEvents.at(-1)).toMatchObject({ jobId: 10, percentage: 100, currentPly: 3 });

    // Re-running with identical depth/multiPv uses cache with zero extra engine searches
    await pipeline.execute({
      input,
      depth: 14,
      multiPv: 2,
      signal: new AbortController().signal,
      onProgress: () => {},
    });
    expect(fakeClient.searchCalls).toHaveLength(4);
  });

  it("aborts cleanly via AbortSignal with ENGINE_REVIEW_CANCELLED", async () => {
    const parsed = parseImportedChessInput("1. e4 e5 2. Nf3 Nc6");
    const abortController = new AbortController();

    const fakeClient = new FakeEngineSearchClient((params) => {
      if (params.movesUci?.length === 1) {
        abortController.abort();
      }
      return createSnapshot({ fen: params.fen, cp: 20 });
    });

    const pipeline = new GameReviewPipeline(fakeClient, new PositionEvaluationCache());
    const input = prepareSanitizedReviewInput({ initialFen: parsed.initialFen, moves: parsed.moves });

    try {
      await pipeline.execute({
        input,
        depth: 12,
        multiPv: 2,
        signal: abortController.signal,
        onProgress: () => {},
      });
      expect.unreachable("Expected review cancellation error");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.code).toBe("ENGINE_REVIEW_CANCELLED");
      }
    }
    expect(fakeClient.searchCalls.length).toBeLessThan(parsed.moves.length + 1);
  });
});

describe("LiveAnalysisCoordinator", () => {
  it("coalesces rapid requests so only the latest position delivers updates", async () => {
    const parsed = parseImportedChessInput("1. e4 e5 2. Nf3");
    const fen1 = parsed.moves[0].fenAfter;
    const fen2 = parsed.moves[1].fenAfter;
    const fen3 = parsed.moves[2].fenAfter;

    let markFirstSearchStarted!: () => void;
    const firstSearchStarted = new Promise<void>((resolve) => {
      markFirstSearchStarted = resolve;
    });
    let releaseFirstSearch!: () => void;
    const firstSearchBlocker = new Promise<void>((resolve) => {
      releaseFirstSearch = resolve;
    });

    const fakeClient = new FakeEngineSearchClient(async (params) => {
      if (params.fen === fen1) {
        markFirstSearchStarted();
        await firstSearchBlocker;
      }
      return createSnapshot({ fen: params.fen, cp: 35, jobId: params.jobId });
    });

    const coordinator = new LiveAnalysisCoordinator({
      client: fakeClient,
      mutex: new AsyncMutex(),
      evaluationCache: new PositionEvaluationCache(),
      canRunLiveAnalysis: () => true,
    });

    const updates: EngineAnalysisSnapshot[] = [];
    coordinator.enqueue({ fen: fen1, depth: 12, multiPv: 2, jobId: 1, onUpdate: (s) => updates.push(s) });
    await firstSearchStarted;

    const doneThird = new Promise<void>((resolve) => {
      coordinator.enqueue({ fen: fen2, depth: 12, multiPv: 2, jobId: 2, onUpdate: (s) => updates.push(s) });
      coordinator.enqueue({
        fen: fen3,
        depth: 12,
        multiPv: 2,
        jobId: 3,
        onUpdate: (snapshot) => {
          updates.push(snapshot);
          resolve();
        },
      });
    });

    releaseFirstSearch();
    await doneThird;

    // Superseded fen2 was skipped; only final jobId 3 reached onUpdate
    expect(fakeClient.searchCalls.map((call) => call.fen)).toEqual([fen1, fen3]);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ fen: fen3, jobId: 3 });
  });

  it("blocks execution when live analysis is disabled, serves cache hits, and suppresses cancellation errors", async () => {
    const cache = new PositionEvaluationCache();
    cache.set({ fen: DEFAULT_POSITION, depth: 12, multiPv: 2 }, createSnapshot({ fen: DEFAULT_POSITION, cp: 15 }));

    const fakeClient = new FakeEngineSearchClient(async (params) => {
      if (params.jobId === 99) {
        throw createAppError("ENGINE_DISPOSED");
      }
      throw createAppError("ENGINE_LIVE_ANALYSIS_FAILED");
    });

    let allowLive = false;
    const coordinator = new LiveAnalysisCoordinator({
      client: fakeClient,
      mutex: new AsyncMutex(),
      evaluationCache: cache,
      canRunLiveAnalysis: () => allowLive,
    });

    const onUpdate = vi.fn();
    const onError = vi.fn();

    // Blocked while review is active
    coordinator.enqueue({ fen: DEFAULT_POSITION, depth: 12, multiPv: 2, jobId: 1, onUpdate, onError });
    await vi.waitFor(() => expect(fakeClient.searchCalls).toHaveLength(0));
    expect(onUpdate).not.toHaveBeenCalled();

    // Enabled + cached position -> returns immediately without calling engine
    allowLive = true;
    coordinator.enqueue({ fen: DEFAULT_POSITION, depth: 12, multiPv: 2, jobId: 2, onUpdate, onError });
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(fakeClient.searchCalls).toHaveLength(0);

    // Uncached cancellation error -> must NOT invoke onError
    const afterE4 = parseImportedChessInput("1. e4").moves[0].fenAfter;
    coordinator.enqueue({ fen: afterE4, depth: 12, multiPv: 2, jobId: 99, onUpdate, onError });
    await vi.waitFor(() => expect(fakeClient.searchCalls).toHaveLength(1));
    expect(onError).not.toHaveBeenCalled();

    // Uncached real failure -> must invoke onError with typed code
    coordinator.enqueue({ fen: afterE4, depth: 12, multiPv: 2, jobId: 100, onUpdate, onError });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError.mock.calls[0]?.[1]).toBe("ENGINE_LIVE_ANALYSIS_FAILED");
  });
});
