// src/components/ui/Toast.tsx
import React from "react";
import {
  X,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastProps {
  message: React.ReactNode;
  tone?: "default" | "error";
  action?: ToastAction;
  onDismiss?: () => void;
  className?: string;
}

/**
 * Inline toast message. Errors say what happened and how to fix it.
 * No icon by default; an icon is used only for the dismiss control.
 */
export function Toast({
  message,
  tone = "default",
  action,
  onDismiss,
  className,
}: ToastProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-center gap-3 w-full max-w-md px-4 py-3 rounded-card border bg-surface text-15",
        tone === "error" ? "border-error/40 text-error" : "border-line text-text",
        className
      )}
    >
      <span className="flex-1">{message}</span>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="text-15 font-medium text-accent rounded-control hover:bg-hover px-2 py-1 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface shrink-0"
        >
          {action.label}
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="inline-flex items-center justify-center w-9 h-9 rounded-control text-secondary hover:text-text hover:bg-hover transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface shrink-0"
        >
          <X weight="regular" size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
