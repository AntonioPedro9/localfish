import { useEffect, useEffectEvent } from "react";

interface UseChessShortcutsParams {
  isEnabled: boolean;
  onGoToPrevious: () => void;
  onGoToNext: () => void;
  onGoToFirst: () => void;
  onGoToLast: () => void;
  onFlipBoard: () => void;
  onUndoExploration: () => void;
  onRedoExploration: () => void;
  onEscape: () => void;
}

export function useChessShortcuts(params: UseChessShortcutsParams): void {
  const handleShortcutKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (isUserFocusingInputElement() || isModalDialogOpen()) {
      return;
    }

    const normalizedKey = event.key.toLowerCase();

    if (isPrimaryModifierShortcut(event)) {
      handleModifierShortcut(event, normalizedKey, params);
      return;
    }

    if (event.altKey) {
      return;
    }

    handleNavigationShortcut(event, normalizedKey, params);
  });

  useEffect(() => {
    if (!params.isEnabled) {
      return;
    }

    const listener = (event: KeyboardEvent) => handleShortcutKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [params.isEnabled]);
}

function isPrimaryModifierShortcut(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey;
}

function handleModifierShortcut(event: KeyboardEvent, key: string, handlers: UseChessShortcutsParams): void {
  const isUndo = key === "z" && !event.shiftKey;
  const isRedo = key === "y" || (key === "z" && event.shiftKey);

  if (isUndo) {
    event.preventDefault();
    handlers.onUndoExploration();
  } else if (isRedo) {
    event.preventDefault();
    handlers.onRedoExploration();
  }
}

function handleNavigationShortcut(event: KeyboardEvent, key: string, handlers: UseChessShortcutsParams): void {
  const actionByKey: Record<string, (() => void) | undefined> = {
    arrowleft: handlers.onGoToPrevious,
    arrowright: handlers.onGoToNext,
    home: handlers.onGoToFirst,
    end: handlers.onGoToLast,
    f: handlers.onFlipBoard,
    escape: handlers.onEscape,
  };

  const action = actionByKey[key];
  if (action) {
    event.preventDefault();
    action();
  }
}

function isUserFocusingInputElement(): boolean {
  const activeElement = document.activeElement;
  if (!activeElement) {
    return false;
  }

  return (
    activeElement instanceof HTMLInputElement ||
    activeElement instanceof HTMLTextAreaElement ||
    activeElement instanceof HTMLSelectElement ||
    (activeElement instanceof HTMLElement && activeElement.isContentEditable) ||
    activeElement.getAttribute("role") === "textbox"
  );
}

function isModalDialogOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
}
