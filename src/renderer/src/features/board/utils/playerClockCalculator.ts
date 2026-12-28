import type { GameMoveDescriptor } from "@shared/types/chess";

export interface PlayerClocks {
  whiteClock?: string;
  blackClock?: string;
}

export function calculatePlayerClocks(params: {
  moves: readonly GameMoveDescriptor[];
  currentPly: number;
  initialClock?: string;
}): PlayerClocks {
  const { moves, currentPly, initialClock } = params;
  const hasAnyClockAnnotation = moves.some((move) => Boolean(move.clockAfter));
  if (!hasAnyClockAnnotation && !initialClock) {
    return {};
  }

  let whiteClock = initialClock;
  let blackClock = initialClock;
  const safePly = Number.isFinite(currentPly) ? Math.floor(currentPly) : 0;
  const limit = Math.max(0, Math.min(safePly, moves.length));

  for (let index = 0; index < limit; index += 1) {
    const move = moves[index];
    if (!move.clockAfter) {
      continue;
    }

    if (move.color === "w") {
      whiteClock = move.clockAfter;
    } else {
      blackClock = move.clockAfter;
    }
  }

  return { whiteClock, blackClock };
}
