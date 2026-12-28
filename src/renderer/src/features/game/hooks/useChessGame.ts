import { useCallback, useMemo, useReducer } from "react";

import {
  chessGameReducer,
  INITIAL_CHESS_GAME_STATE,
  selectCurrentFen,
  selectCurrentMove,
  selectCurrentMovesUci,
} from "../state/chessGameReducer";
import { getCurrentExplorationStep, isExplorationSessionActive } from "../utils/explorationHistory";

import type {
  BoardOrientation,
  ChessFormat,
  GameMetadata,
  GameMoveDescriptor,
  ParsedChessGame,
  PromotionChoicePiece,
} from "@shared/types/chess";
import type { ExplorationControls, MoveNavigationActions } from "@/types/sessionControls";
import type { PendingPromotionState } from "../state/chessGameReducer";

export interface PromotionControls {
  pending: PendingPromotionState | null;
  confirm: (promotionPiece: PromotionChoicePiece) => void;
  cancel: () => void;
}

interface UseChessGameResult {
  isGameLoaded: boolean;
  sourceFormat: ChessFormat;
  metadata: GameMetadata;
  initialFen: string;
  moves: GameMoveDescriptor[];
  currentPly: number;
  currentFen: string;
  currentMove: GameMoveDescriptor | null;
  currentMovesUci: string[];
  boardOrientation: BoardOrientation;
  boardSyncVersion: number;
  navigation: MoveNavigationActions;
  exploration: ExplorationControls;
  promotion: PromotionControls;
  advanceFromInitialPosition: () => void;
  flipBoard: () => void;
  handleUserBoardMove: (orig: string, dest: string) => void;
  loadParsedGame: (parsed: ParsedChessGame) => void;
  unloadGame: () => void;
}

export function useChessGame(): UseChessGameResult {
  const [state, dispatch] = useReducer(chessGameReducer, INITIAL_CHESS_GAME_STATE);

  const currentExplorationStep = getCurrentExplorationStep(state.exploration);
  const explorationLastMove = currentExplorationStep?.lastMove ?? null;
  const isExplorationActive = isExplorationSessionActive(state.exploration);
  const canUndoExploration = state.exploration.past.length > 0;
  const canRedoExploration = state.exploration.future.length > 0;
  const explorationStepsCount = state.exploration.past.length;

  const currentMove = selectCurrentMove(state);
  const currentFen = selectCurrentFen(state);

  const { moves, currentPly, exploration: explorationState } = state;

  const currentMovesUci = useMemo(
    () => selectCurrentMovesUci({ moves, currentPly, exploration: explorationState }),
    [currentPly, explorationState, moves]
  );

  const navigation = useMemo<MoveNavigationActions>(
    () => ({
      goToPly: (targetPly: number) => dispatch({ type: "GO_TO_PLY", targetPly }),
      goToFirstMove: () => dispatch({ type: "GO_TO_FIRST_MOVE" }),
      goToPreviousMove: () => dispatch({ type: "GO_TO_PREVIOUS_MOVE" }),
      goToNextMove: () => dispatch({ type: "GO_TO_NEXT_MOVE" }),
      goToLastMove: () => dispatch({ type: "GO_TO_LAST_MOVE" }),
    }),
    []
  );

  const undoExploration = useCallback(() => dispatch({ type: "UNDO_EXPLORATION" }), []);
  const redoExploration = useCallback(() => dispatch({ type: "REDO_EXPLORATION" }), []);
  const resetExploration = useCallback(() => dispatch({ type: "RESET_EXPLORATION" }), []);

  const exploration = useMemo<ExplorationControls>(
    () => ({
      isActive: isExplorationActive,
      stepsCount: explorationStepsCount,
      canUndo: canUndoExploration,
      canRedo: canRedoExploration,
      lastMove: explorationLastMove,
      undo: undoExploration,
      redo: redoExploration,
      reset: resetExploration,
    }),
    [
      canRedoExploration,
      canUndoExploration,
      explorationLastMove,
      explorationStepsCount,
      isExplorationActive,
      redoExploration,
      resetExploration,
      undoExploration,
    ]
  );

  const confirmPendingPromotion = useCallback((promotionPiece: PromotionChoicePiece) => {
    dispatch({ type: "CONFIRM_PENDING_PROMOTION", promotionPiece });
  }, []);
  const cancelPendingPromotion = useCallback(() => dispatch({ type: "CANCEL_PENDING_PROMOTION" }), []);

  const promotion = useMemo<PromotionControls>(
    () => ({
      pending: state.pendingPromotion,
      confirm: confirmPendingPromotion,
      cancel: cancelPendingPromotion,
    }),
    [cancelPendingPromotion, confirmPendingPromotion, state.pendingPromotion]
  );

  const advanceFromInitialPosition = useCallback(() => dispatch({ type: "ADVANCE_FROM_INITIAL_POSITION" }), []);
  const flipBoard = useCallback(() => dispatch({ type: "FLIP_BOARD" }), []);
  const handleUserBoardMove = useCallback((orig: string, dest: string) => {
    dispatch({ type: "USER_BOARD_MOVE", orig, dest });
  }, []);
  const loadParsedGame = useCallback((parsed: ParsedChessGame) => dispatch({ type: "LOAD_PARSED_GAME", parsed }), []);
  const unloadGame = useCallback(() => dispatch({ type: "UNLOAD_GAME" }), []);

  return {
    isGameLoaded: state.isGameLoaded,
    sourceFormat: state.sourceFormat,
    metadata: state.metadata,
    initialFen: state.initialFen,
    moves: state.moves,
    currentPly: state.currentPly,
    currentFen,
    currentMove,
    currentMovesUci,
    boardOrientation: state.boardOrientation,
    boardSyncVersion: state.boardSyncVersion,
    navigation,
    exploration,
    promotion,
    advanceFromInitialPosition,
    flipBoard,
    handleUserBoardMove,
    loadParsedGame,
    unloadGame,
  };
}
