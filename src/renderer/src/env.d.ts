/// <reference types="vite/client" />

import type { LocalfishApi } from "@shared/types/ipc";

declare global {
  interface Window {
    localfishApi: LocalfishApi;
  }
}
