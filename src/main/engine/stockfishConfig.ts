import { availableParallelism, totalmem } from "node:os";

import stockfishManifest from "@shared/constants/stockfishManifest.json";

export const DEFAULT_MULTI_PV = 2;

export const POSIX_EXECUTABLE_MODE = 0o755;

export const PLATFORM_ARCH_STOCKFISH_RELATIVE_PATHS: Record<string, string> = buildStockfishRelativePathsByPlatform();

export const UCI_HANDSHAKE_TIMEOUT_MS = 10000;
export const DEFAULT_READY_TIMEOUT_MS = 6000;
export const HALT_SEARCH_TIMEOUT_MS = 2500;
export const PROCESS_GRACEFUL_QUIT_DELAY_MS = 250;
export const PROCESS_FORCE_KILL_DELAY_MS = 1500;

export const MAIN_IPC_ANALYSIS_THROTTLE_MS = 100;
export const MAX_STDERR_BUFFER_LINES = 50;

const BYTES_PER_GIB = 1024 ** 3;
const MINIMUM_ENGINE_HASH_SIZE_MB = 64;
const HASH_SIZE_BY_RAM_GIB_TIERS: readonly { minRamGib: number; hashSizeMb: number }[] = [
  { minRamGib: 32, hashSizeMb: 1024 },
  { minRamGib: 16, hashSizeMb: 512 },
  { minRamGib: 8, hashSizeMb: 256 },
  { minRamGib: 4, hashSizeMb: 128 },
];

export function resolveAvailableThreadCount(): number {
  return Math.max(1, availableParallelism());
}

export function resolveOptimalHashSizeMb(totalMemoryBytes = totalmem()): number {
  const totalRamGib = totalMemoryBytes / BYTES_PER_GIB;
  const matchingTier = HASH_SIZE_BY_RAM_GIB_TIERS.find((tier) => totalRamGib >= tier.minRamGib);
  return matchingTier?.hashSizeMb ?? MINIMUM_ENGINE_HASH_SIZE_MB;
}

function buildStockfishRelativePathsByPlatform(): Record<string, string> {
  const pathsByPlatform: Record<string, string> = {};

  for (const target of stockfishManifest.targets) {
    const relativeBinaryPath = `${stockfishManifest.resourcesDir}/${target.relativeDir}/${target.executableSubpath}`;
    for (const arch of target.arches) {
      pathsByPlatform[`${target.os}-${arch}`] = relativeBinaryPath;
    }
  }

  return pathsByPlatform;
}
