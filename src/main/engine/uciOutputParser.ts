import { isValidUciMove } from "@shared/utils/chessMoveUtils";

import type { EnginePrincipalVariation, EngineScore } from "@shared/types/analysis";
import type { PlayerColor } from "@shared/types/chess";

interface ParsedBestMoveLine {
  bestMoveUci: string | null;
}

const DEPTH_PATTERN = /\bdepth\s+(-?\d+)/;
const MULTIPV_PATTERN = /\bmultipv\s+(\d+)/;
const SCORE_PATTERN = /\bscore\s+(cp|mate)\s+([+-]?\d+)/;
const BOUND_SCORE_PATTERN = /\b(lowerbound|upperbound)\b/;
const PV_PATTERN = /\bpv\s+(.+)$/;

export function parseUciInfoLine(rawLine: string, sideToMove: PlayerColor): EnginePrincipalVariation | null {
  const line = rawLine.trim();
  if (!isCandidateEvaluationInfoLine(line)) {
    return null;
  }

  const score = extractNormalizedScore(line, sideToMove);
  if (!score) {
    return null;
  }

  const rawDepth = extractSignedInteger(line, DEPTH_PATTERN);
  if (rawDepth === null || rawDepth < 0) {
    return null;
  }

  const multipv = extractPositiveInteger(line, MULTIPV_PATTERN) ?? 1;
  const pvUciMoves = extractPrincipalVariationMoves(line);

  const isTerminalMateLine = Boolean(score.isTerminalMate) && rawDepth === 0;
  const isValidSearchLine = rawDepth > 0 && pvUciMoves.length > 0;
  if (!isTerminalMateLine && !isValidSearchLine) {
    return null;
  }

  return {
    multipv,
    score,
    pvUciMoves,
  };
}

export function parseUciBestMoveLine(rawLine: string): ParsedBestMoveLine | null {
  const line = rawLine.trim();
  if (!line.startsWith("bestmove ")) {
    return null;
  }

  const tokens = line.split(/\s+/);
  const rawBestMove = tokens[1];
  const hasValidBestMove =
    Boolean(rawBestMove) && rawBestMove !== "(none)" && rawBestMove !== "0000" && isValidUciMove(rawBestMove);

  return {
    bestMoveUci: hasValidBestMove ? rawBestMove.toLowerCase() : null,
  };
}

function isCandidateEvaluationInfoLine(line: string): boolean {
  if (!line.startsWith("info ") || line.startsWith("info string ")) {
    return false;
  }

  if (BOUND_SCORE_PATTERN.test(line)) {
    return false;
  }

  return line.includes(" score ");
}

function extractSignedInteger(line: string, pattern: RegExp): number | null {
  const match = line.match(pattern);
  if (!match) {
    return null;
  }

  const parsedValue = Number.parseInt(match[1], 10);
  return Number.isInteger(parsedValue) ? parsedValue : null;
}

function extractPositiveInteger(line: string, pattern: RegExp): number | null {
  const parsedValue = extractSignedInteger(line, pattern);
  const isValidPositiveInt = parsedValue !== null && parsedValue > 0;
  return isValidPositiveInt ? parsedValue : null;
}

function extractNormalizedScore(line: string, sideToMove: PlayerColor): EngineScore | null {
  const scoreMatch = line.match(SCORE_PATTERN);
  if (!scoreMatch) {
    return null;
  }

  const rawType = scoreMatch[1] as "cp" | "mate";
  const rawValue = Number.parseInt(scoreMatch[2], 10);
  if (Number.isNaN(rawValue)) {
    return null;
  }

  if (rawType === "mate" && rawValue === 0) {
    return {
      type: "mate",
      value: sideToMove === "w" ? -1 : 1,
      isTerminalMate: true,
    };
  }

  const whitePerspectiveMultiplier = sideToMove === "w" ? 1 : -1;
  const normalizedValue = rawValue * whitePerspectiveMultiplier;

  return {
    type: rawType,
    value: normalizedValue === 0 ? 0 : normalizedValue,
  };
}

function extractPrincipalVariationMoves(line: string): string[] {
  const pvMatch = line.match(PV_PATTERN);
  if (!pvMatch) {
    return [];
  }

  const tokens = pvMatch[1].trim().split(/\s+/);
  const contiguousMoves: string[] = [];

  for (const token of tokens) {
    if (!isValidUciMove(token)) {
      break;
    }
    contiguousMoves.push(token.toLowerCase());
  }

  return contiguousMoves;
}
