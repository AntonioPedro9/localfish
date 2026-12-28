import { Chess, DEFAULT_POSITION, validateFen } from "chess.js";

import { MAX_GAME_REVIEW_MOVES } from "@shared/constants/chessConstants";
import { createAppError } from "@shared/errors";
import {
  extractFullMoveNumberFromFen,
  extractTurnFromFen,
  isLikelyFenString,
  normalizeFenString,
} from "@shared/utils/chessMoveUtils";

import { buildClockMapFromComments, parseTimeControlInitialClock } from "./pgnClockParser";
import { hasValidPgnTagValue, prepareSinglePgnGame } from "./pgnSanitizer";

import type { Move } from "chess.js";
import type { GameMetadata, GameMoveDescriptor, ParsedChessGame } from "@shared/types/chess";

export function parseImportedChessInput(rawInput: string): ParsedChessGame {
  const cleanedInput = normalizeImportedRawText(rawInput);
  if (!cleanedInput) {
    throw createAppError("CHESS_EMPTY_INPUT");
  }

  return isLikelyFenString(cleanedInput) ? parseFenPosition(cleanedInput) : parsePgnGame(cleanedInput);
}

function normalizeImportedRawText(rawInput: string): string {
  return rawInput
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

function parseFenPosition(fenInput: string): ParsedChessGame {
  const normalizedFen = normalizeFenString(fenInput);
  const validation = validateFen(normalizedFen);
  if (!validation.ok) {
    throw createAppError("CHESS_FEN_VALIDATION_FAILED", { detail: validation.error });
  }

  return {
    format: "fen",
    initialFen: new Chess(normalizedFen).fen(),
    moves: [],
    metadata: {},
  };
}

function parsePgnGame(pgnInput: string): ParsedChessGame {
  const { normalizedPgn, hasExplicitHeaders } = prepareSinglePgnGame(pgnInput);
  if (!normalizedPgn) {
    throw createAppError("CHESS_PGN_EMPTY");
  }

  const chess = loadChessInstanceFromPgn(normalizedPgn);
  const headers = chess.getHeaders();
  const verboseHistory = chess.history({ verbose: true });

  validateParsedPgnMoveCount(verboseHistory.length, hasExplicitHeaders);

  const initialFen = resolveValidatedInitialFen(verboseHistory[0]?.before, headers.FEN);
  const clockByAfterFen = buildClockMapFromComments(chess);
  const moves = mapVerboseHistoryToMoveDescriptors(verboseHistory, initialFen, clockByAfterFen);

  return {
    format: "pgn",
    initialFen,
    moves,
    metadata: extractGameMetadataFromHeaders(headers),
  };
}

function loadChessInstanceFromPgn(normalizedPgn: string): Chess {
  const chess = new Chess();
  try {
    chess.loadPgn(normalizedPgn, { strict: false });
    return chess;
  } catch (error) {
    throw createAppError("CHESS_PGN_PARSE_FAILED", { cause: error });
  }
}

function validateParsedPgnMoveCount(moveCount: number, hasExplicitHeaders: boolean): void {
  if (moveCount === 0 && !hasExplicitHeaders) {
    throw createAppError("CHESS_PGN_EMPTY");
  }

  if (moveCount > MAX_GAME_REVIEW_MOVES) {
    throw createAppError("CHESS_PGN_TOO_MANY_MOVES", { maxMoves: MAX_GAME_REVIEW_MOVES });
  }
}

function mapVerboseHistoryToMoveDescriptors(
  verboseHistory: readonly Move[],
  initialFen: string,
  clockByAfterFen: ReadonlyMap<string, string>
): GameMoveDescriptor[] {
  const startingFullMove = extractFullMoveNumberFromFen(initialFen);
  const startingTurnOffset = extractTurnFromFen(initialFen) === "b" ? 1 : 0;

  return verboseHistory.map((move, index) => ({
    ply: index + 1,
    moveNumber: startingFullMove + Math.floor((index + startingTurnOffset) / 2),
    color: move.color,
    san: move.san,
    uci: move.lan,
    from: move.from,
    to: move.to,
    promotion: move.promotion,
    wasCapture: Boolean(move.captured),
    clockAfter: clockByAfterFen.get(move.after),
    fenBefore: move.before,
    fenAfter: move.after,
  }));
}

function extractGameMetadataFromHeaders(headers: Record<string, string | null | undefined>): GameMetadata {
  return {
    white: resolveOptionalPlayerNameHeader(headers.White),
    black: resolveOptionalPlayerNameHeader(headers.Black),
    whiteElo: resolveOptionalEloHeader(headers.WhiteElo),
    blackElo: resolveOptionalEloHeader(headers.BlackElo),
    initialClock: parseTimeControlInitialClock(headers.TimeControl ?? undefined),
  };
}

function resolveValidatedInitialFen(firstMoveBefore?: string, headerFen?: string): string {
  const normalized = normalizeFenString(firstMoveBefore || headerFen || DEFAULT_POSITION);
  const validation = validateFen(normalized);
  if (!validation.ok) {
    throw createAppError("CHESS_PGN_INVALID_FEN_HEADER", { detail: validation.error });
  }
  return normalized;
}

function resolveOptionalPlayerNameHeader(rawName: string | null | undefined): string | undefined {
  return hasValidPgnTagValue(rawName) ? rawName.trim() : undefined;
}

function resolveOptionalEloHeader(rawElo?: string | null): string | undefined {
  if (!hasValidPgnTagValue(rawElo)) {
    return undefined;
  }

  const numericElo = Number.parseInt(rawElo.trim(), 10);
  return Number.isFinite(numericElo) && numericElo > 0 ? String(numericElo) : undefined;
}
