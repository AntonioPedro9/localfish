import {
  ACCURACY_CURVE_MULTIPLIER,
  ACCURACY_CURVE_OFFSET,
  DEFAULT_REFERENCE_ELO,
  ELO_ADJUSTMENT_RATIO_SCALE,
  MATE_CENTIPAWN_EQUIVALENT,
  MAX_ESTIMATED_ELO,
  MAX_EVAL_CENTIPAWNS,
  MIN_VALID_ELO,
  MOVE_ACCURACY_DECAY_RATE,
  WIN_PROBABILITY_COEFFICIENT,
} from "../analysis/analysisThresholds";
import { MAX_ACTIVE_BAR_PERCENTAGE, MIN_ACTIVE_BAR_PERCENTAGE } from "../constants/chessConstants";

import type { EngineScore } from "../types/analysis";
import type { MoveClassification, PlayerColor } from "../types/chess";

export function calculateWhiteWinPercentage(score: EngineScore, playerElo?: number): number {
  if (score.type === "mate") {
    return resolveMateWhiteWinPercentage(score.value);
  }

  const safeValue = Number.isFinite(score.value) ? score.value : 0;
  const clampedCentipawns = Math.max(-MAX_EVAL_CENTIPAWNS, Math.min(MAX_EVAL_CENTIPAWNS, safeValue));
  const coefficient = resolveWinProbabilityCoefficient(playerElo);
  return 50 + 50 * (2 / (1 + Math.exp(coefficient * clampedCentipawns)) - 1);
}

export function calculateMoverWinPercentage(score: EngineScore, moverColor: PlayerColor, playerElo?: number): number {
  const whiteWinPercentage = calculateWhiteWinPercentage(score, playerElo);
  return moverColor === "w" ? whiteWinPercentage : 100 - whiteWinPercentage;
}

export function resolveBarFillPercentage(score: EngineScore | null): number {
  if (!score) {
    return 50;
  }

  if (score.type === "mate") {
    const matePercent = resolveMateWhiteWinPercentage(score.value);
    if (isTerminalMateScore(score)) {
      return matePercent;
    }
    return matePercent === 100 ? MAX_ACTIVE_BAR_PERCENTAGE : MIN_ACTIVE_BAR_PERCENTAGE;
  }

  const whiteWinPercentage = calculateWhiteWinPercentage(score);
  return Math.max(MIN_ACTIVE_BAR_PERCENTAGE, Math.min(MAX_ACTIVE_BAR_PERCENTAGE, whiteWinPercentage));
}

export function formatEngineScoreLabel(score: EngineScore | null): string {
  if (!score) {
    return "0.0";
  }

  if (score.type === "mate") {
    if (isTerminalMateScore(score)) {
      return "#";
    }
    return score.value > 0 ? `+M${score.value}` : `-M${Math.abs(score.value)}`;
  }

  const safeValue = Number.isFinite(score.value) ? score.value : 0;
  const roundedTenths = Math.round(Math.abs(safeValue) / 10);
  if (roundedTenths === 0) {
    return "0.0";
  }

  const formatted = (roundedTenths / 10).toFixed(1);
  return safeValue > 0 ? `+${formatted}` : `-${formatted}`;
}

export function formatEvaluationBarScoreLabel(score: EngineScore | null): string {
  if (!score) {
    return "0.0";
  }

  if (score.type === "mate") {
    if (isTerminalMateScore(score)) {
      return "#";
    }
    const mateDistance = Number.isFinite(score.value) ? Math.abs(Math.trunc(score.value)) : 1;
    return `M${mateDistance}`;
  }

  const safeValue = Number.isFinite(score.value) ? score.value : 0;
  const roundedTenths = Math.round(Math.abs(safeValue) / 10);
  if (roundedTenths === 0) {
    return "0.0";
  }

  return roundedTenths >= 100 ? Math.round(roundedTenths / 10).toString() : (roundedTenths / 10).toFixed(1);
}

export function scoreToMoverCentipawns(score: EngineScore, moverColor: PlayerColor): number {
  const perspectiveSign = moverColor === "w" ? 1 : -1;
  return scoreToWhiteCentipawns(score) * perspectiveSign;
}

export function calculateCentipawnLoss(
  scoreBefore: EngineScore,
  scoreAfter: EngineScore,
  moverColor: PlayerColor
): number {
  const rawLoss = scoreToMoverCentipawns(scoreBefore, moverColor) - scoreToMoverCentipawns(scoreAfter, moverColor);
  return Math.max(0, Math.round(rawLoss));
}

export function calculateMoveAccuracy(effectiveWinPercentDrop: number): number {
  const safeDrop = Number.isFinite(effectiveWinPercentDrop) ? Math.max(0, effectiveWinPercentDrop) : 0;
  const rawAccuracy =
    ACCURACY_CURVE_MULTIPLIER * Math.exp(-MOVE_ACCURACY_DECAY_RATE * safeDrop) - ACCURACY_CURVE_OFFSET;
  return roundToOneDecimal(Math.max(0, Math.min(100, rawAccuracy)));
}

export function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function createEmptyClassificationCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    book: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function isTerminalMateScore(score: EngineScore): boolean {
  return Boolean(score.isTerminalMate) || score.value === 0;
}

function resolveMateWhiteWinPercentage(mateValue: number): number {
  if (mateValue > 0) {
    return 100;
  }
  if (mateValue < 0) {
    return 0;
  }
  return Object.is(mateValue, -0) ? 0 : 100;
}

function scoreToWhiteCentipawns(score: EngineScore): number {
  if (score.type === "cp") {
    return Number.isFinite(score.value) ? score.value : 0;
  }

  const safeMateValue = Number.isFinite(score.value) ? score.value : 0;
  const mateDirection = resolveMateWhiteWinPercentage(safeMateValue) === 100 ? 1 : -1;
  const mateDistancePenalty = Math.min(Math.abs(safeMateValue), 50) * 50;
  return mateDirection * (MATE_CENTIPAWN_EQUIVALENT - mateDistancePenalty);
}

function resolveWinProbabilityCoefficient(playerElo?: number): number {
  const hasValidPlayerElo = typeof playerElo === "number" && Number.isFinite(playerElo) && playerElo > 0;
  if (!hasValidPlayerElo) {
    return WIN_PROBABILITY_COEFFICIENT;
  }

  const clampedElo = Math.max(MIN_VALID_ELO, Math.min(MAX_ESTIMATED_ELO, playerElo));
  const eloAdjustmentRatio = (clampedElo - DEFAULT_REFERENCE_ELO) / DEFAULT_REFERENCE_ELO;
  return WIN_PROBABILITY_COEFFICIENT * (1 + ELO_ADJUSTMENT_RATIO_SCALE * eloAdjustmentRatio);
}
