import { join } from "node:path";
import { BrowserWindow, screen } from "electron";

import { configureWindowSecurity } from "../security/appSecurity";
import { resolveDevRendererUrl, resolveProductionRendererFilePath } from "./rendererEntryResolver";

import type { RenderProcessGoneDetails } from "electron";

interface CreateMainWindowCallbacks {
  onClosed: (window: BrowserWindow) => void;
  onRendererReset: () => void;
  onRendererGone?: (window: BrowserWindow, details: RenderProcessGoneDetails) => void;
}

interface InitialWindowBounds {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  shouldStartMaximized: boolean;
}

const DEFAULT_WINDOW_WIDTH = 1440;
const DEFAULT_WINDOW_HEIGHT = 900;
const MIN_WINDOW_WIDTH = 1024;
const MIN_WINDOW_HEIGHT = 620;

const MAIN_WINDOW_APPEARANCE = {
  title: "Localfish",
  backgroundColor: "#09090b",
} as const;

export function createMainWindow({
  onClosed,
  onRendererReset,
  onRendererGone,
}: CreateMainWindowCallbacks): BrowserWindow {
  const { width, height, minWidth, minHeight, shouldStartMaximized } = resolveInitialWindowBounds();

  const window = new BrowserWindow({
    ...MAIN_WINDOW_APPEARANCE,
    width,
    height,
    minWidth,
    minHeight,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
    },
  });

  window.once("ready-to-show", () => {
    if (shouldStartMaximized) {
      window.maximize();
    }
    window.show();
  });

  window.on("closed", () => onClosed(window));

  configureWindowSecurity(window, {
    onRendererReset,
    onRendererGone: (details) => onRendererGone?.(window, details),
  });
  configureWindowShortcuts(window);
  loadRendererEntry(window);

  return window;
}

export function loadRendererEntry(window: BrowserWindow): void {
  const devServerUrl = resolveDevRendererUrl();
  if (devServerUrl) {
    void window.loadURL(devServerUrl);
    return;
  }

  void window.loadFile(resolveProductionRendererFilePath());
}

function resolveInitialWindowBounds(): InitialWindowBounds {
  const { width: availableWidth, height: availableHeight } = screen.getPrimaryDisplay().workAreaSize;
  const isCompactDisplay = availableWidth <= DEFAULT_WINDOW_WIDTH || availableHeight <= DEFAULT_WINDOW_HEIGHT;

  return {
    width: Math.min(DEFAULT_WINDOW_WIDTH, availableWidth),
    height: Math.min(DEFAULT_WINDOW_HEIGHT, availableHeight),
    minWidth: Math.min(MIN_WINDOW_WIDTH, availableWidth),
    minHeight: Math.min(MIN_WINDOW_HEIGHT, availableHeight),
    shouldStartMaximized: isCompactDisplay,
  };
}

function configureWindowShortcuts(window: BrowserWindow): void {
  window.webContents.on("before-input-event", (event, input) => {
    const isFullscreenToggle =
      input.type === "keyDown" &&
      !input.isAutoRepeat &&
      input.key === "F11" &&
      !input.alt &&
      !input.control &&
      !input.meta;

    if (!isFullscreenToggle) {
      return;
    }

    event.preventDefault();
    window.setFullScreen(!window.isFullScreen());
  });
}
