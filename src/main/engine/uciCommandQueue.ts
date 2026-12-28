import { createAppError } from "@shared/errors";

import type { AppError, NoParamAppErrorCode } from "@shared/errors";

interface PendingTokenResolver {
  resolve: () => void;
  reject: (error: Error) => void;
  timeoutId: NodeJS.Timeout;
}

export class UciCommandQueue {
  private pendingUciOkResolvers: PendingTokenResolver[] = [];
  private pendingReadyResolvers: PendingTokenResolver[] = [];
  private pendingStopResolvers: Array<() => void> = [];

  public waitForUciOk(timeoutMs: number, onTimeout: (error: AppError) => void): Promise<void> {
    return this.waitForToken(this.pendingUciOkResolvers, "ENGINE_TIMEOUT_UCIOK", timeoutMs, onTimeout);
  }

  public waitForReadyOk(timeoutMs: number, onTimeout: (error: AppError) => void): Promise<void> {
    return this.waitForToken(this.pendingReadyResolvers, "ENGINE_TIMEOUT_READYOK", timeoutMs, onTimeout);
  }

  public resolveUciOk(): void {
    this.resolveNextToken(this.pendingUciOkResolvers);
  }

  public resolveReadyOk(): void {
    this.resolveNextToken(this.pendingReadyResolvers);
  }

  public registerStopWaiter(timeoutMs: number, onTimeout: () => void, onSettled: () => void): Promise<void> {
    return new Promise<void>((resolve) => {
      let isHalted = false;

      const finishHalt = () => {
        if (isHalted) {
          return;
        }
        isHalted = true;
        clearTimeout(safetyTimer);
        this.pendingStopResolvers = this.pendingStopResolvers.filter((entry) => entry !== finishHalt);
        onSettled();
        resolve();
      };

      const safetyTimer = setTimeout(() => {
        if (!isHalted) {
          onTimeout();
          finishHalt();
        }
      }, timeoutMs);

      this.pendingStopResolvers.push(finishHalt);
    });
  }

  public hasPendingStopWaiters(): boolean {
    return this.pendingStopResolvers.length > 0;
  }

  public flushStopWaiters(): void {
    const resolvers = this.pendingStopResolvers.splice(0);
    for (const resolver of resolvers) {
      resolver();
    }
  }

  public rejectAllPending(reason: Error): void {
    this.flushStopWaiters();
    this.rejectTokenQueue(this.pendingUciOkResolvers, reason);
    this.rejectTokenQueue(this.pendingReadyResolvers, reason);
  }

  private waitForToken(
    queue: PendingTokenResolver[],
    timeoutErrorCode: NoParamAppErrorCode,
    timeoutMs: number,
    onTimeout: (error: AppError) => void
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        const entryIndex = queue.findIndex((entry) => entry.timeoutId === timeoutId);
        if (entryIndex !== -1) {
          queue.splice(entryIndex, 1);
        }
        const error = createAppError(timeoutErrorCode);
        onTimeout(error);
        reject(error);
      }, timeoutMs);

      queue.push({ resolve, reject, timeoutId });
    });
  }

  private resolveNextToken(queue: PendingTokenResolver[]): void {
    const nextResolver = queue.shift();
    if (nextResolver) {
      clearTimeout(nextResolver.timeoutId);
      nextResolver.resolve();
    }
  }

  private rejectTokenQueue(queue: PendingTokenResolver[], reason: Error): void {
    const pending = queue.splice(0);
    for (const entry of pending) {
      clearTimeout(entry.timeoutId);
      entry.reject(reason);
    }
  }
}
