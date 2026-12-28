import { memo, useMemo } from "react";
import { AlertCircle, Loader2, Plus, X } from "lucide-react";

import { estimateGamePerformanceRating } from "@shared/analysis/chessGameAnalyzer";
import { MOVE_CLASSIFICATION_ORDER } from "@shared/constants/chessConstants";

import { MoveClassificationBadge } from "@/components/chess/MoveClassificationBadge";
import { MOVE_CLASSIFICATION_META } from "@/components/chess/moveClassificationMeta";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Progress } from "@/components/ui/Progress";
import { Separator } from "@/components/ui/Separator";
import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

import type { ReactNode } from "react";
import type { GameReviewReport, PlayerReviewStats } from "@shared/types/analysis";
import type { GameMetadata } from "@shared/types/chess";
import type { GameReviewProgressEvent } from "@shared/types/ipc";

interface ReviewSummaryOverviewProps {
  metadata: GameMetadata;
  reviewReport: GameReviewReport | null;
  isReviewRunning: boolean;
  reviewProgress: GameReviewProgressEvent | null;
  reviewError: string | null;
  onCancelReview: () => void;
  onStartInteractiveReview: () => void;
  onNewAnalysis: () => void;
}

interface ReviewSummaryShellProps {
  metadata: GameMetadata;
  onNewAnalysis: () => void;
  primaryAction?: ReactNode;
  isScrollableBody?: boolean;
  children: ReactNode;
}

const SUMMARY_COMPARISON_GRID_CLASS = "grid w-full grid-cols-[8.5rem_1fr_1.75rem_1fr] items-center gap-2 px-2";

export const ReviewSummaryOverview = memo(function ReviewSummaryOverview({
  metadata,
  reviewReport,
  isReviewRunning,
  reviewProgress,
  reviewError,
  onCancelReview,
  onStartInteractiveReview,
  onNewAnalysis,
}: ReviewSummaryOverviewProps) {
  const { t } = useI18n();

  if (isReviewRunning) {
    return (
      <ReviewSummaryShell metadata={metadata} onNewAnalysis={onNewAnalysis}>
        <ReviewRunningState progress={reviewProgress} onCancelReview={onCancelReview} />
      </ReviewSummaryShell>
    );
  }

  if (!reviewReport) {
    return (
      <ReviewSummaryShell metadata={metadata} onNewAnalysis={onNewAnalysis}>
        {reviewError ? <ReviewErrorState message={reviewError} /> : <div className="flex-1" />}
      </ReviewSummaryShell>
    );
  }

  return (
    <ReviewSummaryShell
      metadata={metadata}
      onNewAnalysis={onNewAnalysis}
      isScrollableBody
      primaryAction={
        <Button size="lg" className="w-full shadow-md" onClick={onStartInteractiveReview}>
          {t.review.startInteractiveButton}
        </Button>
      }
    >
      <ReviewReportMetrics metadata={metadata} reviewReport={reviewReport} />
    </ReviewSummaryShell>
  );
});

function ReviewSummaryShell({
  metadata,
  onNewAnalysis,
  primaryAction,
  isScrollableBody = false,
  children,
}: ReviewSummaryShellProps) {
  const { t } = useI18n();

  return (
    <Card className="flex h-full select-none flex-col overflow-hidden">
      <CardHeader>
        <SummaryPlayersHeader metadata={metadata} />
      </CardHeader>

      <CardContent className={cn("gap-3.5 p-4", isScrollableBody && "overflow-y-auto")}>{children}</CardContent>

      <div className="flex shrink-0 flex-col gap-4 p-4">
        {primaryAction}

        <Button
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground hover:text-foreground"
          onClick={onNewAnalysis}
        >
          <Plus />
          {t.review.newAnalysisButton}
        </Button>
      </div>
    </Card>
  );
}

function ReviewRunningState({
  progress,
  onCancelReview,
}: {
  progress: GameReviewProgressEvent | null;
  onCancelReview: () => void;
}) {
  const { t } = useI18n();
  const percentage = progress?.percentage ?? 0;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
      <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold text-foreground">{t.review.analyzingTitle}</p>
        {progress && (
          <p className="font-mono text-xs tabular-nums text-muted-foreground">
            {t.review.analyzingProgress(progress.currentPly, progress.totalPlies, progress.currentMoveSan, percentage)}
          </p>
        )}
      </div>
      <div className="flex w-full max-w-xs items-center gap-2">
        <Progress value={percentage} aria-label={t.review.progressAriaLabel} className="min-w-0 flex-1" />
        <Tooltip content={t.review.cancelReviewTooltip}>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onCancelReview}
            aria-label={t.review.cancelReviewTooltip}
            className="text-muted-foreground hover:text-foreground"
          >
            <X />
          </Button>
        </Tooltip>
      </div>
    </div>
  );
}

function ReviewErrorState({ message }: { message: string }) {
  const { t } = useI18n();

  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center">
      <div className="flex size-12 items-center justify-center rounded-full border border-destructive/60 bg-destructive/20 text-destructive-foreground">
        <AlertCircle className="size-6" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold text-foreground">{t.review.reviewFailedTitle}</p>
        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}

function ReviewReportMetrics({ metadata, reviewReport }: { metadata: GameMetadata; reviewReport: GameReviewReport }) {
  const { t } = useI18n();
  const summaryMetrics = useMemo(() => {
    const whiteHasMoves = hasPlayedMoves(reviewReport.whiteStats);
    const blackHasMoves = hasPlayedMoves(reviewReport.blackStats);

    return {
      whiteAccuracyLabel: whiteHasMoves ? `${reviewReport.whiteStats.accuracy.toFixed(1)}%` : "—",
      blackAccuracyLabel: blackHasMoves ? `${reviewReport.blackStats.accuracy.toFixed(1)}%` : "—",
      whiteGameRating: whiteHasMoves
        ? estimateGamePerformanceRating(reviewReport.whiteStats, metadata.whiteElo, metadata.blackElo)
        : "—",
      blackGameRating: blackHasMoves
        ? estimateGamePerformanceRating(reviewReport.blackStats, metadata.blackElo, metadata.whiteElo)
        : "—",
    };
  }, [metadata.blackElo, metadata.whiteElo, reviewReport.blackStats, reviewReport.whiteStats]);

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <PlayerMetricComparisonRow
          label={t.review.accuracyLabel}
          whiteValue={summaryMetrics.whiteAccuracyLabel}
          blackValue={summaryMetrics.blackAccuracyLabel}
        />

        <PlayerMetricComparisonRow
          label={t.review.estimatedRatingLabel}
          whiteValue={summaryMetrics.whiteGameRating}
          blackValue={summaryMetrics.blackGameRating}
        />
      </div>

      <Separator />

      <div className="flex flex-col gap-0.5">
        {MOVE_CLASSIFICATION_ORDER.map((classificationKey) => {
          const meta = MOVE_CLASSIFICATION_META[classificationKey];
          const localizedLabel = t.classifications[classificationKey].label;
          const whiteCount = reviewReport.whiteStats.counts[classificationKey];
          const blackCount = reviewReport.blackStats.counts[classificationKey];

          return (
            <div
              key={classificationKey}
              className={cn(SUMMARY_COMPARISON_GRID_CLASS, "rounded-md py-1.5 odd:bg-surface-subtle")}
            >
              <span className="truncate text-sm font-medium text-foreground/90">{localizedLabel}</span>

              <span
                className={cn("text-center font-mono text-sm font-bold tabular-nums", whiteCount === 0 && "opacity-35")}
                style={{ color: meta.hexColor }}
              >
                {whiteCount}
              </span>

              <div className="flex items-center justify-center">
                <MoveClassificationBadge classification={classificationKey} />
              </div>

              <span
                className={cn("text-center font-mono text-sm font-bold tabular-nums", blackCount === 0 && "opacity-35")}
                style={{ color: meta.hexColor }}
              >
                {blackCount}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function SummaryPlayersHeader({ metadata }: { metadata: GameMetadata }) {
  const { t } = useI18n();
  const whiteName = metadata.white ?? t.players.white;
  const blackName = metadata.black ?? t.players.black;

  return (
    <div className={SUMMARY_COMPARISON_GRID_CLASS}>
      <span className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t.players.playersHeader}
      </span>
      <div className="flex min-w-0 items-center justify-center text-center">
        <span className="w-full truncate text-sm font-semibold tracking-tight text-foreground">{whiteName}</span>
      </div>
      <div aria-hidden="true" />
      <div className="flex min-w-0 items-center justify-center text-center">
        <span className="w-full truncate text-sm font-semibold tracking-tight text-foreground">{blackName}</span>
      </div>
    </div>
  );
}

function PlayerMetricComparisonRow({
  label,
  whiteValue,
  blackValue,
}: {
  label: string;
  whiteValue: string | number;
  blackValue: string | number;
}) {
  return (
    <div className={SUMMARY_COMPARISON_GRID_CLASS}>
      <span className="truncate text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex justify-center">
        <Badge variant="default" className="h-7 min-w-16 font-mono text-xs font-bold tabular-nums">
          {whiteValue}
        </Badge>
      </div>
      <div aria-hidden="true" />
      <div className="flex justify-center">
        <Badge variant="secondary" className="h-7 min-w-16 font-mono text-xs font-bold tabular-nums">
          {blackValue}
        </Badge>
      </div>
    </div>
  );
}

function hasPlayedMoves(stats: PlayerReviewStats): boolean {
  return Object.values(stats.counts).some((count) => count > 0);
}
