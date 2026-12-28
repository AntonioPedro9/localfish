import { buildPlayerReviewStats, classifyEvaluatedMove, parseValidElo } from "@shared/analysis/chessGameAnalyzer";
import { isPositionInOpeningBook } from "@shared/analysis/openingBook";
import { createAppError } from "@shared/errors";
import { isStandardStartingFen, sanitizeAndValidateFen } from "@shared/utils/chessMoveUtils";

import { cloneEngineSnapshot } from "./positionEvaluationCache";

import type {
  EngineAnalysisSnapshot,
  EngineScore,
  GameReviewReport,
  ReviewedMoveAnalysis,
} from "@shared/types/analysis";
import type { GameMoveDescriptor } from "@shared/types/chess";
import type { GameReviewProgressEvent, GameReviewRequest } from "@shared/types/ipc";
import type { EngineSearchClient } from "../engine/engineSearchClient";
import type { PositionEvaluationCache } from "./positionEvaluationCache";

interface PreparedGameReviewInput {
  request: GameReviewRequest;
  sanitizedInitialFen: string;
  sanitizedMoveFensBefore: string[];
  sanitizedMoveFensAfter: string[];
}

interface GameReviewExecutionParams {
  input: PreparedGameReviewInput;
  depth: number;
  multiPv: number;
  signal: AbortSignal;
  onProgress: (event: GameReviewProgressEvent) => void;
}

interface PreviousPositionEvaluation {
  score: EngineScore;
  secondBestScore: EngineScore | null;
  bestMoveUci: string | null;
}

interface ReviewStepContext {
  input: PreparedGameReviewInput;
  moveIndex: number;
  depth: number;
  multiPv: number;
  signal: AbortSignal;
  playedUciMovesSoFar: string[];
  previousEvaluation: PreviousPositionEvaluation;
  previousReviewedMove: ReviewedMoveAnalysis | null;
  isGameStillInBook: boolean;
  whiteElo?: number;
  blackElo?: number;
}

interface ReviewStepResult {
  reviewedMove: ReviewedMoveAnalysis;
  nextEvaluation: PreviousPositionEvaluation;
  isGameStillInBook: boolean;
}

export function prepareSanitizedReviewInput(request: GameReviewRequest): PreparedGameReviewInput {
  return {
    request,
    sanitizedInitialFen: sanitizeAndValidateFen(request.initialFen),
    sanitizedMoveFensBefore: request.moves.map((move) => sanitizeAndValidateFen(move.fenBefore)),
    sanitizedMoveFensAfter: request.moves.map((move) => sanitizeAndValidateFen(move.fenAfter)),
  };
}

export class GameReviewPipeline {
  private readonly client: EngineSearchClient;
  private readonly evaluationCache: PositionEvaluationCache;

  public constructor(client: EngineSearchClient, evaluationCache: PositionEvaluationCache) {
    this.client = client;
    this.evaluationCache = evaluationCache;
  }

  public async execute(params: GameReviewExecutionParams): Promise<GameReviewReport> {
    const { input, depth, multiPv, signal, onProgress } = params;
    const { request, sanitizedInitialFen } = input;
    assertReviewNotCancelled(signal);

    const totalPlies = request.moves.length;
    if (totalPlies === 0) {
      return buildEmptyGameReviewReport();
    }

    await this.client.resetNewGame();
    assertReviewNotCancelled(signal);

    const initialSnapshot = await this.evaluateOrReadCachedPosition({
      fen: sanitizedInitialFen,
      depth,
      multiPv,
      jobId: request.jobId,
      signal,
    });
    assertReviewNotCancelled(signal);

    const initialScore = extractPrimaryScore(initialSnapshot);
    const whiteElo = parseValidElo(request.whiteElo) ?? undefined;
    const blackElo = parseValidElo(request.blackElo) ?? undefined;

    const reviewedMoves: ReviewedMoveAnalysis[] = [];
    const playedUciMovesSoFar: string[] = [];
    let previousEvaluation = toPreviousPositionEvaluation(initialSnapshot, initialScore);
    let isGameStillInBook = isStandardStartingFen(sanitizedInitialFen);

    for (let moveIndex = 0; moveIndex < totalPlies; moveIndex += 1) {
      assertReviewNotCancelled(signal);
      onProgress(buildProgressEvent(request.jobId, request.moves[moveIndex], moveIndex, totalPlies));

      const stepResult = await this.reviewSingleMove({
        input,
        moveIndex,
        depth,
        multiPv,
        signal,
        playedUciMovesSoFar,
        previousEvaluation,
        previousReviewedMove: moveIndex > 0 ? reviewedMoves[moveIndex - 1] : null,
        isGameStillInBook,
        whiteElo,
        blackElo,
      });

      reviewedMoves.push(stepResult.reviewedMove);
      previousEvaluation = stepResult.nextEvaluation;
      isGameStillInBook = stepResult.isGameStillInBook;
    }

    assertReviewNotCancelled(signal);
    onProgress(buildCompletedProgressEvent(request.jobId, request.moves[totalPlies - 1], totalPlies));

    return buildGameReviewReport(initialScore, initialSnapshot, sanitizedInitialFen, reviewedMoves);
  }

  private async reviewSingleMove(context: ReviewStepContext): Promise<ReviewStepResult> {
    const {
      input,
      moveIndex,
      depth,
      multiPv,
      signal,
      playedUciMovesSoFar,
      previousEvaluation,
      previousReviewedMove,
      whiteElo,
      blackElo,
    } = context;
    const { request, sanitizedInitialFen, sanitizedMoveFensBefore, sanitizedMoveFensAfter } = input;
    const move = request.moves[moveIndex];
    const sanitizedFenBefore = sanitizedMoveFensBefore[moveIndex];
    const sanitizedFenAfter = sanitizedMoveFensAfter[moveIndex];

    playedUciMovesSoFar.push(move.uci);
    const isCandidateBookPosition = context.isGameStillInBook && isPositionInOpeningBook(sanitizedFenAfter);

    const snapshotAfter = await this.evaluateOrReadCachedPosition({
      fen: sanitizedFenAfter,
      initialFen: sanitizedInitialFen,
      movesUci: [...playedUciMovesSoFar],
      depth,
      multiPv,
      jobId: request.jobId,
      signal,
    });
    assertReviewNotCancelled(signal);

    const scoreAfter = extractPrimaryScore(snapshotAfter);
    const previousMove = moveIndex > 0 ? request.moves[moveIndex - 1] : null;

    const evaluation = classifyEvaluatedMove({
      moverColor: move.color,
      playedUci: move.uci,
      bestMoveUci: previousEvaluation.bestMoveUci,
      scoreBefore: previousEvaluation.score,
      scoreAfter,
      secondBestScoreBefore: previousEvaluation.secondBestScore,
      fenBefore: sanitizedFenBefore,
      fenAfter: sanitizedFenAfter,
      previousPlayedUci: previousMove?.uci ?? null,
      previousMoveWasCapture: previousMove?.wasCapture,
      previousMoveClassification: previousReviewedMove?.classification ?? null,
      isInBook: isCandidateBookPosition,
      playerElo: move.color === "w" ? whiteElo : blackElo,
    });

    const reviewedMove: ReviewedMoveAnalysis = {
      ply: move.ply,
      color: move.color,
      playedUci: move.uci,
      scoreAfter,
      centipawnLoss: evaluation.centipawnLoss,
      accuracy: evaluation.accuracy,
      classification: evaluation.classification,
      snapshotAfter: cloneEngineSnapshot(snapshotAfter, sanitizedFenAfter),
    };

    return {
      reviewedMove,
      nextEvaluation: toPreviousPositionEvaluation(snapshotAfter, scoreAfter),
      isGameStillInBook: isCandidateBookPosition && evaluation.classification === "book",
    };
  }

  private async evaluateOrReadCachedPosition(params: {
    fen: string;
    initialFen?: string;
    movesUci?: readonly string[];
    depth: number;
    multiPv: number;
    jobId?: number;
    signal: AbortSignal;
  }): Promise<EngineAnalysisSnapshot> {
    const cacheKey = {
      fen: params.fen,
      initialFen: params.initialFen,
      movesUci: params.movesUci,
      depth: params.depth,
      multiPv: params.multiPv,
    };

    const cachedSnapshot = this.evaluationCache.get(cacheKey, params.jobId);
    if (cachedSnapshot) {
      return cachedSnapshot;
    }

    const freshSnapshot = await this.client.executeSearch(params);
    if (!params.signal.aborted) {
      this.evaluationCache.set(cacheKey, freshSnapshot);
    }

    return freshSnapshot;
  }
}

function buildEmptyGameReviewReport(): GameReviewReport {
  return {
    moves: [],
    whiteStats: buildPlayerReviewStats([], "w"),
    blackStats: buildPlayerReviewStats([], "b"),
  };
}

function buildGameReviewReport(
  initialScore: EngineScore,
  initialSnapshot: EngineAnalysisSnapshot,
  sanitizedInitialFen: string,
  reviewedMoves: ReviewedMoveAnalysis[]
): GameReviewReport {
  return {
    initialScore,
    initialSnapshot: cloneEngineSnapshot(initialSnapshot, sanitizedInitialFen),
    moves: reviewedMoves,
    whiteStats: buildPlayerReviewStats(reviewedMoves, "w"),
    blackStats: buildPlayerReviewStats(reviewedMoves, "b"),
  };
}

function buildProgressEvent(
  jobId: number | undefined,
  move: GameMoveDescriptor,
  moveIndex: number,
  totalPlies: number
): GameReviewProgressEvent {
  return {
    jobId,
    currentPly: move.ply,
    totalPlies,
    percentage: Math.round((moveIndex / totalPlies) * 100),
    currentMoveSan: move.san,
  };
}

function buildCompletedProgressEvent(
  jobId: number | undefined,
  lastMove: GameMoveDescriptor,
  totalPlies: number
): GameReviewProgressEvent {
  return {
    jobId,
    currentPly: lastMove.ply,
    totalPlies,
    percentage: 100,
    currentMoveSan: lastMove.san,
  };
}

function toPreviousPositionEvaluation(
  snapshot: EngineAnalysisSnapshot,
  primaryScore: EngineScore
): PreviousPositionEvaluation {
  return {
    score: primaryScore,
    secondBestScore: snapshot.lines[1]?.score ?? null,
    bestMoveUci: snapshot.bestMoveUci,
  };
}

function assertReviewNotCancelled(signal: AbortSignal): void {
  if (signal.aborted) {
    throw createAppError("ENGINE_REVIEW_CANCELLED");
  }
}

function extractPrimaryScore(snapshot: EngineAnalysisSnapshot): EngineScore {
  return snapshot.lines[0]?.score ?? { type: "cp", value: 0 };
}
