import { USER_FACING_ERROR_CATALOG } from "@shared/errors/errorCatalog";

import type { TranslationDictionary } from "./ptBR";

export const enUS: TranslationDictionary = {
  common: {
    close: "Close",
    languageSelectorLabel: "Select language",
    switchToPortuguese: "Português (Brasil)",
    switchToEnglish: "English (US)",
  },
  errorBoundary: {
    title: "Something went wrong",
    description: "An unexpected rendering error occurred. Reload the application to continue.",
    reloadButton: "Reload Application",
  },
  players: {
    white: "White",
    black: "Black",
    playersHeader: "Players",
  },
  pieces: {
    p: "Pawn",
    b: "Bishop",
    n: "Knight",
    r: "Rook",
    q: "Queen",
  },
  board: {
    workspaceAriaLabel: "Chessboard and game information",
    flipBoardTooltip: "Flip board (F key)",
    flipBoardAriaLabel: "Flip board",
    clockActiveTooltip: "Time remaining (Player's turn)",
    clockWaitingTooltip: "Time remaining (Waiting for move)",
    evaluationTooltip: (label) => `Stockfish evaluation: ${label}`,
    checkmateLabel: "Checkmate",
    promotionDialogTitle: "Promote Pawn",
    promotionDialogDescription: "Choose the piece to promote the pawn to.",
  },
  importDialog: {
    title: "Import Game",
    description: "Paste a game in PGN format or a FEN position.",
    textareaAriaLabel: "PGN notation or FEN position",
    placeholder: `PGN example:
1. e4 e5 2. Nf3 Nc6 3. Bb5 a6

FEN example:
r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3`,
    depthSelectorAriaLabel: "Analysis depth",
    depthAbbreviation: (depth) => `Dep. ${depth}`,
    depthPresets: {
      fast: "Fast",
      balanced: "Balanced",
      deep: "Deep",
    },
    loadingButton: "Loading...",
    submitButton: "Load on Board",
  },
  review: {
    panelAriaLabel: "Game review panel",
    evaluationChartAriaLabel: "Game evaluation chart",
    startInteractiveButton: "Start Review",
    newAnalysisButton: "New Analysis",
    newAnalysisTooltip: "Import another game or FEN position",
    summaryHeaderButton: "Review Summary",
    positionAnalysisHeader: "Position Analysis",
    moveCounter: (currentPly, totalPlies) => `Move ${currentPly}/${totalPlies}`,
    analyzingTitle: "Analyzing game with Stockfish...",
    analyzingProgress: (currentPly, totalPlies, moveSan, percentage) =>
      `Move ${currentPly} of ${totalPlies}${moveSan ? ` (${moveSan})` : ""} — ${percentage}%`,
    progressAriaLabel: "Review progress",
    cancelReviewTooltip: "Cancel review",
    reviewFailedTitle: "Game review failed",
    accuracyLabel: "Accuracy",
    estimatedRatingLabel: "Estimated rating",
    emptyMoveList: "No moves recorded. Play moves on the board to analyze.",
  },
  exploration: {
    label: (stepsCount) => (stepsCount > 1 ? `Free variation (${stepsCount} moves)` : "Free variation"),
    undoTooltip: "Undo variation move (Ctrl+Z)",
    undoAriaLabel: "Undo variation move",
    redoTooltip: "Redo variation move (Ctrl+Y)",
    redoAriaLabel: "Redo variation move",
    resetTooltip: "Reset variation (Esc)",
    resetButton: "Reset",
  },
  navigation: {
    firstMoveTooltip: "Starting position (Home)",
    firstMoveAriaLabel: "Starting position",
    previousMoveTooltip: "Previous move (Left Arrow)",
    previousMoveAriaLabel: "Previous move",
    nextMoveTooltip: "Next move (Right Arrow)",
    nextMoveAriaLabel: "Next move",
    lastMoveTooltip: "Last move (End)",
    lastMoveAriaLabel: "Last move",
  },
  classifications: {
    brilliant: {
      label: "Brilliant",
      description: "An extraordinary tactical resource or sacrifice.",
    },
    great: {
      label: "Great",
      description: "A critical move that finds the only good continuation.",
    },
    book: {
      label: "Book",
      description: "A standard opening theory move.",
    },
    best: {
      label: "Best",
      description: "The #1 move calculated by Stockfish.",
    },
    excellent: {
      label: "Excellent",
      description: "A very strong move with minimal evaluation loss.",
    },
    good: {
      label: "Good",
      description: "A solid move that maintains position balance.",
    },
    inaccuracy: {
      label: "Inaccuracy",
      description: "A small slip that concedes initiative or a slight edge.",
    },
    mistake: {
      label: "Mistake",
      description: "A poor move that significantly hurts the evaluation.",
    },
    miss: {
      label: "Miss",
      description: "Missed a clear winning opportunity or decisive tactic.",
    },
    blunder: {
      label: "Blunder",
      description: "A grave mistake that loses decisive material or the game.",
    },
  },
  errors: USER_FACING_ERROR_CATALOG,
};
