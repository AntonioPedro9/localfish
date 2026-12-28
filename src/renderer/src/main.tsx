import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { TooltipProvider } from "@/components/ui/Tooltip";
import { App } from "./app/App";
import { ErrorBoundary } from "./app/ErrorBoundary";
import { I18nProvider } from "./i18n";

import "./assets/styles/globals.css";

const rootElement = document.getElementById("root");

if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <I18nProvider>
        <ErrorBoundary>
          <TooltipProvider delayDuration={350} skipDelayDuration={150}>
            <App />
          </TooltipProvider>
        </ErrorBoundary>
      </I18nProvider>
    </StrictMode>
  );
}
