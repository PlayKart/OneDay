// src/components/ui/Surface.tsx
import React, { forwardRef } from "react";
import { cn } from "../../lib/utils";

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "card" | "plain";
}

/**
 * Content surface. Cards use the 16px radius and a 1px line. No shadow.
 */
export const Surface = forwardRef<HTMLDivElement, SurfaceProps>(
  ({ className, variant = "card", children, ...props }, ref) => {
    const variantStyles = {
      card: "bg-surface border border-line",
      plain: "bg-surface",
    };

    return (
      <div
        ref={ref}
        className={cn(
          "rounded-card p-4 sm:p-5 text-left text-text",
          variantStyles[variant],
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Surface.displayName = "Surface";
