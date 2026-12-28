import { DEFAULT_POSITION } from "chess.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { assertValidGameReviewRequest, assertValidLiveAnalysisRequest } from "@main/ipc/ipcValidators";
import { registerIpcHandlers } from "@main/ipc/registerIpcHandlers";
import { isAllowedInternalNavigation, isSafeHttpUrl } from "@main/security/urlSecurityUtils";
import { resolveProductionRendererUrl } from "@main/window/rendererEntryResolver";
import { MAX_GAME_REVIEW_MOVES } from "@shared/constants/chessConstants";
import { IPC_CHANNELS } from "@shared/constants/ipcChannels";
import {
  createAppError,
  getUserErrorMessage,
  isAppError,
  isCancellationError,
  serializeErrorForIpc,
} from "@shared/errors";

import { parseImportedChessInput } from "@/features/import/utils/chessNotationParser";
import { getRegisteredIpcHandler, resetElectronStub } from "./helpers/electronStub";

import type { StockfishEngineService } from "@main/analysis/stockfishEngineService";

function expectAppErrorCode(action: () => unknown, expectedCode: string): void {
  try {
    action();
    expect.unreachable(`Expected AppError with code ${expectedCode}`);
  } catch (error) {
    expect(isAppError(error)).toBe(true);
    if (isAppError(error)) {
      expect(error.code).toBe(expectedCode);
    }
  }
}

describe("AppError Electron IPC round-trip", () => {
  it("preserves cancellation semantics and localized parameterized messages across Electron IPC wrapping", () => {
    const cancelledIpcError = serializeErrorForIpc(createAppError("ENGINE_REVIEW_CANCELLED"));
    const electronWrappedCancel = new Error(
      `Error invoking remote method 'engine:review-game': Error: ${cancelledIpcError.message}`
    );
    expect(isCancellationError(electronWrappedCancel)).toBe(true);

    const tooManyMovesIpcError = serializeErrorForIpc(createAppError("IPC_REVIEW_TOO_MANY_MOVES", { maxMoves: 1000 }));
    const electronWrappedLimit = new Error(
      `Error invoking remote method 'engine:review-game': Error: ${tooManyMovesIpcError.message}`
    );
    expect(isCancellationError(electronWrappedLimit)).toBe(false);

    const localizedPtBr = getUserErrorMessage(electronWrappedLimit, "ENGINE_REVIEW_FAILED", "pt-BR");
    expect(localizedPtBr).toContain("1000");
    expect(localizedPtBr.toLowerCase()).toContain("limite");
  });
});

describe("IPC validators", () => {
  it("sanitizes valid live-analysis payloads and blocks UCI command injection and overflows", () => {
    const valid = assertValidLiveAnalysisRequest({
      fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -",
      initialFen: DEFAULT_POSITION,
      movesUci: ["E2E4"],
      depthPreset: "deep",
      jobId: 3,
    });
    expect(valid).toEqual({
      fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      initialFen: DEFAULT_POSITION,
      movesUci: ["e2e4"],
      depthPreset: "deep",
      jobId: 3,
    });

    expectAppErrorCode(
      () => assertValidLiveAnalysisRequest({ fen: DEFAULT_POSITION, depthPreset: "ultra" }),
      "IPC_INVALID_ANALYSIS_DEPTH_PRESET"
    );

    // Attempted UCI command injection via newline control character in FEN
    expectAppErrorCode(
      () => assertValidLiveAnalysisRequest({ fen: `${DEFAULT_POSITION}\nquit` }),
      "IPC_INVALID_LIVE_ANALYSIS_FEN"
    );
    expectAppErrorCode(
      () => assertValidLiveAnalysisRequest({ fen: DEFAULT_POSITION, movesUci: ["invalid"] }),
      "IPC_INVALID_UCI_MOVE"
    );
    expectAppErrorCode(
      () =>
        assertValidLiveAnalysisRequest({
          fen: DEFAULT_POSITION,
          movesUci: Array.from({ length: MAX_GAME_REVIEW_MOVES + 1 }, () => "e2e4"),
        }),
      "IPC_UCI_HISTORY_TOO_LONG"
    );
  });

  it("validates game review requests", () => {
    const parsed = parseImportedChessInput("1. e4 e5");
    const validated = assertValidGameReviewRequest({
      initialFen: parsed.initialFen,
      moves: parsed.moves,
      whiteElo: "1600",
      depthPreset: "fast",
      jobId: 1,
    });
    expect(validated.moves).toHaveLength(2);
    expect(validated.depthPreset).toBe("fast");

    expectAppErrorCode(
      () =>
        assertValidGameReviewRequest({
          initialFen: parsed.initialFen,
          moves: parsed.moves,
          depthPreset: "invalid",
        }),
      "IPC_INVALID_ANALYSIS_DEPTH_PRESET"
    );

    expectAppErrorCode(
      () => assertValidGameReviewRequest({ initialFen: DEFAULT_POSITION, moves: [{ bad: true }] }),
      "IPC_INVALID_REVIEW_MOVE_METADATA"
    );
  });
});

describe("IPC sender guard & URL security", () => {
  const originalDevUrl = process.env.ELECTRON_RENDERER_URL;

  afterEach(() => {
    resetElectronStub();
    if (originalDevUrl === undefined) {
      delete process.env.ELECTRON_RENDERER_URL;
    } else {
      process.env.ELECTRON_RENDERER_URL = originalDevUrl;
    }
  });

  it("allows only http/https external URLs and exact internal renderer origins", () => {
    expect(isSafeHttpUrl("https://github.com/AntonioPedro9/localfish")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:5173")).toBe(true);
    expect(isSafeHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("not a url")).toBe(false);

    delete process.env.ELECTRON_RENDERER_URL;
    expect(isAllowedInternalNavigation(resolveProductionRendererUrl())).toBe(true);
    expect(isAllowedInternalNavigation("file:///etc/passwd")).toBe(false);
    expect(isAllowedInternalNavigation("https://attacker.example")).toBe(false);

    process.env.ELECTRON_RENDERER_URL = "http://localhost:5173";
    expect(isAllowedInternalNavigation("http://localhost:5173/index.html")).toBe(true);
    expect(isAllowedInternalNavigation("http://localhost:9999/index.html")).toBe(false);
  });

  it("rejects unauthorized IPC senders and forwards trusted main-frame requests", () => {
    delete process.env.ELECTRON_RENDERER_URL;
    const startLiveAnalysis = vi.fn();
    const fakeService = {
      startLiveAnalysis,
      stopLiveAnalysis: vi.fn(),
      resetGameEngineState: vi.fn(),
      reviewGame: vi.fn(),
      stopGameReview: vi.fn(),
    } as unknown as StockfishEngineService;

    registerIpcHandlers(fakeService);
    const handler = getRegisteredIpcHandler(IPC_CHANNELS.ENGINE_START_ANALYSIS);
    expect(handler).toBeDefined();

    // External origin blocked
    const externalFrame = { url: "https://evil.example/" };
    expect(() =>
      handler?.(
        { senderFrame: externalFrame, sender: { mainFrame: externalFrame, isDestroyed: () => false, send: vi.fn() } },
        { fen: DEFAULT_POSITION }
      )
    ).toThrow(/\[IPC_UNAUTHORIZED_SENDER\]/);

    // Subframe blocked even on trusted URL
    const mainFrame = { url: resolveProductionRendererUrl() };
    const subFrame = { url: resolveProductionRendererUrl() };
    expect(() =>
      handler?.(
        { senderFrame: subFrame, sender: { mainFrame, isDestroyed: () => false, send: vi.fn() } },
        { fen: DEFAULT_POSITION }
      )
    ).toThrow(/\[IPC_UNAUTHORIZED_SENDER\]/);

    // Trusted main frame succeeds
    handler?.(
      { senderFrame: mainFrame, sender: { mainFrame, isDestroyed: () => false, send: vi.fn() } },
      { fen: DEFAULT_POSITION, jobId: 5 }
    );
    expect(startLiveAnalysis).toHaveBeenCalledTimes(1);
    expect(startLiveAnalysis.mock.calls[0]?.[0]).toMatchObject({ fen: DEFAULT_POSITION, jobId: 5 });
  });
});
