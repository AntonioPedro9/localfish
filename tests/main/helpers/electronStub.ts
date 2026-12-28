type IpcInvokeListener = (event: unknown, ...args: unknown[]) => unknown;

const registeredHandlers = new Map<string, IpcInvokeListener>();

export const app = {
  isPackaged: false,
  getAppPath: (): string => process.cwd(),
};

export const ipcMain = {
  handle(channel: string, listener: IpcInvokeListener): void {
    registeredHandlers.set(channel, listener);
  },
  removeHandler(channel: string): void {
    registeredHandlers.delete(channel);
  },
};

export function getRegisteredIpcHandler(channel: string): IpcInvokeListener | undefined {
  return registeredHandlers.get(channel);
}

export function resetElectronStub(): void {
  app.isPackaged = false;
  app.getAppPath = () => process.cwd();
  registeredHandlers.clear();
}
