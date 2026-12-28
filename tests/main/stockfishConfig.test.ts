import { describe, expect, it } from "vitest";

import { resolveOptimalHashSizeMb } from "@main/engine/stockfishConfig";
import { isAnalysisDepthPreset, resolveAnalysisDepth } from "@shared/constants/analysisPresets";

const GIB = 1024 ** 3;

describe("Stockfish configuration and analysis depth presets", () => {
  it("scales Stockfish hash size across system RAM tiers", () => {
    expect(resolveOptimalHashSizeMb(2 * GIB)).toBe(64);
    expect(resolveOptimalHashSizeMb(4 * GIB)).toBe(128);
    expect(resolveOptimalHashSizeMb(8 * GIB)).toBe(256);
    expect(resolveOptimalHashSizeMb(16 * GIB)).toBe(512);
    expect(resolveOptimalHashSizeMb(32 * GIB)).toBe(1024);
    expect(resolveOptimalHashSizeMb(64 * GIB)).toBe(1024);
  });

  it("resolves fixed analysis depths for fast, balanced, and deep presets", () => {
    expect(resolveAnalysisDepth("fast")).toBe(12);
    expect(resolveAnalysisDepth("balanced")).toBe(15);
    expect(resolveAnalysisDepth("deep")).toBe(18);
    expect(resolveAnalysisDepth()).toBe(15);

    expect(isAnalysisDepthPreset("fast")).toBe(true);
    expect(isAnalysisDepthPreset("balanced")).toBe(true);
    expect(isAnalysisDepthPreset("deep")).toBe(true);
    expect(isAnalysisDepthPreset("ultra")).toBe(false);
  });
});
