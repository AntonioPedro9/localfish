import type { AnalysisDepthPreset } from "../types/analysis";

export const ANALYSIS_DEPTH_PRESETS: readonly AnalysisDepthPreset[] = ["fast", "balanced", "deep"];

export const DEFAULT_ANALYSIS_DEPTH_PRESET: AnalysisDepthPreset = "balanced";

export const DEPTH_BY_ANALYSIS_PRESET: Readonly<Record<AnalysisDepthPreset, number>> = {
  fast: 12,
  balanced: 15,
  deep: 18,
};

export function resolveAnalysisDepth(preset: AnalysisDepthPreset = DEFAULT_ANALYSIS_DEPTH_PRESET): number {
  return DEPTH_BY_ANALYSIS_PRESET[preset];
}

export function isAnalysisDepthPreset(value: unknown): value is AnalysisDepthPreset {
  return value === "fast" || value === "balanced" || value === "deep";
}
