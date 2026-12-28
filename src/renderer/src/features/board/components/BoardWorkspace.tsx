import { memo, useMemo } from "react";
import { FlipVertical2 } from "lucide-react";

import { extractTurnOrientationFromFen } from "@shared/utils/chessMoveUtils";

import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";
import { extractEngineArrowMoves } from "../utils/boardShapes";
import { calculateMaterialStatus } from "../utils/materialCalculator";
import { calculatePlayerClocks } from "../utils/playerClockCalculator";
import { ChessgroundBoard } from "./ChessgroundBoard";
import { EvaluationBar } from "./EvaluationBar";
import { PlayerRow } from "./PlayerRow";

import type { EngineAnalysisSnapshot, EngineScore, ReviewedMoveAnalysis } from "@shared/types/analysis";
import type { BoardOrientation, ChessPieceType, GameMetadata, GameMoveDescriptor } from "@shared/types/chess";
import type { PlayerClocks } from "../utils/playerClockCalculator";

interface BoardWorkspaceProps {
  metadata: GameMetadata;
  initialFen: string;
  moves: GameMoveDescriptor[];
  currentPly: number;
  lastMove: GameMoveDescriptor | null;
  displayedFen: string;
  orientation: BoardOrientation;
  explorationLastMove: [string, string] | null;
  reviewedMove: ReviewedMoveAnalysis | null;
  displayedScore: EngineScore | null;
  engineSnapshot: EngineAnalysisSnapshot | null;
  isInteractionLocked: boolean;
  syncVersion: number;
  onFlipBoard: () => void;
  onUserMove: (orig: string, dest: string) => void;
}

interface PlayerRowModel {
  name: string;
  elo?: string;
  capturedPieces: ChessPieceType[];
  advantage: number;
  clockTime?: string;
  isActiveTurn: boolean;
}

const BOARD_COLUMN_STYLE = {
  maxWidth: "min(calc(100cqh - 124px), calc(100cqw - 96px), 700px)",
} as const;

export const BoardWorkspace = memo(function BoardWorkspace({
  metadata,
  initialFen,
  moves,
  currentPly,
  lastMove,
  displayedFen,
  orientation,
  explorationLastMove,
  reviewedMove,
  displayedScore,
  engineSnapshot,
  isInteractionLocked,
  syncVersion,
  onFlipBoard,
  onUserMove,
}: BoardWorkspaceProps) {
  const { t } = useI18n();
  const materialStatus = useMemo(() => calculateMaterialStatus(displayedFen, initialFen), [displayedFen, initialFen]);

  const playerClocks = useMemo(
    () => calculatePlayerClocks({ moves, currentPly, initialClock: metadata.initialClock }),
    [currentPly, metadata.initialClock, moves]
  );

  const turnColor = useMemo(() => extractTurnOrientationFromFen(displayedFen), [displayedFen]);
  const engineArrowMoves = useMemo(
    () => extractEngineArrowMoves(displayedFen, engineSnapshot),
    [displayedFen, engineSnapshot]
  );

  const { topPlayer, bottomPlayer } = resolveOrderedPlayerRows({
    orientation,
    metadata,
    materialStatus,
    playerClocks,
    turnColor,
    defaultWhiteName: t.players.white,
    defaultBlackName: t.players.black,
  });

  return (
    <section
      aria-label={t.board.workspaceAriaLabel}
      className="relative flex min-h-96 min-w-0 flex-col items-center justify-center p-2 [container-type:size]"
    >
      <div className="relative flex w-full flex-col gap-2.5" style={BOARD_COLUMN_STYLE}>
        <PlayerRow {...topPlayer} />

        <div className="relative flex w-full items-stretch gap-2.5">
          <EvaluationBar score={displayedScore} orientation={orientation} />
          <div className="min-w-0 flex-1">
            <ChessgroundBoard
              fen={displayedFen}
              orientation={orientation}
              lastMove={lastMove}
              explorationLastMove={explorationLastMove}
              reviewedMove={reviewedMove}
              primaryArrowUci={engineArrowMoves.primaryArrowUci}
              secondaryArrowUci={engineArrowMoves.secondaryArrowUci}
              isInteractionLocked={isInteractionLocked}
              syncVersion={syncVersion}
              onUserMove={onUserMove}
            />
          </div>

          <div className="absolute left-full top-1/2 z-10 ml-2.5 -translate-y-1/2">
            <FlipBoardButton onFlip={onFlipBoard} />
          </div>
        </div>

        <PlayerRow {...bottomPlayer} />
      </div>
    </section>
  );
});

const FlipBoardButton = memo(function FlipBoardButton({ onFlip }: { onFlip: () => void }) {
  const { t } = useI18n();

  return (
    <Tooltip content={t.board.flipBoardTooltip} side="right">
      <Button
        variant="outline"
        size="icon-sm"
        onClick={onFlip}
        aria-label={t.board.flipBoardAriaLabel}
        className="border-border-subtle bg-card text-muted-foreground shadow-sm hover:text-foreground"
      >
        <FlipVertical2 />
      </Button>
    </Tooltip>
  );
});

function resolveOrderedPlayerRows(params: {
  orientation: BoardOrientation;
  metadata: GameMetadata;
  materialStatus: ReturnType<typeof calculateMaterialStatus>;
  playerClocks: PlayerClocks;
  turnColor: BoardOrientation;
  defaultWhiteName: string;
  defaultBlackName: string;
}): { topPlayer: PlayerRowModel; bottomPlayer: PlayerRowModel } {
  const { orientation, metadata, materialStatus, playerClocks, turnColor, defaultWhiteName, defaultBlackName } = params;

  const whitePlayer: PlayerRowModel = {
    name: metadata.white ?? defaultWhiteName,
    elo: metadata.whiteElo,
    capturedPieces: materialStatus.white.captured,
    advantage: materialStatus.white.advantage,
    clockTime: playerClocks.whiteClock,
    isActiveTurn: turnColor === "white",
  };

  const blackPlayer: PlayerRowModel = {
    name: metadata.black ?? defaultBlackName,
    elo: metadata.blackElo,
    capturedPieces: materialStatus.black.captured,
    advantage: materialStatus.black.advantage,
    clockTime: playerClocks.blackClock,
    isActiveTurn: turnColor === "black",
  };

  return orientation === "white"
    ? { topPlayer: blackPlayer, bottomPlayer: whitePlayer }
    : { topPlayer: whitePlayer, bottomPlayer: blackPlayer };
}
