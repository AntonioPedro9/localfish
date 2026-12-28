import { accessSync, chmodSync, constants, existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { app } from "electron";

import { createAppError } from "@shared/errors";

import { PLATFORM_ARCH_STOCKFISH_RELATIVE_PATHS, POSIX_EXECUTABLE_MODE } from "./stockfishConfig";

import type { AppError } from "@shared/errors";

type StockfishBinaryResolution = { isAvailable: true; binaryPath: string } | { isAvailable: false; error: AppError };

export function resolveStockfishBinary(): StockfishBinaryResolution {
  const platformKey = `${process.platform}-${process.arch}`;
  const relativeBinaryPath = PLATFORM_ARCH_STOCKFISH_RELATIVE_PATHS[platformKey];

  if (!relativeBinaryPath) {
    return toUnavailableResolution(createAppError("ENGINE_UNSUPPORTED_PLATFORM", { platformKey }));
  }

  const candidateRoots = getCandidateBaseDirectories();

  for (const rootDir of candidateRoots) {
    const candidatePath = resolve(rootDir, relativeBinaryPath);
    if (!existsSync(candidatePath)) {
      continue;
    }

    const integrityError = validateBinaryFileIntegrity(candidatePath);
    if (integrityError) {
      return toUnavailableResolution(integrityError);
    }

    const permissionError = ensureExecutablePermissionOnPosix(candidatePath, process.platform);
    if (permissionError) {
      return toUnavailableResolution(permissionError);
    }

    return {
      isAvailable: true,
      binaryPath: candidatePath,
    };
  }

  const primaryRoot = candidateRoots[0] ?? process.cwd();
  const fallbackPath = resolve(primaryRoot, relativeBinaryPath);

  return toUnavailableResolution(createAppError("ENGINE_BINARY_NOT_FOUND", { binaryPath: fallbackPath }));
}

function toUnavailableResolution(error: AppError): StockfishBinaryResolution {
  return {
    isAvailable: false,
    error,
  };
}

function getCandidateBaseDirectories(): string[] {
  const resourcesPath = getProcessResourcesPath();
  if (app?.isPackaged) {
    return resourcesPath ? [resourcesPath] : [];
  }

  const directories = new Set<string>([process.cwd(), resolve(__dirname, "../..")]);

  try {
    if (typeof app?.getAppPath === "function") {
      const appPath = app.getAppPath();
      directories.add(appPath);
      directories.add(resolve(appPath, ".."));
    }
  } catch {}

  if (resourcesPath) {
    directories.add(resourcesPath);
  }

  return Array.from(directories);
}

function getProcessResourcesPath(): string | null {
  return typeof process.resourcesPath === "string" && process.resourcesPath.length > 0 ? process.resourcesPath : null;
}

function validateBinaryFileIntegrity(binaryPath: string): AppError | null {
  try {
    const stats = statSync(binaryPath);
    if (!stats.isFile()) {
      return createAppError("ENGINE_BINARY_NOT_A_FILE", { binaryPath });
    }
    if (stats.size <= 0) {
      return createAppError("ENGINE_BINARY_CORRUPTED", { binaryPath });
    }
    return null;
  } catch {
    return createAppError("ENGINE_BINARY_UNREADABLE", { binaryPath });
  }
}

function ensureExecutablePermissionOnPosix(binaryPath: string, platform: NodeJS.Platform): AppError | null {
  const isPosixPlatform = platform === "linux" || platform === "darwin";
  if (!isPosixPlatform) {
    return null;
  }

  if (hasExecuteAccess(binaryPath)) {
    return null;
  }

  try {
    chmodSync(binaryPath, POSIX_EXECUTABLE_MODE);
  } catch {}

  if (!hasExecuteAccess(binaryPath)) {
    return createAppError("ENGINE_BINARY_NOT_EXECUTABLE", { binaryPath });
  }

  return null;
}

function hasExecuteAccess(binaryPath: string): boolean {
  try {
    accessSync(binaryPath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
