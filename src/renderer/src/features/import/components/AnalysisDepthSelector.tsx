import {
  ANALYSIS_DEPTH_PRESETS,
  DEPTH_BY_ANALYSIS_PRESET,
  isAnalysisDepthPreset,
} from "@shared/constants/analysisPresets";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/ToggleGroup";
import { useI18n } from "@/i18n";

import type { AnalysisDepthPreset } from "@shared/types/analysis";

interface AnalysisDepthSelectorProps {
  selectedPreset: AnalysisDepthPreset;
  disabled?: boolean;
  onSelectPreset: (preset: AnalysisDepthPreset) => void;
}

export function AnalysisDepthSelector({
  selectedPreset,
  disabled = false,
  onSelectPreset,
}: AnalysisDepthSelectorProps) {
  const { t } = useI18n();

  const handleValueChange = (nextValue: string) => {
    if (isAnalysisDepthPreset(nextValue)) {
      onSelectPreset(nextValue);
    }
  };

  return (
    <ToggleGroup
      type="single"
      value={selectedPreset}
      onValueChange={handleValueChange}
      disabled={disabled}
      aria-label={t.importDialog.depthSelectorAriaLabel}
      className="grid w-full select-none grid-cols-3 gap-0 rounded-md bg-surface-subtle shadow-sm"
    >
      {ANALYSIS_DEPTH_PRESETS.map((preset) => {
        const depth = DEPTH_BY_ANALYSIS_PRESET[preset];

        return (
          <ToggleGroupItem
            key={preset}
            value={preset}
            className="h-9 w-full rounded-none border-border-subtle px-3 text-xs text-muted-foreground first:rounded-l-md last:rounded-r-md [&:not(:first-child)]:border-l-0"
          >
            <span>{t.importDialog.depthPresets[preset]}</span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground/80">
              ({t.importDialog.depthAbbreviation(depth)})
            </span>
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
