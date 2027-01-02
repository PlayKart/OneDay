// src/components/ui/Textarea.tsx
import React, { forwardRef, useId } from "react";
import { cn } from "../../lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
  showCount?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      label,
      helperText,
      error,
      showCount = false,
      maxLength,
      value,
      defaultValue,
      id: customId,
      disabled,
      rows = 3,
      placeholder,
      onFocus,
      onBlur,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const id = customId || generatedId;
    const errorId = `${id}-error`;
    const helperId = `${id}-helper`;
    const charCount = typeof value === "string" ? value.length : 0;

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
            "relative rounded-card border bg-surface transition-colors duration-200 ease-out",
            error
              ? "border-error focus-within:border-error"
              : "border-line hover:border-line focus-within:border-accent",
            disabled && "opacity-50"
          )}
        >
          {showCount && maxLength && (
            <span className="absolute right-4 top-2 text-13 tabular-nums text-secondary">
              {charCount}/{maxLength}
            </span>
          )}
          <textarea
            ref={ref}
            id={id}
            rows={rows}
            value={value}
            defaultValue={defaultValue}
            maxLength={maxLength}
            disabled={disabled}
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
              "block w-full resize-none rounded-card bg-transparent px-4 py-3 text-15 leading-relaxed text-text placeholder:text-secondary outline-none transition-colors duration-200 ease-out",
              showCount && maxLength && "pt-7",
              disabled && "cursor-not-allowed",
              className
            )}
            {...props}
          />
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

Textarea.displayName = "Textarea";
