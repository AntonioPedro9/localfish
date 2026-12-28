import { hasValidPgnTagValue } from "./pgnSanitizer";

import type { Chess } from "chess.js";

const CLOCK_ANNOTATION_PATTERN = /\[%clk\s+([0-9]+:[0-9]{1,2}(?::[0-9]{1,2})?(?:\.[0-9]+)?)\]/i;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;
const CORRESPONDENCE_MIN_SECONDS = 86400;

export function buildClockMapFromComments(chess: Chess): Map<string, string> {
  const clocks = new Map<string, string>();
  for (const entry of chess.getComments()) {
    const match = entry.comment.match(CLOCK_ANNOTATION_PATTERN);
    const normalized = match ? formatNormalizedClockLabel(match[1]) : null;
    if (normalized) {
      clocks.set(entry.fen, normalized);
    }
  }
  return clocks;
}

export function parseTimeControlInitialClock(rawTimeControl?: string): string | undefined {
  if (!hasValidPgnTagValue(rawTimeControl)) {
    return undefined;
  }

  const firstPeriod = rawTimeControl.trim().split(":")[0]?.trim() ?? "";
  return parseMultiStageTimeControl(firstPeriod) ?? parseStandardTimeControl(firstPeriod);
}

function parseMultiStageTimeControl(period: string): string | undefined {
  const multiStageMatch = period.match(/^(\d+)\/(\d+)(?:\+\d+)?$/);
  if (!multiStageMatch) {
    return undefined;
  }

  const movesPerPeriod = Number.parseInt(multiStageMatch[1], 10);
  const periodSeconds = Number.parseInt(multiStageMatch[2], 10);
  const isCorrespondence = movesPerPeriod === 1 && periodSeconds >= CORRESPONDENCE_MIN_SECONDS;
  const isValidPeriodClock = !isCorrespondence && Number.isFinite(periodSeconds) && periodSeconds > 0;
  return isValidPeriodClock ? formatTotalSecondsClock(periodSeconds) : undefined;
}

function parseStandardTimeControl(period: string): string | undefined {
  const standardMatch = period.match(/^(\d+)(?:\+\d+)?$/);
  const baseSeconds = standardMatch ? Number.parseInt(standardMatch[1], 10) : 0;
  return Number.isFinite(baseSeconds) && baseSeconds > 0 ? formatTotalSecondsClock(baseSeconds) : undefined;
}

function formatNormalizedClockLabel(rawClock: string): string | null {
  const withoutFraction = rawClock.split(".")[0] ?? rawClock;
  const segments = withoutFraction.split(":").map((segment) => Number.parseInt(segment, 10));
  const hasInvalidSegment = segments.some((segment) => !Number.isFinite(segment) || segment < 0);
  if (hasInvalidSegment) {
    return null;
  }

  if (segments.length === 3) {
    return formatTotalSecondsClock(segments[0] * SECONDS_PER_HOUR + segments[1] * SECONDS_PER_MINUTE + segments[2]);
  }
  if (segments.length === 2) {
    return formatTotalSecondsClock(segments[0] * SECONDS_PER_MINUTE + segments[1]);
  }
  return null;
}

function formatTotalSecondsClock(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((safeSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = String(safeSeconds % SECONDS_PER_MINUTE).padStart(2, "0");

  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
