import { Redo2, Undo2 } from "lucide-react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";

import type { ExplorationControls } from "@/types/sessionControls";

interface ExplorationBannerProps {
  exploration: ExplorationControls;
}

export function ExplorationBanner({ exploration }: ExplorationBannerProps) {
  const { t } = useI18n();

  return (
    <Alert variant="neutral" layout="banner" className="justify-between px-4 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="size-1.5 shrink-0 rounded-full bg-warning" aria-hidden="true" />
        <span className="truncate font-medium">{t.exploration.label(exploration.stepsCount)}</span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Tooltip content={t.exploration.undoTooltip}>
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={!exploration.canUndo}
            onClick={exploration.undo}
            aria-label={t.exploration.undoAriaLabel}
          >
            <Undo2 />
          </Button>
        </Tooltip>

        <Tooltip content={t.exploration.redoTooltip}>
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={!exploration.canRedo}
            onClick={exploration.redo}
            aria-label={t.exploration.redoAriaLabel}
          >
            <Redo2 />
          </Button>
        </Tooltip>

        <Tooltip content={t.exploration.resetTooltip}>
          <Button variant="outline" size="xs" onClick={exploration.reset}>
            {t.exploration.resetButton}
          </Button>
        </Tooltip>
      </div>
    </Alert>
  );
}
