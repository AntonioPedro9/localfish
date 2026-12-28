export type PlayerColor = "w" | "b";

export type BoardOrientation = "white" | "black";

export type ChessFormat = "pgn" | "fen";

export type ChessPieceType = "p" | "b" | "n" | "r" | "q";

export type ChessPieceSymbol = ChessPieceType | "k";

export type PromotionChoicePiece = "q" | "n" | "r" | "b";

export type MoveClassification =
  "brilliant" | "great" | "book" | "best" | "excellent" | "good" | "inaccuracy" | "mistake" | "miss" | "blunder";

export interface GameMetadata {
  white?: string;
  black?: string;
  whiteElo?: string;
  blackElo?: string;
  initialClock?: string;
}

export interface GameMoveDescriptor {
  ply: number;
  moveNumber: number;
  color: PlayerColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  wasCapture?: boolean;
  clockAfter?: string;
  fenBefore: string;
  fenAfter: string;
}

export interface ParsedChessGame {
  format: ChessFormat;
  initialFen: string;
  moves: GameMoveDescriptor[];
  metadata: GameMetadata;
}
