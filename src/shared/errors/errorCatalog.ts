type ErrorMessageEntry = string | ((params: never) => string);

const INTERNAL_ERROR_CATALOG = {
  // IPC & Validation (internal protocol/security guards)
  IPC_UNAUTHORIZED_SENDER: "Unauthorized IPC origin.",
  IPC_INVALID_LIVE_ANALYSIS_PARAMS: "Invalid parameters for live analysis.",
  IPC_INVALID_LIVE_ANALYSIS_FEN: "Invalid FEN position for live analysis.",
  IPC_INVALID_LIVE_ANALYSIS_INITIAL_FEN: "Invalid initial FEN position for live analysis.",
  IPC_INVALID_LIVE_ANALYSIS_NUMBERS: "Invalid numeric parameters for live analysis.",
  IPC_INVALID_ANALYSIS_DEPTH_PRESET: "Invalid analysis depth preset in IPC request.",
  IPC_INVALID_UCI_HISTORY: "Invalid UCI move history for live analysis.",
  IPC_INVALID_UCI_MOVE: "Move history contains an invalid UCI move.",
  IPC_INVALID_REVIEW_PARAMS: "Invalid parameters for game review.",
  IPC_INVALID_REVIEW_INITIAL_FEN: "Invalid initial FEN position for game review.",
  IPC_INVALID_REVIEW_MOVES: "Invalid move list for game review.",
  IPC_INVALID_REVIEW_MOVE_METADATA: "Game contains moves with invalid metadata.",
  IPC_INVALID_REVIEW_OPTIONAL_PARAMS: "Invalid optional parameters for game review.",

  // Chess FEN Sanitization (internal guards)
  CHESS_FEN_NOT_STRING: "FEN position must be a valid string.",
  CHESS_FEN_FORBIDDEN_CHARS: "FEN position contains disallowed control characters.",
  CHESS_FEN_INVALID: "Invalid FEN format.",

  // Engine Lifecycle & Cancellation (never displayed to user)
  ENGINE_REVIEW_CANCELLED: "Analysis cancelled by user.",
  ENGINE_DISPOSED: "Analysis cancelled due to engine shutdown.",
  ENGINE_STARTUP_FAILED: "Failed to initialize Stockfish process.",
  ENGINE_TIMEOUT_STOP: "Timeout waiting for Stockfish search to stop.",
  ENGINE_DESYNC_ON_STOP: "Engine desynchronized while stopping previous search.",
} as const satisfies Record<string, ErrorMessageEntry>;

export const USER_FACING_ERROR_CATALOG = {
  // IPC & Limits
  IPC_COMMUNICATION_FAILED: "An unexpected error occurred while communicating with the engine.",
  IPC_UCI_HISTORY_TOO_LONG: ({ maxMoves }: { maxMoves: number }) =>
    `Move history exceeds the maximum supported limit of ${maxMoves} plies.`,
  IPC_REVIEW_TOO_MANY_MOVES: ({ maxMoves }: { maxMoves: number }) =>
    `Game exceeds the maximum supported limit of ${maxMoves} plies for review.`,

  // Chess & Notation Import
  CHESS_EMPTY_INPUT: "Enter a PGN game or a valid FEN position.",
  CHESS_INVALID_DATA: "Invalid PGN or FEN data.",
  CHESS_FEN_VALIDATION_FAILED: ({ detail }: { detail?: string }) => `Invalid FEN: ${detail ?? "malformed format"}`,
  CHESS_PGN_EMPTY: "No valid PGN moves or headers were found in the provided text.",
  CHESS_PGN_PARSE_FAILED: "Could not parse the provided PGN. Please check the move notation.",
  CHESS_PGN_TOO_MANY_MOVES: ({ maxMoves }: { maxMoves: number }) =>
    `Game exceeds the maximum supported limit of ${maxMoves} plies.`,
  CHESS_PGN_INVALID_FEN_HEADER: ({ detail }: { detail?: string }) =>
    `Invalid FEN header in PGN: ${detail ?? "malformed format"}`,

  // Engine & Analysis
  ENGINE_UNSUPPORTED_PLATFORM: ({ platformKey }: { platformKey: string }) =>
    `Unsupported platform/architecture for local Stockfish: ${platformKey}.`,
  ENGINE_BINARY_NOT_FOUND: ({ binaryPath }: { binaryPath: string }) =>
    `Stockfish binary not found at: ${binaryPath}. ` +
    `Run "npm run download:stockfish" in development or reinstall the application.`,
  ENGINE_BINARY_NOT_A_FILE: ({ binaryPath }: { binaryPath: string }) =>
    `Stockfish path does not point to a valid executable file: ${binaryPath}.`,
  ENGINE_BINARY_CORRUPTED: ({ binaryPath }: { binaryPath: string }) =>
    `Stockfish binary is empty or corrupted: ${binaryPath}. ` +
    `Run "npm run download:stockfish -- --force" or reinstall the application.`,
  ENGINE_BINARY_UNREADABLE: ({ binaryPath }: { binaryPath: string }) =>
    `Could not inspect Stockfish binary at: ${binaryPath}.`,
  ENGINE_BINARY_NOT_EXECUTABLE: ({ binaryPath }: { binaryPath: string }) =>
    `Stockfish binary lacks execute permission (+x): ${binaryPath}.`,
  ENGINE_PROCESS_ERROR: ({ detail }: { detail: string }) => `Stockfish process execution failed: ${detail}`,
  ENGINE_PROCESS_EXITED: ({
    code,
    signal,
    stderrLine,
  }: {
    code: number | null;
    signal: string | null;
    stderrLine?: string;
  }) => {
    const stderrSummary = stderrLine ? ` | stderr: ${stderrLine}` : "";
    return `Stockfish process exited unexpectedly (code: ${code}, signal: ${signal})${stderrSummary}.`;
  },
  ENGINE_UNAVAILABLE_MULTIPV: "Stockfish process unavailable to configure MultiPV.",
  ENGINE_NOT_READY_FOR_SEARCH: "Stockfish process is not ready to start search.",
  ENGINE_UNAVAILABLE_HANDSHAKE: "Stockfish process unavailable during UCI handshake.",
  ENGINE_UNAVAILABLE_READY: "Stockfish process unavailable for 'isready' synchronization.",
  ENGINE_TIMEOUT_UCIOK: "Timeout waiting for 'uciok' from Stockfish UCI engine.",
  ENGINE_TIMEOUT_READYOK: "Timeout waiting for 'readyok' from Stockfish UCI engine.",
  ENGINE_LIVE_ANALYSIS_FAILED: "Failed to run live analysis on the engine.",
  ENGINE_LIVE_ANALYSIS_START_FAILED: "Failed to start live analysis.",
  ENGINE_REVIEW_FAILED: "Could not complete the game review.",
} as const satisfies Record<string, ErrorMessageEntry>;

export const ERROR_CATALOG = {
  ...INTERNAL_ERROR_CATALOG,
  ...USER_FACING_ERROR_CATALOG,
} as const satisfies Record<string, ErrorMessageEntry>;

export type AppErrorCode = keyof typeof ERROR_CATALOG;
type UserFacingErrorCode = keyof typeof USER_FACING_ERROR_CATALOG;

export type ErrorParamsFor<C extends AppErrorCode> = (typeof ERROR_CATALOG)[C] extends (params: infer P) => string
  ? P
  : undefined;

export type NoParamAppErrorCode = {
  [C in AppErrorCode]: (typeof ERROR_CATALOG)[C] extends string ? C : never;
}[AppErrorCode];

export type ParameterizedAppErrorCode = Exclude<AppErrorCode, NoParamAppErrorCode>;

export type UserFacingErrorTranslations = {
  readonly [C in UserFacingErrorCode]: (typeof USER_FACING_ERROR_CATALOG)[C] extends (params: infer P) => string
    ? (params: P) => string
    : string;
};

export const CANCELLATION_ERROR_CODES: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "ENGINE_REVIEW_CANCELLED",
  "ENGINE_DISPOSED",
]);

export function isAppErrorCode(value: string): value is AppErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_CATALOG, value);
}

export function isUserFacingErrorCode(code: AppErrorCode): code is UserFacingErrorCode {
  return Object.prototype.hasOwnProperty.call(USER_FACING_ERROR_CATALOG, code);
}

export function formatErrorMessage<C extends NoParamAppErrorCode>(code: C): string;
export function formatErrorMessage<C extends ParameterizedAppErrorCode>(code: C, params: ErrorParamsFor<C>): string;
export function formatErrorMessage(code: AppErrorCode, params?: unknown): string {
  return formatErrorEntry(ERROR_CATALOG[code], params);
}

export function formatErrorEntry(entry: ErrorMessageEntry, params?: unknown): string {
  if (typeof entry === "function") {
    const safeParams = params !== null && typeof params === "object" && !Array.isArray(params) ? params : {};
    return (entry as (args: unknown) => string)(safeParams);
  }
  return entry;
}
