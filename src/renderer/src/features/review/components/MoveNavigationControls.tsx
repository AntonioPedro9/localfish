import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";

import type { ExplorationControls, MoveNavigationActions } from "@/types/sessionControls";

interface MoveNavigationControlsProps {
  currentPly: number;
  totalMoves: number;
  exploration: ExplorationControls;
  navigation: MoveNavigationActions;
}

export function MoveNavigationControls({
  currentPly,
  totalMoves,
  exploration,
  navigation,
}: MoveNavigationControlsProps) {
  const { t } = useI18n();
  const isAtFirst = currentPly === 0 && !exploration.isActive;
  const isAtPrevious = currentPly === 0 && !exploration.canUndo;
  const shouldNavigateWithinExploration = exploration.isActive || totalMoves === 0;
  const isAtNext = shouldNavigateWithinExploration ? !exploration.canRedo : currentPly >= totalMoves;
  const isAtLast = currentPly >= totalMoves && !exploration.isActive;

  return (
    <div className="grid grid-cols-4 gap-2">
      <Tooltip content={t.navigation.firstMoveTooltip}>
        <Button
          variant="secondary"
          size="icon"
          className="w-full"
          disabled={isAtFirst}
          onClick={navigation.goToFirstMove}
          aria-label={t.navigation.firstMoveAriaLabel}
        >
          <ChevronFirst />
        </Button>
      </Tooltip>

      <Tooltip content={t.navigation.previousMoveTooltip}>
        <Button
          variant="secondary"
          size="icon"
          className="w-full"
          disabled={isAtPrevious}
          onClick={navigation.goToPreviousMove}
          aria-label={t.navigation.previousMoveAriaLabel}
        >
          <ChevronLeft />
        </Button>
      </Tooltip>

      <Tooltip content={t.navigation.nextMoveTooltip}>
        <Button
          variant="secondary"
          size="icon"
          className="w-full"
          disabled={isAtNext}
          onClick={navigation.goToNextMove}
          aria-label={t.navigation.nextMoveAriaLabel}
        >
          <ChevronRight />
        </Button>
      </Tooltip>

      <Tooltip content={t.navigation.lastMoveTooltip}>
        <Button
          variant="secondary"
          size="icon"
          className="w-full"
          disabled={isAtLast}
          onClick={navigation.goToLastMove}
          aria-label={t.navigation.lastMoveAriaLabel}
        >
          <ChevronLast />
        </Button>
      </Tooltip>
    </div>
  );
}
