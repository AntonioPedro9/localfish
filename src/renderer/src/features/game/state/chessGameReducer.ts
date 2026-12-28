import { Chess, DEFAULT_POSITION } from "chess.js";

import {
  EMPTY_EXPLORATION_STATE,
  getCurrentExplorationStep,
  hasExplorationHistory,
  isExplorationSessionActive,
  pushExplorationStep,
  redoExplorationStep,
  undoExplorationStep,
} from "../utils/explorationHistory";

import type { PieceSymbol, Square } from "chess.js";
import type {
  BoardOrientation,
  ChessFormat,
  GameMetadata,
  GameMoveDescriptor,
  ParsedChessGame,
  PlayerColor,
  PromotionChoicePiece,
} from "@shared/types/chess";
import type { ExplorationState } from "../utils/explorationHistory";

export interface PendingPromotionState {
  orig: string;
  dest: string;
  color: PlayerColor;
}

interface ChessGameState {
  isGameLoaded: boolean;
  sourceFormat: ChessFormat;
  metadata: GameMetadata;
  initialFen: string;
  moves: GameMoveDescriptor[];
  currentPly: number;
  exploration: ExplorationState;
  boardOrientation: BoardOrientation;
  pendingPromotion: PendingPromotionState | null;
  boardSyncVersion: number;
}

type ChessGameAction =
  | { type: "GO_TO_PLY"; targetPly: number }
  | { type: "GO_TO_FIRST_MOVE" }
  | { type: "GO_TO_LAST_MOVE" }
  | { type: "GO_TO_PREVIOUS_MOVE" }
  | { type: "GO_TO_NEXT_MOVE" }
  | { type: "ADVANCE_FROM_INITIAL_POSITION" }
  | { type: "UNDO_EXPLORATION" }
  | { type: "REDO_EXPLORATION" }
  | { type: "RESET_EXPLORATION" }
  | { type: "FLIP_BOARD" }
  | { type: "USER_BOARD_MOVE"; orig: string; dest: string }
  | { type: "CONFIRM_PENDING_PROMOTION"; promotionPiece: PromotionChoicePiece }
  | { type: "CANCEL_PENDING_PROMOTION" }
  | { type: "LOAD_PARSED_GAME"; parsed: ParsedChessGame }
  | { type: "UNLOAD_GAME" };

export const INITIAL_CHESS_GAME_STATE: ChessGameState = {
  isGameLoaded: false,
  sourceFormat: "pgn",
  metadata: {},
  initialFen: DEFAULT_POSITION,
  moves: [],
  currentPly: 0,
  exploration: EMPTY_EXPLORATION_STATE,
  boardOrientation: "white",
  pendingPromotion: null,
  boardSyncVersion: 0,
};

export function chessGameReducer(state: ChessGameState, action: ChessGameAction): ChessGameState {
  switch (action.type) {
    case "GO_TO_PLY":
      return navigateToPly(state, action.targetPly);
    case "GO_TO_FIRST_MOVE":
      return navigateToPly(state, 0);
    case "GO_TO_LAST_MOVE":
      return navigateToPly(state, state.moves.length);
    case "GO_TO_PREVIOUS_MOVE":
      return stepToPreviousMove(state);
    case "GO_TO_NEXT_MOVE":
      return stepToNextMove(state);
    case "ADVANCE_FROM_INITIAL_POSITION":
      return advanceFromInitialPosition(state);
    case "UNDO_EXPLORATION":
      return undoExploration(state);
    case "REDO_EXPLORATION":
      return redoExploration(state);
    case "RESET_EXPLORATION":
      return resetExploration(state);
    case "FLIP_BOARD":
      return flipBoardOrientation(state);
    case "USER_BOARD_MOVE":
      return handleUserBoardMove(state, action.orig, action.dest);
    case "CONFIRM_PENDING_PROMOTION":
      return confirmPendingPromotion(state, action.promotionPiece);
    case "CANCEL_PENDING_PROMOTION":
      return cancelPendingPromotion(state);
    case "LOAD_PARSED_GAME":
      return loadParsedGame(state, action.parsed);
    case "UNLOAD_GAME":
      return unloadGame(state);
  }
}

export function selectCurrentMove(state: ChessGameState): GameMoveDescriptor | null {
  const hasActiveMainlineMove = state.currentPly > 0 && state.currentPly <= state.moves.length;
  return hasActiveMainlineMove ? state.moves[state.currentPly - 1] : null;
}

export function selectCurrentFen(state: ChessGameState): string {
  const currentExplorationStep = getCurrentExplorationStep(state.exploration);
  if (currentExplorationStep) {
    return currentExplorationStep.fen;
  }

  return selectCurrentMove(state)?.fenAfter ?? state.initialFen;
}

export function selectCurrentMovesUci(state: Pick<ChessGameState, "moves" | "currentPly" | "exploration">): string[] {
  const mainlineMovesUci = state.moves.slice(0, state.currentPly).map((move) => move.uci);
  const explorationMovesUci = state.exploration.past.map((step) => step.uci);
  return [...mainlineMovesUci, ...explorationMovesUci];
}

function navigateToPly(state: ChessGameState, targetPly: number): ChessGameState {
  const clampedPly = Math.max(0, Math.min(state.moves.length, targetPly));
  const isAlreadyAtTarget =
    clampedPly === state.currentPly && !hasExplorationHistory(state.exploration) && state.pendingPromotion === null;

  if (isAlreadyAtTarget) {
    return state;
  }

  return {
    ...state,
    currentPly: clampedPly,
    exploration: EMPTY_EXPLORATION_STATE,
    pendingPromotion: null,
  };
}

function stepToPreviousMove(state: ChessGameState): ChessGameState {
  if (state.exploration.past.length > 0) {
    return undoExploration(state);
  }

  return navigateToPly(state, state.currentPly - 1);
}

function stepToNextMove(state: ChessGameState): ChessGameState {
  if (isExplorationSessionActive(state.exploration)) {
    return state.exploration.future.length > 0 ? redoExploration(state) : state;
  }

  const canRedoFromStandalonePosition = state.moves.length === 0 && state.exploration.future.length > 0;
  if (canRedoFromStandalonePosition) {
    return redoExploration(state);
  }

  return navigateToPly(state, state.currentPly + 1);
}

function advanceFromInitialPosition(state: ChessGameState): ChessGameState {
  const shouldAdvanceToFirstMove = state.currentPly === 0 && state.moves.length > 0;
  return shouldAdvanceToFirstMove ? navigateToPly(state, 1) : state;
}

function undoExploration(state: ChessGameState): ChessGameState {
  if (state.exploration.past.length === 0) {
    return state;
  }

  return {
    ...state,
    exploration: undoExplorationStep(state.exploration),
    pendingPromotion: null,
  };
}

function redoExploration(state: ChessGameState): ChessGameState {
  if (state.exploration.future.length === 0) {
    return state;
  }

  return {
    ...state,
    exploration: redoExplorationStep(state.exploration),
    pendingPromotion: null,
  };
}

function resetExploration(state: ChessGameState): ChessGameState {
  const hasNothingToReset = !hasExplorationHistory(state.exploration) && state.pendingPromotion === null;
  if (hasNothingToReset) {
    return state;
  }

  return {
    ...state,
    exploration: EMPTY_EXPLORATION_STATE,
    pendingPromotion: null,
    boardSyncVersion: state.pendingPromotion ? state.boardSyncVersion + 1 : state.boardSyncVersion,
  };
}

function flipBoardOrientation(state: ChessGameState): ChessGameState {
  return {
    ...state,
    boardOrientation: state.boardOrientation === "white" ? "black" : "white",
  };
}

function handleUserBoardMove(state: ChessGameState, orig: string, dest: string): ChessGameState {
  const currentFen = selectCurrentFen(state);
  const promotionAttempt = detectPawnPromotionAttempt(currentFen, orig, dest);
  if (promotionAttempt) {
    return {
      ...state,
      pendingPromotion: promotionAttempt,
    };
  }

  return applyResolvedUserMove(state, orig, dest);
}

function confirmPendingPromotion(state: ChessGameState, promotionPiece: PromotionChoicePiece): ChessGameState {
  if (!state.pendingPromotion) {
    return state;
  }

  const { orig, dest } = state.pendingPromotion;
  return applyResolvedUserMove(state, orig, dest, promotionPiece);
}

function cancelPendingPromotion(state: ChessGameState): ChessGameState {
  if (!state.pendingPromotion) {
    return state;
  }

  return {
    ...state,
    pendingPromotion: null,
    boardSyncVersion: state.boardSyncVersion + 1,
  };
}

function loadParsedGame(state: ChessGameState, parsed: ParsedChessGame): ChessGameState {
  return {
    isGameLoaded: true,
    sourceFormat: parsed.format,
    metadata: parsed.metadata,
    initialFen: parsed.initialFen,
    moves: parsed.moves,
    currentPly: 0,
    exploration: EMPTY_EXPLORATION_STATE,
    boardOrientation: state.boardOrientation,
    pendingPromotion: null,
    boardSyncVersion: state.boardSyncVersion + 1,
  };
}

function unloadGame(state: ChessGameState): ChessGameState {
  return {
    ...INITIAL_CHESS_GAME_STATE,
    boardOrientation: state.boardOrientation,
    boardSyncVersion: state.boardSyncVersion + 1,
  };
}

function applyResolvedUserMove(
  state: ChessGameState,
  orig: string,
  dest: string,
  promotionPiece?: PromotionChoicePiece
): ChessGameState {
  const nextMainlineMove = state.exploration.past.length === 0 ? state.moves[state.currentPly] : undefined;
  if (matchesMainlineMove(nextMainlineMove, orig, dest, promotionPiece)) {
    return navigateToPly(state, state.currentPly + 1);
  }

  try {
    const chess = new Chess(selectCurrentFen(state));
    const moveResult = chess.move({ from: orig, to: dest, promotion: promotionPiece });
    if (!moveResult) {
      return rejectBoardMove(state);
    }

    return {
      ...state,
      exploration: pushExplorationStep(state.exploration, {
        fen: chess.fen(),
        lastMove: [orig, dest],
        uci: `${moveResult.from}${moveResult.to}${moveResult.promotion ?? ""}`,
      }),
      pendingPromotion: null,
    };
  } catch {
    return rejectBoardMove(state);
  }
}

function rejectBoardMove(state: ChessGameState): ChessGameState {
  return {
    ...state,
    pendingPromotion: null,
    boardSyncVersion: state.boardSyncVersion + 1,
  };
}

function matchesMainlineMove(
  candidateMove: GameMoveDescriptor | undefined,
  orig: string,
  dest: string,
  promotionPiece?: PromotionChoicePiece
): boolean {
  const hasMatchingSquares = candidateMove !== undefined && candidateMove.from === orig && candidateMove.to === dest;
  if (!hasMatchingSquares) {
    return false;
  }

  return promotionPiece ? candidateMove.promotion === promotionPiece : !candidateMove.promotion;
}

function detectPawnPromotionAttempt(
  currentFen: string,
  origin: string,
  destination: string
): PendingPromotionState | null {
  if (!isPromotionDestinationRank(destination)) {
    return null;
  }

  try {
    const chess = new Chess(currentFen);
    const piece = chess.get(origin as Square);
    if (!isPawnReachingPromotionRank(piece, destination)) {
      return null;
    }

    const legalPromotion = chess.move({ from: origin, to: destination, promotion: "q" });
    return legalPromotion ? { orig: origin, dest: destination, color: piece.color } : null;
  } catch {
    return null;
  }
}

function isPromotionDestinationRank(destination: string): boolean {
  return destination[1] === "8" || destination[1] === "1";
}

function isPawnReachingPromotionRank(
  piece: { type: PieceSymbol; color: PlayerColor } | undefined,
  destination: string
): piece is { type: PieceSymbol; color: PlayerColor } {
  if (!piece || piece.type !== "p") {
    return false;
  }

  return (piece.color === "w" && destination[1] === "8") || (piece.color === "b" && destination[1] === "1");
}
