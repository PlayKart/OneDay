import React, { useId, useState } from "react";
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

/** A text field with a label that floats up into the border when filled or focused. */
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
  const [focused, setFocused] = useState(false);
  const floating = focused || value.length > 0;

  const shared = {
    id,
    name,
    value,
    placeholder: floating ? placeholder : undefined,
    autoFocus,
    disabled,
    maxLength,
    onKeyDown,
    onClick,
    "aria-label": label,
  };

  return (
    <div className={cn("relative rounded-control border border-line bg-surface transition-colors duration-200 ease-out focus-within:border-accent", disabled && "opacity-50", className)}>
      <label
        htmlFor={id}
        className={cn(
          "pointer-events-none absolute left-4 z-10 origin-left bg-surface px-1 transition-all duration-200 ease-out",
          floating
            ? "top-0 -translate-y-1/2 text-13 font-medium text-secondary"
            : "top-1/2 -translate-y-1/2 text-15 text-secondary"
        )}
      >
        {label}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          ref={textareaRef}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            e.currentTarget.scrollTop = 0;
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={cn(
            "block min-h-[56px] w-full resize-none rounded-control bg-transparent px-4 pb-3 pt-5 text-15 leading-relaxed text-text outline-none select-text",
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
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={cn(
            "block min-h-[56px] w-full rounded-control bg-transparent px-4 pb-2 pt-5 text-17 text-text outline-none",
            inputClassName
          )}
        />
      )}
    </div>
  );
}
