import { normalizeFenString } from "@shared/utils/chessMoveUtils";
import { LruCache } from "@shared/utils/lruCache";

import type { EngineAnalysisSnapshot, EnginePrincipalVariation } from "@shared/types/analysis";

export interface PositionEvaluationCacheKeyParams {
  fen: string;
  initialFen?: string;
  movesUci?: readonly string[];
  depth: number;
  multiPv: number;
}

const DEFAULT_EVALUATION_CACHE_LIMIT = 512;

export class PositionEvaluationCache {
  private readonly cache = new LruCache<string, EngineAnalysisSnapshot>(DEFAULT_EVALUATION_CACHE_LIMIT);

  public get(params: PositionEvaluationCacheKeyParams, jobId?: number): EngineAnalysisSnapshot | null {
    const key = buildPositionEvaluationCacheKey(params);
    const cached = this.cache.get(key);
    if (!cached) {
      return null;
    }

    return cloneEngineSnapshot(cached, params.fen, jobId);
  }

  public set(params: PositionEvaluationCacheKeyParams, snapshot: EngineAnalysisSnapshot): void {
    if (!isCacheableSnapshot(snapshot)) {
      return;
    }

    const key = buildPositionEvaluationCacheKey(params);
    this.cache.set(key, cloneEngineSnapshot(snapshot));
  }

  public clear(): void {
    this.cache.clear();
  }
}

export function cloneEngineSnapshot(
  snapshot: EngineAnalysisSnapshot,
  fen = snapshot.fen,
  jobId?: number
): EngineAnalysisSnapshot {
  const clonedLines: EnginePrincipalVariation[] = snapshot.lines.map((line) => ({
    multipv: line.multipv,
    score: { ...line.score },
    pvUciMoves: [...line.pvUciMoves],
  }));

  const cloned: EngineAnalysisSnapshot = {
    fen,
    bestMoveUci: snapshot.bestMoveUci,
    lines: clonedLines,
  };

  if (jobId !== undefined) {
    cloned.jobId = jobId;
  }

  return cloned;
}

function buildPositionEvaluationCacheKey(params: PositionEvaluationCacheKeyParams): string {
  const normalizedFen = normalizeFenString(params.fen);
  const historySegment = formatHistoryKeySegment(params.initialFen, params.movesUci);
  return `${params.depth}|${params.multiPv}|${normalizedFen}|${historySegment}`;
}

function isCacheableSnapshot(snapshot: EngineAnalysisSnapshot): boolean {
  return snapshot.lines.length > 0;
}

function formatHistoryKeySegment(initialFen: string | undefined, movesUci: readonly string[] | undefined): string {
  if (!initialFen || !isNonEmptyMoveHistory(movesUci)) {
    return "";
  }

  const normalizedInitialFen = normalizeFenString(initialFen);
  const normalizedMoves = movesUci.map((move) => move.trim().toLowerCase()).join(" ");
  return `${normalizedInitialFen}:${normalizedMoves}`;
}

function isNonEmptyMoveHistory(movesUci: readonly string[] | undefined): movesUci is readonly string[] {
  return Array.isArray(movesUci) && movesUci.length > 0;
}
