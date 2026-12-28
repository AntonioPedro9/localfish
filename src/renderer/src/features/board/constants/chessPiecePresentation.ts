import { PROMOTION_PIECE_CHOICES } from "@shared/constants/chessConstants";
import { getTranslations } from "@shared/i18n";

import type { AppLocale } from "@shared/i18n";
import type { PromotionChoicePiece } from "@shared/types/chess";

interface PromotionPieceOption {
  readonly piece: PromotionChoicePiece;
  readonly label: string;
}

export function resolvePromotionPieceOptions(locale: AppLocale): readonly PromotionPieceOption[] {
  const pieceLabels = getTranslations(locale).pieces;
  return PROMOTION_PIECE_CHOICES.map((piece) => ({
    piece,
    label: pieceLabels[piece],
  }));
}
