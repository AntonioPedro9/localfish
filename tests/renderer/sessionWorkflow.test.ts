// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLocalfishSession } from "@/app/useLocalfishSession";
import { parseImportedChessInput } from "@/features/import/utils/chessNotationParser";

import type { EngineAnalysisSnapshot, GameReviewReport } from "@shared/types/analysis";
import type { EngineAnalysisErrorEvent, GameReviewProgressEvent, LocalfishApi } from "@shared/types/ipc";

interface FakeLocalfishHarness {
  api: LocalfishApi;
  startLiveAnalysis: ReturnType<typeof vi.fn<LocalfishApi["startLiveAnalysis"]>>;
  resetEngineState: ReturnType<typeof vi.fn<LocalfishApi["resetEngineState"]>>;
  reviewGame: ReturnType<typeof vi.fn<LocalfishApi["reviewGame"]>>;
  emitAnalysisUpdate: (snapshot: EngineAnalysisSnapshot) => void;
  emitAnalysisError: (event: EngineAnalysisErrorEvent) => void;
  emitReviewProgress: (event: GameReviewProgressEvent) => void;
}

function createFakeLocalfishApi(): FakeLocalfishHarness {
  const analysisUpdateListeners = new Set<(snapshot: EngineAnalysisSnapshot) => void>();
  const analysisErrorListeners = new Set<(event: EngineAnalysisErrorEvent) => void>();
  const reviewProgressListeners = new Set<(event: GameReviewProgressEvent) => void>();

  const startLiveAnalysis = vi.fn<LocalfishApi["startLiveAnalysis"]>(async () => {});
  const stopLiveAnalysis = vi.fn<LocalfishApi["stopLiveAnalysis"]>(async () => {});
  const resetEngineState = vi.fn<LocalfishApi["resetEngineState"]>(async () => {});
  const reviewGame = vi.fn<LocalfishApi["reviewGame"]>();
  const stopGameReview = vi.fn<LocalfishApi["stopGameReview"]>(async () => {});

  const api: LocalfishApi = {
    startLiveAnalysis,
    stopLiveAnalysis,
    resetEngineState,
    reviewGame,
    stopGameReview,
    onAnalysisUpdate: (listener) => {
      analysisUpdateListeners.add(listener);
      return () => analysisUpdateListeners.delete(listener);
    },
    onAnalysisError: (listener) => {
      analysisErrorListeners.add(listener);
      return () => analysisErrorListeners.delete(listener);
    },
    onReviewProgress: (listener) => {
      reviewProgressListeners.add(listener);
      return () => reviewProgressListeners.delete(listener);
    },
  };

  return {
    api,
    startLiveAnalysis,
    resetEngineState,
    reviewGame,
    emitAnalysisUpdate: (snapshot) => {
      for (const listener of analysisUpdateListeners) {
        listener(snapshot);
      }
    },
    emitAnalysisError: (event) => {
      for (const listener of analysisErrorListeners) {
        listener(event);
      }
    },
    emitReviewProgress: (event) => {
      for (const listener of reviewProgressListeners) {
        listener(event);
      }
    },
  };
}

function buildMiniReviewReport(pgn: string): GameReviewReport {
  const parsed = parseImportedChessInput(pgn);
  const emptyCounts = {
    brilliant: 0,
    great: 0,
    book: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };

  return {
    initialScore: { type: "cp", value: 20 },
    initialSnapshot: {
      fen: parsed.initialFen,
      bestMoveUci: "e2e4",
      lines: [{ multipv: 1, score: { type: "cp", value: 20 }, pvUciMoves: ["e2e4"] }],
    },
    moves: parsed.moves.map((move) => ({
      ply: move.ply,
      color: move.color,
      playedUci: move.uci,
      scoreAfter: { type: "cp", value: 25 },
      centipawnLoss: 0,
      accuracy: 100,
      classification: "book",
      snapshotAfter: {
        fen: move.fenAfter,
        bestMoveUci: move.ply === 1 ? "e7e5" : "g1f3",
        lines: [{ multipv: 1, score: { type: "cp", value: 25 }, pvUciMoves: [move.ply === 1 ? "e7e5" : "g1f3"] }],
      },
    })),
    whiteStats: { accuracy: 100, averageCentipawnLoss: 0, counts: { ...emptyCounts, book: 1 } },
    blackStats: { accuracy: 100, averageCentipawnLoss: 0, counts: { ...emptyCounts, book: 1 } },
  };
}

describe("useLocalfishSession workflow", () => {
  let harness: FakeLocalfishHarness;

  beforeEach(() => {
    vi.useFakeTimers();
    harness = createFakeLocalfishApi();
    Object.defineProperty(window, "localfishApi", { value: harness.api, configurable: true, writable: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reviews imported PGN, ignores stale jobId events, reuses reviewed snapshots, and starts live analysis only on exploration", async () => {
    let resolveReview!: (report: GameReviewReport) => void;
    harness.reviewGame.mockImplementation(
      () =>
        new Promise<GameReviewReport>((resolve) => {
          resolveReview = resolve;
        })
    );

    const { result } = renderHook(() => useLocalfishSession({ isImportModalOpen: false }));

    await act(async () => {
      await result.current.importChessText("1. e4 e5", "deep");
    });

    expect(result.current.game.isLoaded).toBe(true);
    expect(result.current.analysisDepthPreset).toBe("deep");
    expect(result.current.review.viewMode).toBe("summary");
    expect(result.current.review.isRunning).toBe(true);
    expect(harness.reviewGame).toHaveBeenCalledTimes(1);
    expect(harness.reviewGame.mock.calls[0]?.[0].depthPreset).toBe("deep");

    const activeReviewJobId = harness.reviewGame.mock.calls[0]?.[0].jobId;

    // Stale review progress jobId is ignored; matching jobId updates state
    act(() => {
      harness.emitReviewProgress({
        jobId: 9999,
        currentPly: 2,
        totalPlies: 2,
        percentage: 99,
        currentMoveSan: "e5",
      });
    });
    expect(result.current.review.progress?.percentage).toBe(0);

    act(() => {
      harness.emitReviewProgress({
        jobId: activeReviewJobId,
        currentPly: 1,
        totalPlies: 2,
        percentage: 50,
        currentMoveSan: "e4",
      });
    });
    expect(result.current.review.progress?.percentage).toBe(50);

    // Complete review and switch to interactive mode
    await act(async () => {
      resolveReview(buildMiniReviewReport("1. e4 e5"));
      await Promise.resolve();
    });
    expect(result.current.review.isRunning).toBe(false);

    act(() => {
      result.current.review.startInteractive();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    // Mainline reviewed move reuses reviewed snapshot without invoking live analysis
    expect(result.current.game.currentPly).toBe(1);
    expect(result.current.board.engineSnapshot?.bestMoveUci).toBe("e7e5");
    expect(harness.startLiveAnalysis).not.toHaveBeenCalled();

    // Branching into exploration triggers live analysis after debounce
    act(() => {
      result.current.board.handleUserMove("c7", "c5");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(result.current.exploration.isActive).toBe(true);
    expect(harness.startLiveAnalysis).toHaveBeenCalledTimes(1);
    const liveRequest = harness.startLiveAnalysis.mock.calls[0]?.[0];
    expect(liveRequest?.movesUci).toEqual(["e2e4", "c7c5"]);
    expect(liveRequest?.depthPreset).toBe("deep");

    // Stale live snapshot jobId is ignored; matching jobId updates board snapshot and score
    act(() => {
      harness.emitAnalysisUpdate({
        fen: liveRequest.fen,
        jobId: (liveRequest.jobId ?? 0) + 50,
        bestMoveUci: "d2d4",
        lines: [{ multipv: 1, score: { type: "cp", value: 999 }, pvUciMoves: ["d2d4"] }],
      });
    });
    expect(result.current.board.engineSnapshot).toBeNull();

    act(() => {
      harness.emitAnalysisUpdate({
        fen: liveRequest.fen,
        jobId: liveRequest.jobId,
        bestMoveUci: "g1f3",
        lines: [{ multipv: 1, score: { type: "cp", value: 45 }, pvUciMoves: ["g1f3"] }],
      });
    });
    expect(result.current.board.engineSnapshot?.bestMoveUci).toBe("g1f3");
    expect(result.current.board.displayedScore).toEqual({ type: "cp", value: 45 });
  });

  it("opens standalone FEN directly in interactive live analysis and filters errors by jobId", async () => {
    const standaloneFen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const { result } = renderHook(() => useLocalfishSession({ isImportModalOpen: false }));

    await act(async () => {
      await result.current.importChessText(standaloneFen, "fast");
    });

    expect(result.current.analysisDepthPreset).toBe("fast");
    expect(result.current.review.viewMode).toBe("interactive");
    expect(harness.resetEngineState).toHaveBeenCalledTimes(1);
    expect(harness.reviewGame).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(harness.startLiveAnalysis).toHaveBeenCalledTimes(1);
    expect(harness.startLiveAnalysis.mock.calls[0]?.[0].depthPreset).toBe("fast");

    const activeLiveJobId = harness.startLiveAnalysis.mock.calls[0]?.[0].jobId;

    act(() => {
      harness.emitAnalysisError({ jobId: 9999, message: "stale error" });
    });
    expect(result.current.errorBanner).toBeNull();

    act(() => {
      harness.emitAnalysisError({ jobId: activeLiveJobId, code: "ENGINE_LIVE_ANALYSIS_FAILED", message: "failed" });
    });
    expect(result.current.errorBanner).not.toBeNull();
  });
});
