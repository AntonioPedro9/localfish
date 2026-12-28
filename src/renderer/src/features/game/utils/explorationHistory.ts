interface ExplorationStep {
  readonly fen: string;
  readonly lastMove: [string, string];
  readonly uci: string;
}

export interface ExplorationState {
  readonly past: readonly ExplorationStep[];
  readonly future: readonly ExplorationStep[];
}

export const EMPTY_EXPLORATION_STATE: ExplorationState = Object.freeze({
  past: [],
  future: [],
});

export function pushExplorationStep(state: ExplorationState, step: ExplorationStep): ExplorationState {
  return { past: [...state.past, step], future: [] };
}

export function undoExplorationStep(state: ExplorationState): ExplorationState {
  if (state.past.length === 0) {
    return state;
  }

  const removedStep = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    future: [removedStep, ...state.future],
  };
}

export function redoExplorationStep(state: ExplorationState): ExplorationState {
  if (state.future.length === 0) {
    return state;
  }

  const [restoredStep, ...remainingFuture] = state.future;
  return {
    past: [...state.past, restoredStep],
    future: remainingFuture,
  };
}

export function getCurrentExplorationStep(state: ExplorationState): ExplorationStep | null {
  return state.past.length > 0 ? state.past[state.past.length - 1] : null;
}

export function isExplorationSessionActive(state: ExplorationState): boolean {
  return state.past.length > 0;
}

export function hasExplorationHistory(state: ExplorationState): boolean {
  return state.past.length > 0 || state.future.length > 0;
}
