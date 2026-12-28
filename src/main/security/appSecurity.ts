import { app, session, shell } from "electron";

import { isAllowedInternalNavigation, isSafeHttpUrl } from "./urlSecurityUtils";

import type { BrowserWindow, RenderProcessGoneDetails } from "electron";

const PRODUCTION_CSP_HEADER =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

interface WindowSecurityCallbacks {
  onRendererReset: () => void;
  onRendererGone?: (details: RenderProcessGoneDetails) => void;
}

export function configureSessionSecurity(): void {
  const defaultSession = session.defaultSession;
  defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  defaultSession.setPermissionCheckHandler(() => false);

  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-attach-webview", (event) => event.preventDefault());
  });

  if (!app.isPackaged) {
    return;
  }

  defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: applyCspResponseHeader(details.responseHeaders, PRODUCTION_CSP_HEADER),
    });
  });
}

export function configureWindowSecurity(window: BrowserWindow, callbacks: WindowSecurityCallbacks): void {
  window.webContents.setWindowOpenHandler((details) => {
    openExternalUrlSafely(details.url);
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event, targetUrl) => {
    if (!isAllowedInternalNavigation(targetUrl)) {
      event.preventDefault();
    }
  });

  window.webContents.on("did-start-loading", callbacks.onRendererReset);
  window.webContents.on("render-process-gone", (_event, details) => {
    callbacks.onRendererReset();
    callbacks.onRendererGone?.(details);
  });
}

function applyCspResponseHeader(
  existingHeaders: Record<string, string[]> | undefined,
  cspPolicy: string
): Record<string, string[]> {
  const sanitizedHeaders: Record<string, string[]> = {};

  if (existingHeaders) {
    for (const [headerName, headerValues] of Object.entries(existingHeaders)) {
      if (headerName.toLowerCase() !== "content-security-policy") {
        sanitizedHeaders[headerName] = headerValues;
      }
    }
  }

  sanitizedHeaders["Content-Security-Policy"] = [cspPolicy];
  return sanitizedHeaders;
}

function openExternalUrlSafely(rawUrl: string): void {
  if (isSafeHttpUrl(rawUrl)) {
    void shell.openExternal(rawUrl);
  }
}
