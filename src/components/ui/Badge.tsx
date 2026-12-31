// src/components/ui/Badge.tsx
import React from "react";
import { cn } from "../../lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "neutral" | "freeze" | "fire" | "success" | "danger" | "outline";
  size?: "sm" | "md";
}

export function Badge({
  className,
  variant = "neutral",
  size = "sm",
  children,
  ...props
}: BadgeProps) {
  const variantStyles = {
    neutral: "bg-surface text-text border border-line",
    freeze:
      "bg-surface text-secondary border border-line ",
    fire:
      "bg-accent text-accent border border-accent ",
    success: "bg-surface text-secondary border border-line",
    danger: "bg-error/15 text-error border border-error",
    outline: "bg-transparent text-text border border-line",
  };

  const sizeStyles = {
    sm: "px-2 py-0.5 text-[10px] font-mono   rounded-md",
    md: "px-2.5 py-1 text-xs font-mono   rounded-lg",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-bold select-none shrink-0",
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

/**
 * UnboxedMeta: Renders clean metadata according to zero-pill discipline
 * (e.g., "Sports · 4 min read · Everyday")
 */
export interface UnboxedMetaProps extends React.HTMLAttributes<HTMLDivElement> {
  items: React.ReactNode[];
  separator?: string;
}

export function UnboxedMeta({
  items,
  separator = "·",
  className,
  ...props
}: UnboxedMetaProps) {
  const filtered = items.filter(Boolean);
  return (
    <div
      className={cn(
        "flex items-center flex-wrap gap-2 text-xs text-text",
        className
      )}
      {...props}
    >
      {filtered.map((item, index) => (
        <React.Fragment key={index}>
          {index > 0 && <span aria-hidden="true" className="text-secondary">{separator}</span>}
          <span>{item}</span>
        </React.Fragment>
      ))}
    </div>
  );
}
