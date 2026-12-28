import { Component } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useI18n } from "@/i18n";

import type { ErrorInfo, ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("[localfish] Uncaught error in React tree:", error, errorInfo);
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return <ErrorBoundaryFallback />;
    }

    return this.props.children;
  }
}

function ErrorBoundaryFallback() {
  const { t } = useI18n();

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background p-6 text-foreground">
      <Card role="alert" className="flex w-full max-w-md flex-col items-center gap-5 p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full border border-destructive/60 bg-destructive/20 text-destructive-foreground">
          <AlertCircle className="size-6" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-semibold leading-tight tracking-tight text-foreground">
            {t.errorBoundary.title}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{t.errorBoundary.description}</p>
        </div>

        <Button onClick={reloadWindow}>
          <RotateCcw />
          <span>{t.errorBoundary.reloadButton}</span>
        </Button>
      </Card>
    </div>
  );
}

function reloadWindow(): void {
  window.location.reload();
}
