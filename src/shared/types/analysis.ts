import type { MoveClassification, PlayerColor } from "./chess";

export type AnalysisDepthPreset = "fast" | "balanced" | "deep";

export interface EngineScore {
  type: "cp" | "mate";
  value: number;
  isTerminalMate?: boolean;
}

export interface EnginePrincipalVariation {
  multipv: number;
  score: EngineScore;
  pvUciMoves: string[];
}

export interface EngineAnalysisSnapshot {
  fen: string;
  bestMoveUci: string | null;
  lines: EnginePrincipalVariation[];
  jobId?: number;
}

export interface ReviewedMoveAnalysis {
  ply: number;
  color: PlayerColor;
  playedUci: string;
  scoreAfter: EngineScore;
  centipawnLoss: number;
  accuracy: number;
  classification: MoveClassification;
  snapshotAfter?: EngineAnalysisSnapshot;
}

export interface PlayerReviewStats {
  accuracy: number;
  averageCentipawnLoss: number;
  counts: Record<MoveClassification, number>;
}

export interface GameReviewReport {
  initialScore?: EngineScore;
  initialSnapshot?: EngineAnalysisSnapshot;
  moves: ReviewedMoveAnalysis[];
  whiteStats: PlayerReviewStats;
  blackStats: PlayerReviewStats;
}
