// src/components/NotePanel.tsx
//
// Note panel for the Habits screen. It grows out of the card's Notes button,
// fills the middle half of the screen (25% to 75%), and dims the rest.
// Closes on backdrop tap, Escape and Android Back (popstate). Focus is trapped
// inside the panel and returned to the trigger when it closes.

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "./ui";

export interface NotePanelHabit {
  id: string;
  name: string;
  notes?: string | null;
}

export interface NotePanelProps {
  habit: NotePanelHabit;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
  /** Shown when the panel holds tour example content. */
  badge?: string;
  /** Opens for the walkthrough: no history entry, Back and Escape stay with the tour. */
  tourMode?: boolean;
  onClose: () => void;
  onEdit: (habit: NotePanelHabit, focusNotes: boolean) => void;
}

const NOTE_HISTORY_MARKER = "__onedayNotePanel";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function cleanNote(value: string | null | undefined): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") return "";
  return value;
}

export function NotePanel({ habit, triggerRef, badge, tourMode = false, onClose, onEdit }: NotePanelProps) {
  const reduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const closedRef = useRef(false);
  const handoffRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [origin, setOrigin] = useState<string>("100% 0%");
  const note = cleanNote(habit.notes);
  const hasNote = note.trim().length > 0;

  // Place the scale origin at the Notes button so the panel grows out of it.
  useLayoutEffect(() => {
    const trigger = triggerRef?.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const t = trigger.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    if (!p.width || !p.height) return;
    const x = Math.min(Math.max(t.left + t.width / 2 - p.left, 0), p.width);
    const y = Math.min(Math.max(t.top + t.height / 2 - p.top, 0), p.height);
    setOrigin(`${Math.round(x)}px ${Math.round(y)}px`);
  }, [triggerRef]);

  const consumeHistoryEntry = useCallback(() => {
    try {
      if (typeof window !== "undefined" && (window.history.state as any)?.[NOTE_HISTORY_MARKER]) {
        window.history.back();
      }
    } catch {
      // Ignore history errors in restricted environments.
    }
  }, []);

  const closeFromUi = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    // Consume the history entry pushed for Android Back, so Back does not
    // leave the Habits screen after the panel closes.
    consumeHistoryEntry();
    onCloseRef.current();
  }, [consumeHistoryEntry]);

  const handleEdit = useCallback(
    (focusNotes: boolean) => {
      if (handoffRef.current) return;
      handoffRef.current = true;
      closedRef.current = true;
      consumeHistoryEntry();
      onEdit(habit, focusNotes);
    },
    [consumeHistoryEntry, habit, onEdit]
  );

  // Android Back (popstate), Escape, and Tab focus trap.
  useEffect(() => {
    const previousActive =
      typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const trigger = triggerRef?.current || null;

    if (!tourMode) {
      try {
        if (typeof window !== "undefined" && !(window.history.state as any)?.[NOTE_HISTORY_MARKER]) {
          window.history.pushState(
            { ...(window.history.state || {}), [NOTE_HISTORY_MARKER]: true },
            ""
          );
        }
      } catch {
        // Ignore history errors.
      }
    }

    const handlePopState = () => {
      if (tourMode || closedRef.current) return;
      closedRef.current = true;
      onCloseRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (tourMode) return;
        e.preventDefault();
        e.stopPropagation();
        closeFromUi();
        return;
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (focusables.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("popstate", handlePopState);
    document.addEventListener("keydown", handleKeyDown, true);

    const focusTimer = window.setTimeout(() => {
      const target = closeButtonRef.current || panelRef.current;
      target?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("popstate", handlePopState);
      document.removeEventListener("keydown", handleKeyDown, true);
      const returnTarget = trigger || previousActive;
      // When Edit or Add note hands off to the edit modal, focus belongs in
      // the modal, not back on the Notes button behind it.
      if (!handoffRef.current && returnTarget && typeof returnTarget.focus === "function") {
        window.setTimeout(() => {
          try {
            returnTarget.focus();
          } catch {
            // The trigger may be gone after an edit or delete.
          }
        }, 0);
      }
    };
  }, [closeFromUi, triggerRef, tourMode]);

  const motionProps = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.16, ease: "easeOut" as const },
      }
    : {
        initial: { opacity: 0, scale: 0.45 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.6 },
        transition: { type: "spring" as const, stiffness: 260, damping: 26, mass: 0.9 },
      };

  return (
    <div className="fixed inset-0 z-[130]">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0.12 : 0.2, ease: "easeOut" }}
        className="absolute inset-0 bg-bg/75 backdrop-blur-sm"
        onClick={closeFromUi}
        aria-hidden="true"
      />

      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="habit-note-title"
        tabIndex={-1}
        data-note-panel="true"
        initial={motionProps.initial}
        animate={motionProps.animate}
        exit={motionProps.exit}
        transition={motionProps.transition}
        style={{ transformOrigin: origin }}
        className="fixed inset-x-4 top-[25dvh] z-[131] mx-auto flex h-[50dvh] max-w-md flex-col rounded-today border border-line bg-surface p-5 text-left outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="habit-note-title"
            data-tour="note-panel-title"
            className="min-w-0 flex-1 break-anywhere text-18 font-heavy leading-snug text-text"
          >
            {badge && (
              <span className="mr-2 inline-block rounded-full border border-accent px-2 py-0.5 align-middle text-13 font-medium text-accent">
                {badge}
              </span>
            )}
            {habit.name}
          </h2>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
          {hasNote ? (
            <p className="break-anywhere whitespace-pre-wrap text-15 leading-relaxed text-secondary">
              {note}
            </p>
          ) : (
            <p className="text-15 text-secondary">No note yet.</p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2 border-t border-line pt-4">
          {hasNote ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => handleEdit(true)}
            >
              Edit
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => handleEdit(true)}
            >
              Add note
            </Button>
          )}
          <Button
            ref={closeButtonRef}
            type="button"
            variant="secondary"
            size="md"
            onClick={closeFromUi}
          >
            Close
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

export default NotePanel;
