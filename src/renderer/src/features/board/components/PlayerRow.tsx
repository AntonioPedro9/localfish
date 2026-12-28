import { memo } from "react";
import { Clock } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { ChessPieceIcon } from "./ChessPieceIcon";

import type { ChessPieceType } from "@shared/types/chess";

interface PlayerRowProps {
  name: string;
  elo?: string;
  capturedPieces: ChessPieceType[];
  advantage: number;
  clockTime?: string;
  isActiveTurn: boolean;
}

export const PlayerRow = memo(function PlayerRow({
  name,
  elo,
  capturedPieces,
  advantage,
  clockTime,
  isActiveTurn,
}: PlayerRowProps) {
  const hasMaterialAdvantage = advantage > 0;
  const hasClockTime = typeof clockTime === "string" && clockTime.length > 0;

  return (
    <div className="flex w-full select-none items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span className="min-w-0 truncate text-sm font-semibold leading-tight tracking-tight text-foreground">
            {name}
          </span>

          {elo && (
            <span className="shrink-0 font-mono text-xs font-normal leading-none tabular-nums text-muted-foreground">
              ({elo})
            </span>
          )}
        </div>

        <div className="flex min-h-5 min-w-0 items-center gap-1.5 overflow-hidden">
          {capturedPieces.length > 0 && (
            <div className="flex min-w-0 items-center -space-x-1 overflow-hidden">
              {capturedPieces.map((piece, index) => (
                <ChessPieceIcon
                  key={`${piece}-${index}`}
                  piece={piece}
                  variant="silhouette"
                  decorative={false}
                  className="size-4 text-foreground/80"
                />
              ))}
            </div>
          )}

          {hasMaterialAdvantage && (
            <span className="shrink-0 select-none font-mono text-xs font-semibold leading-none tabular-nums text-muted-foreground">
              +{advantage}
            </span>
          )}
        </div>
      </div>

      {hasClockTime && (
        <div className="flex shrink-0 items-center gap-1.5">
          <ClockBadge clockTime={clockTime} isActiveTurn={isActiveTurn} />
        </div>
      )}
    </div>
  );
});

interface ClockBadgeProps {
  clockTime: string;
  isActiveTurn: boolean;
}

function ClockBadge({ clockTime, isActiveTurn }: ClockBadgeProps) {
  const { t } = useI18n();
  const tooltipLabel = isActiveTurn ? t.board.clockActiveTooltip : t.board.clockWaitingTooltip;

  return (
    <Tooltip content={tooltipLabel}>
      <Badge
        variant={isActiveTurn ? "default" : "muted"}
        className={cn("h-8 min-w-24 shrink-0 px-2.5 font-mono text-sm font-semibold tabular-nums", isActiveTurn && "shadow-md")}
        aria-label={`${tooltipLabel}: ${clockTime}`}
      >
        {isActiveTurn && (
          <Clock className="size-3.5 shrink-0 stroke-[2.5] text-primary-foreground" aria-hidden="true" />
        )}
        <span className="leading-none">{clockTime}</span>
      </Badge>
    </Tooltip>
  );
}
