import { memo, useMemo } from "react";

import { extractTurnOrientationFromFen } from "@shared/utils/chessMoveUtils";

import { useChessground } from "../hooks/useChessground";
import { computeBoardPositionDetails } from "../utils/boardPositionResolver";
import { buildBoardAutoShapes, resolveBoardLastMoveTileColor, resolveLastMoveSquares } from "../utils/boardShapes";

import type { CSSProperties } from "react";
import type { DrawShape } from "@lichess-org/chessground/draw";
import type * as cg from "@lichess-org/chessground/types";
import type { ReviewedMoveAnalysis } from "@shared/types/analysis";
import type { BoardOrientation, GameMoveDescriptor } from "@shared/types/chess";

interface ChessgroundBoardProps {
  fen: string;
  orientation: BoardOrientation;
  lastMove: GameMoveDescriptor | null;
  explorationLastMove: [string, string] | null;
  reviewedMove: ReviewedMoveAnalysis | null;
  primaryArrowUci: string | null;
  secondaryArrowUci: string | null;
  isInteractionLocked: boolean;
  syncVersion: number;
  onUserMove: (orig: string, dest: string) => void;
}

export const ChessgroundBoard = memo(function ChessgroundBoard({
  fen,
  orientation,
  lastMove,
  explorationLastMove,
  reviewedMove,
  primaryArrowUci,
  secondaryArrowUci,
  isInteractionLocked,
  syncVersion,
  onUserMove,
}: ChessgroundBoardProps) {
  const turnColor: cg.Color = useMemo(() => extractTurnOrientationFromFen(fen), [fen]);
  const { legalDests, isInCheck } = useMemo(() => computeBoardPositionDetails(fen), [fen]);

  const resolvedLastMove = useMemo<cg.Key[] | undefined>(
    () => resolveLastMoveSquares(explorationLastMove, lastMove),
    [explorationLastMove, lastMove]
  );

  const isExplorationActive = explorationLastMove !== null;

  const autoShapes = useMemo<DrawShape[]>(
    () =>
      buildBoardAutoShapes({
        primaryArrowUci,
        secondaryArrowUci,
        reviewedMove,
        isExplorationActive,
      }),
    [isExplorationActive, primaryArrowUci, reviewedMove, secondaryArrowUci]
  );

  const lastMoveTileColor = useMemo(
    () => resolveBoardLastMoveTileColor(reviewedMove, isExplorationActive),
    [reviewedMove, isExplorationActive]
  );

  const { boardContainerRef } = useChessground({
    fen,
    orientation,
    turnColor,
    isInCheck,
    legalDests,
    resolvedLastMove,
    autoShapes,
    isInteractionLocked,
    syncVersion,
    onUserMove,
  });

  return (
    <div className="relative flex aspect-square w-full select-none items-center justify-center overflow-hidden rounded-md shadow-md ring-1 ring-border-subtle">
      <div
        ref={boardContainerRef}
        className="cg-wrap h-full w-full"
        style={
          {
            "--cg-last-move-bg": lastMoveTileColor,
          } as CSSProperties
        }
      />
    </div>
  );
});
