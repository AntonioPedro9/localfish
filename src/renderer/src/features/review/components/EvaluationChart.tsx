import { memo, useCallback, useMemo } from "react";
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";

import { MOVE_CLASSIFICATION_META } from "@/components/chess/moveClassificationMeta";
import { useI18n } from "@/i18n";
import { buildEvaluationChartPoints, isHighlightedMoveClassification } from "../utils/reviewViewUtils";

import type { KeyboardEvent, MouseEvent } from "react";
import type { EngineScore, ReviewedMoveAnalysis } from "@shared/types/analysis";
import type { EvaluationChartPoint } from "../utils/reviewViewUtils";

interface EvaluationChartProps {
  reviewedMoves: ReviewedMoveAnalysis[];
  initialScore?: EngineScore;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

interface StaticEvaluationAreaChartProps {
  chartPoints: EvaluationChartPoint[];
  onChartClick: (chartState: unknown, event?: MouseEvent) => void;
}

interface ActiveMoveCursorOverlayProps {
  xPercent: number;
  yPercent: number;
  color: string;
}

interface ChartDotRenderProps {
  key?: string | number;
  index?: number;
  cx?: number;
  cy?: number;
  payload?: unknown;
}

interface BaselineLineCoords {
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}

interface CategoricalChartClickPayload {
  activePayload?: Array<{ payload?: { ply?: number } }>;
  activeTooltipIndex?: number;
}

const DEFAULT_ACTIVE_CURSOR_COLOR = "hsl(var(--ring))";
const CHART_MARGIN = { top: 0, right: 0, left: 0, bottom: 0 } as const;

export const EvaluationChart = memo(function EvaluationChart({
  reviewedMoves,
  initialScore,
  currentPly,
  onSelectPly,
}: EvaluationChartProps) {
  const { t } = useI18n();
  const chartPoints = useMemo(
    () => buildEvaluationChartPoints(reviewedMoves, initialScore),
    [initialScore, reviewedMoves]
  );

  const selectedPointIndex = resolvePointIndexForPly(chartPoints, currentPly);
  const selectedPoint = chartPoints[selectedPointIndex];
  const selectedPointColor = selectedPoint?.classification
    ? MOVE_CLASSIFICATION_META[selectedPoint.classification].hexColor
    : DEFAULT_ACTIVE_CURSOR_COLOR;

  const handleChartClick = useCallback(
    (chartState: unknown, event?: MouseEvent) => {
      const targetPly = resolveClickedTargetPly(chartState, event, chartPoints);
      if (typeof targetPly === "number") {
        onSelectPly(targetPly);
      }
    },
    [chartPoints, onSelectPly]
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const targetIndex = resolveKeyboardTargetIndex(event.key, selectedPointIndex, chartPoints.length - 1);
      if (targetIndex === null) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      const targetPoint = chartPoints[targetIndex];
      if (targetPoint) {
        onSelectPly(targetPoint.ply);
      }
    },
    [chartPoints, onSelectPly, selectedPointIndex]
  );

  if (reviewedMoves.length === 0) {
    return null;
  }

  const cursorXPercent = chartPoints.length > 1 ? (selectedPointIndex / (chartPoints.length - 1)) * 100 : 0;
  const cursorYPercent = 100 - (selectedPoint?.whiteWinPercent ?? 50);

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t.review.evaluationChartAriaLabel}
      aria-valuemin={0}
      aria-valuemax={reviewedMoves.length}
      aria-valuenow={currentPly}
      aria-valuetext={t.review.moveCounter(currentPly, reviewedMoves.length)}
      onKeyDown={handleKeyDown}
      className="relative h-20 w-full cursor-pointer select-none overflow-hidden rounded-md bg-secondary shadow-sm ring-1 ring-border-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_.recharts-layer]:outline-none [&_.recharts-surface]:outline-none"
    >
      <StaticEvaluationAreaChart chartPoints={chartPoints} onChartClick={handleChartClick} />

      {selectedPoint && (
        <ActiveMoveCursorOverlay xPercent={cursorXPercent} yPercent={cursorYPercent} color={selectedPointColor} />
      )}
    </div>
  );
});

const StaticEvaluationAreaChart = memo(function StaticEvaluationAreaChart({
  chartPoints,
  onChartClick,
}: StaticEvaluationAreaChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartPoints} margin={CHART_MARGIN} onClick={onChartClick}>
        <XAxis dataKey="ply" hide />
        <YAxis domain={[0, 100]} hide />

        <Area
          type="monotone"
          dataKey="whiteWinPercent"
          stroke="hsl(var(--primary))"
          strokeWidth={1.5}
          fill="hsl(var(--primary))"
          fillOpacity={1}
          isAnimationActive={false}
          dot={renderEvaluationMarkerDot}
          activeDot={false}
        />

        <ReferenceLine y={50} isFront shape={renderEvaluationBaselineShape} />
      </AreaChart>
    </ResponsiveContainer>
  );
});

function ActiveMoveCursorOverlay({ xPercent, yPercent, color }: ActiveMoveCursorOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div
        className="absolute inset-y-0 w-0.5 -translate-x-1/2"
        style={{ left: `${xPercent}%`, backgroundColor: color }}
      />
      <div
        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ left: `${xPercent}%`, top: `${yPercent}%`, backgroundColor: color }}
      />
    </div>
  );
}

function renderEvaluationMarkerDot(dotProps: ChartDotRenderProps) {
  return (
    <EvaluationChartMarkerDot
      key={dotProps.key ?? `marker-${dotProps.index}`}
      cx={dotProps.cx}
      cy={dotProps.cy}
      payload={dotProps.payload as EvaluationChartPoint | undefined}
    />
  );
}

function EvaluationChartMarkerDot({ cx, cy, payload }: { cx?: number; cy?: number; payload?: EvaluationChartPoint }) {
  const hasValidCoordinates = typeof cx === "number" && typeof cy === "number";
  if (!hasValidCoordinates || !payload) {
    return null;
  }

  if (!isHighlightedMoveClassification(payload.classification)) {
    return null;
  }

  const meta = MOVE_CLASSIFICATION_META[payload.classification];
  return <circle cx={cx} cy={cy} r={4} fill={meta.hexColor} stroke="none" className="pointer-events-none" />;
}

function renderEvaluationBaselineShape(props: BaselineLineCoords) {
  return <EvaluationBaselineShape x1={props.x1} y1={props.y1} x2={props.x2} y2={props.y2} />;
}

function EvaluationBaselineShape({ x1, y1, x2, y2 }: BaselineLineCoords) {
  if (!hasCompleteLineCoordinates(x1, y1, x2, y2)) {
    return null;
  }

  return (
    <g className="pointer-events-none">
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="hsl(var(--background) / 0.75)"
        strokeWidth={1.8}
        strokeDasharray="4 4"
      />
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="hsl(var(--foreground) / 0.85)"
        strokeWidth={1.8}
        strokeDasharray="4 4"
        strokeDashoffset={4}
      />
    </g>
  );
}

function hasCompleteLineCoordinates(x1?: number, y1?: number, x2?: number, y2?: number): boolean {
  return typeof x1 === "number" && typeof y1 === "number" && typeof x2 === "number" && typeof y2 === "number";
}

function resolvePointIndexForPly(chartPoints: readonly EvaluationChartPoint[], currentPly: number): number {
  const directPoint = chartPoints[currentPly];
  if (directPoint && directPoint.ply === currentPly) {
    return currentPly;
  }

  const matchedIndex = chartPoints.findIndex((point) => point.ply === currentPly);
  return matchedIndex >= 0 ? matchedIndex : 0;
}

function resolveClickedTargetPly(
  chartState: unknown,
  event: MouseEvent | undefined,
  chartPoints: readonly EvaluationChartPoint[]
): number | null {
  const typedState = chartState as CategoricalChartClickPayload | null;
  const activePayloadPly = typedState?.activePayload?.[0]?.payload?.ply;
  if (typeof activePayloadPly === "number") {
    return activePayloadPly;
  }

  const activeTooltipIndex = typedState?.activeTooltipIndex;
  const matchedTooltipPoint = typeof activeTooltipIndex === "number" ? chartPoints[activeTooltipIndex] : undefined;
  if (matchedTooltipPoint) {
    return matchedTooltipPoint.ply;
  }

  if (!event?.currentTarget || chartPoints.length <= 1) {
    return null;
  }

  const rect = (event.currentTarget as Element).getBoundingClientRect();
  if (rect.width <= 0) {
    return null;
  }

  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  return chartPoints[Math.round(ratio * (chartPoints.length - 1))]?.ply ?? null;
}

function resolveKeyboardTargetIndex(key: string, currentIndex: number, maxIndex: number): number | null {
  switch (key) {
    case "ArrowLeft":
      return Math.max(0, currentIndex - 1);
    case "ArrowRight":
      return Math.min(maxIndex, currentIndex + 1);
    case "Home":
      return 0;
    case "End":
      return maxIndex;
    default:
      return null;
  }
}
