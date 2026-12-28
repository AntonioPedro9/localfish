import { cn } from "@/lib/cn";

import type { ComponentProps } from "react";

type BadgeVariant = "default" | "secondary" | "muted";

interface BadgeProps extends ComponentProps<"span"> {
  variant?: BadgeVariant;
}

const BASE_BADGE_CLASS =
  "inline-flex select-none items-center justify-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold leading-5 shadow-sm transition-colors";

const BADGE_VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: "border-transparent bg-primary text-primary-foreground",
  secondary: "border-border bg-secondary text-secondary-foreground",
  muted: "border-border bg-secondary text-muted-foreground",
};

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return <span className={cn(BASE_BADGE_CLASS, BADGE_VARIANT_CLASSES[variant], className)} {...props} />;
}
