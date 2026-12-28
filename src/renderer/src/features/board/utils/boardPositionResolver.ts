import { Chess } from "chess.js";

import { LruCache } from "@shared/utils/lruCache";

import type * as cg from "@lichess-org/chessground/types";

interface BoardPositionDetails {
  legalDests: cg.Dests;
  isInCheck: boolean;
}

const DEFAULT_BOARD_POSITION_CACHE_LIMIT = 256;

const boardPositionDetailsCache = new LruCache<string, BoardPositionDetails>(DEFAULT_BOARD_POSITION_CACHE_LIMIT);

export function computeBoardPositionDetails(fen: string): BoardPositionDetails {
  const cachedDetails = boardPositionDetailsCache.get(fen);
  if (cachedDetails) {
    return cloneBoardPositionDetails(cachedDetails);
  }

  try {
    const chess = new Chess(fen);
    const isInCheck = chess.inCheck();
    const legalDests = isSinglePositionTerminalDraw(chess)
      ? new Map<cg.Key, cg.Key[]>()
      : collectLegalMoveDestinations(chess);
    const details: BoardPositionDetails = { legalDests, isInCheck };

    boardPositionDetailsCache.set(fen, details);
    return cloneBoardPositionDetails(details);
  } catch {
    return { legalDests: new Map(), isInCheck: false };
  }
}

function cloneBoardPositionDetails(details: BoardPositionDetails): BoardPositionDetails {
  const clonedLegalDests: cg.Dests = new Map();
  for (const [origin, destinations] of details.legalDests) {
    clonedLegalDests.set(origin, [...destinations]);
  }

  return {
    legalDests: clonedLegalDests,
    isInCheck: details.isInCheck,
  };
}

function isSinglePositionTerminalDraw(chess: Chess): boolean {
  return chess.isDrawByFiftyMoves() || chess.isInsufficientMaterial();
}

function collectLegalMoveDestinations(chess: Chess): cg.Dests {
  const legalDests: cg.Dests = new Map();

  for (const move of chess.moves({ verbose: true })) {
    appendUniqueDestination(legalDests, move.from as cg.Key, move.to as cg.Key);
  }

  return legalDests;
}

function appendUniqueDestination(legalDests: cg.Dests, origin: cg.Key, destination: cg.Key): void {
  const destinations = legalDests.get(origin);
  if (!destinations) {
    legalDests.set(origin, [destination]);
    return;
  }

  if (!destinations.includes(destination)) {
    destinations.push(destination);
  }
}
