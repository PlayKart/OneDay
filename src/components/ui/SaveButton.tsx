import React from "react";
import {
  CircleNotch,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { DrawnCheck } from "./DrawnCheck";

export type SaveState = "idle" | "saving" | "done";

export interface SaveButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  state: SaveState;
  children: React.ReactNode;
  savingLabel?: string;
  doneLabel?: string;
  fullWidth?: boolean;
}

/**
 * A save button driven by the real request state: idle, saving (progress bar
 * while the request is in flight), then done (check mark) only after success.
 */
export function SaveButton({
  state,
  children,
  savingLabel = "Saving...",
  doneLabel = "Saved",
  fullWidth = false,
  className,
  disabled,
  ...props
}: SaveButtonProps) {
  const isSaving = state === "saving";
  const isDone = state === "done";

  return (
    <button
      {...props}
      disabled={disabled || isSaving || isDone}
      data-save-state={state}
      aria-live="polite"
      className={cn(
        "relative inline-flex min-h-11 select-none items-center justify-center gap-2 overflow-hidden rounded-control px-4 text-15 font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-default",
        isDone ? "bg-accent text-bg" : "bg-accent text-bg hover:bg-accent/90",
        fullWidth && "w-full",
        className
      )}
    >
      {isSaving && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-bg/20"
        >
          <span className="save-progress block h-full w-1/2 bg-bg/70" />
        </span>
      )}
      <span className="relative z-10 flex items-center justify-center gap-2">
        {isSaving ? (
          <>
            <CircleNotch size={18} aria-hidden="true" className="animate-spin" />
            {savingLabel}
          </>
        ) : isDone ? (
          <>
            <DrawnCheck size={22} label={doneLabel} />
            {doneLabel}
          </>
        ) : (
          children
        )}
      </span>
    </button>
  );
}
