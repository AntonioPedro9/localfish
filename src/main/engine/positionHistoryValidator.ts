import { Chess } from "chess.js";

import { isValidUciMove, normalizeFenPositionKey, parseUciMove } from "@shared/utils/chessMoveUtils";

import type { EngineAnalysisSnapshot, EngineScore } from "@shared/types/analysis";
import type { PlayerColor } from "@shared/types/chess";

interface PositionEvaluationInput {
  fen: string;
  initialFen?: string;
  movesUci?: readonly string[];
  turn: PlayerColor;
  jobId?: number;
}

interface EvaluatedPositionState {
  terminalSnapshot: EngineAnalysisSnapshot | null;
  hasConsistentHistory: boolean;
}

interface ReplayHistoryCursor {
  initialFen: string;
  movesUci: string[];
  board: Chess;
}

export class PositionHistoryValidator {
  private replayCursor: ReplayHistoryCursor | null = null;

  public evaluate(input: PositionEvaluationInput): EvaluatedPositionState {
    const { fen, initialFen, movesUci, turn, jobId } = input;

    try {
      const { board, hasConsistentHistory, nextCursor } = buildBoardWithValidatedHistory(
        fen,
        initialFen,
        movesUci,
        this.replayCursor
      );
      this.replayCursor = nextCursor;

      if (!board.isGameOver()) {
        return { terminalSnapshot: null, hasConsistentHistory };
      }

      return {
        hasConsistentHistory,
        terminalSnapshot: buildTerminalSnapshot(fen, turn, board.isCheckmate(), jobId),
      };
    } catch {
      this.replayCursor = null;
      return { terminalSnapshot: null, hasConsistentHistory: false };
    }
  }

  public reset(): void {
    this.replayCursor = null;
  }
}

function buildTerminalSnapshot(
  fen: string,
  turn: PlayerColor,
  isCheckmate: boolean,
  jobId?: number
): EngineAnalysisSnapshot {
  const score: EngineScore = isCheckmate
    ? { type: "mate", value: turn === "w" ? -1 : 1, isTerminalMate: true }
    : { type: "cp", value: 0 };

  return {
    fen,
    bestMoveUci: null,
    jobId,
    lines: [{ multipv: 1, score, pvUciMoves: [] }],
  };
}

function buildBoardWithValidatedHistory(
  fen: string,
  initialFen: string | undefined,
  movesUci: readonly string[] | undefined,
  previousCursor: ReplayHistoryCursor | null
): { board: Chess; hasConsistentHistory: boolean; nextCursor: ReplayHistoryCursor | null } {
  if (!initialFen || !isValidReplayMoveList(movesUci)) {
    return { board: new Chess(fen), hasConsistentHistory: false, nextCursor: previousCursor };
  }

  try {
    const { board, startIndex } = prepareReplayBoard(initialFen, movesUci, previousCursor);

    for (let index = startIndex; index < movesUci.length; index += 1) {
      const parsedMove = parseUciMove(movesUci[index]);
      const applied = parsedMove ? board.move(parsedMove) : null;
      if (!applied) {
        return { board: new Chess(fen), hasConsistentHistory: false, nextCursor: null };
      }
    }

    const nextCursor: ReplayHistoryCursor = {
      initialFen,
      movesUci: [...movesUci],
      board,
    };

    const matchesTargetPosition = normalizeFenPositionKey(board.fen()) === normalizeFenPositionKey(fen);
    if (matchesTargetPosition) {
      return { board, hasConsistentHistory: true, nextCursor };
    }

    return { board: new Chess(fen), hasConsistentHistory: false, nextCursor };
  } catch {
    return { board: new Chess(fen), hasConsistentHistory: false, nextCursor: null };
  }
}

function isValidReplayMoveList(movesUci: readonly string[] | undefined): movesUci is readonly string[] {
  return Array.isArray(movesUci) && movesUci.length > 0 && movesUci.every(isValidUciMove);
}

function prepareReplayBoard(
  initialFen: string,
  movesUci: readonly string[],
  previousCursor: ReplayHistoryCursor | null
): { board: Chess; startIndex: number } {
  if (!previousCursor || previousCursor.initialFen !== initialFen) {
    return { board: new Chess(initialFen), startIndex: 0 };
  }

  const sharedPrefixLength = countSharedPrefixLength(previousCursor.movesUci, movesUci);
  const movesToUndo = previousCursor.movesUci.length - sharedPrefixLength;
  const shouldReuseCursor = sharedPrefixLength > 0 && movesToUndo < sharedPrefixLength;

  if (!shouldReuseCursor) {
    return { board: new Chess(initialFen), startIndex: 0 };
  }

  for (let count = 0; count < movesToUndo; count += 1) {
    previousCursor.board.undo();
  }

  return { board: previousCursor.board, startIndex: sharedPrefixLength };
}

function countSharedPrefixLength(first: readonly string[], second: readonly string[]): number {
  const limit = Math.min(first.length, second.length);
  let index = 0;
  while (index < limit && first[index] === second[index]) {
    index += 1;
  }
  return index;
}
