import { Chess, DEFAULT_POSITION } from "chess.js";
import { describe, expect, it } from "vitest";

import { PositionHistoryValidator } from "@main/engine/positionHistoryValidator";
import { parseUciBestMoveLine, parseUciInfoLine } from "@main/engine/uciOutputParser";

describe("uciOutputParser", () => {
  it("normalizes centipawn and mate scores to White perspective", () => {
    const cpLine = "info depth 18 multipv 1 score cp 145 nodes 1000 pv e2e4 e7e5 g1f3";
    const mateLine = "info depth 14 multipv 2 score mate 3 pv d1h5 g7g6 h5e5";

    expect(parseUciInfoLine(cpLine, "w")).toEqual({
      multipv: 1,
      score: { type: "cp", value: 145 },
      pvUciMoves: ["e2e4", "e7e5", "g1f3"],
    });
    expect(parseUciInfoLine(cpLine, "b")).toEqual({
      multipv: 1,
      score: { type: "cp", value: -145 },
      pvUciMoves: ["e2e4", "e7e5", "g1f3"],
    });

    expect(parseUciInfoLine(mateLine, "w")?.score).toEqual({ type: "mate", value: 3 });
    expect(parseUciInfoLine(mateLine, "b")?.score).toEqual({ type: "mate", value: -3 });
  });

  it("handles terminal mate 0 lines and filters out bounds, strings, and empty PVs", () => {
    expect(parseUciInfoLine("info depth 0 score mate 0", "w")).toEqual({
      multipv: 1,
      score: { type: "mate", value: -1, isTerminalMate: true },
      pvUciMoves: [],
    });
    expect(parseUciInfoLine("info depth 0 score mate 0", "b")).toEqual({
      multipv: 1,
      score: { type: "mate", value: 1, isTerminalMate: true },
      pvUciMoves: [],
    });

    expect(parseUciInfoLine("info depth 16 score cp 40 lowerbound pv e2e4", "w")).toBeNull();
    expect(parseUciInfoLine("info depth 16 score cp 40 upperbound pv e2e4", "w")).toBeNull();
    expect(parseUciInfoLine("info string NNUE evaluation using nn.nnue", "w")).toBeNull();
    expect(parseUciInfoLine("info depth 12 score cp 35 nodes 500", "w")).toBeNull();
  });

  it("parses valid bestmove lines and normalizes (none)/0000 to null", () => {
    expect(parseUciBestMoveLine("bestmove E7E8Q ponder g8f6")).toEqual({ bestMoveUci: "e7e8q" });
    expect(parseUciBestMoveLine("bestmove (none)")).toEqual({ bestMoveUci: null });
    expect(parseUciBestMoveLine("bestmove 0000")).toEqual({ bestMoveUci: null });
    expect(parseUciBestMoveLine("info depth 1 score cp 0 pv e2e4")).toBeNull();
  });
});

describe("PositionHistoryValidator", () => {
  it("detects checkmate, stalemate, and threefold repetition locally without invoking Stockfish", () => {
    const validator = new PositionHistoryValidator();

    // Fool's mate: White is checkmated on move 2
    const foolsMate = new Chess(DEFAULT_POSITION);
    const foolsMoves = ["f2f3", "e7e5", "g2g4", "d8h4"];
    for (const move of foolsMoves) {
      foolsMate.move({ from: move.slice(0, 2), to: move.slice(2, 4) });
    }
    const mateResult = validator.evaluate({
      fen: foolsMate.fen(),
      initialFen: DEFAULT_POSITION,
      movesUci: foolsMoves,
      turn: "w",
      jobId: 7,
    });
    expect(mateResult.hasConsistentHistory).toBe(true);
    expect(mateResult.terminalSnapshot).toEqual({
      fen: foolsMate.fen(),
      bestMoveUci: null,
      jobId: 7,
      lines: [{ multipv: 1, score: { type: "mate", value: -1, isTerminalMate: true }, pvUciMoves: [] }],
    });

    // Stalemate standalone position
    const stalemateFen = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";
    const stalemateResult = validator.evaluate({ fen: stalemateFen, turn: "b" });
    expect(stalemateResult.terminalSnapshot?.lines[0]?.score).toEqual({ type: "cp", value: 0 });

    // Threefold repetition via move history (FEN alone would NOT look terminal)
    const repetitionMoves = ["g1f3", "g8f6", "f3g1", "f6g8", "g1f3", "g8f6", "f3g1", "f6g8"];
    const repBoard = new Chess(DEFAULT_POSITION);
    for (const move of repetitionMoves) {
      repBoard.move({ from: move.slice(0, 2), to: move.slice(2, 4) });
    }
    const repetitionResult = validator.evaluate({
      fen: repBoard.fen(),
      initialFen: DEFAULT_POSITION,
      movesUci: repetitionMoves,
      turn: "w",
    });
    expect(repetitionResult.hasConsistentHistory).toBe(true);
    expect(repetitionResult.terminalSnapshot?.lines[0]?.score).toEqual({ type: "cp", value: 0 });
  });

  it("marks inconsistent history safely without failing position evaluation", () => {
    const validator = new PositionHistoryValidator();
    const afterD4 = new Chess(DEFAULT_POSITION);
    afterD4.move("d4");

    const mismatched = validator.evaluate({
      fen: afterD4.fen(),
      initialFen: DEFAULT_POSITION,
      movesUci: ["e2e4"],
      turn: "b",
    });

    expect(mismatched.hasConsistentHistory).toBe(false);
    expect(mismatched.terminalSnapshot).toBeNull();
  });
});
