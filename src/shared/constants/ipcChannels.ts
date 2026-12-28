export const IPC_CHANNELS = {
  ENGINE_START_ANALYSIS: "engine:start-analysis",
  ENGINE_STOP_ANALYSIS: "engine:stop-analysis",
  ENGINE_RESET_GAME: "engine:reset-game",
  ENGINE_REVIEW_GAME: "engine:review-game",
  ENGINE_STOP_REVIEW: "engine:stop-review",
  ENGINE_ANALYSIS_UPDATE: "engine:analysis-update",
  ENGINE_ANALYSIS_ERROR: "engine:analysis-error",
  ENGINE_REVIEW_PROGRESS: "engine:review-progress",
} as const;
