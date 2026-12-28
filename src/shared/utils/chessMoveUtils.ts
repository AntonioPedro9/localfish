import { DEFAULT_POSITION, validateFen } from "chess.js";

import { createAppError } from "../errors";

import type { BoardOrientation, PlayerColor, PromotionChoicePiece } from "../types/chess";

interface ParsedUciMove {
  from: string;
  to: string;
  promotion?: PromotionChoicePiece;
}

const UCI_COORDINATE_MOVE_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/i;
const FORBIDDEN_FEN_CONTROL_CHARS = /[\u2028\u2029\p{Cc}]/u;
const STRICT_CANONICAL_FEN_PATTERN = /^[1-8pnbrqkPNBRQK/]+ [wb] (?:-|[KQkq]{1,4}) (?:-|[a-h][36]) \d{1,4} \d{1,4}$/;

export function extractTurnFromFen(fen: string): PlayerColor {
  const parts = fen.trim().split(/\s+/);
  const turnToken = parts[1];
  return turnToken === "b" ? "b" : "w";
}

export function extractTurnOrientationFromFen(fen: string): BoardOrientation {
  return extractTurnFromFen(fen) === "b" ? "black" : "white";
}

export function extractFullMoveNumberFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const parsed = Number.parseInt(parts[5] ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function isValidUciMove(uciMove: string | null | undefined): uciMove is string {
  return typeof uciMove === "string" && UCI_COORDINATE_MOVE_PATTERN.test(uciMove.trim());
}

export function parseUciMove(uciMove: string | null | undefined): ParsedUciMove | null {
  if (!isValidUciMove(uciMove)) {
    return null;
  }

  const normalized = uciMove.trim().toLowerCase();
  const from = normalized.slice(0, 2);
  const to = normalized.slice(2, 4);
  const promotion = normalized.length === 5 ? (normalized[4] as PromotionChoicePiece) : undefined;

  return promotion ? { from, to, promotion } : { from, to };
}

export function isLikelyFenString(input: string): boolean {
  const hasMultipleLines = /[\r\n]/.test(input);
  if (hasMultipleLines) {
    return false;
  }

  const tokens = input.trim().split(/\s+/);
  const rankSegments = tokens[0]?.split("/") ?? [];
  const hasEightRanks = rankSegments.length === 8;
  const hasValidTokenCount = tokens.length >= 2 && tokens.length <= 6;

  return hasEightRanks && hasValidTokenCount;
}

export function sanitizeAndValidateFen(rawFen: string): string {
  if (typeof rawFen !== "string") {
    throw createAppError("CHESS_FEN_NOT_STRING");
  }

  const hasForbiddenChars = FORBIDDEN_FEN_CONTROL_CHARS.test(rawFen);
  if (hasForbiddenChars) {
    throw createAppError("CHESS_FEN_FORBIDDEN_CHARS");
  }

  const normalizedFen = normalizeFenString(rawFen);
  const matchesCanonicalPattern = STRICT_CANONICAL_FEN_PATTERN.test(normalizedFen);
  const validation = matchesCanonicalPattern ? validateFen(normalizedFen) : { ok: false };

  if (!validation.ok) {
    throw createAppError("CHESS_FEN_INVALID");
  }

  return normalizedFen;
}

export function isStandardStartingFen(fen: string): boolean {
  return normalizeFenPositionKey(fen) === normalizeFenPositionKey(DEFAULT_POSITION);
}

export function normalizeFenPositionKey(fen: string): string {
  const tokens = normalizeFenString(fen).split(/\s+/);
  return tokens.slice(0, 4).join(" ");
}

export function normalizeFenString(rawFen: string): string {
  const tokens = rawFen.trim().split(/\s+/);
  if (tokens.length === 6) {
    return tokens.join(" ");
  }

  const board = tokens[0] ?? "";
  const turn = tokens[1] ?? "w";
  const castling = tokens[2] ?? "-";
  const enPassant = tokens[3] ?? "-";
  const halfMove = tokens[4] ?? "0";
  const fullMove = tokens[5] ?? "1";

  return `${board} ${turn} ${castling} ${enPassant} ${halfMove} ${fullMove}`;
}
