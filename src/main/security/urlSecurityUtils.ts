import { resolveDevRendererUrl, resolveProductionRendererUrl } from "../window/rendererEntryResolver";

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(["https:", "http:"]);

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsedUrl = new URL(rawUrl);
    return ALLOWED_EXTERNAL_PROTOCOLS.has(parsedUrl.protocol);
  } catch {
    return false;
  }
}

export function isAllowedInternalNavigation(targetUrl: string): boolean {
  const devServerUrl = resolveDevRendererUrl();
  if (devServerUrl && isSameOriginUrl(targetUrl, devServerUrl)) {
    return true;
  }

  return isExactProductionRendererEntry(targetUrl);
}

function isSameOriginUrl(targetUrl: string, allowedOriginUrl: string): boolean {
  try {
    const parsedTarget = new URL(targetUrl);
    const parsedAllowed = new URL(allowedOriginUrl);
    return parsedTarget.origin === parsedAllowed.origin;
  } catch {
    return false;
  }
}

function isExactProductionRendererEntry(targetUrl: string): boolean {
  try {
    const parsedTarget = new URL(targetUrl);
    if (parsedTarget.protocol !== "file:") {
      return false;
    }

    const parsedExpected = new URL(resolveProductionRendererUrl());
    return normalizeFileUrlPathname(parsedTarget.pathname) === normalizeFileUrlPathname(parsedExpected.pathname);
  } catch {
    return false;
  }
}

function normalizeFileUrlPathname(pathname: string): string {
  const decodedPathname = decodeURIComponent(pathname).replace(/\/+$/, "");
  return process.platform === "win32" ? decodedPathname.toLowerCase() : decodedPathname;
}
