import { CAPTURABLE_PIECE_ORDER, CHESS_PIECE_VALUES } from "@shared/constants/chessConstants";

import type { ChessPieceType } from "@shared/types/chess";

interface PlayerMaterialStatus {
  captured: ChessPieceType[];
  advantage: number;
}

interface MaterialStatus {
  white: PlayerMaterialStatus;
  black: PlayerMaterialStatus;
}

interface BoardPieceCounts {
  white: Record<ChessPieceType, number>;
  black: Record<ChessPieceType, number>;
}

const PROMOTABLE_PIECE_TYPES: readonly ChessPieceType[] = ["q", "r", "b", "n"];

export function calculateMaterialStatus(fen: string, initialFen: string): MaterialStatus {
  const [piecePlacement] = fen.trim().split(/\s+/);
  if (!piecePlacement) {
    return { white: { captured: [], advantage: 0 }, black: { captured: [], advantage: 0 } };
  }

  const [initialPlacement = ""] = initialFen.trim().split(/\s+/);
  const currentCounts = countPiecesOnBoard(piecePlacement);
  const baselineCounts = countPiecesOnBoard(initialPlacement);
  const pointDifference = sumMaterialPoints(currentCounts.white) - sumMaterialPoints(currentCounts.black);

  return {
    white: {
      captured: findCapturedPieces(currentCounts.black, baselineCounts.black),
      advantage: Math.max(0, pointDifference),
    },
    black: {
      captured: findCapturedPieces(currentCounts.white, baselineCounts.white),
      advantage: Math.max(0, -pointDifference),
    },
  };
}

function countPiecesOnBoard(placement: string): BoardPieceCounts {
  const counts: BoardPieceCounts = {
    white: { p: 0, b: 0, n: 0, r: 0, q: 0 },
    black: { p: 0, b: 0, n: 0, r: 0, q: 0 },
  };

  for (const char of placement) {
    const pieceType = char.toLowerCase() as ChessPieceType;
    if (pieceType in counts.white) {
      const colorKey = char === char.toUpperCase() ? "white" : "black";
      counts[colorKey][pieceType] += 1;
    }
  }

  return counts;
}

function findCapturedPieces(
  remainingPieces: Record<ChessPieceType, number>,
  baselinePieces: Record<ChessPieceType, number>
): ChessPieceType[] {
  const captured: ChessPieceType[] = [];
  const promotedSurplus = PROMOTABLE_PIECE_TYPES.reduce(
    (extra, type) => extra + Math.max(0, remainingPieces[type] - baselinePieces[type]),
    0
  );

  for (const piece of CAPTURABLE_PIECE_ORDER) {
    const initialCount = baselinePieces[piece];
    const adjustedInitialCount = piece === "p" ? Math.max(0, initialCount - promotedSurplus) : initialCount;
    const capturedCount = Math.max(0, adjustedInitialCount - remainingPieces[piece]);

    for (let index = 0; index < capturedCount; index += 1) {
      captured.push(piece);
    }
  }

  return captured;
}

function sumMaterialPoints(pieceCounts: Record<ChessPieceType, number>): number {
  return CAPTURABLE_PIECE_ORDER.reduce((total, piece) => total + pieceCounts[piece] * CHESS_PIECE_VALUES[piece], 0);
}
