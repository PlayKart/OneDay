// src/components/ui/Sheet.tsx
import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";

export interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg";
  showCloseButton?: boolean;
}

/**
 * Modal sheet. Uses the 24px radius and a token scrim.
 * Backdrop blur is allowed on the scrim only.
 */
export function Sheet({
  isOpen,
  onClose,
  title,
  description,
  footer,
  children,
  maxWidth = "md",
  showCloseButton = true,
}: SheetProps) {
  const titleId = React.useId();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  const maxWidthStyles = {
    sm: "sm:max-w-sm",
    md: "sm:max-w-md",
    lg: "sm:max-w-lg",
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="fixed inset-0 bg-bg/70 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={cn(
          "relative z-10 w-full bg-surface border border-line rounded-t-sheet sm:rounded-sheet p-6 flex flex-col max-h-[90dvh] pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 text-left",
          maxWidthStyles[maxWidth]
        )}
      >
        {(title || description || showCloseButton) && (
          <div className="flex items-start justify-between gap-4 mb-4 shrink-0">
            <div className="space-y-1">
              {title && (
                <h2 id={titleId} className="text-17 font-semibold text-text">{title}</h2>
              )}
              {description && (
                <p className="text-15 text-secondary">{description}</p>
              )}
            </div>
            {showCloseButton && (
              <button
                type="button"
                aria-label="Close sheet"
                onClick={onClose}
                className="inline-flex items-center justify-center w-9 h-9 min-w-[44px] min-h-[44px] rounded-control text-secondary hover:text-text hover:bg-hover transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface shrink-0"
              >
                <X weight="regular" size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2 pt-4 mt-4 border-t border-line shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
