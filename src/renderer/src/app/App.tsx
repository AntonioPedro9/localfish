import { useCallback, useState } from "react";

import { BoardWorkspace } from "@/features/board/components/BoardWorkspace";
import { PromotionDialog } from "@/features/board/components/PromotionDialog";
import { ImportGameDialog } from "@/features/import/components/ImportGameDialog";
import { InteractiveReviewPanel } from "@/features/review/components/InteractiveReviewPanel";
import { ReviewSummaryOverview } from "@/features/review/components/ReviewSummaryOverview";
import { useI18n } from "@/i18n";
import { ErrorBanner } from "./ErrorBanner";
import { LanguageToggle } from "./LanguageToggle";
import { useLocalfishSession } from "./useLocalfishSession";

export function App() {
  const { t } = useI18n();
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const {
    game,
    board,
    navigation,
    exploration,
    promotion,
    review,
    analysisDepthPreset,
    errorBanner,
    dismissErrorBanner,
    importChessText,
  } = useLocalfishSession({ isImportModalOpen });

  const handleOpenImportModal = useCallback(() => {
    setIsImportModalOpen(true);
  }, []);

  if (!game.isLoaded) {
    return (
      <div className="relative flex h-screen w-screen items-center justify-center bg-background text-foreground select-none">
        <h1 className="sr-only">Localfish</h1>
        <LanguageToggle className="absolute left-6 top-6 z-40" />
        <ImportGameDialog
          open
          isClosable={false}
          hideOverlay
          modal={false}
          initialDepthPreset={analysisDepthPreset}
          onImport={importChessText}
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
      <h1 className="sr-only">Localfish</h1>
      {errorBanner && <ErrorBanner message={errorBanner} onDismiss={dismissErrorBanner} />}

      <main className="relative grid flex-1 w-full grid-cols-1 gap-6 overflow-y-auto p-4 lg:grid-cols-[1fr_25rem] lg:overflow-hidden lg:p-6 xl:grid-cols-[1fr_28rem]">
        <LanguageToggle className="absolute left-4 top-4 z-20 lg:left-6 lg:top-6" />

        <BoardWorkspace
          metadata={game.metadata}
          initialFen={game.initialFen}
          moves={game.moves}
          currentPly={game.currentPly}
          lastMove={game.currentMove}
          displayedFen={board.displayedFen}
          orientation={board.orientation}
          explorationLastMove={exploration.lastMove}
          reviewedMove={review.currentReviewedMove}
          displayedScore={board.displayedScore}
          engineSnapshot={board.engineSnapshot}
          isInteractionLocked={board.isInteractionLocked}
          syncVersion={board.syncVersion}
          onFlipBoard={board.flip}
          onUserMove={board.handleUserMove}
        />

        <aside aria-label={t.review.panelAriaLabel} className="flex min-h-0 flex-col overflow-hidden">
          {review.viewMode === "summary" ? (
            <ReviewSummaryOverview
              metadata={game.metadata}
              reviewReport={review.report}
              isReviewRunning={review.isRunning}
              reviewProgress={review.progress}
              reviewError={review.error}
              onCancelReview={review.cancel}
              onStartInteractiveReview={review.startInteractive}
              onNewAnalysis={handleOpenImportModal}
            />
          ) : (
            <InteractiveReviewPanel
              sourceFormat={game.sourceFormat}
              moves={game.moves}
              currentPly={game.currentPly}
              reviewReport={review.report}
              reviewedMovesByPly={review.reviewedMovesByPly}
              exploration={exploration}
              navigation={navigation}
              onShowSummary={review.showSummary}
              onNewAnalysis={handleOpenImportModal}
            />
          )}
        </aside>
      </main>

      <ImportGameDialog
        open={isImportModalOpen}
        onOpenChange={setIsImportModalOpen}
        initialDepthPreset={analysisDepthPreset}
        onImport={importChessText}
      />

      <PromotionDialog
        open={Boolean(promotion.pending)}
        color={promotion.pending?.color}
        onSelectPiece={promotion.confirm}
        onCancel={promotion.cancel}
      />
    </div>
  );
}
