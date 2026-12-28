import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import stockfishManifest from "../src/shared/constants/stockfishManifest.json" with { type: "json" };

const STOCKFISH_MANIFEST = stockfishManifest;

const PROJECT_ROOT_DIR = path.resolve(import.meta.dirname, "..");
const RESOURCES_DIR = path.resolve(PROJECT_ROOT_DIR, STOCKFISH_MANIFEST.resourcesDir);
const VERSIONS_FILE = path.resolve(RESOURCES_DIR, ".stockfish-version.json");
const UNUSED_ARCHIVE_SUBDIRS = ["src", "wiki", "scripts"];
const POSIX_EXECUTABLE_MODE = 0o755;

async function main() {
  const { force, platform } = parseArgs({
    options: { force: { type: "boolean", default: false }, platform: { type: "string" } },
  }).values;

  const { releaseTag } = STOCKFISH_MANIFEST;
  const installedVersions = readInstalledVersions();
  let hasUpdates = false;

  for (const target of resolveTargets(platform)) {
    const executablePath = path.resolve(RESOURCES_DIR, target.relativeDir, target.executableSubpath);
    const isAlreadyInstalled = !force && isTargetInstalled(target, executablePath, installedVersions, releaseTag);
    if (isAlreadyInstalled) {
      console.log(`[stockfish] ${target.label}: already installed (${releaseTag})`);
      continue;
    }

    installedVersions[target.key] = await installTarget(target, executablePath);
    if (target.legacyKey) {
      delete installedVersions[target.legacyKey];
    }
    hasUpdates = true;
  }

  if (hasUpdates) {
    fs.mkdirSync(RESOURCES_DIR, { recursive: true });
    fs.writeFileSync(VERSIONS_FILE, `${JSON.stringify(installedVersions, null, 2)}\n`);
  }
}

async function installTarget(target, executablePath) {
  const { repository, releaseTag } = STOCKFISH_MANIFEST;
  const downloadUrl = buildDownloadUrl(repository, releaseTag, target.assetName);

  console.log(`[stockfish] ${target.label}: downloading ${target.assetName} (${releaseTag})...`);
  const archiveBytes = await downloadArchive(downloadUrl, target.assetName);
  const actualSha256 = createHash("sha256").update(archiveBytes).digest("hex");
  const verifiedSha256 = assertValidSha256(actualSha256, target.sha256, target.assetName);

  extractArchive(archiveBytes, target);
  prepareExecutable(executablePath, target.isExecutable);
  console.log(`[stockfish] ${target.label}: installed at ${path.relative(PROJECT_ROOT_DIR, executablePath)}`);

  return {
    version: releaseTag,
    asset: target.assetName,
    sha256: verifiedSha256,
    downloadedAt: new Date().toISOString(),
  };
}

async function downloadArchive(downloadUrl, assetName) {
  const response = await fetch(downloadUrl, { headers: { "User-Agent": "localfish" } });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while downloading ${assetName}`);
  }
  return response.bytes();
}

function extractArchive(archiveBytes, target) {
  const targetDir = path.resolve(RESOURCES_DIR, target.relativeDir);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "stockfish-"));

  try {
    const archivePath = path.join(tempDir, target.assetName);
    fs.writeFileSync(archivePath, archiveBytes);
    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.mkdirSync(targetDir, { recursive: true });
    unpackArchive(archivePath, targetDir, target.archiveType);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  for (const subdir of UNUSED_ARCHIVE_SUBDIRS) {
    fs.rmSync(path.resolve(targetDir, "stockfish", subdir), { recursive: true, force: true });
  }
}

function unpackArchive(archivePath, destinationDir, archiveType) {
  const shouldUseUnzip = archiveType === "zip" && process.platform !== "win32";
  if (shouldUseUnzip) {
    execFileSync("unzip", ["-o", "-q", archivePath, "-d", destinationDir], { stdio: "pipe" });
    return;
  }

  const tarFlags = archiveType === "tar.gz" ? "-xzf" : "-xf";
  execFileSync("tar", [tarFlags, archivePath, "-C", destinationDir], { stdio: "pipe" });
}

function prepareExecutable(executablePath, requiresExecutePermission) {
  if (!hasNonEmptyFile(executablePath)) {
    throw new Error(`Binary not found after extraction: ${path.relative(PROJECT_ROOT_DIR, executablePath)}`);
  }
  if (requiresExecutePermission) {
    fs.chmodSync(executablePath, POSIX_EXECUTABLE_MODE);
  }
}

function resolveTargets(platformArg) {
  const requestedPlatform = platformArg || "current";
  if (requestedPlatform === "all") {
    return STOCKFISH_MANIFEST.targets;
  }

  const matchedTarget = findTargetForPlatform(requestedPlatform, process.platform, process.arch);
  if (!matchedTarget) {
    throw new Error(`Invalid or unsupported platform: ${requestedPlatform} (${process.platform}-${process.arch})`);
  }
  return [matchedTarget];
}

function findTargetForPlatform(requestedPlatform, currentOs, currentArch) {
  const { targets } = STOCKFISH_MANIFEST;
  const findByOsAndArch = (osName) =>
    targets.find((target) => target.os === osName && target.arches.includes(currentArch));

  if (requestedPlatform === "current") {
    return findByOsAndArch(currentOs);
  }

  return (
    targets.find((target) => target.key === requestedPlatform) ??
    findByOsAndArch(requestedPlatform) ??
    targets.find((target) => target.os === requestedPlatform)
  );
}

function buildDownloadUrl(repository, releaseTag, assetName) {
  return `https://github.com/${repository}/releases/download/${encodeURIComponent(releaseTag)}/${encodeURIComponent(assetName)}`;
}

function assertValidSha256(actualDigest, expectedDigest, assetName) {
  const actual = normalizeSha256(actualDigest);
  const expected = normalizeSha256(expectedDigest);
  const isValidDigest = expected.length > 0 && actual === expected;
  if (!isValidDigest) {
    throw new Error(
      `Invalid SHA-256 for "${assetName}" (expected: ${expected || "not configured"}, received: ${actual})`
    );
  }
  return actual;
}

function isTargetInstalled(target, executablePath, installedVersions, expectedTag) {
  const installedRecord =
    installedVersions[target.key] ?? (target.legacyKey ? installedVersions[target.legacyKey] : undefined);
  const expectedSha256 = normalizeSha256(target.sha256);
  const hasMatchingVersion =
    installedRecord?.version === expectedTag &&
    expectedSha256.length > 0 &&
    normalizeSha256(installedRecord.sha256) === expectedSha256;

  return hasMatchingVersion && hasNonEmptyFile(executablePath);
}

function normalizeSha256(digest) {
  return typeof digest === "string" ? digest.trim().toLowerCase() : "";
}

function readInstalledVersions() {
  try {
    const parsed = JSON.parse(fs.readFileSync(VERSIONS_FILE, "utf-8"));
    const isPlainRecord = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed);
    return isPlainRecord ? parsed : {};
  } catch {
    return {};
  }
}

function hasNonEmptyFile(filePath) {
  const fileStats = fs.statSync(filePath, { throwIfNoEntry: false });
  return Boolean(fileStats?.isFile() && fileStats.size > 0);
}

main().catch((error) => {
  console.error(`[stockfish] Error: ${error.message}`);
  process.exit(1);
});
