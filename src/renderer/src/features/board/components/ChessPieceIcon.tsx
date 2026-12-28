import { memo } from "react";

import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

import type { ReactNode } from "react";
import type { ChessPieceType, PlayerColor } from "@shared/types/chess";

interface ChessPieceIconProps {
  piece: ChessPieceType;
  color?: PlayerColor;
  variant?: "board" | "silhouette";
  decorative?: boolean;
  className?: string;
}

interface PiecePalette {
  bodyFill: string;
  outerStroke: string;
  detailStroke: string;
  detailFill: string;
}

const WHITE_BOARD_PALETTE: PiecePalette = {
  bodyFill: "#ffffff",
  outerStroke: "#000000",
  detailStroke: "#000000",
  detailFill: "#000000",
};

const BLACK_BOARD_PALETTE: PiecePalette = {
  bodyFill: "#000000",
  outerStroke: "#000000",
  detailStroke: "#ececec",
  detailFill: "#ececec",
};

const SILHOUETTE_PALETTE: PiecePalette = {
  bodyFill: "currentColor",
  outerStroke: "none",
  detailStroke: "hsl(var(--background))",
  detailFill: "hsl(var(--background))",
};

export const ChessPieceIcon = memo(function ChessPieceIcon({
  piece,
  color = "w",
  variant = "board",
  decorative = true,
  className,
}: ChessPieceIconProps) {
  const { t } = useI18n();
  const label = t.pieces[piece];
  const palette = resolvePiecePalette(variant, color);
  const isBlackBoardPiece = variant === "board" && color === "b";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 45 45"
      className={cn(
        "shrink-0 select-none",
        isBlackBoardPiece && "drop-shadow-[0_0_1.25px_rgba(255,255,255,0.45)]",
        className
      )}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : label}
    >
      {!decorative && <title>{label}</title>}
      {renderPieceGlyph(piece, palette, isBlackBoardPiece)}
    </svg>
  );
});

function resolvePiecePalette(variant: "board" | "silhouette", color: PlayerColor): PiecePalette {
  if (variant === "silhouette") {
    return SILHOUETTE_PALETTE;
  }

  return color === "b" ? BLACK_BOARD_PALETTE : WHITE_BOARD_PALETTE;
}

function renderPieceGlyph(piece: ChessPieceType, palette: PiecePalette, includeBlackKnightMane: boolean): ReactNode {
  switch (piece) {
    case "p":
      return renderPawnGlyph(palette);
    case "b":
      return renderBishopGlyph(palette);
    case "n":
      return renderKnightGlyph(palette, includeBlackKnightMane);
    case "r":
      return renderRookGlyph(palette);
    case "q":
      return renderQueenGlyph(palette);
  }
}

function renderPawnGlyph(palette: PiecePalette): ReactNode {
  return (
    <path
      d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
      fill={palette.bodyFill}
      stroke={palette.outerStroke}
      strokeWidth={1.5}
      strokeLinecap="round"
    />
  );
}

function renderBishopGlyph(palette: PiecePalette): ReactNode {
  return (
    <g
      fill="none"
      fillRule="evenodd"
      stroke={palette.outerStroke}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g fill={palette.bodyFill} strokeLinecap="butt">
        <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
        <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
        <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
      </g>
      <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={palette.detailStroke} strokeLinejoin="miter" />
    </g>
  );
}

function renderKnightGlyph(palette: PiecePalette, includeBlackKnightMane: boolean): ReactNode {
  return (
    <g
      fill="none"
      fillRule="evenodd"
      stroke={palette.outerStroke}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M37 39c-.5-11-4.5-21-11-26 .2-2.5 2-4.5 1-5.5-1.8-.7-3.5 2-4 4-3.5.3-8.5 1-13 3.5C8 16.2 7 18.8 7 21.8c0 2.7 1 4.2 3 5 2.5.7 5.5.2 7.5 1.7 1.5 1.5-1.5 6-3.5 10.5z"
        fill={palette.bodyFill}
      />
      {includeBlackKnightMane && (
        <path d="M25.5 13.5c6 5 9.5 14 10 25" stroke={palette.detailStroke} strokeWidth={1.3} />
      )}
      <path d="M24.8 9.2c-.6 1.4-1.1 2.6-1.1 3.8" stroke={palette.detailStroke} strokeWidth={1.2} />
      <path d="M17 16.8c1-1 2.5-.5 3.5.5" stroke={palette.detailStroke} strokeWidth={1.6} />
      <circle cx={18.5} cy={17} r={0.6} fill={palette.detailFill} stroke={palette.detailStroke} />
      <ellipse cx={8.8} cy={19.5} rx={0.7} ry={1.1} fill={palette.detailFill} stroke="none" />
      <path d="M7.8 22.8c1.4 1 3.4 1 5.2 0" stroke={palette.detailStroke} strokeWidth={1.3} />
      <path d="M16.5 28c1.3 3.5.7 7.5-1 10.5" stroke={palette.detailStroke} strokeWidth={1.2} />
    </g>
  );
}

function renderRookGlyph(palette: PiecePalette): ReactNode {
  return (
    <g
      fill={palette.bodyFill}
      fillRule="evenodd"
      stroke={palette.outerStroke}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 39h27v-3H9v3zm3-3v-4h21v4H12zm-1-22V9h4v2h5V9h5v2h5V9h4v5" strokeLinecap="butt" />
      <path d="M34 14l-3 3H14l-3-3" />
      <path d="M31 17v12.5H14V17" strokeLinecap="butt" strokeLinejoin="miter" />
      <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
      <path
        d="M12 35.5h21m-20-4h19m-18-2h17m-17-13h17M11 14h23"
        fill="none"
        stroke={palette.detailStroke}
        strokeWidth={1}
        strokeLinejoin="miter"
      />
    </g>
  );
}

function renderQueenGlyph(palette: PiecePalette): ReactNode {
  return (
    <g
      fill={palette.bodyFill}
      fillRule="evenodd"
      stroke={palette.outerStroke}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0zm16.5-4.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM41 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM16 8.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM33 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0z" />
      <path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z" strokeLinecap="butt" />
      <path
        d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
        strokeLinecap="butt"
      />
      <path
        d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"
        fill="none"
        stroke={palette.detailStroke}
        strokeWidth={1.2}
      />
    </g>
  );
}
