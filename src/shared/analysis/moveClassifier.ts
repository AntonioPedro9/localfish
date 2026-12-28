import {
  CRUSHING_ADVANTAGE_THRESHOLDS,
  DEFAULT_REFERENCE_ELO,
  EXPECTED_POINTS_DROP_THRESHOLDS,
  MATE_DEGRADATION_THRESHOLDS,
  MAX_EVAL_CENTIPAWNS,
  SATURATED_DROP_THRESHOLDS,
  SATURATED_POSITION_BEST_MOVE_TOLERANCE_CP,
  SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS,
} from "./analysisThresholds";
import { calculateMoverWinPercentage, scoreToMoverCentipawns } from "../utils/evaluationScoreUtils";

import type { EngineScore } from "../types/analysis";
import type { MoveClassification, PlayerColor } from "../types/chess";

const OPPONENT_ERROR_CLASSIFICATIONS = new Set<MoveClassification>(["blunder", "mistake", "miss", "inaccuracy"]);

interface MoveClassificationInput {
  isExactBestMove: boolean;
  winPercentBefore: number;
  winPercentAfter: number;
  winPercentDrop: number;
  secondBestWinPercentGap: number;
  secondBestScoreBefore?: EngineScore | null;
  isRecapture: boolean;
  isForcedMove: boolean;
  isSacrifice: boolean;
  isBookCandidate: boolean;
  scoreBefore: EngineScore;
  scoreAfter: EngineScore;
  moverColor: PlayerColor;
  playerElo?: number;
  previousMoveClassification?: MoveClassification | null;
}

export function classifyMoveFromMetrics(metrics: MoveClassificationInput): MoveClassification {
  if (isBlunderByCheckmate(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor)) {
    return "blunder";
  }

  if (isBrilliantMove(metrics)) {
    return "brilliant";
  }

  if (isGreatMove(metrics)) {
    return "great";
  }

  if (isSoundOpeningBookMove(metrics)) {
    return "book";
  }

  if (isOptimalBestMove(metrics)) {
    return "best";
  }

  if (didWorsenMateSequence(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor)) {
    return classifyMateDegradation(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor);
  }

  if (didDropMaterialInSaturatedPosition(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor)) {
    return classifySaturatedDrop(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor);
  }

  if (isMissedForcedMate(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor)) {
    return "miss";
  }

  if (metrics.winPercentDrop <= EXPECTED_POINTS_DROP_THRESHOLDS.EXCELLENT) {
    return "excellent";
  }

  if (metrics.winPercentDrop <= EXPECTED_POINTS_DROP_THRESHOLDS.GOOD) {
    return "good";
  }

  if (metrics.winPercentDrop <= EXPECTED_POINTS_DROP_THRESHOLDS.INACCURACY) {
    return "inaccuracy";
  }

  if (isMissedTacticalChance(metrics)) {
    return "miss";
  }

  if (metrics.winPercentDrop <= EXPECTED_POINTS_DROP_THRESHOLDS.MISTAKE) {
    return "mistake";
  }

  return "blunder";
}

function isBlunderByCheckmate(scoreBefore: EngineScore, scoreAfter: EngineScore, moverColor: PlayerColor): boolean {
  const walkedIntoAvoidableCheckmate =
    !isBeingMatedForMover(scoreBefore, moverColor) && isBeingMatedForMover(scoreAfter, moverColor);
  if (walkedIntoAvoidableCheckmate) {
    return true;
  }

  const droppedForcedMateIntoLoss =
    hasForcedMateForMover(scoreBefore, moverColor) &&
    !hasForcedMateForMover(scoreAfter, moverColor) &&
    scoreToMoverCentipawns(scoreAfter, moverColor) <
      SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MISSED_FORCED_MATE_BLUNDER_FLOOR_CP;

  return droppedForcedMateIntoLoss;
}

function isBrilliantMove(metrics: MoveClassificationInput): boolean {
  if (!metrics.isSacrifice || !isEligibleForSpecialMoveClassification(metrics)) {
    return false;
  }

  const isBestOrNearBest =
    metrics.isExactBestMove ||
    metrics.winPercentDrop <= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MAX_BRILLIANT_NEAR_BEST_WIN_DROP;
  const isSoundSacrifice =
    metrics.winPercentAfter >= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MIN_BRILLIANT_WIN_PERCENT_AFTER ||
    scoreToMoverCentipawns(metrics.scoreAfter, metrics.moverColor) >=
      SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MIN_BRILLIANT_CENTIPAWNS_AFTER;

  return isBestOrNearBest && isSoundSacrifice && !isAlreadyCrushingWithoutBestMove(metrics);
}

function isGreatMove(metrics: MoveClassificationInput): boolean {
  if (!metrics.isExactBestMove || !isEligibleForSpecialMoveClassification(metrics)) {
    return false;
  }

  if (isAlreadyCrushingWithoutBestMove(metrics)) {
    return false;
  }

  const isLowerRated =
    (metrics.playerElo ?? DEFAULT_REFERENCE_ELO) < SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.LOWER_ELO_THRESHOLD;
  const requiredGap = isLowerRated
    ? SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.LOWER_ELO_GREAT_MOVE_GAP
    : SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.STANDARD_GREAT_MOVE_GAP;

  const isOnlyGoodMove = metrics.secondBestWinPercentGap >= requiredGap;
  const isCriticalRescue =
    metrics.winPercentBefore <= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.RESCUE_LOSING_WIN_PERCENT_BEFORE &&
    metrics.winPercentAfter >= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.RESCUE_EQUAL_WIN_PERCENT_AFTER;
  const isCriticalBreakthrough =
    metrics.winPercentBefore >= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.BREAKTHROUGH_MIN_BEFORE &&
    metrics.winPercentBefore <= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.BREAKTHROUGH_MAX_BEFORE &&
    metrics.winPercentAfter >= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.BREAKTHROUGH_WIN_PERCENT_AFTER;

  return isOnlyGoodMove || isCriticalRescue || isCriticalBreakthrough;
}

function isEligibleForSpecialMoveClassification(metrics: MoveClassificationInput): boolean {
  return !metrics.isBookCandidate && !metrics.isRecapture && !metrics.isForcedMove;
}

function isSoundOpeningBookMove(metrics: MoveClassificationInput): boolean {
  return metrics.isBookCandidate && metrics.winPercentDrop <= EXPECTED_POINTS_DROP_THRESHOLDS.EXCELLENT;
}

function isOptimalBestMove(metrics: MoveClassificationInput): boolean {
  if (metrics.isExactBestMove) {
    return true;
  }

  if (metrics.winPercentDrop > 0) {
    return false;
  }

  return (
    !didWorsenMateSequence(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor) &&
    !didDropMaterialInSaturatedPosition(metrics.scoreBefore, metrics.scoreAfter, metrics.moverColor)
  );
}

function isMissedForcedMate(scoreBefore: EngineScore, scoreAfter: EngineScore, moverColor: PlayerColor): boolean {
  const hadForcedMate = hasForcedMateForMover(scoreBefore, moverColor);
  const keptForcedMate = hasForcedMateForMover(scoreAfter, moverColor);

  return (
    hadForcedMate &&
    !keptForcedMate &&
    scoreToMoverCentipawns(scoreAfter, moverColor) >=
      SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MISSED_FORCED_MATE_BLUNDER_FLOOR_CP
  );
}

function isMissedTacticalChance(metrics: MoveClassificationInput): boolean {
  const moverBefore = scoreToMoverCentipawns(metrics.scoreBefore, metrics.moverColor);
  const hadDecisiveAdvantage =
    metrics.winPercentBefore >= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MISS_MIN_WIN_PERCENT_BEFORE ||
    moverBefore >= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MISS_MIN_CENTIPAWNS_BEFORE;

  const opponentJustErred =
    metrics.previousMoveClassification != null &&
    OPPONENT_ERROR_CLASSIFICATIONS.has(metrics.previousMoveClassification);

  const positionNotCollapsed =
    metrics.winPercentAfter >= SPECIAL_MOVE_CLASSIFICATION_THRESHOLDS.MISS_MIN_WIN_PERCENT_AFTER;

  return (hadDecisiveAdvantage || opponentJustErred) && positionNotCollapsed;
}

function isAlreadyCrushingWithoutBestMove(metrics: MoveClassificationInput): boolean {
  const referenceScore = metrics.secondBestScoreBefore ?? metrics.scoreBefore;
  const referenceWinPercent = metrics.secondBestScoreBefore
    ? calculateMoverWinPercentage(metrics.secondBestScoreBefore, metrics.moverColor, metrics.playerElo)
    : metrics.winPercentBefore;

  return (
    referenceWinPercent >= CRUSHING_ADVANTAGE_THRESHOLDS.WIN_PERCENTAGE ||
    scoreToMoverCentipawns(referenceScore, metrics.moverColor) >= CRUSHING_ADVANTAGE_THRESHOLDS.CENTIPAWNS
  );
}

function didWorsenMateSequence(scoreBefore: EngineScore, scoreAfter: EngineScore, moverColor: PlayerColor): boolean {
  if (scoreBefore.type !== "mate" || scoreAfter.type !== "mate") {
    return false;
  }

  const moverBefore = scoreToMoverCentipawns(scoreBefore, moverColor);
  const moverAfter = scoreToMoverCentipawns(scoreAfter, moverColor);
  const movesBefore = Math.abs(scoreBefore.value);
  const movesAfter = Math.abs(scoreAfter.value);

  if (moverBefore > 0 && moverAfter > 0) {
    const didDelayWinningMate = !scoreAfter.isTerminalMate && (movesAfter > movesBefore || movesBefore === 1);
    return didDelayWinningMate;
  }

  if (moverBefore < 0 && moverAfter < 0) {
    return movesAfter < movesBefore;
  }

  return false;
}

function hasForcedMateForMover(score: EngineScore, moverColor: PlayerColor): boolean {
  return score.type === "mate" && scoreToMoverCentipawns(score, moverColor) > 0;
}

function isBeingMatedForMover(score: EngineScore, moverColor: PlayerColor): boolean {
  return score.type === "mate" && scoreToMoverCentipawns(score, moverColor) < 0;
}

function didDropMaterialInSaturatedPosition(
  scoreBefore: EngineScore,
  scoreAfter: EngineScore,
  moverColor: PlayerColor
): boolean {
  if (scoreBefore.type !== "cp" || scoreAfter.type !== "cp") {
    return false;
  }

  const moverBefore = scoreToMoverCentipawns(scoreBefore, moverColor);
  const moverAfter = scoreToMoverCentipawns(scoreAfter, moverColor);
  const isSaturated = Math.abs(moverBefore) >= MAX_EVAL_CENTIPAWNS || Math.abs(moverAfter) >= MAX_EVAL_CENTIPAWNS;

  return isSaturated && moverBefore - moverAfter > SATURATED_POSITION_BEST_MOVE_TOLERANCE_CP;
}

function classifyMateDegradation(
  scoreBefore: EngineScore,
  scoreAfter: EngineScore,
  moverColor: PlayerColor
): MoveClassification {
  const moverBefore = scoreToMoverCentipawns(scoreBefore, moverColor);
  const movesBefore = Math.abs(scoreBefore.value);
  const movesAfter = Math.abs(scoreAfter.value);

  if (moverBefore > 0) {
    const extraMovesRequired = movesAfter - movesBefore;
    return movesBefore === 1 || extraMovesRequired >= MATE_DEGRADATION_THRESHOLDS.WINNING_INACCURACY_EXTRA_MOVES
      ? "inaccuracy"
      : "good";
  }

  const acceleratedMateBy = movesBefore - movesAfter;
  const isSevereMateAcceleration =
    movesAfter <= MATE_DEGRADATION_THRESHOLDS.LOSING_MISTAKE_MAX_MOVES_REMAINING &&
    acceleratedMateBy >= MATE_DEGRADATION_THRESHOLDS.LOSING_MISTAKE_ACCELERATION;

  if (isSevereMateAcceleration) {
    return "mistake";
  }

  return acceleratedMateBy >= MATE_DEGRADATION_THRESHOLDS.LOSING_INACCURACY_ACCELERATION ? "inaccuracy" : "good";
}

function classifySaturatedDrop(
  scoreBefore: EngineScore,
  scoreAfter: EngineScore,
  moverColor: PlayerColor
): MoveClassification {
  const dropCp = scoreToMoverCentipawns(scoreBefore, moverColor) - scoreToMoverCentipawns(scoreAfter, moverColor);
  if (dropCp >= SATURATED_DROP_THRESHOLDS.INACCURACY_CP) {
    return "inaccuracy";
  }
  return dropCp >= SATURATED_DROP_THRESHOLDS.GOOD_CP ? "good" : "excellent";
}
