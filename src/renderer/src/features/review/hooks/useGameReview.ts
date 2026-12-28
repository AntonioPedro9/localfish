import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isCancellationError } from "@shared/errors";

import { useI18n } from "@/i18n";
import { indexReviewedMovesByPly } from "../utils/reviewViewUtils";

import type { AnalysisDepthPreset, GameReviewReport, ReviewedMoveAnalysis } from "@shared/types/analysis";
import type { GameMetadata, GameMoveDescriptor } from "@shared/types/chess";
import type { GameReviewProgressEvent } from "@shared/types/ipc";

interface UseGameReviewResult {
  reviewReport: GameReviewReport | null;
  reviewedMovesByPly: ReadonlyMap<number, ReviewedMoveAnalysis>;
  isReviewRunning: boolean;
  reviewProgress: GameReviewProgressEvent | null;
  reviewError: string | null;
  executeGameReview: (
    targetInitialFen: string,
    targetMoves: GameMoveDescriptor[],
    targetMetadata: GameMetadata,
    depthPreset?: AnalysisDepthPreset
  ) => Promise<void>;
  cancelReview: () => Promise<void>;
  resetReviewState: () => void;
}

export function useGameReview(): UseGameReviewResult {
  const { resolveErrorMessage } = useI18n();
  const activeReviewJobIdRef = useRef(0);
  const isReviewRunningRef = useRef(false);

  const [reviewReport, setReviewReport] = useState<GameReviewReport | null>(null);
  const [isReviewRunning, setIsReviewRunning] = useState(false);
  const [reviewProgress, setReviewProgress] = useState<GameReviewProgressEvent | null>(null);
  const [reviewErrorObject, setReviewErrorObject] = useState<unknown>(null);

  const reviewedMovesByPly = useMemo(() => indexReviewedMovesByPly(reviewReport), [reviewReport]);
  const reviewError = useMemo(
    () => (reviewErrorObject !== null ? resolveErrorMessage(reviewErrorObject, "ENGINE_REVIEW_FAILED") : null),
    [resolveErrorMessage, reviewErrorObject]
  );

  const executeGameReview = useCallback(
    async (
      targetInitialFen: string,
      targetMoves: GameMoveDescriptor[],
      targetMetadata: GameMetadata,
      depthPreset?: AnalysisDepthPreset
    ) => {
      if (targetMoves.length === 0) {
        return;
      }

      const jobId = ++activeReviewJobIdRef.current;
      isReviewRunningRef.current = true;
      setReviewErrorObject(null);
      setIsReviewRunning(true);
      setReviewProgress({
        jobId,
        currentPly: 0,
        totalPlies: targetMoves.length,
        percentage: 0,
        currentMoveSan: targetMoves[0]?.san ?? "",
      });

      try {
        const report = await window.localfishApi.reviewGame({
          jobId,
          initialFen: targetInitialFen,
          moves: targetMoves,
          whiteElo: targetMetadata.whiteElo,
          blackElo: targetMetadata.blackElo,
          depthPreset,
        });

        if (jobId === activeReviewJobIdRef.current) {
          setReviewReport(report);
        }
      } catch (error) {
        if (jobId !== activeReviewJobIdRef.current) {
          return;
        }

        if (isCancellationError(error)) {
          return;
        }

        setReviewErrorObject(error);
      } finally {
        if (jobId === activeReviewJobIdRef.current) {
          isReviewRunningRef.current = false;
          setIsReviewRunning(false);
          setReviewProgress(null);
        }
      }
    },
    []
  );

  const cancelReview = useCallback(async () => {
    const wasActive = isReviewRunningRef.current;
    activeReviewJobIdRef.current += 1;
    isReviewRunningRef.current = false;
    setIsReviewRunning(false);
    setReviewProgress(null);

    if (!wasActive) {
      return;
    }

    await window.localfishApi.stopGameReview().catch(() => {});
  }, []);

  const resetReviewState = useCallback(() => {
    setReviewReport(null);
    setReviewProgress(null);
    setReviewErrorObject(null);
  }, []);

  useEffect(() => {
    const unsubscribeProgress = window.localfishApi.onReviewProgress((progress) => {
      if (progress.jobId === activeReviewJobIdRef.current) {
        setReviewProgress(progress);
      }
    });

    return () => {
      unsubscribeProgress();
      activeReviewJobIdRef.current += 1;
      if (isReviewRunningRef.current) {
        void window.localfishApi.stopGameReview().catch(() => {});
      }
    };
  }, []);

  return {
    reviewReport,
    reviewedMovesByPly,
    isReviewRunning,
    reviewProgress,
    reviewError,
    executeGameReview,
    cancelReview,
    resetReviewState,
  };
}
