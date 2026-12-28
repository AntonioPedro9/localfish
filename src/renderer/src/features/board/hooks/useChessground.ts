import { useEffect, useEffectEvent, useRef } from "react";
import { Chessground } from "@lichess-org/chessground";

import type { RefObject } from "react";
import type { Api as ChessgroundApi } from "@lichess-org/chessground/api";
import type { Config as ChessgroundConfig } from "@lichess-org/chessground/config";
import type { DrawShape } from "@lichess-org/chessground/draw";
import type * as cg from "@lichess-org/chessground/types";
import type { BoardOrientation } from "@shared/types/chess";

interface BoardSyncParams {
  fen: string;
  orientation: BoardOrientation;
  turnColor: cg.Color;
  isInCheck: boolean;
  resolvedLastMove: cg.Key[] | undefined;
  legalDests: Map<cg.Key, cg.Key[]>;
  isInteractionLocked: boolean;
}

interface UseChessgroundParams extends BoardSyncParams {
  autoShapes: DrawShape[];
  syncVersion: number;
  onUserMove: (orig: string, dest: string) => void;
}

interface UseChessgroundResult {
  boardContainerRef: RefObject<HTMLDivElement | null>;
}

export function useChessground({
  fen,
  orientation,
  turnColor,
  isInCheck,
  legalDests,
  resolvedLastMove,
  autoShapes,
  isInteractionLocked,
  syncVersion,
  onUserMove,
}: UseChessgroundParams): UseChessgroundResult {
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const cgApiRef = useRef<ChessgroundApi | null>(null);
  const lastAppliedAutoShapesRef = useRef<DrawShape[] | null>(null);

  const syncParams: BoardSyncParams = {
    fen,
    orientation,
    turnColor,
    isInCheck,
    resolvedLastMove,
    legalDests,
    isInteractionLocked,
  };

  const handleUserMove = useEffectEvent((orig: string, dest: string) => {
    onUserMove(orig, dest);
  });

  const mountChessground = useEffectEvent((container: HTMLDivElement): ChessgroundApi => {
    const api = Chessground(
      container,
      createInitialChessgroundConfig(syncParams, autoShapes, (orig, dest) => handleUserMove(orig, dest))
    );

    cgApiRef.current = api;
    lastAppliedAutoShapesRef.current = autoShapes;
    return api;
  });

  const syncChessgroundState = useEffectEvent((api: ChessgroundApi) => {
    synchronizeBoard(api, syncParams, autoShapes);
    lastAppliedAutoShapesRef.current = autoShapes;
  });

  useEffect(() => {
    const container = boardContainerRef.current;
    if (!container) {
      return;
    }

    const api = mountChessground(container);

    return () => {
      api.destroy();
      cgApiRef.current = null;
      lastAppliedAutoShapesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const api = cgApiRef.current;
    if (!api) {
      return;
    }

    syncChessgroundState(api);
  }, [fen, isInCheck, isInteractionLocked, legalDests, orientation, resolvedLastMove, syncVersion, turnColor]);

  useEffect(() => {
    if (lastAppliedAutoShapesRef.current === autoShapes) {
      return;
    }

    lastAppliedAutoShapesRef.current = autoShapes;
    cgApiRef.current?.setAutoShapes(autoShapes);
  }, [autoShapes]);

  useContainerResizeObserver(boardContainerRef, () => cgApiRef.current?.redrawAll());

  return { boardContainerRef };
}

function createInitialChessgroundConfig(
  params: BoardSyncParams,
  autoShapes: DrawShape[],
  onMove: (orig: string, dest: string) => void
): ChessgroundConfig {
  return {
    ...buildSharedChessgroundConfig(params),
    coordinates: true,
    animation: { enabled: true, duration: 180 },
    highlight: { lastMove: true, check: true },
    movable: {
      ...buildMovableConfig(params),
      events: { after: onMove },
    },
    drawable: { enabled: !params.isInteractionLocked, visible: true, autoShapes },
  };
}

function synchronizeBoard(api: ChessgroundApi, params: BoardSyncParams, autoShapes: DrawShape[]): void {
  api.set({
    ...buildSharedChessgroundConfig(params),
    selected: undefined,
    movable: buildMovableConfig(params),
    drawable: { enabled: !params.isInteractionLocked, autoShapes },
  });
}

function buildSharedChessgroundConfig(params: BoardSyncParams) {
  return {
    fen: params.fen,
    orientation: params.orientation,
    turnColor: params.turnColor,
    viewOnly: false,
    check: params.isInCheck,
    lastMove: params.resolvedLastMove,
  };
}

function buildMovableConfig(params: BoardSyncParams) {
  return {
    free: false,
    color: params.isInteractionLocked ? undefined : params.turnColor,
    dests: params.isInteractionLocked ? new Map() : params.legalDests,
    showDests: true,
    rookCastle: true,
  };
}

function useContainerResizeObserver(targetRef: RefObject<HTMLDivElement | null>, onResize: () => void): void {
  const handleContainerResize = useEffectEvent(() => {
    onResize();
  });

  useEffect(() => {
    const container = targetRef.current;
    if (!container || typeof ResizeObserver === "undefined") {
      return;
    }

    let frameId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
      frameId = requestAnimationFrame(() => {
        frameId = null;
        handleContainerResize();
      });
    });

    observer.observe(container);
    return () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
      observer.disconnect();
    };
  }, [targetRef]);
}
