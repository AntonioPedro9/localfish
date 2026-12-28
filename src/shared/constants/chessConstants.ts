import type { ChessPieceSymbol, ChessPieceType, MoveClassification, PromotionChoicePiece } from "../types/chess";

export const PROMOTION_PIECE_CHOICES: readonly PromotionChoicePiece[] = ["q", "n", "r", "b"];

export const CHESS_PIECE_VALUES: Record<ChessPieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const CAPTURABLE_PIECE_ORDER: ChessPieceType[] = ["p", "b", "n", "r", "q"];

export const MAX_GAME_REVIEW_MOVES = 1000;
export const MIN_ACTIVE_BAR_PERCENTAGE = 4;
export const MAX_ACTIVE_BAR_PERCENTAGE = 96;

export const MOVE_CLASSIFICATION_ORDER: MoveClassification[] = [
  "brilliant",
  "great",
  "book",
  "best",
  "excellent",
  "good",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
];
