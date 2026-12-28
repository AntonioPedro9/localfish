import { describe, expect, it } from "vitest";

import { MAX_GAME_REVIEW_MOVES } from "@shared/constants/chessConstants";
import { isAppError } from "@shared/errors";

import { parseImportedChessInput } from "@/features/import/utils/chessNotationParser";

function expectAppErrorCode(action: () => unknown, expectedCode: string): void {
  try {
    action();
    expect.unreachable(`Expected AppError with code ${expectedCode}`);
  } catch (error) {
    expect(isAppError(error)).toBe(true);
    if (isAppError(error)) {
      expect(error.code).toBe(expectedCode);
    }
  }
}

describe("parseImportedChessInput", () => {
  it("parses real-world PGN with BOM, clocks, comments, nested variations, escaped quotes, and extra games", () => {
    const rawPgn = [
      "\uFEFF; Leading semicolon comment",
      '[Event "Club \\"Rapid\\" Open"]',
      '[White "Alice"]',
      '[Black "Bob"]',
      '[WhiteElo "1850"]',
      '[BlackElo "?"]',
      '[TimeControl "600+5"]',
      "",
      "1. e4 {[%clk 0:09:58.9]} e5 {Solid reply} {[%clk 0:09:55.1]} (1... c5 (1... e6) 2. Nf3)",
      "2. Nf3 Nc6 ; trailing line comment",
      "3. Bb5 a6 4. Bxc6 dxc6 1-0",
      "",
      '[Event "Second Game Should Be Ignored"]',
      '[White "Other"]',
      '[Black "Player"]',
      "",
      "1. d4 d5 1/2-1/2",
    ].join("\r\n");

    const parsed = parseImportedChessInput(rawPgn);

    expect(parsed.format).toBe("pgn");
    expect(parsed.metadata).toEqual({
      white: "Alice",
      black: "Bob",
      whiteElo: "1850",
      blackElo: undefined,
      initialClock: "10:00",
    });
    expect(parsed.moves).toHaveLength(8);
    expect(parsed.moves[0]).toMatchObject({
      ply: 1,
      moveNumber: 1,
      color: "w",
      san: "e4",
      uci: "e2e4",
      clockAfter: "9:58",
      wasCapture: false,
    });
    expect(parsed.moves[1]).toMatchObject({
      ply: 2,
      moveNumber: 1,
      color: "b",
      san: "e5",
      uci: "e7e5",
      clockAfter: "9:55",
    });
    expect(parsed.moves[6]).toMatchObject({
      ply: 7,
      moveNumber: 4,
      color: "w",
      san: "Bxc6",
      uci: "b5c6",
      wasCapture: true,
    });
  });

  it("parses PGN with custom FEN starting on Black move and handles pawn promotion", () => {
    const blackToMovePgn = [
      '[SetUp "1"]',
      '[FEN "4k3/4P3/8/8/8/8/8/4K3 b - - 0 40"]',
      "",
      "40... Kf7 41. e8=Q+ Kxe8",
    ].join("\n");

    const parsed = parseImportedChessInput(blackToMovePgn);

    expect(parsed.format).toBe("pgn");
    expect(parsed.initialFen).toBe("4k3/4P3/8/8/8/8/8/4K3 b - - 0 40");
    expect(parsed.moves.map((move) => ({ ply: move.ply, moveNumber: move.moveNumber, color: move.color }))).toEqual([
      { ply: 1, moveNumber: 40, color: "b" },
      { ply: 2, moveNumber: 41, color: "w" },
      { ply: 3, moveNumber: 41, color: "b" },
    ]);
    expect(parsed.moves[1]).toMatchObject({
      san: "e8=Q+",
      uci: "e7e8q",
      promotion: "q",
    });
  });

  it("extracts multi-stage TimeControl and ignores correspondence controls", () => {
    const classical = parseImportedChessInput('[TimeControl "40/7200:20/3600"]\n\n1. e4 e5');
    const correspondence = parseImportedChessInput('[TimeControl "1/86400"]\n\n1. e4 e5');

    expect(classical.metadata.initialClock).toBe("2:00:00");
    expect(correspondence.metadata.initialClock).toBeUndefined();
  });

  it("parses and normalizes a standalone 4-field FEN into a 6-field position", () => {
    const parsed = parseImportedChessInput("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -");

    expect(parsed.format).toBe("fen");
    expect(parsed.initialFen).toBe("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
    expect(parsed.moves).toEqual([]);
  });

  it("throws typed AppError codes for invalid inputs and move-count limits", () => {
    expectAppErrorCode(() => parseImportedChessInput("   \n  "), "CHESS_EMPTY_INPUT");
    expectAppErrorCode(() => parseImportedChessInput("8/8/8/8/8/8/8/8 w - - 0 1"), "CHESS_FEN_VALIDATION_FAILED");
    expectAppErrorCode(() => parseImportedChessInput("{only comment}"), "CHESS_PGN_EMPTY");
    expectAppErrorCode(() => parseImportedChessInput("1. InvalidMove99"), "CHESS_PGN_PARSE_FAILED");
    expectAppErrorCode(
      () => parseImportedChessInput('[SetUp "1"]\n[FEN "invalid/fen/string w - - 0 1"]\n\n1. e4'),
      "CHESS_PGN_PARSE_FAILED"
    );

    const cycle = ["Nf3", "Nf6", "Ng1", "Ng8"];
    const excessivePliesCount = MAX_GAME_REVIEW_MOVES + 1;
    const movesTokens: string[] = [];
    for (let ply = 0; ply < excessivePliesCount; ply += 1) {
      if (ply % 2 === 0) {
        movesTokens.push(`${Math.floor(ply / 2) + 1}.`);
      }
      movesTokens.push(cycle[ply % cycle.length]);
    }

    expectAppErrorCode(() => parseImportedChessInput(movesTokens.join(" ")), "CHESS_PGN_TOO_MANY_MOVES");
  });
});
