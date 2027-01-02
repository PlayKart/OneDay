// src/components/ui/Input.tsx
import React, { forwardRef, useId } from "react";
import { cn } from "../../lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      label,
      helperText,
      error,
      leftIcon,
      rightIcon,
      id: customId,
      disabled,
      placeholder,
      onFocus,
      onBlur,
      value,
      defaultValue,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const id = customId || generatedId;
    const errorId = `${id}-error`;
    const helperId = `${id}-helper`;
    const hasLabel = Boolean(label);

    return (
      <div className="w-full text-left">
        {label && (
          <label
            htmlFor={id}
            className="mb-2 block text-13 font-medium text-secondary"
          >
            {label}
          </label>
        )}
        <div
          className={cn(
            "relative flex items-center rounded-control border bg-surface transition-colors duration-200 ease-out",
            error
              ? "border-error focus-within:border-error"
              : "border-line hover:border-line focus-within:border-accent",
            disabled && "opacity-50"
          )}
        >
          {leftIcon && (
            <div className="pointer-events-none absolute left-3 flex items-center text-secondary">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={id}
            disabled={disabled}
            value={value}
            defaultValue={defaultValue}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : helperText ? helperId : undefined}
            onFocus={(e) => {
              onFocus?.(e);
            }}
            onBlur={(e) => {
              onBlur?.(e);
            }}
            className={cn(
              "w-full rounded-control bg-transparent text-17 text-text placeholder:text-secondary outline-none transition-colors duration-200 ease-out",
              hasLabel ? "min-h-[48px] px-3 py-3" : "h-11 px-3",
              leftIcon && "pl-10",
              rightIcon && "pr-10",
              disabled && "cursor-not-allowed",
              className
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3 z-10 flex items-center text-secondary">
              {rightIcon}
            </div>
          )}
        </div>
        {error ? (
          <p id={errorId} className="mt-1.5 text-15 text-error">
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="mt-1.5 text-15 text-secondary">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
