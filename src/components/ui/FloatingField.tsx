import React, { useId, useState } from "react";
import { cn } from "../../lib/utils";

export interface FloatingFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  multiline?: boolean;
  rows?: number;
  type?: string;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
}

/** A text field with a label that floats up into the border when filled or focused. */
export function FloatingField({
  label,
  value,
  onChange,
  id: customId,
  multiline = false,
  rows = 3,
  type = "text",
  autoFocus,
  placeholder,
  className,
}: FloatingFieldProps) {
  const generatedId = useId();
  const id = customId || generatedId;
  const [focused, setFocused] = useState(false);
  const floating = focused || value.length > 0;

  const shared = {
    id,
    value,
    placeholder: floating ? placeholder : undefined,
    autoFocus,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    "aria-label": label,
  };

  return (
    <div className={cn("relative rounded-card border border-line bg-surface", className)}>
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
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            e.currentTarget.scrollTop = 0;
          }}
          className="block min-h-[56px] w-full resize-none rounded-card bg-transparent px-4 pb-3 pt-5 text-15 leading-relaxed text-text outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        />
      ) : (
        <input
          {...shared}
          type={type}
          onChange={(e) => onChange(e.target.value)}
          className="block min-h-[56px] w-full rounded-card bg-transparent px-4 pb-2 pt-5 text-17 text-text outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        />
      )}
    </div>
  );
}
