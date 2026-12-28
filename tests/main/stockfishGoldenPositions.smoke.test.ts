import { DEFAULT_POSITION } from "chess.js";
import { afterAll, describe, expect, it } from "vitest";

import { StockfishEngineService } from "@main/analysis/stockfishEngineService";
import { resolveStockfishBinary } from "@main/engine/stockfishBinaryResolver";
import { UciEngineClient } from "@main/engine/uciEngineClient";
import { isValidUciMove } from "@shared/utils/chessMoveUtils";

import { parseImportedChessInput } from "@/features/import/utils/chessNotationParser";

const WHITE_MATE_IN_ONE_FEN = "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1";
const BLACK_MATE_IN_ONE_FEN = "4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1";
const STALEMATE_FEN = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";

describe("Stockfish real binary smoke tests", () => {
  const client = new UciEngineClient();
  const engineService = new StockfishEngineService();

  afterAll(() => {
    client.dispose(true);
    engineService.dispose(true);
  });

  it("resolves the local Stockfish binary", () => {
    const resolution = resolveStockfishBinary();
    expect(resolution.isAvailable).toBe(true);
  });

  it("evaluates golden positions with correct White-perspective mate signs and MultiPV", async () => {
    const openingSnapshot = await client.executeSearch({
      fen: DEFAULT_POSITION,
      depth: 10,
      multiPv: 2,
    });
    expect(openingSnapshot.lines).toHaveLength(2);
    expect(isValidUciMove(openingSnapshot.bestMoveUci)).toBe(true);

    const whiteMate = await client.executeSearch({
      fen: WHITE_MATE_IN_ONE_FEN,
      depth: 10,
      multiPv: 2,
    });
    expect(whiteMate.bestMoveUci).toBe("e1e8");
    expect(whiteMate.lines[0]?.score).toEqual({ type: "mate", value: 1 });

    const blackMate = await client.executeSearch({
      fen: BLACK_MATE_IN_ONE_FEN,
      depth: 10,
      multiPv: 2,
    });
    expect(blackMate.bestMoveUci).toBe("e8e1");
    expect(blackMate.lines[0]?.score).toEqual({ type: "mate", value: -1 });

    const stalemate = await client.executeSearch({
      fen: STALEMATE_FEN,
      depth: 10,
      multiPv: 2,
    });
    expect(stalemate.bestMoveUci).toBeNull();
    expect(stalemate.lines[0]?.score).toEqual({ type: "cp", value: 0 });
  }, 30000);

  it("completes a full end-to-end game review through StockfishEngineService on Fool's Mate", async () => {
    const parsed = parseImportedChessInput("1. f3 e5 2. g4 Qh4#");
    const progressPercentages: number[] = [];

    const report = await engineService.reviewGame(
      {
        initialFen: parsed.initialFen,
        moves: parsed.moves,
        jobId: 1,
      },
      (progress) => progressPercentages.push(progress.percentage)
    );

    expect(report.moves).toHaveLength(4);
    expect(report.moves[2]?.classification).toBe("blunder");
    expect(report.moves[3]?.scoreAfter).toEqual({ type: "mate", value: -1, isTerminalMate: true });
    expect(progressPercentages.at(-1)).toBe(100);
  }, 30000);
});
