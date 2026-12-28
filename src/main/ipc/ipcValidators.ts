import { isAnalysisDepthPreset } from "@shared/constants/analysisPresets";
import { MAX_GAME_REVIEW_MOVES } from "@shared/constants/chessConstants";
import { createAppError } from "@shared/errors";
import { isValidUciMove, sanitizeAndValidateFen } from "@shared/utils/chessMoveUtils";

import type { NoParamAppErrorCode } from "@shared/errors";
import type { AnalysisDepthPreset } from "@shared/types/analysis";
import type { GameMoveDescriptor, PlayerColor } from "@shared/types/chess";
import type { GameReviewRequest, LiveAnalysisRequest } from "@shared/types/ipc";

const ALGEBRAIC_SQUARE_PATTERN = /^[a-h][1-8]$/;

export function assertValidLiveAnalysisRequest(request: unknown): LiveAnalysisRequest {
  if (!isPlainObject(request)) {
    throw createAppError("IPC_INVALID_LIVE_ANALYSIS_PARAMS");
  }

  const fen = trySanitizeFen(request.fen);
  if (fen === null) {
    throw createAppError("IPC_INVALID_LIVE_ANALYSIS_FEN");
  }

  const initialFen = parseOptionalSanitizedFen(request.initialFen, "IPC_INVALID_LIVE_ANALYSIS_INITIAL_FEN");
  const movesUci = assertValidOptionalUciHistory(request.movesUci);
  const depthPreset = assertValidOptionalDepthPreset(request.depthPreset);

  if (!isOptionalFiniteNumber(request.jobId)) {
    throw createAppError("IPC_INVALID_LIVE_ANALYSIS_NUMBERS");
  }

  const sanitizedRequest: LiveAnalysisRequest = { fen };
  if (initialFen !== undefined) {
    sanitizedRequest.initialFen = initialFen;
  }
  if (movesUci !== undefined) {
    sanitizedRequest.movesUci = movesUci;
  }
  if (depthPreset !== undefined) {
    sanitizedRequest.depthPreset = depthPreset;
  }
  if (request.jobId !== undefined) {
    sanitizedRequest.jobId = request.jobId;
  }

  return sanitizedRequest;
}

export function assertValidGameReviewRequest(request: unknown): GameReviewRequest {
  if (!isPlainObject(request)) {
    throw createAppError("IPC_INVALID_REVIEW_PARAMS");
  }

  const initialFen = trySanitizeFen(request.initialFen);
  if (initialFen === null) {
    throw createAppError("IPC_INVALID_REVIEW_INITIAL_FEN");
  }

  if (!Array.isArray(request.moves)) {
    throw createAppError("IPC_INVALID_REVIEW_MOVES");
  }

  if (request.moves.length > MAX_GAME_REVIEW_MOVES) {
    throw createAppError("IPC_REVIEW_TOO_MANY_MOVES", { maxMoves: MAX_GAME_REVIEW_MOVES });
  }

  const sanitizedMoves = sanitizeValidatedMoveList(request.moves);
  if (sanitizedMoves === null) {
    throw createAppError("IPC_INVALID_REVIEW_MOVE_METADATA");
  }

  const depthPreset = assertValidOptionalDepthPreset(request.depthPreset);

  if (
    !isOptionalFiniteNumber(request.jobId) ||
    !isOptionalString(request.whiteElo) ||
    !isOptionalString(request.blackElo)
  ) {
    throw createAppError("IPC_INVALID_REVIEW_OPTIONAL_PARAMS");
  }

  const sanitizedRequest: GameReviewRequest = { initialFen, moves: sanitizedMoves };
  if (request.whiteElo !== undefined) {
    sanitizedRequest.whiteElo = request.whiteElo;
  }
  if (request.blackElo !== undefined) {
    sanitizedRequest.blackElo = request.blackElo;
  }
  if (depthPreset !== undefined) {
    sanitizedRequest.depthPreset = depthPreset;
  }
  if (request.jobId !== undefined) {
    sanitizedRequest.jobId = request.jobId;
  }

  return sanitizedRequest;
}

function assertValidOptionalDepthPreset(rawPreset: unknown): AnalysisDepthPreset | undefined {
  if (rawPreset === undefined) {
    return undefined;
  }

  if (!isAnalysisDepthPreset(rawPreset)) {
    throw createAppError("IPC_INVALID_ANALYSIS_DEPTH_PRESET");
  }

  return rawPreset;
}

function assertValidOptionalUciHistory(movesUci: unknown): string[] | undefined {
  if (movesUci === undefined) {
    return undefined;
  }

  if (!Array.isArray(movesUci)) {
    throw createAppError("IPC_INVALID_UCI_HISTORY");
  }

  if (movesUci.length > MAX_GAME_REVIEW_MOVES) {
    throw createAppError("IPC_UCI_HISTORY_TOO_LONG", { maxMoves: MAX_GAME_REVIEW_MOVES });
  }

  if (!movesUci.every(isValidUciMoveValue)) {
    throw createAppError("IPC_INVALID_UCI_MOVE");
  }

  return movesUci.map((move) => move.trim().toLowerCase());
}

function sanitizeValidatedMoveList(rawMoves: readonly unknown[]): GameMoveDescriptor[] | null {
  const sanitizedMoves: GameMoveDescriptor[] = [];

  for (const rawMove of rawMoves) {
    const sanitizedMove = parseValidMoveDescriptor(rawMove);
    if (sanitizedMove === null) {
      return null;
    }
    sanitizedMoves.push(sanitizedMove);
  }

  return sanitizedMoves;
}

function parseValidMoveDescriptor(move: unknown): GameMoveDescriptor | null {
  if (!isPlainObject(move)) {
    return null;
  }

  const fenBefore = trySanitizeFen(move.fenBefore);
  const fenAfter = trySanitizeFen(move.fenAfter);
  if (fenBefore === null || fenAfter === null) {
    return null;
  }

  if (
    !isPositiveInteger(move.ply) ||
    !isPositiveInteger(move.moveNumber) ||
    !isPlayerColor(move.color) ||
    !isNonEmptyString(move.san) ||
    !isValidUciMoveValue(move.uci) ||
    !isAlgebraicSquare(move.from) ||
    !isAlgebraicSquare(move.to)
  ) {
    return null;
  }

  if (!isOptionalBoolean(move.wasCapture) || !isOptionalString(move.promotion) || !isOptionalString(move.clockAfter)) {
    return null;
  }

  const descriptor: GameMoveDescriptor = {
    ply: move.ply,
    moveNumber: move.moveNumber,
    color: move.color,
    san: move.san,
    uci: move.uci.trim().toLowerCase(),
    from: move.from,
    to: move.to,
    fenBefore,
    fenAfter,
  };

  if (move.promotion !== undefined) {
    descriptor.promotion = move.promotion;
  }
  if (move.wasCapture !== undefined) {
    descriptor.wasCapture = move.wasCapture;
  }
  if (move.clockAfter !== undefined) {
    descriptor.clockAfter = move.clockAfter;
  }

  return descriptor;
}

function parseOptionalSanitizedFen(rawValue: unknown, errorCode: NoParamAppErrorCode): string | undefined {
  if (rawValue === undefined) {
    return undefined;
  }

  const sanitizedFen = trySanitizeFen(rawValue);
  if (sanitizedFen === null) {
    throw createAppError(errorCode);
  }

  return sanitizedFen;
}

function trySanitizeFen(value: unknown): string | null {
  if (!isNonEmptyString(value)) {
    return null;
  }

  try {
    return sanitizeAndValidateFen(value);
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isPlayerColor(value: unknown): value is PlayerColor {
  return value === "w" || value === "b";
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidUciMoveValue(value: unknown): value is string {
  return typeof value === "string" && isValidUciMove(value);
}

function isAlgebraicSquare(value: unknown): value is string {
  return typeof value === "string" && ALGEBRAIC_SQUARE_PATTERN.test(value);
}

function isOptionalFiniteNumber(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === "number" && Number.isFinite(value));
}

function isOptionalBoolean(value: unknown): value is boolean | undefined {
  return value === undefined || typeof value === "boolean";
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}
