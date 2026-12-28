import { Chess } from "chess.js";

import { CHESS_PIECE_VALUES } from "../constants/chessConstants";
import { parseUciMove } from "../utils/chessMoveUtils";

import type { Move, PieceSymbol, Square } from "chess.js";
import type { PlayerColor } from "../types/chess";

interface SacrificeDetectionParams {
  fenBefore: string;
  fenAfter: string;
  playedUci: string;
}

interface BoardPieceEntry {
  square: Square;
  type: PieceSymbol;
  color: PlayerColor;
}

const MIN_HANGING_SACRIFICE_PIECE_VALUE = 3;
const MIN_EXCHANGE_SACRIFICE_LOSS = 1;
const MIN_UNPROTECTED_SACRIFICE_LOSS = 2;

export function isMaterialSacrifice({ fenBefore, fenAfter, playedUci }: SacrificeDetectionParams): boolean {
  const parsedMove = parseUciMove(playedUci);
  if (!parsedMove) {
    return false;
  }

  try {
    const boardBefore = new Chess(fenBefore);
    const boardAfter = new Chess(fenAfter);
    const originSquare = parsedMove.from as Square;
    const destinationSquare = parsedMove.to as Square;

    const movedPiece = boardBefore.get(originSquare);
    if (!movedPiece) {
      return false;
    }

    const effectivePieceType: PieceSymbol = parsedMove.promotion ?? movedPiece.type;
    const movedPieceValue = CHESS_PIECE_VALUES[effectivePieceType];
    const capturedValueOnMove = resolveCapturedValue(boardBefore, originSquare, destinationSquare, movedPiece.type);
    const opponentReplies = boardAfter.moves({ verbose: true });

    const capturesOnDestination = opponentReplies.filter((reply) => reply.to === destinationSquare);
    const isDirectDestinationSacrifice = hasSacrificeCaptureOnSquare(
      boardAfter,
      destinationSquare,
      movedPieceValue,
      capturedValueOnMove,
      capturesOnDestination
    );
    if (isDirectDestinationSacrifice) {
      return true;
    }

    return hasHangingFriendlyPieceSacrifice(
      boardAfter,
      destinationSquare,
      capturedValueOnMove,
      movedPiece.color,
      opponentReplies
    );
  } catch {
    return false;
  }
}

function resolveCapturedValue(
  boardBefore: Chess,
  origin: Square,
  destination: Square,
  movedPieceType: PieceSymbol
): number {
  const pieceOnDestination = boardBefore.get(destination);
  if (pieceOnDestination) {
    return CHESS_PIECE_VALUES[pieceOnDestination.type];
  }

  const isEnPassantCapture = movedPieceType === "p" && origin[0] !== destination[0];
  return isEnPassantCapture ? CHESS_PIECE_VALUES.p : 0;
}

function hasHangingFriendlyPieceSacrifice(
  boardAfter: Chess,
  excludedSquare: Square,
  capturedValueOnMove: number,
  moverColor: PlayerColor,
  opponentReplies: Move[]
): boolean {
  for (const row of boardAfter.board()) {
    for (const piece of row) {
      if (!isEligibleHangingFriendlyPiece(piece, moverColor, excludedSquare)) {
        continue;
      }

      const pieceValue = CHESS_PIECE_VALUES[piece.type];
      const capturesOnPiece = opponentReplies.filter((reply) => reply.to === piece.square && Boolean(reply.captured));
      if (hasSacrificeCaptureOnSquare(boardAfter, piece.square, pieceValue, capturedValueOnMove, capturesOnPiece)) {
        return true;
      }
    }
  }

  return false;
}

function isEligibleHangingFriendlyPiece(
  piece: BoardPieceEntry | null,
  moverColor: PlayerColor,
  excludedSquare: Square
): piece is BoardPieceEntry {
  return (
    piece !== null &&
    piece.color === moverColor &&
    piece.square !== excludedSquare &&
    CHESS_PIECE_VALUES[piece.type] >= MIN_HANGING_SACRIFICE_PIECE_VALUE
  );
}

function hasSacrificeCaptureOnSquare(
  boardAfter: Chess,
  targetSquare: Square,
  targetPieceValue: number,
  capturedValueOnMove: number,
  opponentCaptures: Move[]
): boolean {
  for (const opponentCapture of opponentCaptures) {
    const attackerValue = CHESS_PIECE_VALUES[opponentCapture.piece];
    const losesMaterialInExchange =
      opponentCapture.piece !== "k" &&
      attackerValue < targetPieceValue &&
      targetPieceValue - (capturedValueOnMove + attackerValue) >= MIN_EXCHANGE_SACRIFICE_LOSS;

    if (losesMaterialInExchange) {
      return true;
    }

    const isUnprotectedValuablePiece =
      targetPieceValue - capturedValueOnMove >= MIN_UNPROTECTED_SACRIFICE_LOSS &&
      !canMoverRecaptureOnSquare(boardAfter, opponentCapture, targetSquare);
    if (isUnprotectedValuablePiece) {
      return true;
    }
  }

  return false;
}

function canMoverRecaptureOnSquare(boardAfter: Chess, opponentCapture: Move, targetSquare: Square): boolean {
  let didApplyMove = false;
  try {
    if (!boardAfter.move(opponentCapture)) {
      return false;
    }
    didApplyMove = true;
    return boardAfter.moves({ verbose: true }).some((reply) => reply.to === targetSquare);
  } catch {
    return false;
  } finally {
    if (didApplyMove) {
      boardAfter.undo();
    }
  }
}
