import { cn } from "@/lib/cn";

import type { ComponentProps } from "react";

type AlertVariant = "neutral" | "destructive";
type AlertLayout = "inline" | "banner";

interface AlertProps extends ComponentProps<"div"> {
  variant?: AlertVariant;
  layout?: AlertLayout;
}

const BASE_ALERT_CLASS = "flex items-center gap-2 text-xs leading-relaxed [&_svg]:shrink-0";

const ALERT_VARIANT_CLASSES: Record<AlertVariant, string> = {
  neutral: "border-border-subtle bg-secondary/50 text-foreground",
  destructive: "border-destructive/60 bg-destructive/20 font-medium text-destructive-foreground",
};

const ALERT_LAYOUT_CLASSES: Record<AlertLayout, string> = {
  inline: "rounded-md border px-3.5 py-2.5",
  banner: "border-b px-4 py-2.5",
};

export function Alert({ className, variant = "neutral", layout = "inline", ...props }: AlertProps) {
  return (
    <div
      className={cn(BASE_ALERT_CLASS, ALERT_VARIANT_CLASSES[variant], ALERT_LAYOUT_CLASSES[layout], className)}
      {...props}
    />
  );
}
