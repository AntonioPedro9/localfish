import { useCallback, useMemo, useState } from "react";

import { DEFAULT_ANALYSIS_DEPTH_PRESET } from "@shared/constants/analysisPresets";

import { useChessGame } from "@/features/game/hooks/useChessGame";
import { useChessShortcuts } from "@/features/game/hooks/useChessShortcuts";
import { parseImportedChessInput } from "@/features/import/utils/chessNotationParser";
import { useLiveEngineAnalysis } from "@/features/live-analysis/hooks/useLiveEngineAnalysis";
import { useGameReview } from "@/features/review/hooks/useGameReview";
import { resolveDisplayedScore, resolveReviewedPositionSnapshot } from "@/features/review/utils/reviewViewUtils";

import type {
  AnalysisDepthPreset,
  EngineAnalysisSnapshot,
  EngineScore,
  GameReviewReport,
  ReviewedMoveAnalysis,
} from "@shared/types/analysis";
import type {
  BoardOrientation,
  ChessFormat,
  GameMetadata,
  GameMoveDescriptor,
  ParsedChessGame,
} from "@shared/types/chess";
import type { GameReviewProgressEvent } from "@shared/types/ipc";
import type { PromotionControls } from "@/features/game/hooks/useChessGame";
import type { ExplorationControls, MoveNavigationActions } from "@/types/sessionControls";

type ReviewViewMode = "summary" | "interactive";

interface GameSessionSlice {
  isLoaded: boolean;
  sourceFormat: ChessFormat;
  metadata: GameMetadata;
  initialFen: string;
  moves: GameMoveDescriptor[];
  currentPly: number;
  currentMove: GameMoveDescriptor | null;
}

interface BoardSessionSlice {
  displayedFen: string;
  orientation: BoardOrientation;
  isInteractionLocked: boolean;
  syncVersion: number;
  displayedScore: EngineScore | null;
  engineSnapshot: EngineAnalysisSnapshot | null;
  flip: () => void;
  handleUserMove: (orig: string, dest: string) => void;
}

interface ReviewSessionSlice {
  report: GameReviewReport | null;
  reviewedMovesByPly: ReadonlyMap<number, ReviewedMoveAnalysis>;
  isRunning: boolean;
  progress: GameReviewProgressEvent | null;
  error: string | null;
  viewMode: ReviewViewMode;
  currentReviewedMove: ReviewedMoveAnalysis | null;
  cancel: () => void;
  startInteractive: () => void;
  showSummary: () => void;
}

interface UseLocalfishSessionParams {
  isImportModalOpen: boolean;
}

interface UseLocalfishSessionResult {
  game: GameSessionSlice;
  board: BoardSessionSlice;
  navigation: MoveNavigationActions;
  exploration: ExplorationControls;
  promotion: PromotionControls;
  review: ReviewSessionSlice;
  analysisDepthPreset: AnalysisDepthPreset;
  errorBanner: string | null;
  dismissErrorBanner: () => void;
  importChessText: (rawInput: string, depthPreset?: AnalysisDepthPreset) => Promise<void>;
}

export function useLocalfishSession({ isImportModalOpen }: UseLocalfishSessionParams): UseLocalfishSessionResult {
  const [reviewViewMode, setReviewViewMode] = useState<ReviewViewMode>("summary");
  const [analysisDepthPreset, setAnalysisDepthPreset] = useState<AnalysisDepthPreset>(DEFAULT_ANALYSIS_DEPTH_PRESET);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const game = useChessGame();
  const review = useGameReview();

  const currentReviewedMove = useMemo<ReviewedMoveAnalysis | null>(() => {
    const canResolve = !game.exploration.isActive && game.currentPly > 0;
    return canResolve ? (review.reviewedMovesByPly.get(game.currentPly) ?? null) : null;
  }, [game.currentPly, game.exploration.isActive, review.reviewedMovesByPly]);

  const reviewedPositionSnapshot = useMemo<EngineAnalysisSnapshot | null>(
    () =>
      resolveReviewedPositionSnapshot({
        reviewReport: review.reviewReport,
        currentPly: game.currentPly,
        isExplorationActive: game.exploration.isActive,
        currentReviewedMove,
      }),
    [currentReviewedMove, game.currentPly, game.exploration.isActive, review.reviewReport]
  );

  const isInteractiveMode = reviewViewMode === "interactive";

  const engine = useLiveEngineAnalysis({
    currentFen: game.currentFen,
    initialFen: game.initialFen,
    movesUci: game.currentMovesUci,
    depthPreset: analysisDepthPreset,
    isGameLoaded: game.isGameLoaded,
    isReviewRunning: review.isReviewRunning,
    isEnabled: isInteractiveMode && reviewedPositionSnapshot === null,
    onError: setErrorBanner,
  });

  const engineSnapshot = isInteractiveMode ? (reviewedPositionSnapshot ?? engine.liveSnapshot) : null;
  const isBoardInteractionLocked = isImportModalOpen || Boolean(game.promotion.pending) || review.isReviewRunning;

  const displayedScore = useMemo<EngineScore | null>(
    () =>
      resolveDisplayedScore({
        currentReviewedMove,
        engineSnapshot,
        currentFen: game.currentFen,
        currentPly: game.currentPly,
        isExplorationActive: game.exploration.isActive,
        reviewReport: review.reviewReport,
      }),
    [
      currentReviewedMove,
      engineSnapshot,
      game.currentFen,
      game.currentPly,
      game.exploration.isActive,
      review.reviewReport,
    ]
  );

  const workflows = useSessionWorkflowActions({
    loadParsedGame: game.loadParsedGame,
    unloadGame: game.unloadGame,
    advanceFromInitialPosition: game.advanceFromInitialPosition,
    executeGameReview: review.executeGameReview,
    cancelActiveReview: review.cancelReview,
    resetReviewState: review.resetReviewState,
    stopAnalysis: engine.stopAnalysis,
    setReviewViewMode,
    setAnalysisDepthPreset,
    setErrorBanner,
  });

  useChessShortcuts({
    isEnabled: game.isGameLoaded && !isBoardInteractionLocked,
    onGoToPrevious: game.navigation.goToPreviousMove,
    onGoToNext: game.navigation.goToNextMove,
    onGoToFirst: game.navigation.goToFirstMove,
    onGoToLast: game.navigation.goToLastMove,
    onFlipBoard: game.flipBoard,
    onUndoExploration: game.exploration.undo,
    onRedoExploration: game.exploration.redo,
    onEscape: game.exploration.reset,
  });

  const gameSlice = useMemo<GameSessionSlice>(
    () => ({
      isLoaded: game.isGameLoaded,
      sourceFormat: game.sourceFormat,
      metadata: game.metadata,
      initialFen: game.initialFen,
      moves: game.moves,
      currentPly: game.currentPly,
      currentMove: game.currentMove,
    }),
    [
      game.currentMove,
      game.currentPly,
      game.initialFen,
      game.isGameLoaded,
      game.metadata,
      game.moves,
      game.sourceFormat,
    ]
  );

  const boardSlice = useMemo<BoardSessionSlice>(
    () => ({
      displayedFen: game.currentFen,
      orientation: game.boardOrientation,
      isInteractionLocked: isBoardInteractionLocked,
      syncVersion: game.boardSyncVersion,
      displayedScore,
      engineSnapshot,
      flip: game.flipBoard,
      handleUserMove: game.handleUserBoardMove,
    }),
    [
      displayedScore,
      engineSnapshot,
      game.boardOrientation,
      game.boardSyncVersion,
      game.currentFen,
      game.flipBoard,
      game.handleUserBoardMove,
      isBoardInteractionLocked,
    ]
  );

  const reviewSlice = useMemo<ReviewSessionSlice>(
    () => ({
      report: review.reviewReport,
      reviewedMovesByPly: review.reviewedMovesByPly,
      isRunning: review.isReviewRunning,
      progress: review.reviewProgress,
      error: review.reviewError,
      viewMode: reviewViewMode,
      currentReviewedMove,
      cancel: workflows.cancelReview,
      startInteractive: workflows.startInteractiveReview,
      showSummary: workflows.showSummaryOverview,
    }),
    [
      currentReviewedMove,
      review.isReviewRunning,
      review.reviewError,
      review.reviewProgress,
      review.reviewReport,
      review.reviewedMovesByPly,
      reviewViewMode,
      workflows.cancelReview,
      workflows.showSummaryOverview,
      workflows.startInteractiveReview,
    ]
  );

  return {
    game: gameSlice,
    board: boardSlice,
    navigation: game.navigation,
    exploration: game.exploration,
    promotion: game.promotion,
    review: reviewSlice,
    analysisDepthPreset,
    errorBanner,
    dismissErrorBanner: workflows.dismissErrorBanner,
    importChessText: workflows.importChessText,
  };
}

function useSessionWorkflowActions(params: {
  loadParsedGame: (parsed: ParsedChessGame) => void;
  unloadGame: () => void;
  advanceFromInitialPosition: () => void;
  executeGameReview: (
    targetInitialFen: string,
    targetMoves: GameMoveDescriptor[],
    targetMetadata: GameMetadata,
    depthPreset?: AnalysisDepthPreset
  ) => Promise<void>;
  cancelActiveReview: () => Promise<void>;
  resetReviewState: () => void;
  stopAnalysis: () => Promise<void>;
  setReviewViewMode: (mode: ReviewViewMode) => void;
  setAnalysisDepthPreset: (preset: AnalysisDepthPreset) => void;
  setErrorBanner: (message: string | null) => void;
}) {
  const {
    loadParsedGame,
    unloadGame,
    advanceFromInitialPosition,
    executeGameReview,
    cancelActiveReview,
    resetReviewState,
    stopAnalysis,
    setReviewViewMode,
    setAnalysisDepthPreset,
    setErrorBanner,
  } = params;

  const importChessText = useCallback(
    async (rawInput: string, depthPreset: AnalysisDepthPreset = DEFAULT_ANALYSIS_DEPTH_PRESET): Promise<void> => {
      const parsed = parseImportedChessInput(rawInput);

      await stopAnalysis();
      await cancelActiveReview();

      setAnalysisDepthPreset(depthPreset);
      loadParsedGame(parsed);
      resetReviewState();
      setErrorBanner(null);

      if (parsed.moves.length > 0) {
        setReviewViewMode("summary");
        void executeGameReview(parsed.initialFen, parsed.moves, parsed.metadata, depthPreset);
        return;
      }

      await window.localfishApi.resetEngineState().catch(() => {});
      setReviewViewMode("interactive");
    },
    [
      cancelActiveReview,
      executeGameReview,
      loadParsedGame,
      resetReviewState,
      setAnalysisDepthPreset,
      setErrorBanner,
      setReviewViewMode,
      stopAnalysis,
    ]
  );

  const cancelReview = useCallback(() => {
    void (async () => {
      await stopAnalysis();
      await cancelActiveReview();
      resetReviewState();
      setErrorBanner(null);
      unloadGame();
    })();
  }, [cancelActiveReview, resetReviewState, setErrorBanner, stopAnalysis, unloadGame]);

  const startInteractiveReview = useCallback(() => {
    setReviewViewMode("interactive");
    advanceFromInitialPosition();
  }, [advanceFromInitialPosition, setReviewViewMode]);

  const showSummaryOverview = useCallback(() => {
    setReviewViewMode("summary");
  }, [setReviewViewMode]);

  const dismissErrorBanner = useCallback(() => {
    setErrorBanner(null);
  }, [setErrorBanner]);

  return {
    importChessText,
    cancelReview,
    startInteractiveReview,
    showSummaryOverview,
    dismissErrorBanner,
  };
}
