import { ipcMain } from "electron";

import { IPC_CHANNELS } from "@shared/constants/ipcChannels";
import { createAppError, serializeErrorForIpc } from "@shared/errors";

import { isAllowedInternalNavigation } from "../security/urlSecurityUtils";
import { assertValidGameReviewRequest, assertValidLiveAnalysisRequest } from "./ipcValidators";

import type { IpcMainInvokeEvent } from "electron";
import type { IpcEventChannel, IpcEventContracts, IpcInvokeChannel, IpcInvokeContracts } from "@shared/types/ipc";
import type { StockfishEngineService } from "../analysis/stockfishEngineService";

type TypedIpcInvokeHandler<C extends IpcInvokeChannel> = (
  event: IpcMainInvokeEvent,
  ...args: unknown[]
) => Promise<IpcInvokeContracts[C]["result"]> | IpcInvokeContracts[C]["result"];

export function registerIpcHandlers(engineService: StockfishEngineService): void {
  registerSafeIpcHandler(IPC_CHANNELS.ENGINE_START_ANALYSIS, (event, request: unknown) => {
    const validatedRequest = assertValidLiveAnalysisRequest(request);
    engineService.startLiveAnalysis(
      validatedRequest,
      (snapshot) => sendIfAlive(event, IPC_CHANNELS.ENGINE_ANALYSIS_UPDATE, snapshot),
      (message, code, params) =>
        sendIfAlive(event, IPC_CHANNELS.ENGINE_ANALYSIS_ERROR, { jobId: validatedRequest.jobId, code, params, message })
    );
  });

  registerSafeIpcHandler(IPC_CHANNELS.ENGINE_STOP_ANALYSIS, () => engineService.stopLiveAnalysis());
  registerSafeIpcHandler(IPC_CHANNELS.ENGINE_RESET_GAME, () => engineService.resetGameEngineState());

  registerSafeIpcHandler(IPC_CHANNELS.ENGINE_REVIEW_GAME, async (event, request: unknown) => {
    const validatedRequest = assertValidGameReviewRequest(request);
    return engineService.reviewGame(validatedRequest, (progress) =>
      sendIfAlive(event, IPC_CHANNELS.ENGINE_REVIEW_PROGRESS, progress)
    );
  });

  registerSafeIpcHandler(IPC_CHANNELS.ENGINE_STOP_REVIEW, () => engineService.stopGameReview());
}

function registerSafeIpcHandler<C extends IpcInvokeChannel>(channel: C, handler: TypedIpcInvokeHandler<C>): void {
  ipcMain.removeHandler(channel);
  ipcMain.handle(channel, (event, ...args) => {
    try {
      assertTrustedIpcSender(event);
      const result = handler(event, ...args);
      if (result instanceof Promise) {
        return result.catch((error: unknown) => {
          throw serializeErrorForIpc(error);
        });
      }
      return result;
    } catch (error) {
      throw serializeErrorForIpc(error);
    }
  });
}

function assertTrustedIpcSender(event: IpcMainInvokeEvent): void {
  const senderFrame = event.senderFrame;
  const isMainFrame = senderFrame !== null && senderFrame === event.sender.mainFrame;
  const senderUrl = senderFrame?.url ?? "";
  const isTrustedSender = isMainFrame && senderUrl.length > 0 && isAllowedInternalNavigation(senderUrl);

  if (!isTrustedSender) {
    throw createAppError("IPC_UNAUTHORIZED_SENDER");
  }
}

function sendIfAlive<C extends IpcEventChannel>(
  event: IpcMainInvokeEvent,
  channel: C,
  payload: IpcEventContracts[C]
): void {
  if (!event.sender.isDestroyed()) {
    event.sender.send(channel, payload);
  }
}
