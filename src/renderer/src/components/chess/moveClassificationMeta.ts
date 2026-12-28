import type { MoveClassification } from "@shared/types/chess";

interface MoveClassificationPresentation {
  readonly hexColor: string;
  readonly boardHighlightColor: string;
}

const BOARD_HIGHLIGHT_ALPHA = 0.45;

export const DEFAULT_BOARD_LAST_MOVE_COLOR = "rgba(180, 220, 85, 0.45)";

const MOVE_CLASSIFICATION_COLORS: Record<MoveClassification, string> = {
  brilliant: "#26c2a3",
  great: "#749bbf",
  book: "#d5a47d",
  best: "#81b64c",
  excellent: "#81b64c",
  good: "#95b776",
  inaccuracy: "#f7c631",
  mistake: "#ffa459",
  miss: "#ff7769",
  blunder: "#fa412d",
};

export const MOVE_CLASSIFICATION_META: Record<MoveClassification, MoveClassificationPresentation> =
  buildClassificationMeta(MOVE_CLASSIFICATION_COLORS);

export const HIGHLIGHTED_CHART_CLASSIFICATIONS = new Set<MoveClassification>([
  "brilliant",
  "great",
  "blunder",
  "miss",
  "mistake",
  "inaccuracy",
]);

export function isKnownMoveClassification(classification: MoveClassification): boolean {
  return Object.hasOwn(MOVE_CLASSIFICATION_META, classification);
}

export function hexToRgba(hexColor: string, alpha: number): string {
  const normalizedHex = hexColor.replace(/^#/, "");
  const red = Number.parseInt(normalizedHex.slice(0, 2), 16);
  const green = Number.parseInt(normalizedHex.slice(2, 4), 16);
  const blue = Number.parseInt(normalizedHex.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function buildClassificationMeta(
  colors: Record<MoveClassification, string>
): Record<MoveClassification, MoveClassificationPresentation> {
  const entries = Object.entries(colors) as Array<[MoveClassification, string]>;
  const result = {} as Record<MoveClassification, MoveClassificationPresentation>;

  for (const [key, hexColor] of entries) {
    result[key] = {
      hexColor,
      boardHighlightColor: hexToRgba(hexColor, BOARD_HIGHLIGHT_ALPHA),
    };
  }

  return result;
}
