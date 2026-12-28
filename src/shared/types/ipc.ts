import type { IPC_CHANNELS } from "../constants/ipcChannels";
import type { AppErrorCode } from "../errors";
import type { AnalysisDepthPreset, EngineAnalysisSnapshot, GameReviewReport } from "./analysis";
import type { GameMoveDescriptor } from "./chess";

export interface EngineAnalysisErrorEvent {
  jobId?: number;
  code?: AppErrorCode;
  params?: Record<string, unknown>;
  message: string;
}

export interface LiveAnalysisRequest {
  fen: string;
  initialFen?: string;
  movesUci?: string[];
  depthPreset?: AnalysisDepthPreset;
  jobId?: number;
}

export interface GameReviewRequest {
  initialFen: string;
  moves: GameMoveDescriptor[];
  whiteElo?: string;
  blackElo?: string;
  depthPreset?: AnalysisDepthPreset;
  jobId?: number;
}

export interface GameReviewProgressEvent {
  jobId?: number;
  currentPly: number;
  totalPlies: number;
  percentage: number;
  currentMoveSan: string;
}

export interface IpcInvokeContracts {
  [IPC_CHANNELS.ENGINE_START_ANALYSIS]: { args: [request: LiveAnalysisRequest]; result: void };
  [IPC_CHANNELS.ENGINE_STOP_ANALYSIS]: { args: []; result: void };
  [IPC_CHANNELS.ENGINE_RESET_GAME]: { args: []; result: void };
  [IPC_CHANNELS.ENGINE_REVIEW_GAME]: { args: [request: GameReviewRequest]; result: GameReviewReport };
  [IPC_CHANNELS.ENGINE_STOP_REVIEW]: { args: []; result: void };
}

export interface IpcEventContracts {
  [IPC_CHANNELS.ENGINE_ANALYSIS_UPDATE]: EngineAnalysisSnapshot;
  [IPC_CHANNELS.ENGINE_ANALYSIS_ERROR]: EngineAnalysisErrorEvent;
  [IPC_CHANNELS.ENGINE_REVIEW_PROGRESS]: GameReviewProgressEvent;
}

export type IpcInvokeChannel = keyof IpcInvokeContracts;
export type IpcEventChannel = keyof IpcEventContracts;

export interface LocalfishApi {
  startLiveAnalysis: (request: LiveAnalysisRequest) => Promise<void>;
  stopLiveAnalysis: () => Promise<void>;
  resetEngineState: () => Promise<void>;
  reviewGame: (request: GameReviewRequest) => Promise<GameReviewReport>;
  stopGameReview: () => Promise<void>;
  onAnalysisUpdate: (listener: (snapshot: EngineAnalysisSnapshot) => void) => () => void;
  onAnalysisError: (listener: (event: EngineAnalysisErrorEvent) => void) => () => void;
  onReviewProgress: (listener: (progress: GameReviewProgressEvent) => void) => () => void;
}
