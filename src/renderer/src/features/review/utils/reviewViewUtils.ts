import { normalizeFenString } from "@shared/utils/chessMoveUtils";
import { calculateWhiteWinPercentage } from "@shared/utils/evaluationScoreUtils";

import { HIGHLIGHTED_CHART_CLASSIFICATIONS } from "@/components/chess/moveClassificationMeta";

import type {
  EngineAnalysisSnapshot,
  EngineScore,
  GameReviewReport,
  ReviewedMoveAnalysis,
} from "@shared/types/analysis";
import type { GameMoveDescriptor, MoveClassification } from "@shared/types/chess";

export interface MovePairRow {
  moveNumber: number;
  white?: GameMoveDescriptor;
  black?: GameMoveDescriptor;
}

export interface EvaluationChartPoint {
  ply: number;
  whiteWinPercent: number;
  classification: MoveClassification | null;
}

export function indexReviewedMovesByPly(reviewReport: GameReviewReport | null): Map<number, ReviewedMoveAnalysis> {
  const reviewedByPly = new Map<number, ReviewedMoveAnalysis>();
  if (!reviewReport) {
    return reviewedByPly;
  }

  for (const move of reviewReport.moves) {
    reviewedByPly.set(move.ply, move);
  }

  return reviewedByPly;
}

export function groupMovesIntoPairs(moves: GameMoveDescriptor[]): MovePairRow[] {
  const pairs: MovePairRow[] = [];

  for (const move of moves) {
    if (move.color === "w") {
      pairs.push({ moveNumber: move.moveNumber, white: move });
      continue;
    }

    const lastPair = pairs[pairs.length - 1];
    const canAttachBlackToLastPair =
      lastPair !== undefined && lastPair.moveNumber === move.moveNumber && lastPair.black === undefined;

    if (canAttachBlackToLastPair) {
      lastPair.black = move;
    } else {
      pairs.push({ moveNumber: move.moveNumber, black: move });
    }
  }

  return pairs;
}

export function buildEvaluationChartPoints(
  reviewedMoves: ReviewedMoveAnalysis[],
  initialScore?: EngineScore
): EvaluationChartPoint[] {
  const initialPoint: EvaluationChartPoint = {
    ply: 0,
    whiteWinPercent: initialScore ? calculateWhiteWinPercentage(initialScore) : 50,
    classification: null,
  };

  return [
    initialPoint,
    ...reviewedMoves.map((move) => ({
      ply: move.ply,
      whiteWinPercent: calculateWhiteWinPercentage(move.scoreAfter),
      classification: move.classification,
    })),
  ];
}

export function isHighlightedMoveClassification(
  classification: MoveClassification | null
): classification is MoveClassification {
  return classification !== null && HIGHLIGHTED_CHART_CLASSIFICATIONS.has(classification);
}

export function resolveReviewedPositionSnapshot(params: {
  reviewReport: GameReviewReport | null;
  currentPly: number;
  isExplorationActive: boolean;
  currentReviewedMove: ReviewedMoveAnalysis | null;
}): EngineAnalysisSnapshot | null {
  const { reviewReport, currentPly, isExplorationActive, currentReviewedMove } = params;
  if (reviewReport === null || isExplorationActive) {
    return null;
  }

  if (currentPly === 0) {
    return reviewReport.initialSnapshot ?? null;
  }

  return currentReviewedMove?.snapshotAfter ?? null;
}

export function resolveDisplayedScore(params: {
  currentReviewedMove: ReviewedMoveAnalysis | null;
  engineSnapshot: EngineAnalysisSnapshot | null;
  currentFen: string;
  currentPly: number;
  isExplorationActive: boolean;
  reviewReport: GameReviewReport | null;
}): EngineScore | null {
  const { currentReviewedMove, engineSnapshot, currentFen, currentPly, isExplorationActive, reviewReport } = params;

  if (currentReviewedMove) {
    return currentReviewedMove.scoreAfter;
  }

  const hasCurrentEngineScore =
    engineSnapshot !== null &&
    engineSnapshot.lines.length > 0 &&
    normalizeFenString(engineSnapshot.fen) === normalizeFenString(currentFen);

  if (hasCurrentEngineScore) {
    return engineSnapshot.lines[0].score;
  }

  const isAtReviewedInitialPosition = !isExplorationActive && currentPly === 0;
  return isAtReviewedInitialPosition ? (reviewReport?.initialScore ?? null) : null;
}
