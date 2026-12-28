import { cn } from "@/lib/cn";

import type { ComponentProps } from "react";

interface ProgressProps extends ComponentProps<"div"> {
  value: number;
}

export function Progress({ value, className, ...props }: ProgressProps) {
  const clampedValue = clampPercentage(value);

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clampedValue}
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-secondary", className)}
      {...props}
    >
      <div
        className="h-full w-full flex-1 bg-primary transition-transform duration-150"
        style={{ transform: `translateX(-${100 - clampedValue}%)` }}
      />
    </div>
  );
}

function clampPercentage(value: number): number {
  return Math.max(0, Math.min(100, value));
}
