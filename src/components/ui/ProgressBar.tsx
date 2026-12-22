// src/components/ui/ProgressBar.tsx
import React from "react";
import { cn } from "../../lib/utils";

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number; // 0 to 100
  variant?: "accent" | "white";
  size?: "sm" | "md" | "lg";
  label?: string;
  showValue?: boolean;
}

export function ProgressBar({
  value,
  variant = "accent",
  size = "md",
  label,
  showValue = false,
  className,
  ...props
}: ProgressBarProps) {
  const clampedValue = Math.min(100, Math.max(0, isNaN(value) ? 0 : value));

  const variantFills = {
    accent: "bg-accent",
    white: "bg-text",
  };

  const sizeHeights = {
    sm: "h-1",
    md: "h-2",
    lg: "h-3",
  };

  return (
    <div className={cn("w-full space-y-2", className)} {...props}>
      {(label || showValue) && (
        <div className="flex justify-between items-center text-15">
          {label && <span className="text-secondary font-medium">{label}</span>}
          {showValue && (
            <span className="text-text font-medium tabular-nums">
              {Math.round(clampedValue)}%
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={Math.round(clampedValue)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || "Progress"}
        className={cn("w-full bg-hover rounded-full overflow-hidden", sizeHeights[size])}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-200 ease-out",
            variantFills[variant]
          )}
          style={{ width: `${clampedValue}%` }}
        />
      </div>
    </div>
  );
}
