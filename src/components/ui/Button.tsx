// src/components/ui/Button.tsx
import React, { forwardRef } from "react";
import {
  CircleNotch,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium select-none cursor-pointer rounded-control transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none";

    const variantStyles = {
      primary: "bg-accent text-bg hover:bg-accent/90 active:bg-accent/80",
      secondary: "bg-surface text-text border border-line hover:bg-hover active:bg-hover",
      ghost: "bg-transparent text-secondary hover:text-text hover:bg-hover",
      danger: "bg-transparent text-error border border-error/40 hover:bg-error/10 active:bg-error/15",
      outline: "bg-transparent text-text border border-line hover:bg-hover active:bg-hover",
    };

    const sizeStyles = {
      sm: "h-9 px-3 text-13 gap-2",
      md: "h-11 px-4 text-15 gap-2 min-h-[44px]",
      lg: "h-12 px-5 text-17 gap-2 min-h-[48px]",
    };

    return (
      <button
        ref={ref}
        data-variant={variant}
        disabled={disabled || isLoading}
        className={cn(
          baseStyles,
          variantStyles[variant],
          sizeStyles[size],
          fullWidth && "w-full",
          className
        )}
        {...props}
      >
        {isLoading ? (
          <CircleNotch
            weight="regular"
            aria-hidden="true"
            className="w-4 h-4 animate-spin shrink-0 text-current"
          />
        ) : (
          leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!isLoading && rightIcon && (
          <span className="shrink-0 flex items-center">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
