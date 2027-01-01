// src/components/ui/Input.tsx
import React, { forwardRef, useId, useState } from "react";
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
    const [focused, setFocused] = useState(false);
    const hasLabel = Boolean(label);
    const hasValue =
      value !== undefined ? String(value).length > 0 : Boolean(defaultValue);
    const floating = hasLabel && (focused || hasValue);

    return (
      <div className="w-full text-left">
        <div
          className={cn(
            "relative flex items-center rounded-control border bg-surface transition-colors duration-200 ease-out",
            error
              ? "border-error focus-within:border-error"
              : "border-line hover:border-line focus-within:border-accent",
            disabled && "opacity-50"
          )}
        >
          {label && (
            <label
              htmlFor={id}
              className={cn(
                "pointer-events-none absolute z-10 origin-left bg-surface px-1 transition-all duration-200 ease-out",
                leftIcon ? "left-9" : "left-3",
                floating
                  ? "top-0 -translate-y-1/2 text-13 font-medium text-secondary"
                  : "top-1/2 -translate-y-1/2 text-15 text-secondary"
              )}
            >
              {label}
            </label>
          )}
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
            placeholder={floating ? placeholder : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : helperText ? helperId : undefined}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            className={cn(
              "w-full rounded-control bg-transparent text-17 text-text placeholder:text-secondary outline-none transition-colors duration-200 ease-out",
              hasLabel ? "min-h-[56px] px-3 pb-2 pt-5" : "h-11 px-3",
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
