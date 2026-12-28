import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import { normalizeFenString } from "@shared/utils/chessMoveUtils";

import { useI18n } from "@/i18n";

import type { AnalysisDepthPreset, EngineAnalysisSnapshot } from "@shared/types/analysis";
import type { EngineAnalysisErrorEvent } from "@shared/types/ipc";

const LIVE_ANALYSIS_DEBOUNCE_MS = 180;

interface UseLiveEngineAnalysisParams {
  currentFen: string;
  initialFen: string;
  movesUci: readonly string[];
  depthPreset: AnalysisDepthPreset;
  isGameLoaded: boolean;
  isReviewRunning: boolean;
  isEnabled: boolean;
  onError: (message: string) => void;
}

interface StoredLiveSnapshot {
  fen: string;
  movesUciKey: string;
  depthPreset: AnalysisDepthPreset;
  snapshot: EngineAnalysisSnapshot;
}

interface UseLiveEngineAnalysisResult {
  liveSnapshot: EngineAnalysisSnapshot | null;
  stopAnalysis: () => Promise<void>;
}

export function useLiveEngineAnalysis({
  currentFen,
  initialFen,
  movesUci,
  depthPreset,
  isGameLoaded,
  isReviewRunning,
  isEnabled,
  onError,
}: UseLiveEngineAnalysisParams): UseLiveEngineAnalysisResult {
  const { resolveErrorMessage, resolveErrorCodeMessage } = useI18n();
  const activeJobIdRef = useRef(0);
  const activeFenRef = useRef("");
  const activeMovesUciKeyRef = useRef("");
  const activeDepthPresetRef = useRef<AnalysisDepthPreset>(depthPreset);
  const hasActiveRequestRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [storedSnapshot, setStoredSnapshot] = useState<StoredLiveSnapshot | null>(null);

  const normalizedCurrentFen = useMemo(() => (currentFen ? normalizeFenString(currentFen) : ""), [currentFen]);
  const movesUciKey = useMemo(() => movesUci.join(" "), [movesUci]);
  const shouldAnalyze = isGameLoaded && !isReviewRunning && isEnabled && normalizedCurrentFen.length > 0;

  const clearScheduledAnalysis = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const haltEngineSearchIfActive = useCallback(() => {
    if (!hasActiveRequestRef.current) {
      return;
    }
    hasActiveRequestRef.current = false;
    void window.localfishApi.stopLiveAnalysis().catch(() => {});
  }, []);

  const stopAnalysis = useCallback(async () => {
    clearScheduledAnalysis();
    activeJobIdRef.current += 1;
    activeFenRef.current = "";
    activeMovesUciKeyRef.current = "";
    hasActiveRequestRef.current = false;
    setStoredSnapshot(null);
    await window.localfishApi.stopLiveAnalysis().catch(() => {});
  }, [clearScheduledAnalysis]);

  const handleEngineErrorEvent = useEffectEvent((errorEvent: EngineAnalysisErrorEvent) => {
    if (errorEvent.jobId !== activeJobIdRef.current) {
      return;
    }

    const message = errorEvent.code ? resolveErrorCodeMessage(errorEvent.code, errorEvent.params) : errorEvent.message;
    onError(message);
  });

  const startDebouncedLiveAnalysis = useEffectEvent((jobId: number) => {
    if (jobId !== activeJobIdRef.current) {
      return;
    }

    activeFenRef.current = normalizedCurrentFen;
    activeMovesUciKeyRef.current = movesUciKey;
    activeDepthPresetRef.current = depthPreset;
    hasActiveRequestRef.current = true;

    void window.localfishApi
      .startLiveAnalysis({
        fen: normalizedCurrentFen,
        initialFen,
        movesUci: [...movesUci],
        depthPreset,
        jobId,
      })
      .catch((error) => {
        if (jobId === activeJobIdRef.current) {
          onError(resolveErrorMessage(error, "ENGINE_LIVE_ANALYSIS_START_FAILED"));
        }
      });
  });

  useEffect(() => {
    const unsubscribeUpdates = window.localfishApi.onAnalysisUpdate((snapshot) => {
      const isExpectedSnapshot =
        snapshot.jobId === activeJobIdRef.current &&
        activeFenRef.current.length > 0 &&
        normalizeFenString(snapshot.fen) === activeFenRef.current;

      if (isExpectedSnapshot) {
        setStoredSnapshot({
          fen: activeFenRef.current,
          movesUciKey: activeMovesUciKeyRef.current,
          depthPreset: activeDepthPresetRef.current,
          snapshot,
        });
      }
    });

    const unsubscribeErrors = window.localfishApi.onAnalysisError((errorEvent) => {
      handleEngineErrorEvent(errorEvent);
    });

    return () => {
      unsubscribeUpdates();
      unsubscribeErrors();
      clearScheduledAnalysis();
      activeJobIdRef.current += 1;
      activeFenRef.current = "";
      activeMovesUciKeyRef.current = "";
      haltEngineSearchIfActive();
    };
  }, [clearScheduledAnalysis, haltEngineSearchIfActive]);

  useEffect(() => {
    clearScheduledAnalysis();
    const jobId = ++activeJobIdRef.current;
    activeFenRef.current = "";
    activeMovesUciKeyRef.current = "";
    haltEngineSearchIfActive();

    if (!shouldAnalyze) {
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      startDebouncedLiveAnalysis(jobId);
    }, LIVE_ANALYSIS_DEBOUNCE_MS);

    return clearScheduledAnalysis;
  }, [
    clearScheduledAnalysis,
    depthPreset,
    haltEngineSearchIfActive,
    initialFen,
    movesUciKey,
    normalizedCurrentFen,
    shouldAnalyze,
  ]);

  const isStoredSnapshotCurrent =
    shouldAnalyze &&
    storedSnapshot !== null &&
    storedSnapshot.fen === normalizedCurrentFen &&
    storedSnapshot.movesUciKey === movesUciKey &&
    storedSnapshot.depthPreset === depthPreset;

  return {
    liveSnapshot: isStoredSnapshotCurrent ? storedSnapshot.snapshot : null,
    stopAnalysis,
  };
}
