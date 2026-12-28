import { spawn } from "node:child_process";
import { dirname } from "node:path";
import { createInterface } from "node:readline";

import { createAppError } from "@shared/errors";

import { resolveStockfishBinary } from "./stockfishBinaryResolver";
import {
  MAX_STDERR_BUFFER_LINES,
  PROCESS_FORCE_KILL_DELAY_MS,
  PROCESS_GRACEFUL_QUIT_DELAY_MS,
} from "./stockfishConfig";

import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { Interface as ReadlineInterface } from "node:readline";
import type { AppError } from "@shared/errors";

interface UciProcessTransportCallbacks {
  onStdoutLine: (line: string) => void;
  onProcessTermination: (error: AppError | Error) => void;
}

export class StockfishProcessTransport {
  private activeProcess: ChildProcessWithoutNullStreams | null = null;
  private stdoutReadline: ReadlineInterface | null = null;
  private stderrReadline: ReadlineInterface | null = null;
  private recentStderrLines: string[] = [];
  private readonly shuttingDownProcesses = new Set<ChildProcessWithoutNullStreams>();

  public start(callbacks: UciProcessTransportCallbacks): void {
    const resolution = resolveStockfishBinary();
    if (!resolution.isAvailable) {
      throw resolution.error;
    }

    const child = spawn(resolution.binaryPath, [], {
      cwd: dirname(resolution.binaryPath),
      stdio: "pipe",
      windowsHide: true,
    });

    this.attachChildProcess(child, callbacks);
  }

  public isWritable(): boolean {
    const child = this.activeProcess;
    return child !== null && isProcessStillAlive(child) && isStdinWritable(child);
  }

  public writeLine(command: string): void {
    const stdin = this.activeProcess?.stdin;
    if (!stdin?.writable || stdin.destroyed) {
      return;
    }

    try {
      stdin.write(`${command}\n`);
    } catch {}
  }

  public detachAndTerminate(immediate: boolean): void {
    const child = this.activeProcess;
    this.clearActiveHandles();

    if (child) {
      this.trackAndStopChild(child, immediate);
    }

    if (immediate) {
      this.forceKillAllPending();
    }
  }

  private forceKillAllPending(): void {
    for (const child of Array.from(this.shuttingDownProcesses)) {
      forceKillProcessIfAlive(child);
      this.shuttingDownProcesses.delete(child);
    }
  }

  private attachChildProcess(child: ChildProcessWithoutNullStreams, callbacks: UciProcessTransportCallbacks): void {
    this.clearActiveHandles();
    this.activeProcess = child;
    this.recentStderrLines = [];

    child.stdin.on("error", () => {});

    this.stdoutReadline = createInterface({ input: child.stdout });
    this.stdoutReadline.on("line", (line) => {
      if (this.activeProcess === child) {
        callbacks.onStdoutLine(line);
      }
    });

    this.stderrReadline = createInterface({ input: child.stderr });
    this.stderrReadline.on("line", (line) => {
      if (this.activeProcess === child) {
        this.recordStderrLine(line);
      }
    });

    child.on("error", (error) => {
      if (this.activeProcess !== child) {
        return;
      }

      this.clearActiveHandles();
      callbacks.onProcessTermination(
        createAppError("ENGINE_PROCESS_ERROR", { detail: error.message }, { cause: error })
      );
    });

    child.on("exit", (code, signal) => {
      if (this.activeProcess !== child) {
        return;
      }

      const stderrLine = this.recentStderrLines.at(-1);
      this.clearActiveHandles();
      callbacks.onProcessTermination(createAppError("ENGINE_PROCESS_EXITED", { code, signal, stderrLine }));
    });
  }

  private clearActiveHandles(): void {
    this.activeProcess = null;
    this.stdoutReadline?.close();
    this.stderrReadline?.close();
    this.stdoutReadline = null;
    this.stderrReadline = null;
  }

  private recordStderrLine(rawLine: string): void {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      return;
    }

    this.recentStderrLines.push(trimmed);
    if (this.recentStderrLines.length > MAX_STDERR_BUFFER_LINES) {
      this.recentStderrLines.shift();
    }
  }

  private trackAndStopChild(child: ChildProcessWithoutNullStreams, immediate: boolean): void {
    if (!isProcessStillAlive(child)) {
      this.shuttingDownProcesses.delete(child);
      return;
    }

    if (immediate) {
      forceKillProcessIfAlive(child);
      this.shuttingDownProcesses.delete(child);
      return;
    }

    this.shuttingDownProcesses.add(child);
    child.once("exit", () => this.shuttingDownProcesses.delete(child));
    scheduleGracefulProcessShutdown(child);
  }
}

function scheduleGracefulProcessShutdown(child: ChildProcessWithoutNullStreams): void {
  const sigtermTimer = setTimeout(() => {
    if (isProcessStillAlive(child)) {
      try {
        child.kill("SIGTERM");
      } catch {}
    }
  }, PROCESS_GRACEFUL_QUIT_DELAY_MS);
  sigtermTimer.unref();

  const sigkillTimer = setTimeout(() => forceKillProcessIfAlive(child), PROCESS_FORCE_KILL_DELAY_MS);
  sigkillTimer.unref();

  child.once("exit", () => {
    clearTimeout(sigtermTimer);
    clearTimeout(sigkillTimer);
  });
}

function forceKillProcessIfAlive(child: ChildProcessWithoutNullStreams): void {
  if (!isProcessStillAlive(child)) {
    return;
  }

  try {
    child.kill("SIGKILL");
  } catch {}
}

function isProcessStillAlive(child: ChildProcessWithoutNullStreams): boolean {
  return child.exitCode === null && child.signalCode === null;
}

function isStdinWritable(child: ChildProcessWithoutNullStreams): boolean {
  return Boolean(child.stdin?.writable && !child.stdin.destroyed);
}
