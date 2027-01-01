import React, { useId } from "react";
import { cn } from "../../lib/utils";

export interface FloatingFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  name?: string;
  multiline?: boolean;
  rows?: number;
  type?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  maxLength?: number;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  textareaClassName?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onFocus?: React.FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onClick?: React.MouseEventHandler<HTMLInputElement | HTMLTextAreaElement>;
}

/**
 * A text field with a plain label above it (8px gap).
 * The label never moves, so it can never overlap the field, its border or the
 * browser autofill background in any state.
 */
export function FloatingField({
  label,
  value,
  onChange,
  id: customId,
  name,
  multiline = false,
  rows = 3,
  type = "text",
  autoFocus,
  disabled = false,
  maxLength,
  placeholder,
  className,
  inputClassName,
  textareaClassName,
  inputRef,
  textareaRef,
  onKeyDown,
  onBlur,
  onFocus,
  onClick,
}: FloatingFieldProps) {
  const generatedId = useId();
  const id = customId || generatedId;

  const shared = {
    id,
    name,
    value,
    placeholder,
    autoFocus,
    disabled,
    maxLength,
    onKeyDown,
    onClick,
  };

  return (
    <div className={cn("w-full min-w-0", disabled && "opacity-50", className)}>
      <label
        htmlFor={id}
        className="mb-2 block text-13 font-medium text-secondary"
      >
        {label}
      </label>
      <div className="relative rounded-control border border-line bg-surface transition-colors duration-200 ease-out focus-within:border-accent">
        {multiline ? (
          <textarea
            {...shared}
            ref={textareaRef}
            rows={rows}
            onChange={(e) => onChange(e.target.value)}
            onFocus={(e) => {
              e.currentTarget.scrollTop = 0;
              onFocus?.(e);
            }}
            onBlur={(e) => {
              onBlur?.(e);
            }}
            className={cn(
              "block min-h-[56px] w-full resize-none rounded-control bg-transparent px-4 py-3 text-15 leading-relaxed text-text outline-none select-text",
              textareaClassName
            )}
          />
        ) : (
          <input
            {...shared}
            ref={inputRef}
            type={type}
            onChange={(e) => onChange(e.target.value)}
            onFocus={(e) => {
              onFocus?.(e);
            }}
            onBlur={(e) => {
              onBlur?.(e);
            }}
            className={cn(
              "block min-h-[48px] w-full rounded-control bg-transparent px-4 py-3 text-17 text-text outline-none",
              inputClassName
            )}
          />
        )}
      </div>
    </div>
  );
}
