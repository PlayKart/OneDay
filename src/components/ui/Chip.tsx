// src/components/ui/Chip.tsx
import React from "react";
import { cn } from "../../lib/utils";

export interface ChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "neutral" | "selected" | "error";
}

/**
 * Small label. Full radius is reserved for chips and avatars.
 * Accent marks selected state only.
 */
export function Chip({
  className,
  variant = "neutral",
  children,
  ...props
}: ChipProps) {
  const variantStyles = {
    neutral: "bg-surface text-text border border-line",
    selected: "bg-accent/15 text-accent border border-accent/40",
    error: "bg-surface text-error border border-error/40",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 text-13 font-medium rounded-full select-none shrink-0",
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
