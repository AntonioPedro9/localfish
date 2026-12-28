import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { app } from "electron";

const PRODUCTION_RENDERER_RELATIVE_PATH = "out/renderer/index.html";

export function resolveDevRendererUrl(): string | null {
  if (app.isPackaged) {
    return null;
  }

  const devServerUrl = process.env.ELECTRON_RENDERER_URL?.trim();
  return devServerUrl ? devServerUrl : null;
}

export function resolveProductionRendererFilePath(): string {
  const appPath = typeof app?.getAppPath === "function" ? app.getAppPath() : "";
  if (appPath) {
    return join(appPath, PRODUCTION_RENDERER_RELATIVE_PATH);
  }

  return join(__dirname, "../renderer/index.html");
}

export function resolveProductionRendererUrl(): string {
  return pathToFileURL(resolveProductionRendererFilePath()).href;
}
