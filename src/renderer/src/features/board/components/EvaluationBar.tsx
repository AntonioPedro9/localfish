import { memo } from "react";

import {
  formatEngineScoreLabel,
  formatEvaluationBarScoreLabel,
  resolveBarFillPercentage,
} from "@shared/utils/evaluationScoreUtils";

import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

import type { EngineScore } from "@shared/types/analysis";
import type { BoardOrientation } from "@shared/types/chess";

interface EvaluationBarProps {
  score: EngineScore | null;
  orientation: BoardOrientation;
}

export const EvaluationBar = memo(function EvaluationBar({ score, orientation }: EvaluationBarProps) {
  const { t } = useI18n();
  const whiteFillPercent = resolveBarFillPercentage(score);
  const fullSignedLabel = formatEngineScoreLabel(score);
  const compactBarLabel = formatEvaluationBarScoreLabel(score);
  const evaluationTooltip = t.board.evaluationTooltip(
    resolveEvaluationTooltip(fullSignedLabel, t.board.checkmateLabel)
  );

  const isWhiteAdvantage = whiteFillPercent >= 50 || fullSignedLabel === "0.0";
  const isFlippedForBlack = orientation === "black";

  return (
    <Tooltip content={evaluationTooltip} side="right">
      <div
        className={cn(
          "relative flex h-full w-8 shrink-0 select-none overflow-hidden rounded-md bg-secondary shadow-sm ring-1 ring-border-subtle",
          isFlippedForBlack ? "flex-col" : "flex-col-reverse"
        )}
        aria-label={evaluationTooltip}
      >
        <div
          className="w-full bg-primary transition-[height] duration-300 ease-out"
          style={{ height: `${whiteFillPercent}%` }}
        />

        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />

        <span
          className={cn(
            "pointer-events-none absolute inset-x-0 px-0.5 text-center font-mono text-2xs font-bold leading-none tracking-tight tabular-nums",
            resolveScoreLabelPositionClassName(isWhiteAdvantage, isFlippedForBlack)
          )}
        >
          {compactBarLabel}
        </span>
      </div>
    </Tooltip>
  );
}, areEvaluationBarPropsEqual);

function areEvaluationBarPropsEqual(previous: EvaluationBarProps, next: EvaluationBarProps): boolean {
  if (previous.orientation !== next.orientation) {
    return false;
  }

  if (previous.score === next.score) {
    return true;
  }

  if (!previous.score || !next.score) {
    return false;
  }

  return (
    previous.score.type === next.score.type &&
    previous.score.value === next.score.value &&
    previous.score.isTerminalMate === next.score.isTerminalMate
  );
}

function resolveEvaluationTooltip(formattedLabel: string, checkmateLabel: string): string {
  if (formattedLabel === "#") {
    return checkmateLabel;
  }
  return formattedLabel;
}

function resolveScoreLabelPositionClassName(isWhiteAdvantage: boolean, isFlippedForBlack: boolean): string {
  if (isWhiteAdvantage) {
    return isFlippedForBlack ? "top-2 text-primary-foreground" : "bottom-2 text-primary-foreground";
  }

  return isFlippedForBlack ? "bottom-2 text-secondary-foreground" : "top-2 text-secondary-foreground";
}
