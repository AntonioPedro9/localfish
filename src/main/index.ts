import { app, BrowserWindow } from "electron";

import { StockfishEngineService } from "./analysis/stockfishEngineService";
import { registerIpcHandlers } from "./ipc/registerIpcHandlers";
import { configureSessionSecurity } from "./security/appSecurity";
import { configureApplicationMenu } from "./window/configureApplicationMenu";
import { createMainWindow, loadRendererEntry } from "./window/createMainWindow";

import type { RenderProcessGoneDetails } from "electron";

const APP_USER_MODEL_ID = "io.github.antoniopedro9.localfish";
const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;
const MAX_CONSECUTIVE_RENDERER_RELOADS = 2;

let mainWindow: BrowserWindow | null = null;
let consecutiveRendererReloads = 0;
const stockfishEngineService = new StockfishEngineService();

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  bootstrapApplication();
}

function bootstrapApplication(): void {
  if (process.platform === "win32") {
    app.setAppUserModelId(APP_USER_MODEL_ID);
  }

  registerFatalProcessErrorHandlers();
  registerSingleInstanceFocusHandler();
  registerShutdownLifecycleHandlers();

  app
    .whenReady()
    .then(() => {
      configureSessionSecurity();
      configureApplicationMenu();
      registerIpcHandlers(stockfishEngineService);
      mainWindow = openMainWindow();

      app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          mainWindow = openMainWindow();
        }
      });
    })
    .catch((error: unknown) => {
      console.error("[localfish] Fatal error initializing application:", error);
      stockfishEngineService.dispose(true);
      app.quit();
    });
}

function registerSingleInstanceFocusHandler(): void {
  app.on("second-instance", () => {
    const activeWindow = getActiveMainWindow();
    if (!activeWindow) {
      return;
    }

    if (activeWindow.isMinimized()) {
      activeWindow.restore();
    }
    activeWindow.focus();
  });
}

function registerFatalProcessErrorHandlers(): void {
  process.on("uncaughtException", (error) => {
    console.error("[localfish] Uncaught exception in main process:", error);
    stockfishEngineService.dispose(true);
    app.exit(1);
  });

  process.on("unhandledRejection", (reason) => {
    console.error("[localfish] Unhandled promise rejection in main process:", reason);
  });
}

function registerShutdownLifecycleHandlers(): void {
  app.on("before-quit", () => stockfishEngineService.dispose());
  app.on("will-quit", () => stockfishEngineService.dispose(true));

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      stockfishEngineService.dispose();
      app.quit();
      return;
    }
    stockfishEngineService.shutdownEngine();
  });

  for (const signal of SHUTDOWN_SIGNALS) {
    process.on(signal, () => {
      stockfishEngineService.dispose(true);
      app.quit();
    });
  }

  process.on("exit", () => stockfishEngineService.dispose(true));
}

function openMainWindow(): BrowserWindow {
  const createdWindow = createMainWindow({
    onClosed: (closedWindow) => {
      stockfishEngineService.abortAll();
      if (mainWindow === closedWindow) {
        mainWindow = null;
      }
    },
    onRendererReset: () => stockfishEngineService.abortAll(),
    onRendererGone: recoverFromRendererCrash,
  });

  createdWindow.webContents.on("did-finish-load", () => {
    consecutiveRendererReloads = 0;
  });

  return createdWindow;
}

function recoverFromRendererCrash(window: BrowserWindow, details: RenderProcessGoneDetails): void {
  const isUnexpectedRendererExit = details.reason !== "clean-exit" && details.reason !== "killed";
  if (!isUnexpectedRendererExit || window.isDestroyed()) {
    return;
  }

  console.error("[localfish] Renderer process exited unexpectedly:", details);
  if (consecutiveRendererReloads >= MAX_CONSECUTIVE_RENDERER_RELOADS) {
    return;
  }

  consecutiveRendererReloads += 1;
  loadRendererEntry(window);
}

function getActiveMainWindow(): BrowserWindow | null {
  return mainWindow !== null && !mainWindow.isDestroyed() ? mainWindow : null;
}
