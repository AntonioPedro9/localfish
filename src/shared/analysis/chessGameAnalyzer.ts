import { Chess } from "chess.js";

import {
  CPL_TO_WIN_DROP_SCALE_FACTOR,
  DECISIVE_ADVANTAGE_CPL_BYPASS_CENTIPAWNS,
  DEFAULT_REFERENCE_ELO,
  FALLBACK_LEGAL_MOVE_COUNT,
  GAME_ACCURACY_WEIGHTS,
  GAME_RATING_ESTIMATION_PARAMS,
  MAX_CPL_EQUIVALENT_WIN_DROP,
  MAX_ESTIMATED_ELO,
  MAX_MISSED_MATE_WINNING_CPL,
  MAX_REPORTED_MOVE_CPL,
  MAX_VALID_ELO,
  MIN_VALID_ELO,
  TACTICAL_RATING_IMPACT_WEIGHTS,
  WINNING_TRANSITION_FROM_MATE_DROP_MULTIPLIER,
  WINNING_TRANSITION_FROM_MATE_MIN_CP,
} from "./analysisThresholds";
import {
  calculateCentipawnLoss,
  calculateMoveAccuracy,
  calculateMoverWinPercentage,
  createEmptyClassificationCounts,
  roundToOneDecimal,
  scoreToMoverCentipawns,
} from "../utils/evaluationScoreUtils";
import { isMaterialSacrifice } from "./materialSacrificeDetector";
import { classifyMoveFromMetrics } from "./moveClassifier";
import { isBookMoveTransition } from "./openingBook";

import type { EngineScore, PlayerReviewStats, ReviewedMoveAnalysis } from "../types/analysis";
import type { MoveClassification, PlayerColor } from "../types/chess";

const ZERO_LOSS_CLASSIFICATIONS = new Set<MoveClassification>(["best", "brilliant", "great", "book"]);

interface ClassifyEvaluatedMoveParams {
  moverColor: PlayerColor;
  playedUci: string;
  bestMoveUci: string | null;
  scoreBefore: EngineScore;
  scoreAfter: EngineScore;
  secondBestScoreBefore: EngineScore | null;
  fenBefore: string;
  fenAfter: string;
  previousPlayedUci: string | null;
  previousMoveWasCapture?: boolean;
  previousMoveClassification: MoveClassification | null;
  isInBook: boolean;
  playerElo?: number;
}

export function classifyEvaluatedMove(params: ClassifyEvaluatedMoveParams): {
  centipawnLoss: number;
  accuracy: number;
  classification: MoveClassification;
} {
  const {
    moverColor,
    playedUci,
    bestMoveUci,
    scoreBefore,
    scoreAfter,
    secondBestScoreBefore,
    fenBefore,
    fenAfter,
    previousPlayedUci,
    previousMoveWasCapture,
    previousMoveClassification,
    isInBook,
    playerElo,
  } = params;

  const isExactBestMove = isMatchingUciMove(playedUci, bestMoveUci);
  const winPercentBefore = calculateMoverWinPercentage(scoreBefore, moverColor, playerElo);
  const winPercentAfter = calculateMoverWinPercentage(scoreAfter, moverColor, playerElo);
  const winPercentDrop = Math.max(0, winPercentBefore - winPercentAfter);

  const classification = classifyMoveFromMetrics({
    isExactBestMove,
    winPercentBefore,
    winPercentAfter,
    winPercentDrop,
    secondBestWinPercentGap: calculateSecondBestWinGap(winPercentBefore, secondBestScoreBefore, moverColor, playerElo),
    secondBestScoreBefore,
    isRecapture: isRecaptureMove(playedUci, previousPlayedUci, previousMoveWasCapture),
    isForcedMove: countLegalMoves(fenBefore) <= 1,
    isSacrifice: isMaterialSacrifice({ fenBefore, fenAfter, playedUci }),
    isBookCandidate: isInBook && isBookMoveTransition(fenBefore, fenAfter, playedUci),
    scoreBefore,
    scoreAfter,
    moverColor,
    playerElo,
    previousMoveClassification,
  });

  const centipawnLoss = resolveReportedCentipawnLoss({
    isExactBestMove,
    classification,
    scoreBefore,
    scoreAfter,
    moverColor,
  });

  const accuracy = resolveReportedAccuracy({
    isExactBestMove,
    classification,
    winPercentDrop,
    centipawnLoss,
    scoreAfter,
    moverColor,
  });

  return { centipawnLoss, accuracy, classification };
}

export function buildPlayerReviewStats(moves: ReviewedMoveAnalysis[], color: PlayerColor): PlayerReviewStats {
  const playerMoves = moves.filter((move) => move.color === color);
  const counts = createEmptyClassificationCounts();

  if (playerMoves.length === 0) {
    return { accuracy: 100, averageCentipawnLoss: 0, counts };
  }

  let totalCpl = 0;
  for (const move of playerMoves) {
    counts[move.classification] += 1;
    totalCpl += Math.min(move.centipawnLoss, MAX_REPORTED_MOVE_CPL);
  }

  return {
    accuracy: roundToOneDecimal(calculateCombinedGameAccuracy(playerMoves)),
    averageCentipawnLoss: Math.round(totalCpl / playerMoves.length),
    counts,
  };
}

export function estimateGamePerformanceRating(
  stats: PlayerReviewStats,
  playerElo?: string,
  opponentElo?: string
): number {
  const referenceElo = resolveEffectiveReferenceElo(playerElo, opponentElo);
  const totalMoves = Object.values(stats.counts).reduce((total, count) => total + count, 0);

  if (totalMoves <= 0) {
    return clampAndRoundRating(referenceElo);
  }

  const safeAccuracy = Number.isFinite(stats.accuracy) ? Math.max(0, Math.min(100, stats.accuracy)) : 0;
  const safeAverageCpl = Number.isFinite(stats.averageCentipawnLoss) ? Math.max(0, stats.averageCentipawnLoss) : 0;

  const expectedAccuracy = calculateExpectedAccuracyForElo(referenceElo);
  const peerAccuracyDelta = calculatePeerAccuracyEloDelta(safeAccuracy, expectedAccuracy);
  const tacticalImpact = calculateTacticalRatingImpact(stats.counts, totalMoves);
  const cplPenalty =
    Math.max(0, safeAverageCpl - GAME_RATING_ESTIMATION_PARAMS.BASELINE_ACCEPTABLE_CPL) *
    GAME_RATING_ESTIMATION_PARAMS.EXCESS_CPL_RATING_PENALTY_MULTIPLIER;
  const dampingFactor = Math.max(
    GAME_RATING_ESTIMATION_PARAMS.MIN_SAMPLE_DAMPING_FACTOR,
    Math.min(1.0, Math.sqrt(totalMoves / GAME_RATING_ESTIMATION_PARAMS.SAMPLE_SIZE_BENCHMARK_MOVES))
  );

  return clampAndRoundRating(referenceElo + (peerAccuracyDelta + tacticalImpact - cplPenalty) * dampingFactor);
}

export function parseValidElo(rawElo?: string): number | null {
  if (!rawElo) {
    return null;
  }

  const parsedElo = Number.parseInt(rawElo, 10);
  const isWithinSupportedRange = Number.isFinite(parsedElo) && parsedElo >= MIN_VALID_ELO && parsedElo <= MAX_VALID_ELO;
  return isWithinSupportedRange ? parsedElo : null;
}

function isMatchingUciMove(playedUci: string, bestMoveUci: string | null): boolean {
  return bestMoveUci !== null && playedUci.trim().toLowerCase() === bestMoveUci.trim().toLowerCase();
}

function calculateSecondBestWinGap(
  winPercentBefore: number,
  secondBestScoreBefore: EngineScore | null | undefined,
  moverColor: PlayerColor,
  playerElo?: number
): number {
  if (!secondBestScoreBefore) {
    return 0;
  }

  return Math.max(0, winPercentBefore - calculateMoverWinPercentage(secondBestScoreBefore, moverColor, playerElo));
}

function isRecaptureMove(playedUci: string, previousUci?: string | null, previousMoveWasCapture?: boolean): boolean {
  const canCompareDestinationSquares =
    previousMoveWasCapture !== false &&
    typeof previousUci === "string" &&
    playedUci.length >= 4 &&
    previousUci.length >= 4;

  if (!canCompareDestinationSquares) {
    return false;
  }

  return playedUci.slice(2, 4).toLowerCase() === previousUci.slice(2, 4).toLowerCase();
}

function countLegalMoves(fenBefore: string): number {
  try {
    return new Chess(fenBefore).moves().length;
  } catch {
    return FALLBACK_LEGAL_MOVE_COUNT;
  }
}

function resolveReportedCentipawnLoss(params: {
  isExactBestMove: boolean;
  classification: MoveClassification;
  scoreBefore: EngineScore;
  scoreAfter: EngineScore;
  moverColor: PlayerColor;
}): number {
  const { isExactBestMove, classification, scoreBefore, scoreAfter, moverColor } = params;
  if (isZeroLossMove(isExactBestMove, classification)) {
    return 0;
  }

  const rawCentipawnLoss = calculateCentipawnLoss(scoreBefore, scoreAfter, moverColor);
  const missedMateWhileWinning =
    scoreBefore.type === "mate" &&
    scoreAfter.type === "cp" &&
    scoreToMoverCentipawns(scoreBefore, moverColor) > 0 &&
    scoreToMoverCentipawns(scoreAfter, moverColor) > 0;

  return Math.min(rawCentipawnLoss, missedMateWhileWinning ? MAX_MISSED_MATE_WINNING_CPL : MAX_REPORTED_MOVE_CPL);
}

function resolveReportedAccuracy(params: {
  isExactBestMove: boolean;
  classification: MoveClassification;
  winPercentDrop: number;
  centipawnLoss: number;
  scoreAfter: EngineScore;
  moverColor: PlayerColor;
}): number {
  const { isExactBestMove, classification, winPercentDrop, centipawnLoss, scoreAfter, moverColor } = params;
  if (isZeroLossMove(isExactBestMove, classification)) {
    return 100;
  }

  const effectiveDrop = resolveEffectiveWinPercentDrop({ winPercentDrop, centipawnLoss, scoreAfter, moverColor });
  return calculateMoveAccuracy(effectiveDrop);
}

function isZeroLossMove(isExactBestMove: boolean, classification: MoveClassification): boolean {
  return isExactBestMove || ZERO_LOSS_CLASSIFICATIONS.has(classification);
}

function resolveEffectiveWinPercentDrop(params: {
  winPercentDrop: number;
  centipawnLoss: number;
  scoreAfter: EngineScore;
  moverColor: PlayerColor;
}): number {
  const { winPercentDrop, centipawnLoss, scoreAfter, moverColor } = params;
  const moverCentipawnsAfter = scoreToMoverCentipawns(scoreAfter, moverColor);

  if (moverCentipawnsAfter >= DECISIVE_ADVANTAGE_CPL_BYPASS_CENTIPAWNS) {
    return winPercentDrop;
  }

  const isWinningTransitionFromMate =
    moverCentipawnsAfter >= WINNING_TRANSITION_FROM_MATE_MIN_CP && centipawnLoss === MAX_MISSED_MATE_WINNING_CPL;
  if (isWinningTransitionFromMate) {
    return Math.max(
      winPercentDrop,
      Math.min(MAX_CPL_EQUIVALENT_WIN_DROP, winPercentDrop * WINNING_TRANSITION_FROM_MATE_DROP_MULTIPLIER)
    );
  }

  const cplEquivalentDrop = Math.min(MAX_CPL_EQUIVALENT_WIN_DROP, centipawnLoss * CPL_TO_WIN_DROP_SCALE_FACTOR);
  return Math.max(winPercentDrop, cplEquivalentDrop);
}

function calculateCombinedGameAccuracy(playerMoves: ReviewedMoveAnalysis[]): number {
  const moveCount = playerMoves.length;
  let arithmeticSum = 0;
  let inverseHarmonicSum = 0;

  for (const move of playerMoves) {
    const safeAccuracy = Number.isFinite(move.accuracy) ? Math.max(0, Math.min(100, move.accuracy)) : 0;
    arithmeticSum += safeAccuracy;
    inverseHarmonicSum += 1 / Math.max(GAME_ACCURACY_WEIGHTS.HARMONIC_FLOOR, safeAccuracy);
  }

  const arithmeticMean = arithmeticSum / moveCount;
  const harmonicMean = moveCount / inverseHarmonicSum;
  return GAME_ACCURACY_WEIGHTS.ARITHMETIC * arithmeticMean + GAME_ACCURACY_WEIGHTS.HARMONIC * harmonicMean;
}

function resolveEffectiveReferenceElo(playerElo?: string, opponentElo?: string): number {
  const validPlayerElo = parseValidElo(playerElo);
  if (validPlayerElo === null) {
    return DEFAULT_REFERENCE_ELO;
  }

  const validOpponentElo = parseValidElo(opponentElo);
  if (validOpponentElo === null) {
    return validPlayerElo;
  }

  return Math.round(
    validPlayerElo * GAME_RATING_ESTIMATION_PARAMS.PLAYER_ELO_WEIGHT_IN_ANCHOR +
      validOpponentElo * GAME_RATING_ESTIMATION_PARAMS.OPPONENT_ELO_WEIGHT_IN_ANCHOR
  );
}

function calculateExpectedAccuracyForElo(referenceElo: number): number {
  const exponent =
    -(referenceElo - GAME_RATING_ESTIMATION_PARAMS.EXPECTED_ACCURACY_MIDPOINT_ELO) /
    GAME_RATING_ESTIMATION_PARAMS.EXPECTED_ACCURACY_ELO_SCALE;
  return (
    GAME_RATING_ESTIMATION_PARAMS.EXPECTED_ACCURACY_BASE +
    GAME_RATING_ESTIMATION_PARAMS.EXPECTED_ACCURACY_RANGE / (1 + Math.exp(exponent))
  );
}

function calculatePeerAccuracyEloDelta(accuracy: number, expectedAccuracy: number): number {
  const rawDelta =
    (accuracy - expectedAccuracy) *
    (GAME_RATING_ESTIMATION_PARAMS.ELO_LOGISTIC_SCALE_FACTOR /
      GAME_RATING_ESTIMATION_PARAMS.PEER_ACCURACY_STANDARD_DEVIATION);
  const maxShift = GAME_RATING_ESTIMATION_PARAMS.MAX_SINGLE_GAME_ELO_SHIFT;
  return maxShift * Math.tanh(rawDelta / maxShift);
}

function calculateTacticalRatingImpact(counts: Record<MoveClassification, number>, totalMoves: number): number {
  const bonus =
    counts.brilliant * TACTICAL_RATING_IMPACT_WEIGHTS.BRILLIANT_BONUS +
    counts.great * TACTICAL_RATING_IMPACT_WEIGHTS.GREAT_BONUS;
  const penalty =
    counts.blunder * TACTICAL_RATING_IMPACT_WEIGHTS.BLUNDER_PENALTY +
    counts.miss * TACTICAL_RATING_IMPACT_WEIGHTS.MISS_PENALTY +
    counts.mistake * TACTICAL_RATING_IMPACT_WEIGHTS.MISTAKE_PENALTY +
    counts.inaccuracy * TACTICAL_RATING_IMPACT_WEIGHTS.INACCURACY_PENALTY;
  const moveNormalizer = Math.max(
    1,
    totalMoves / GAME_RATING_ESTIMATION_PARAMS.TACTICAL_IMPACT_MOVE_NORMALIZER_DIVISOR
  );
  return (bonus - penalty) / moveNormalizer;
}

function clampAndRoundRating(rawRating: number): number {
  const step = GAME_RATING_ESTIMATION_PARAMS.RATING_ROUNDING_STEP;
  const roundedRating = Math.round(rawRating / step) * step;
  return Math.max(MIN_VALID_ELO, Math.min(MAX_ESTIMATED_ELO, roundedRating));
}
