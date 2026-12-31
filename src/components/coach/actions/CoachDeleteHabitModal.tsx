// src/components/coach/actions/CoachDeleteHabitModal.tsx

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Trash,
  Warning,
  ArrowCounterClockwise,
  Check,
  CircleNotch,
} from "@phosphor-icons/react";
import { useStore, Habit } from "../../../store/useStore";
import { DeleteHabitActionPayload } from "./types";
import { habitService } from "../../../services/habitService";
import { toast } from "react-hot-toast";

interface CoachDeleteHabitModalProps {
  payload: DeleteHabitActionPayload;
  onClose: () => void;
  onSuccess?: (deletedHabit: Habit, reason?: string) => void;
  onUndoRestored?: (restoredHabit: Habit) => void;
}

const DELETION_REASONS = [
  "I don't use it anymore",
  "It's too difficult",
  "My routine changed",
  "I'm replacing it",
  "Other",
  "Skip",
];

export const CoachDeleteHabitModal: React.FC<CoachDeleteHabitModalProps> = ({
  payload,
  onClose,
  onSuccess,
  onUndoRestored,
}) => {
  const { habits, deleteHabit, refreshFromBackend } = useStore();

  const matchedHabit =
    payload.deletedHabitSnapshot ||
    habits.find(
      (h) => h.id === payload.habitId || h.name.toLowerCase() === (payload.name || "").toLowerCase()
    );

  const habitName = matchedHabit?.name || payload.name || "Habit";
  const habitId = matchedHabit?.id || payload.habitId;

  const [step, setStep] = useState<"reason" | "confirm">(() => {
    if (
      payload.status === "AWAITING_CONFIRMATION" ||
      payload.action === "AWAITING_CONFIRMATION" ||
      payload.reason
    ) {
      return "confirm";
    }
    return "reason";
  });
  const [selectedReason, setSelectedReason] = useState<string>("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const handleSelectReason = (reason: string) => {
    setSelectedReason(reason === "Skip" ? "" : reason);
    setStep("confirm");
  };

  const handleConfirmDelete = async () => {
    if (isDeleting || !habitId) {
      if (!habitId) {
        toast.error("Habit identifier not found.");
        onClose();
      }
      return;
    }

    setIsDeleting(true);

    try {
      const habitSnapshot = matchedHabit || {
        id: habitId,
        name: habitName,
        completedToday: false,
        completedDates: [],
        repeatType: "every_day" as any,
        difficulty: "Medium",
        notes: "",
        icon: "dumbbell",
        category: "emerald",
      };

      console.log(`[CoachDeleteHabitModal] Deleting habit ${habitId} (${habitName})...`);
      await deleteHabit(habitId);

      toast.success(`${habitName} deleted`);

      const actionPayload = payload as any;
      if (actionPayload?.actionId) {
        useStore.getState().removePendingAction(actionPayload.actionId);
      }
      if (actionPayload?.messageId) {
        useStore.setState((state) => ({
          chatMessages: state.chatMessages.map((m) =>
            m.id === actionPayload.messageId
              ? { ...m, status: "DELETED", preview: undefined, action: undefined, actionPayload: undefined }
              : m
          ),
        }));
      }

      if (onSuccess) {
        onSuccess(habitSnapshot, selectedReason);
      }
      onClose();
    } catch (err: any) {
      console.error("[CoachDeleteHabitModal] Failed to delete habit:", err);
      const errorMessage =
        err?.response?.data?.error?.message ||
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to delete habit";
      toast.error(errorMessage);
    } finally {
      setIsDeleting(false);
    }
  };

  const content = (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center sm:p-4 select-none">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-bg backdrop-blur-md"
        onClick={() => !isDeleting && onClose()}
      />

      {/* Modal Card */}
      <motion.div
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="relative w-full max-w-md bg-surface border border-line rounded-t-[2rem] sm:rounded-[2rem] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6  flex flex-col max-h-[85dvh] overflow-hidden"
      >
        {/* Mobile handle */}
        <div className="w-12 h-1 bg-surface rounded-full mx-auto mb-4 block sm:hidden shrink-0" />

        {/* STEP 1: REASON SELECTOR */}
        {step === "reason" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-heavy   text-text font-mono">
                  ONE DAY PROTOCOL
                </span>
                <h2 className="text-lg font-bold text-text mt-0.5">
                  Before you delete {habitName}...
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 bg-surface rounded-full hover:bg-surface text-text hover:text-text transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-text">
              Understanding why helps the AI Coach tailor future protocols.
            </p>

            <div className="space-y-2 pt-2">
              {DELETION_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => handleSelectReason(reason)}
                  className="w-full text-left p-3.5 rounded-xl bg-text/[0.03] hover:bg-text/[0.07] border border-line text-xs font-semibold text-text hover:text-text transition-all flex items-center justify-between cursor-pointer"
                >
                  <span>{reason}</span>
                  <span className="text-secondary font-mono text-[10px]">→</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 2: CONFIRMATION */}
        {step === "confirm" && (
          <div className="space-y-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-error/15 border border-error text-error flex items-center justify-center shrink-0">
                  <Trash size={20} />
                </div>
                <div>
                  <span className="text-[10px] font-heavy   text-error font-mono">
                    CONFIRM TERMINATION
                  </span>
                  <h2 className="text-lg font-heavy  text-text ">
                    DELETE {habitName}?
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={isDeleting}
                className="p-2 bg-surface rounded-full hover:bg-surface text-text hover:text-text transition-colors cursor-pointer disabled:opacity-40"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-error/15 border border-error space-y-1">
              <div className="flex items-center gap-2 text-error font-semibold text-xs">
                <Warning size={14} className="shrink-0 text-error" />
                <span>Habit Removal Warning</span>
              </div>
              <p className="text-xs text-error leading-relaxed pl-5">
                This will remove the habit from your active routine.
              </p>
            </div>

            {selectedReason && (
              <div className="text-[11px] text-text font-mono px-1">
                Reason: <span className="text-text">{selectedReason}</span>
              </div>
            )}

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isDeleting}
                className="flex-1 bg-surface border border-line hover:bg-surface text-text font-bold py-3.5 rounded-xl text-xs   transition-all h-12 flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                Keep Habit
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex-1 bg-error/15 hover:bg-error/15 text-text font-heavy py-3.5 rounded-xl text-xs   transition-all h-12 flex items-center justify-center gap-2   cursor-pointer disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <CircleNotch size={16} className="animate-spin text-text stroke-[2.5]" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash size={16} />
                    <span>Delete Habit</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
};

export default CoachDeleteHabitModal;
