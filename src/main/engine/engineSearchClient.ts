import type { AppErrorCode } from "@shared/errors";
import type { EngineAnalysisSnapshot } from "@shared/types/analysis";

export interface SearchExecutionParams {
  fen: string;
  initialFen?: string;
  movesUci?: readonly string[];
  depth: number;
  multiPv: number;
  jobId?: number;
  signal?: AbortSignal;
  onUpdate?: (snapshot: EngineAnalysisSnapshot) => void;
}

export interface EngineSearchClient {
  executeSearch: (params: SearchExecutionParams) => Promise<EngineAnalysisSnapshot>;
  requestStopIfSearching: () => void;
  stopActiveSearch: () => Promise<void>;
  resetNewGame: () => Promise<void>;
  shutdownProcess: () => void;
  dispose: (immediate: boolean) => void;
}

export type SnapshotListener = (snapshot: EngineAnalysisSnapshot) => void;
export type ErrorListener = (message: string, code?: AppErrorCode, params?: Record<string, unknown>) => void;
