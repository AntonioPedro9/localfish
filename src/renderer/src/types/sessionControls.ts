export interface MoveNavigationActions {
  goToPly: (targetPly: number) => void;
  goToFirstMove: () => void;
  goToPreviousMove: () => void;
  goToNextMove: () => void;
  goToLastMove: () => void;
}

export interface ExplorationControls {
  isActive: boolean;
  stepsCount: number;
  canUndo: boolean;
  canRedo: boolean;
  lastMove: [string, string] | null;
  undo: () => void;
  redo: () => void;
  reset: () => void;
}
