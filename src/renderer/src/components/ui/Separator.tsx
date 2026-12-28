import { cn } from "@/lib/cn";

import type { ComponentProps } from "react";

export function Separator({ className, ...props }: ComponentProps<"div">) {
  return <div role="none" className={cn("h-px w-full shrink-0 bg-border-subtle", className)} {...props} />;
}
