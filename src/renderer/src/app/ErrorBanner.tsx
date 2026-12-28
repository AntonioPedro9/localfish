import { AlertCircle } from "lucide-react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/i18n";

interface ErrorBannerProps {
  message: string;
  onDismiss: () => void;
}

export function ErrorBanner({ message, onDismiss }: ErrorBannerProps) {
  const { t } = useI18n();

  return (
    <Alert variant="destructive" layout="banner" role="alert" className="justify-between gap-4">
      <div className="flex min-w-0 items-center gap-2">
        <AlertCircle className="size-4" aria-hidden="true" />
        <span className="min-w-0 truncate">{message}</span>
      </div>
      <Button variant="destructive-ghost" size="xs" onClick={onDismiss} className="shrink-0">
        {t.common.close}
      </Button>
    </Alert>
  );
}
