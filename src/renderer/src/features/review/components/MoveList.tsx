import { memo, useEffect, useMemo, useRef } from "react";

import { MoveClassificationBadge } from "@/components/chess/MoveClassificationBadge";
import { hexToRgba, MOVE_CLASSIFICATION_META } from "@/components/chess/moveClassificationMeta";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { groupMovesIntoPairs } from "../utils/reviewViewUtils";

import type { CSSProperties, Ref, RefObject } from "react";
import type { ReviewedMoveAnalysis } from "@shared/types/analysis";
import type { GameMoveDescriptor } from "@shared/types/chess";
import type { MovePairRow } from "../utils/reviewViewUtils";

interface MoveListProps {
  moves: GameMoveDescriptor[];
  currentPly: number;
  reviewedMovesByPly: ReadonlyMap<number, ReviewedMoveAnalysis>;
  isExplorationActive: boolean;
  onSelectPly: (ply: number) => void;
}

interface MovePairListRowProps {
  pair: MovePairRow;
  currentPly: number;
  isExplorationActive: boolean;
  reviewedMovesByPly: ReadonlyMap<number, ReviewedMoveAnalysis>;
  activeMoveRef: RefObject<HTMLButtonElement | null>;
  onSelectPly: (ply: number) => void;
}

interface MoveItemButtonProps {
  ref?: Ref<HTMLButtonElement>;
  move: GameMoveDescriptor;
  reviewed?: ReviewedMoveAnalysis;
  isSelected: boolean;
  onSelectPly: (ply: number) => void;
}

const RAPID_NAVIGATION_SCROLL_THRESHOLD_MS = 220;

export const MoveList = memo(function MoveList({
  moves,
  currentPly,
  reviewedMovesByPly,
  isExplorationActive,
  onSelectPly,
}: MoveListProps) {
  const { t } = useI18n();
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const moveListContainerRef = useRef<HTMLDivElement | null>(null);
  const movePairs = useMemo<MovePairRow[]>(() => groupMovesIntoPairs(moves), [moves]);

  useAutoScrollActiveMove(moveListContainerRef, activeMoveRef, currentPly);

  return (
    <div ref={moveListContainerRef} className="min-h-0 flex-1 overflow-y-auto">
      {movePairs.length === 0 ? (
        <div className="flex h-40 items-center justify-center px-6 text-center text-sm leading-relaxed text-muted-foreground">
          {t.review.emptyMoveList}
        </div>
      ) : (
        <div className="flex flex-col">
          {movePairs.map((pair) => (
            <MovePairListRow
              key={`${pair.moveNumber}-${pair.white?.ply ?? "x"}-${pair.black?.ply ?? "x"}`}
              pair={pair}
              currentPly={currentPly}
              isExplorationActive={isExplorationActive}
              reviewedMovesByPly={reviewedMovesByPly}
              activeMoveRef={activeMoveRef}
              onSelectPly={onSelectPly}
            />
          ))}
        </div>
      )}
    </div>
  );
});

function MovePairListRow({
  pair,
  currentPly,
  isExplorationActive,
  reviewedMovesByPly,
  activeMoveRef,
  onSelectPly,
}: MovePairListRowProps) {
  const whiteMove = pair.white;
  const blackMove = pair.black;
  const isWhiteSelected = !isExplorationActive && currentPly === whiteMove?.ply;
  const isBlackSelected = !isExplorationActive && currentPly === blackMove?.ply;

  return (
    <div className="grid grid-cols-[2.75rem_1fr_1fr] items-stretch text-sm odd:bg-surface-subtle">
      <span className="flex select-none items-center justify-end border-r border-border-subtle pr-2.5 font-mono text-xs tabular-nums text-muted-foreground">
        {pair.moveNumber}.
      </span>

      {whiteMove ? (
        <MoveItemButton
          ref={isWhiteSelected ? activeMoveRef : undefined}
          move={whiteMove}
          reviewed={reviewedMovesByPly.get(whiteMove.ply)}
          isSelected={isWhiteSelected}
          onSelectPly={onSelectPly}
        />
      ) : (
        <div />
      )}

      {blackMove ? (
        <MoveItemButton
          ref={isBlackSelected ? activeMoveRef : undefined}
          move={blackMove}
          reviewed={reviewedMovesByPly.get(blackMove.ply)}
          isSelected={isBlackSelected}
          onSelectPly={onSelectPly}
        />
      ) : (
        <div />
      )}
    </div>
  );
}

const MoveItemButton = memo(function MoveItemButton({
  ref,
  move,
  reviewed,
  isSelected,
  onSelectPly,
}: MoveItemButtonProps) {
  const badgeMeta = reviewed ? MOVE_CLASSIFICATION_META[reviewed.classification] : null;
  const selectedCellStyle = resolveSelectedCellStyle(isSelected, badgeMeta?.hexColor);

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onSelectPly(move.ply)}
      style={selectedCellStyle}
      aria-current={isSelected ? "step" : undefined}
      className={cn(
        "relative flex h-8 w-full items-center gap-2 px-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        resolveMoveButtonStateClassName(isSelected, badgeMeta !== null)
      )}
    >
      {isSelected && (
        <span
          aria-hidden="true"
          className={cn("pointer-events-none absolute inset-y-0 left-0 w-0.5", !badgeMeta && "bg-primary")}
          style={badgeMeta ? { backgroundColor: badgeMeta.hexColor } : undefined}
        />
      )}

      <div className="flex size-4.5 shrink-0 items-center justify-center">
        {reviewed && <MoveClassificationBadge classification={reviewed.classification} />}
      </div>

      <span
        className={cn("truncate font-mono text-sm leading-none tabular-nums", !badgeMeta && "text-foreground")}
        style={badgeMeta ? { color: badgeMeta.hexColor } : undefined}
      >
        {move.san}
      </span>
    </button>
  );
});

function useAutoScrollActiveMove(
  containerRef: RefObject<HTMLDivElement | null>,
  activeMoveRef: RefObject<HTMLButtonElement | null>,
  currentPly: number
): void {
  const lastScrollTimestampRef = useRef(0);

  useEffect(() => {
    const now = performance.now();
    const isRapidNavigation = now - lastScrollTimestampRef.current < RAPID_NAVIGATION_SCROLL_THRESHOLD_MS;
    lastScrollTimestampRef.current = now;
    const scrollBehavior: ScrollBehavior = isRapidNavigation ? "auto" : "smooth";

    const frameId = requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) {
        return;
      }

      if (currentPly === 0) {
        if (container.scrollTop > 0) {
          container.scrollTo({ top: 0, behavior: scrollBehavior });
        }
        return;
      }

      const activeElement = activeMoveRef.current;
      const shouldScrollToActiveMove =
        activeElement !== null && !isElementVisibleInScrollContainer(container, activeElement);
      if (shouldScrollToActiveMove) {
        activeElement.scrollIntoView({ block: "nearest", behavior: scrollBehavior });
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [activeMoveRef, containerRef, currentPly]);
}

function resolveMoveButtonStateClassName(isSelected: boolean, hasClassification: boolean): string {
  if (!isSelected) {
    return "font-medium text-foreground/85 hover:bg-surface-hover hover:text-foreground";
  }

  if (hasClassification) {
    return "font-semibold";
  }

  return "bg-surface-active font-semibold text-foreground";
}

function resolveSelectedCellStyle(isSelected: boolean, hexColor?: string): CSSProperties | undefined {
  if (!isSelected || !hexColor) {
    return undefined;
  }

  return {
    backgroundColor: hexToRgba(hexColor, 0.1),
  };
}

function isElementVisibleInScrollContainer(container: HTMLElement, element: HTMLElement): boolean {
  const containerRect = container.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  return elementRect.top >= containerRect.top && elementRect.bottom <= containerRect.bottom;
}
