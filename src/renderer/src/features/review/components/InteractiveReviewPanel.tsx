import { memo } from "react";
import { ArrowLeft, Plus } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card, CardFooter, CardHeader } from "@/components/ui/Card";
import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";
import { EvaluationChart } from "./EvaluationChart";
import { ExplorationBanner } from "./ExplorationBanner";
import { MoveList } from "./MoveList";
import { MoveNavigationControls } from "./MoveNavigationControls";

import type { GameReviewReport, ReviewedMoveAnalysis } from "@shared/types/analysis";
import type { ChessFormat, GameMoveDescriptor } from "@shared/types/chess";
import type { ExplorationControls, MoveNavigationActions } from "@/types/sessionControls";

interface InteractiveReviewPanelProps {
  sourceFormat: ChessFormat;
  moves: GameMoveDescriptor[];
  currentPly: number;
  reviewReport: GameReviewReport | null;
  reviewedMovesByPly: ReadonlyMap<number, ReviewedMoveAnalysis>;
  exploration: ExplorationControls;
  navigation: MoveNavigationActions;
  onShowSummary: () => void;
  onNewAnalysis: () => void;
}

export const InteractiveReviewPanel = memo(function InteractiveReviewPanel({
  sourceFormat,
  moves,
  currentPly,
  reviewReport,
  reviewedMovesByPly,
  exploration,
  navigation,
  onShowSummary,
  onNewAnalysis,
}: InteractiveReviewPanelProps) {
  const { t } = useI18n();
  const canShowSummaryHeader = sourceFormat === "pgn" && moves.length > 0;

  return (
    <Card className="flex h-full select-none flex-col overflow-hidden">
      <CardHeader className="py-2">
        {canShowSummaryHeader ? (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onShowSummary}
          >
            <ArrowLeft />
            <span>{t.review.summaryHeaderButton}</span>
          </Button>
        ) : (
          <span className="inline-flex h-8 shrink-0 items-center text-xs font-semibold uppercase tracking-wider leading-none text-muted-foreground">
            {t.review.positionAnalysisHeader}
          </span>
        )}

        {moves.length > 0 && (
          <span className="inline-flex h-8 items-center justify-center whitespace-nowrap font-mono text-xs font-medium leading-none tabular-nums text-muted-foreground">
            {t.review.moveCounter(currentPly, moves.length)}
          </span>
        )}

        <Tooltip content={t.review.newAnalysisTooltip}>
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onNewAnalysis}
          >
            <Plus />
            <span>{t.review.newAnalysisButton}</span>
          </Button>
        </Tooltip>
      </CardHeader>

      {exploration.isActive && <ExplorationBanner exploration={exploration} />}

      <MoveList
        moves={moves}
        currentPly={currentPly}
        reviewedMovesByPly={reviewedMovesByPly}
        isExplorationActive={exploration.isActive}
        onSelectPly={navigation.goToPly}
      />

      <CardFooter className="gap-3">
        {reviewReport && (
          <EvaluationChart
            reviewedMoves={reviewReport.moves}
            initialScore={reviewReport.initialScore}
            currentPly={currentPly}
            onSelectPly={navigation.goToPly}
          />
        )}

        <MoveNavigationControls
          currentPly={currentPly}
          totalMoves={moves.length}
          exploration={exploration}
          navigation={navigation}
        />
      </CardFooter>
    </Card>
  );
});
