import { isValidUciMove, normalizeFenString } from "@shared/utils/chessMoveUtils";

import {
  DEFAULT_BOARD_LAST_MOVE_COLOR,
  isKnownMoveClassification,
  MOVE_CLASSIFICATION_META,
} from "@/components/chess/moveClassificationMeta";
import { getMoveClassificationSvgMarkup } from "@/components/chess/moveClassificationSvgMarkup";

import type { DrawShape } from "@lichess-org/chessground/draw";
import type * as cg from "@lichess-org/chessground/types";
import type { EngineAnalysisSnapshot, ReviewedMoveAnalysis } from "@shared/types/analysis";
import type { GameMoveDescriptor } from "@shared/types/chess";

interface EngineArrowMoves {
  primaryArrowUci: string | null;
  secondaryArrowUci: string | null;
}

interface BuildBoardAutoShapesParams {
  primaryArrowUci: string | null;
  secondaryArrowUci: string | null;
  reviewedMove: ReviewedMoveAnalysis | null;
  isExplorationActive: boolean;
}

export function extractEngineArrowMoves(currentFen: string, snapshot: EngineAnalysisSnapshot | null): EngineArrowMoves {
  const isSnapshotCurrent = snapshot !== null && normalizeFenString(snapshot.fen) === normalizeFenString(currentFen);
  if (!isSnapshotCurrent) {
    return { primaryArrowUci: null, secondaryArrowUci: null };
  }

  const rawPrimaryMove = snapshot.bestMoveUci ?? snapshot.lines[0]?.pvUciMoves[0] ?? null;
  const primaryArrowUci = isValidUciMove(rawPrimaryMove) ? rawPrimaryMove : null;

  const rawSecondaryMove = snapshot.lines[1]?.pvUciMoves[0] ?? null;
  const secondaryArrowUci =
    isValidUciMove(rawSecondaryMove) && rawSecondaryMove !== primaryArrowUci ? rawSecondaryMove : null;

  return { primaryArrowUci, secondaryArrowUci };
}

export function buildBoardAutoShapes(params: BuildBoardAutoShapesParams): DrawShape[] {
  const { primaryArrowUci, secondaryArrowUci, reviewedMove, isExplorationActive } = params;

  const shapes: DrawShape[] = [...buildEngineArrows(primaryArrowUci, secondaryArrowUci)];
  const reviewedBadge = buildReviewedMoveBadge(reviewedMove, isExplorationActive);
  if (reviewedBadge) {
    shapes.push(reviewedBadge);
  }

  return shapes;
}

export function resolveBoardLastMoveTileColor(
  reviewedMove: ReviewedMoveAnalysis | null,
  isExplorationActive: boolean
): string {
  const shouldHighlightClassification =
    reviewedMove !== null && !isExplorationActive && isKnownMoveClassification(reviewedMove.classification);

  return shouldHighlightClassification
    ? MOVE_CLASSIFICATION_META[reviewedMove.classification].boardHighlightColor
    : DEFAULT_BOARD_LAST_MOVE_COLOR;
}

export function resolveLastMoveSquares(
  explorationLastMove: [string, string] | null,
  lastMove: GameMoveDescriptor | null
): cg.Key[] | undefined {
  if (explorationLastMove) {
    return [explorationLastMove[0] as cg.Key, explorationLastMove[1] as cg.Key];
  }
  if (lastMove) {
    return [lastMove.from as cg.Key, lastMove.to as cg.Key];
  }
  return undefined;
}

function buildEngineArrows(primaryArrowUci: string | null, secondaryArrowUci: string | null): DrawShape[] {
  const arrows: DrawShape[] = [];

  if (primaryArrowUci) {
    arrows.push({
      orig: primaryArrowUci.slice(0, 2) as cg.Key,
      dest: primaryArrowUci.slice(2, 4) as cg.Key,
      brush: "green",
    });
  }

  if (secondaryArrowUci) {
    arrows.push({
      orig: secondaryArrowUci.slice(0, 2) as cg.Key,
      dest: secondaryArrowUci.slice(2, 4) as cg.Key,
      brush: "blue",
      modifiers: { lineWidth: 7 },
    });
  }

  return arrows;
}

function buildReviewedMoveBadge(
  reviewedMove: ReviewedMoveAnalysis | null,
  isExplorationActive: boolean
): DrawShape | null {
  const shouldRenderBadge =
    reviewedMove !== null &&
    !isExplorationActive &&
    isValidUciMove(reviewedMove.playedUci) &&
    isKnownMoveClassification(reviewedMove.classification);

  if (!shouldRenderBadge) {
    return null;
  }

  return {
    orig: reviewedMove.playedUci.slice(2, 4) as cg.Key,
    customSvg: {
      html: `<g transform="translate(64, -7) scale(2)">${getMoveClassificationSvgMarkup(reviewedMove.classification)}</g>`,
      center: "orig",
    },
  };
}
