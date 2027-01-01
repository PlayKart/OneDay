// src/components/ui/IconButton.tsx
import React, { forwardRef } from "react";
import {
  CircleNotch,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
  variant?: "ghost" | "secondary" | "outline" | "primary" | "danger";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      className,
      variant = "ghost",
      size = "md",
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center rounded-xl select-none cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.95]";

    const variantStyles = {
      ghost:
        "bg-transparent text-text hover:text-text hover:bg-text/[0.06]",
      secondary:
        "bg-surface text-text border border-line hover:bg-surface hover:text-text",
      outline:
        "bg-transparent text-text border border-line hover:bg-text/[0.04] hover:text-text hover:border-line",
      primary:
        "bg-text text-bg hover:bg-text font-semibold ",
      danger:
        "bg-error/15 text-error border border-error hover:bg-error/15",
    };

    // Note: even for 'sm', min-h-[44px] min-w-[44px] ensures minimum touch target hit zone on mobile
    const sizeStyles = {
      sm: "w-9 h-9 min-w-[44px] min-h-[44px]",
      md: "w-11 h-11 min-w-[44px] min-h-[44px]",
      lg: "w-12 h-12 min-w-[48px] min-h-[48px]",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
        {...props}
      >
        {isLoading ? (
          <CircleNotch className="w-4 h-4 animate-spin text-current" />
        ) : (
          children
        )}
      </button>
    );
  }
);

IconButton.displayName = "IconButton";
