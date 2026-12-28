import { Chess, DEFAULT_POSITION } from "chess.js";
import { describe, expect, it } from "vitest";

import { MAX_ESTIMATED_ELO, MAX_MISSED_MATE_WINNING_CPL, MIN_VALID_ELO } from "@shared/analysis/analysisThresholds";
import {
  buildPlayerReviewStats,
  classifyEvaluatedMove,
  estimateGamePerformanceRating,
} from "@shared/analysis/chessGameAnalyzer";
import { isBookMoveTransition, isPositionInOpeningBook } from "@shared/analysis/openingBook";

import type { EngineScore, ReviewedMoveAnalysis } from "@shared/types/analysis";

const WHITE_QUIET_FEN_BEFORE = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
const WHITE_QUIET_FEN_AFTER = "4k3/8/8/8/8/4P3/8/4K3 b - - 0 1";

const BLACK_QUIET_FEN_BEFORE = "4k3/4p3/8/8/8/8/8/4K3 b - - 0 1";
const BLACK_QUIET_FEN_AFTER = "4k3/8/4p3/8/8/8/8/4K3 w - - 0 1";

const SACRIFICE_FEN_BEFORE = "7k/3p4/8/8/8/8/4R3/4K3 w - - 0 1";
const SACRIFICE_FEN_AFTER = "7k/3p4/4R3/8/8/8/8/4K3 b - - 1 1";

const FORCED_MOVE_FEN_BEFORE = "k6r/8/8/8/8/8/r7/7K w - - 0 1";
const FORCED_MOVE_FEN_AFTER = "k6r/8/8/8/8/8/r7/6K1 b - - 1 1";

function cp(value: number): EngineScore {
  return { type: "cp", value };
}

function mate(value: number, isTerminalMate = false): EngineScore {
  return isTerminalMate ? { type: "mate", value, isTerminalMate: true } : { type: "mate", value };
}

describe("chessGameAnalyzer & move classification", () => {
  it("evaluates White and Black symmetrically for equivalent score drops", () => {
    const whiteResult = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e4",
      scoreBefore: cp(80),
      scoreAfter: cp(-80),
      secondBestScoreBefore: cp(50),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });

    const blackResult = classifyEvaluatedMove({
      moverColor: "b",
      playedUci: "e7e6",
      bestMoveUci: "e7e5",
      scoreBefore: cp(-80),
      scoreAfter: cp(80),
      secondBestScoreBefore: cp(-50),
      fenBefore: BLACK_QUIET_FEN_BEFORE,
      fenAfter: BLACK_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });

    expect(whiteResult).toEqual(blackResult);
    expect(whiteResult.classification).toBe("mistake");
    expect(whiteResult.centipawnLoss).toBe(160);
  });

  it("classifies book, best, excellent, good, inaccuracy, mistake, miss, and blunder across thresholds", () => {
    const afterE4 = new Chess(DEFAULT_POSITION);
    afterE4.move("e4");

    const bookMove = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e4",
      bestMoveUci: "d2d4",
      scoreBefore: cp(25),
      scoreAfter: cp(20),
      secondBestScoreBefore: cp(20),
      fenBefore: DEFAULT_POSITION,
      fenAfter: afterE4.fen(),
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: true,
    });
    expect(bookMove.classification).toBe("book");
    expect(bookMove.centipawnLoss).toBe(0);
    expect(bookMove.accuracy).toBe(100);

    const bestMove = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e3",
      scoreBefore: cp(30),
      scoreAfter: cp(30),
      secondBestScoreBefore: cp(20),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(bestMove).toEqual({ centipawnLoss: 0, accuracy: 100, classification: "best" });

    const classifyDrop = (
      scoreBefore: EngineScore,
      scoreAfter: EngineScore,
      previousMoveClassification = null as ReviewedMoveAnalysis["classification"] | null
    ) =>
      classifyEvaluatedMove({
        moverColor: "w",
        playedUci: "e2e3",
        bestMoveUci: "e2e4",
        scoreBefore,
        scoreAfter,
        secondBestScoreBefore: cp(0),
        fenBefore: WHITE_QUIET_FEN_BEFORE,
        fenAfter: WHITE_QUIET_FEN_AFTER,
        previousPlayedUci: null,
        previousMoveClassification,
        isInBook: false,
      }).classification;

    expect(classifyDrop(cp(0), cp(-15))).toBe("excellent");
    expect(classifyDrop(cp(0), cp(-40))).toBe("good");
    expect(classifyDrop(cp(0), cp(-85))).toBe("inaccuracy");
    expect(classifyDrop(cp(0), cp(-160))).toBe("mistake");
    expect(classifyDrop(cp(220), cp(20), "blunder")).toBe("miss");
    expect(classifyDrop(cp(0), cp(-350))).toBe("blunder");
  });

  it("detects great and brilliant moves while respecting recapture, forced-move, and crushing-position guards", () => {
    const greatMove = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e3",
      scoreBefore: cp(120),
      scoreAfter: cp(120),
      secondBestScoreBefore: cp(-80),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(greatMove.classification).toBe("great");

    const recaptureGuard = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e3",
      scoreBefore: cp(120),
      scoreAfter: cp(120),
      secondBestScoreBefore: cp(-80),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: "f4e3",
      previousMoveWasCapture: true,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(recaptureGuard.classification).toBe("best");

    const forcedMoveGuard = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "h1g1",
      bestMoveUci: "h1g1",
      scoreBefore: cp(0),
      scoreAfter: cp(0),
      secondBestScoreBefore: cp(-400),
      fenBefore: FORCED_MOVE_FEN_BEFORE,
      fenAfter: FORCED_MOVE_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(forcedMoveGuard.classification).toBe("best");

    const brilliantSacrifice = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e6",
      bestMoveUci: "e2e6",
      scoreBefore: cp(120),
      scoreAfter: cp(120),
      secondBestScoreBefore: cp(20),
      fenBefore: SACRIFICE_FEN_BEFORE,
      fenAfter: SACRIFICE_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(brilliantSacrifice.classification).toBe("brilliant");

    const alreadyCrushingSacrifice = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e6",
      bestMoveUci: "e2e6",
      scoreBefore: cp(700),
      scoreAfter: cp(700),
      secondBestScoreBefore: cp(600),
      fenBefore: SACRIFICE_FEN_BEFORE,
      fenAfter: SACRIFICE_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(alreadyCrushingSacrifice.classification).toBe("best");
  });

  it("handles mate transitions: walking into mate, missing forced mate, and delaying mate", () => {
    const walkedIntoMate = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e4",
      scoreBefore: cp(40),
      scoreAfter: mate(-2),
      secondBestScoreBefore: cp(10),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(walkedIntoMate.classification).toBe("blunder");

    const missedMateStillWinning = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e4",
      scoreBefore: mate(2),
      scoreAfter: cp(350),
      secondBestScoreBefore: cp(350),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(missedMateStillWinning.classification).toBe("miss");
    expect(missedMateStillWinning.centipawnLoss).toBe(MAX_MISSED_MATE_WINNING_CPL);

    const droppedMateIntoLoss = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e4",
      scoreBefore: mate(2),
      scoreAfter: cp(-400),
      secondBestScoreBefore: cp(100),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(droppedMateIntoLoss.classification).toBe("blunder");

    const delayedMateInOne = classifyEvaluatedMove({
      moverColor: "w",
      playedUci: "e2e3",
      bestMoveUci: "e2e4",
      scoreBefore: mate(1),
      scoreAfter: mate(2),
      secondBestScoreBefore: mate(2),
      fenBefore: WHITE_QUIET_FEN_BEFORE,
      fenAfter: WHITE_QUIET_FEN_AFTER,
      previousPlayedUci: null,
      previousMoveClassification: null,
      isInBook: false,
    });
    expect(delayedMateInOne.classification).toBe("inaccuracy");
  });

  it("aggregates player stats and estimates coherent performance ratings within bounds", () => {
    const sampleMoves: ReviewedMoveAnalysis[] = [
      {
        ply: 1,
        color: "w",
        playedUci: "e2e4",
        scoreAfter: cp(20),
        centipawnLoss: 0,
        accuracy: 100,
        classification: "best",
      },
      {
        ply: 2,
        color: "b",
        playedUci: "e7e5",
        scoreAfter: cp(350),
        centipawnLoss: 330,
        accuracy: 25,
        classification: "blunder",
      },
      {
        ply: 3,
        color: "w",
        playedUci: "g1f3",
        scoreAfter: cp(360),
        centipawnLoss: 0,
        accuracy: 100,
        classification: "great",
      },
      {
        ply: 4,
        color: "b",
        playedUci: "b8c6",
        scoreAfter: cp(520),
        centipawnLoss: 160,
        accuracy: 45,
        classification: "mistake",
      },
    ];

    const whiteStats = buildPlayerReviewStats(sampleMoves, "w");
    const blackStats = buildPlayerReviewStats(sampleMoves, "b");

    expect(whiteStats.accuracy).toBe(100);
    expect(whiteStats.averageCentipawnLoss).toBe(0);
    expect(whiteStats.counts.best).toBe(1);
    expect(whiteStats.counts.great).toBe(1);

    expect(blackStats.accuracy).toBeLessThan(whiteStats.accuracy);
    expect(blackStats.averageCentipawnLoss).toBe(245);
    expect(blackStats.counts.blunder).toBe(1);
    expect(blackStats.counts.mistake).toBe(1);

    const whiteRating = estimateGamePerformanceRating(whiteStats, "1500", "1500");
    const blackRating = estimateGamePerformanceRating(blackStats, "1500", "1500");

    expect(whiteRating).toBeGreaterThan(blackRating);
    expect(whiteRating).toBeLessThanOrEqual(MAX_ESTIMATED_ELO);
    expect(blackRating).toBeGreaterThanOrEqual(MIN_VALID_ELO);
    expect(whiteRating % 50).toBe(0);
  });

  it("validates opening book transitions for known theory and rejects off-book moves", () => {
    const chess = new Chess(DEFAULT_POSITION);
    const fen0 = chess.fen();
    chess.move("e4");
    const fen1 = chess.fen();
    chess.move("e5");
    const fen2 = chess.fen();

    expect(isPositionInOpeningBook(fen1)).toBe(true);
    expect(isBookMoveTransition(fen0, fen1, "e2e4")).toBe(true);
    expect(isBookMoveTransition(fen1, fen2, "e7e5")).toBe(true);

    const offBook = new Chess(DEFAULT_POSITION);
    offBook.move("h4");
    expect(isBookMoveTransition(DEFAULT_POSITION, offBook.fen(), "h2h4")).toBe(false);
  });
});
