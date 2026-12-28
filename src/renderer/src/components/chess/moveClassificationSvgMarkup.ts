import { MOVE_CLASSIFICATION_META } from "./moveClassificationMeta";

import type { MoveClassification } from "@shared/types/chess";

const BADGE_SHADOW_CIRCLE = `<circle cx="9" cy="9.5" r="9" fill="#000000" opacity="0.24" />`;

const CLASSIFICATION_GLYPH_MARKUP: Record<MoveClassification, string> = {
  brilliant: `<g fill="#ffffff">
      <rect x="5.5" y="3.5" width="2.2" height="7.4" rx="1.1" />
      <circle cx="6.6" cy="13.2" r="1.25" />
      <rect x="10.3" y="3.5" width="2.2" height="7.4" rx="1.1" />
      <circle cx="11.4" cy="13.2" r="1.25" />
    </g>`,

  great: `<g fill="#ffffff">
      <rect x="7.8" y="3.5" width="2.4" height="7.4" rx="1.2" />
      <circle cx="9" cy="13.2" r="1.35" />
    </g>`,

  book: `<g fill="#ffffff">
      <path d="M8.45 5.45C7.15 4.65 5.45 4.45 3.6 4.75v7.85c1.85-.3 3.55 0 4.85.9V5.45z" />
      <path d="M9.55 5.45c1.3-.8 3-1 4.85-.7v7.85c-1.85-.3-3.55 0-4.85.9V5.45z" />
    </g>`,

  best: `<polygon fill="#ffffff" stroke="#ffffff" stroke-width="0.6" stroke-linejoin="round" points="9,3.7 10.45,7.25 14.3,7.5 11.35,9.95 12.3,13.7 9,11.65 5.7,13.7 6.65,9.95 3.7,7.5 7.55,7.25" />`,

  excellent: `<g fill="#ffffff">
      <rect x="4" y="8" width="2.35" height="5.6" rx="0.8" />
      <path d="M7.5 8.15L9.65 4.4c.3-.55 1.05-.75 1.6-.35.4.3.5.85.35 1.4l-.6 2.05h2.2c.9 0 1.55.8 1.35 1.7l-.7 3.2c-.15.7-.8 1.2-1.5 1.2H8.1c-.35 0-.6-.25-.6-.6V8.15z" />
    </g>`,

  good: `<path fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M4.6 9.35l2.9 2.95 5.9-6.15" />`,

  inaccuracy: `<g>
      <path fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M4.75 6.4c0-1.15.85-1.95 1.95-1.95 1.05 0 1.8.7 1.8 1.7 0 .85-.55 1.3-1.2 1.75-.45.3-.7.7-.7 1.45v.35" />
      <circle cx="6.6" cy="13.2" r="1.15" fill="#ffffff" />
      <rect x="11.3" y="3.7" width="2" height="7" rx="1" fill="#ffffff" />
      <circle cx="12.3" cy="13.2" r="1.15" fill="#ffffff" />
    </g>`,

  mistake: `<g>
      <path fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M6.55 6.45c0-1.4 1.05-2.4 2.5-2.4 1.35 0 2.4.9 2.4 2.15 0 1.05-.7 1.6-1.55 2.1-.6.35-.9.8-.9 1.65v.35" />
      <circle cx="9" cy="13.25" r="1.3" fill="#ffffff" />
    </g>`,

  miss: `<path fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" d="M5.6 5.6l6.8 6.8M12.4 5.6l-6.8 6.8" />`,

  blunder: `<g>
      <path fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4.45 6.45c0-1.1.8-1.9 1.85-1.9s1.75.7 1.75 1.65c0 .8-.5 1.25-1.15 1.7-.45.3-.65.7-.65 1.4v.35" />
      <circle cx="6.25" cy="13.15" r="1.1" fill="#ffffff" />
      <path fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9.95 6.45c0-1.1.8-1.9 1.85-1.9s1.75.7 1.75 1.65c0 .8-.5 1.25-1.15 1.7-.45.3-.65.7-.65 1.4v.35" />
      <circle cx="11.75" cy="13.15" r="1.1" fill="#ffffff" />
    </g>`,
};

export function getMoveClassificationSvgMarkup(classification: MoveClassification): string {
  const fillColor = MOVE_CLASSIFICATION_META[classification].hexColor;
  const glyphMarkup = CLASSIFICATION_GLYPH_MARKUP[classification];

  return `<g data-classification="${classification}">
    ${BADGE_SHADOW_CIRCLE}
    <circle cx="9" cy="9" r="9" fill="${fillColor}" />
    ${glyphMarkup}
  </g>`;
}
