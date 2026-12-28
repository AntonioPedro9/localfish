import { contextBridge, ipcRenderer } from "electron";

import { IPC_CHANNELS } from "@shared/constants/ipcChannels";

import type {
  IpcEventChannel,
  IpcEventContracts,
  IpcInvokeChannel,
  IpcInvokeContracts,
  LocalfishApi,
} from "@shared/types/ipc";

const localfishApi: LocalfishApi = {
  startLiveAnalysis: (request) => invokeIpcChannel(IPC_CHANNELS.ENGINE_START_ANALYSIS, request),

  stopLiveAnalysis: () => invokeIpcChannel(IPC_CHANNELS.ENGINE_STOP_ANALYSIS),

  resetEngineState: () => invokeIpcChannel(IPC_CHANNELS.ENGINE_RESET_GAME),

  reviewGame: (request) => invokeIpcChannel(IPC_CHANNELS.ENGINE_REVIEW_GAME, request),

  stopGameReview: () => invokeIpcChannel(IPC_CHANNELS.ENGINE_STOP_REVIEW),

  onAnalysisUpdate: (listener) => subscribeToChannel(IPC_CHANNELS.ENGINE_ANALYSIS_UPDATE, listener),

  onAnalysisError: (listener) => subscribeToChannel(IPC_CHANNELS.ENGINE_ANALYSIS_ERROR, listener),

  onReviewProgress: (listener) => subscribeToChannel(IPC_CHANNELS.ENGINE_REVIEW_PROGRESS, listener),
};

contextBridge.exposeInMainWorld("localfishApi", localfishApi);

function invokeIpcChannel<C extends IpcInvokeChannel>(
  channel: C,
  ...args: IpcInvokeContracts[C]["args"]
): Promise<IpcInvokeContracts[C]["result"]> {
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcInvokeContracts[C]["result"]>;
}

function subscribeToChannel<C extends IpcEventChannel>(
  channel: C,
  listener: (payload: IpcEventContracts[C]) => void
): () => void {
  const wrappedListener = (_event: Electron.IpcRendererEvent, payload: IpcEventContracts[C]) => {
    listener(payload);
  };

  ipcRenderer.on(channel, wrappedListener);
  return () => {
    ipcRenderer.removeListener(channel, wrappedListener);
  };
}
