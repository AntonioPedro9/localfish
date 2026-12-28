import { useMemo } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { useI18n } from "@/i18n";
import { resolvePromotionPieceOptions } from "../constants/chessPiecePresentation";
import { ChessPieceIcon } from "./ChessPieceIcon";

import type { PlayerColor, PromotionChoicePiece } from "@shared/types/chess";

interface PromotionDialogProps {
  open: boolean;
  color?: PlayerColor;
  onSelectPiece: (piece: PromotionChoicePiece) => void;
  onCancel: () => void;
}

export function PromotionDialog({ open, color = "w", onSelectPiece, onCancel }: PromotionDialogProps) {
  const { locale, t } = useI18n();
  const promotionOptions = useMemo(() => resolvePromotionPieceOptions(locale), [locale]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      onCancel();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm gap-5">
        <DialogHeader>
          <DialogTitle className="text-center">{t.board.promotionDialogTitle}</DialogTitle>
          <DialogDescription className="sr-only">{t.board.promotionDialogDescription}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-4 gap-2.5">
          {promotionOptions.map(({ piece, label }) => (
            <Button
              key={piece}
              variant="outline"
              className="h-24 flex-col gap-1.5 px-2"
              onClick={() => onSelectPiece(piece)}
            >
              <ChessPieceIcon piece={piece} color={color} variant="board" className="size-11" />
              <span className="text-xs font-medium">{label}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
