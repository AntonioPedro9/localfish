import { cn } from "@/lib/cn";

import type { ComponentProps } from "react";

type ButtonVariant = "default" | "outline" | "secondary" | "ghost" | "destructive-ghost";
type ButtonSize = "xs" | "sm" | "default" | "lg" | "icon-xs" | "icon-sm" | "icon";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BASE_BUTTON_CLASS =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0";

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
  outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
  secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
  ghost: "hover:bg-accent hover:text-accent-foreground",
  "destructive-ghost":
    "font-semibold text-destructive-foreground hover:bg-destructive/30 hover:text-destructive-foreground",
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3.5",
  sm: "h-8 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
  default: "h-9 gap-2 px-4 text-sm [&_svg:not([class*='size-'])]:size-4",
  lg: "h-10 gap-2 px-6 text-sm [&_svg:not([class*='size-'])]:size-4",
  "icon-xs": "h-7 w-7 p-0 [&_svg:not([class*='size-'])]:size-3.5",
  "icon-sm": "h-8 w-8 p-0 [&_svg:not([class*='size-'])]:size-4",
  icon: "h-9 w-9 p-0 [&_svg:not([class*='size-'])]:size-4",
};

export function Button({ className, variant = "default", size = "default", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(BASE_BUTTON_CLASS, BUTTON_VARIANT_CLASSES[variant], BUTTON_SIZE_CLASSES[size], className)}
      {...props}
    />
  );
}
