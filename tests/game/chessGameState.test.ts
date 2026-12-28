import { describe, expect, it } from "vitest";

import { extractEngineArrowMoves } from "@/features/board/utils/boardShapes";
import {
  chessGameReducer,
  INITIAL_CHESS_GAME_STATE,
  selectCurrentFen,
  selectCurrentMove,
  selectCurrentMovesUci,
} from "@/features/game/state/chessGameReducer";
import { parseImportedChessInput } from "@/features/import/utils/chessNotationParser";
import { resolveDisplayedScore, resolveReviewedPositionSnapshot } from "@/features/review/utils/reviewViewUtils";

import type { EngineAnalysisSnapshot, GameReviewReport, ReviewedMoveAnalysis } from "@shared/types/analysis";

describe("chessGameReducer & exploration state machine", () => {
  it("loads a game, navigates plies safely, and distinguishes mainline moves from exploration branches", () => {
    const parsed = parseImportedChessInput("1. e4 e5 2. Nf3 Nc6");
    let state = chessGameReducer(INITIAL_CHESS_GAME_STATE, { type: "LOAD_PARSED_GAME", parsed });

    expect(state.isGameLoaded).toBe(true);
    expect(state.currentPly).toBe(0);
    expect(selectCurrentFen(state)).toBe(parsed.initialFen);

    // Playing the next mainline move advances currentPly instead of branching into exploration
    state = chessGameReducer(state, { type: "USER_BOARD_MOVE", orig: "e2", dest: "e4" });
    expect(state.currentPly).toBe(1);
    expect(state.exploration.past).toHaveLength(0);
    expect(selectCurrentMove(state)?.san).toBe("e4");

    // Playing an alternative move enters exploration and appends to UCI history
    state = chessGameReducer(state, { type: "USER_BOARD_MOVE", orig: "c7", dest: "c5" });
    expect(state.currentPly).toBe(1);
    expect(state.exploration.past).toHaveLength(1);
    expect(selectCurrentMovesUci(state)).toEqual(["e2e4", "c7c5"]);
    expect(selectCurrentFen(state)).toContain("2p5");

    // Previous/next step through exploration undo/redo before touching mainline
    state = chessGameReducer(state, { type: "GO_TO_PREVIOUS_MOVE" });
    expect(state.exploration.past).toHaveLength(0);
    expect(state.exploration.future).toHaveLength(1);
    expect(state.currentPly).toBe(1);

    state = chessGameReducer(state, { type: "REDO_EXPLORATION" });
    expect(state.exploration.past).toHaveLength(1);
    expect(selectCurrentMovesUci(state)).toEqual(["e2e4", "c7c5"]);

    // Resetting exploration or jumping to a clamped ply clears exploration history
    state = chessGameReducer(state, { type: "GO_TO_PLY", targetPly: 999 });
    expect(state.currentPly).toBe(4);
    expect(state.exploration.past).toHaveLength(0);
    expect(state.exploration.future).toHaveLength(0);
  });

  it("handles pawn promotion pending/cancel/confirm and increments boardSyncVersion on rejection", () => {
    const parsed = parseImportedChessInput('[SetUp "1"]\n[FEN "k7/4P3/8/8/8/8/8/4K3 w - - 0 1"]\n\n1. e8=Q+');
    let state = chessGameReducer(INITIAL_CHESS_GAME_STATE, { type: "LOAD_PARSED_GAME", parsed });
    const syncAfterLoad = state.boardSyncVersion;

    // Illegal move bumps boardSyncVersion so Chessground snaps the piece back
    state = chessGameReducer(state, { type: "USER_BOARD_MOVE", orig: "e1", dest: "e5" });
    expect(state.boardSyncVersion).toBe(syncAfterLoad + 1);
    expect(state.currentPly).toBe(0);

    // Moving pawn to rank 8 opens promotion dialog
    state = chessGameReducer(state, { type: "USER_BOARD_MOVE", orig: "e7", dest: "e8" });
    expect(state.pendingPromotion).toEqual({ orig: "e7", dest: "e8", color: "w" });

    // Canceling promotion clears state and forces board resync
    const syncBeforeCancel = state.boardSyncVersion;
    state = chessGameReducer(state, { type: "CANCEL_PENDING_PROMOTION" });
    expect(state.pendingPromotion).toBeNull();
    expect(state.boardSyncVersion).toBe(syncBeforeCancel + 1);

    // Confirming underpromotion branches into exploration
    state = chessGameReducer(state, { type: "USER_BOARD_MOVE", orig: "e7", dest: "e8" });
    state = chessGameReducer(state, { type: "CONFIRM_PENDING_PROMOTION", promotionPiece: "n" });
    expect(state.pendingPromotion).toBeNull();
    expect(state.currentPly).toBe(0);
    expect(selectCurrentMovesUci(state)).toEqual(["e7e8n"]);

    // Resetting and confirming the mainline queen promotion advances currentPly
    state = chessGameReducer(state, { type: "RESET_EXPLORATION" });
    state = chessGameReducer(state, { type: "USER_BOARD_MOVE", orig: "e7", dest: "e8" });
    state = chessGameReducer(state, { type: "CONFIRM_PENDING_PROMOTION", promotionPiece: "q" });
    expect(state.currentPly).toBe(1);
    expect(state.exploration.past).toHaveLength(0);
  });
});

describe("board & review snapshot synchronization guards", () => {
  it("never displays score or arrows from a stale snapshot whose FEN mismatches currentFen", () => {
    const fenA = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    const fenB = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";

    const snapshotForFenA: EngineAnalysisSnapshot = {
      fen: fenA,
      bestMoveUci: "e7e5",
      lines: [
        { multipv: 1, score: { type: "cp", value: 30 }, pvUciMoves: ["e7e5", "g1f3"] },
        { multipv: 2, score: { type: "cp", value: 45 }, pvUciMoves: ["c7c5", "g1f3"] },
      ],
    };

    expect(extractEngineArrowMoves(fenB, snapshotForFenA)).toEqual({
      primaryArrowUci: null,
      secondaryArrowUci: null,
    });
    expect(extractEngineArrowMoves(fenA, snapshotForFenA)).toEqual({
      primaryArrowUci: "e7e5",
      secondaryArrowUci: "c7c5",
    });

    const staleDisplayedScore = resolveDisplayedScore({
      currentReviewedMove: null,
      engineSnapshot: snapshotForFenA,
      currentFen: fenB,
      currentPly: 1,
      isExplorationActive: true,
      reviewReport: null,
    });
    expect(staleDisplayedScore).toBeNull();

    const matchingDisplayedScore = resolveDisplayedScore({
      currentReviewedMove: null,
      engineSnapshot: snapshotForFenA,
      currentFen: fenA,
      currentPly: 1,
      isExplorationActive: true,
      reviewReport: null,
    });
    expect(matchingDisplayedScore).toEqual({ type: "cp", value: 30 });
  });

  it("returns reviewed snapshot on mainline and drops it when exploration becomes active", () => {
    const initialSnapshot: EngineAnalysisSnapshot = {
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      bestMoveUci: "e2e4",
      lines: [{ multipv: 1, score: { type: "cp", value: 20 }, pvUciMoves: ["e2e4"] }],
    };
    const reviewedMove: ReviewedMoveAnalysis = {
      ply: 1,
      color: "w",
      playedUci: "e2e4",
      scoreAfter: { type: "cp", value: 25 },
      centipawnLoss: 0,
      accuracy: 100,
      classification: "book",
      snapshotAfter: {
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        bestMoveUci: "e7e5",
        lines: [{ multipv: 1, score: { type: "cp", value: 25 }, pvUciMoves: ["e7e5"] }],
      },
    };
    const report: GameReviewReport = {
      initialScore: { type: "cp", value: 20 },
      initialSnapshot,
      moves: [reviewedMove],
      whiteStats: { accuracy: 100, averageCentipawnLoss: 0, counts: {} as GameReviewReport["whiteStats"]["counts"] },
      blackStats: { accuracy: 100, averageCentipawnLoss: 0, counts: {} as GameReviewReport["blackStats"]["counts"] },
    };

    expect(
      resolveReviewedPositionSnapshot({
        reviewReport: report,
        currentPly: 0,
        isExplorationActive: false,
        currentReviewedMove: null,
      })
    ).toBe(initialSnapshot);

    expect(
      resolveReviewedPositionSnapshot({
        reviewReport: report,
        currentPly: 1,
        isExplorationActive: false,
        currentReviewedMove: reviewedMove,
      })
    ).toBe(reviewedMove.snapshotAfter);

    expect(
      resolveReviewedPositionSnapshot({
        reviewReport: report,
        currentPly: 1,
        isExplorationActive: true,
        currentReviewedMove: reviewedMove,
      })
    ).toBeNull();
  });
});
