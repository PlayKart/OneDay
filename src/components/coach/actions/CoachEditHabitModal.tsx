// src/components/coach/actions/CoachEditHabitModal.tsx

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  CalendarBlank,
  Flag,
  TextAlignLeft,
  Check,
  CircleNotch,
} from "@phosphor-icons/react";
import { useStore, Habit } from "../../../store/useStore";
import { FloatingField } from "../../ui/FloatingField";
import { toCanonicalDifficulty, toDisplayDifficulty, getXpForDifficulty } from "../../../utils";
import { HabitIconPicker } from "../../HabitIconPicker";
import { habitService } from "../../../services/habitService";
import { toast } from "react-hot-toast";
import { UpdateHabitActionPayload } from "./types";

interface CoachEditHabitModalProps {
  initialPayload: UpdateHabitActionPayload;
  onClose: () => void;
  onSuccess?: (habitName: string) => void;
}

export const CoachEditHabitModal: React.FC<CoachEditHabitModalProps> = ({
  initialPayload,
  onClose,
  onSuccess,
}) => {
  const { habits, editHabit, refreshFromBackend, resetHabitEditorState } = useStore();

  const habitId = initialPayload.habitId;

  const [name, setName] = useState(initialPayload.name || "");
  const [repeatType, setRepeatType] = useState<"every_day" | "weekdays" | "weekends" | "custom_days">(
    (initialPayload.repeatType as any) || "every_day"
  );
  const [customDays, setCustomDays] = useState<string[]>(() => {
    return Array.isArray(initialPayload.customDays) ? initialPayload.customDays : [];
  });
  const [difficulty, setDifficulty] = useState(
    toDisplayDifficulty(initialPayload.difficulty || "Medium")
  );
  const [notes, setNotes] = useState(initialPayload.notes || (initialPayload as any).reasonPurpose || "");
  const [selectedIcon, setSelectedIcon] = useState(initialPayload.icon || "dumbbell");
  const [selectedColor, setSelectedColor] = useState(initialPayload.category || "emerald");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isLoadingBackendHabit, setIsLoadingBackendHabit] = useState(true);

  // Clear stale state on mount and unmount
  useEffect(() => {
    resetHabitEditorState();
    return () => {
      resetHabitEditorState();
    };
  }, [resetHabitEditorState]);

  // Request authoritative habit record from backend using habitId
  useEffect(() => {
    let isMounted = true;
    if (!habitId) {
      setIsLoadingBackendHabit(false);
      return;
    }

    async function loadAuthoritativeHabit() {
      try {
        setIsLoadingBackendHabit(true);
        console.log("[CoachEditHabitModal] Fetching authoritative habit record from backend for ID:", habitId);
        const dbHabit = await habitService.getHabit(habitId);
        if (!isMounted || !dbHabit) return;

        console.log("[CoachEditHabitModal] Database habit retrieved:", dbHabit);
        setName(dbHabit.name || "");
        setRepeatType(dbHabit.repeatType || "every_day");
        setCustomDays(Array.isArray(dbHabit.customDays) ? dbHabit.customDays : []);
        setDifficulty(toDisplayDifficulty(dbHabit.difficulty));

        // CRITICAL REQUIREMENT: Populate notes from habit.notes, never leave blank if database contains notes
        const dbNotes = dbHabit.notes || (dbHabit as any).description || (dbHabit as any).reasonPurpose || "";
        setNotes(dbNotes);

        if (dbHabit.icon) setSelectedIcon(dbHabit.icon);
        if (dbHabit.category) setSelectedColor(dbHabit.category);
      } catch (err) {
        console.warn("[CoachEditHabitModal] Failed to load fresh habit from backend:", err);
      } finally {
        if (isMounted) setIsLoadingBackendHabit(false);
      }
    }

    loadAuthoritativeHabit();
    return () => {
      isMounted = false;
    };
  }, [habitId]);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const daysOfWeek = [
    { id: "Mon", label: "M" },
    { id: "Tue", label: "T" },
    { id: "Wed", label: "W" },
    { id: "Thu", label: "T" },
    { id: "Fri", label: "F" },
    { id: "Sat", label: "S" },
    { id: "Sun", label: "S" },
  ];

  const handleToggleDay = (day: string) => {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleClose = () => {
    resetHabitEditorState();
    onClose();
  };

  const handleSave = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter a habit name.");
      return;
    }

    if (repeatType === "custom_days" && (!customDays || customDays.length === 0)) {
      toast.error("Please select at least one day for custom schedule.");
      return;
    }

    if (!habitId) {
      toast.error("Habit record identifier not found. Please verify the habit exists.");
      return;
    }

    const trimmedNotes = notes.trim();
    const payload = {
      name: trimmedName,
      repeatType,
      customDays: repeatType === "custom_days" ? customDays : [],
      difficulty: toCanonicalDifficulty(difficulty),
      notes: trimmedNotes,
      description: trimmedNotes,
      icon: selectedIcon,
      category: selectedColor,
    };

    setIsSubmitting(true);

    try {
      await editHabit(habitId, payload);
      resetHabitEditorState();
      toast.success("Habit updated.");

      const rawInitialPayload = initialPayload as any;
      if (rawInitialPayload?.actionId) {
        useStore.getState().removePendingAction(rawInitialPayload.actionId);
      }
      if (rawInitialPayload?.messageId) {
        useStore.setState((state) => ({
          chatMessages: state.chatMessages.map((m) =>
            m.id === rawInitialPayload.messageId
              ? { ...m, status: "COMPLETED", preview: undefined, action: undefined, actionPayload: undefined }
              : m
          ),
        }));
      }

      if (onSuccess) {
        onSuccess(trimmedName);
      }
      onClose();
    } catch (err: any) {
      console.error("[CoachEditHabitModal] Failed to update habit:", err);
      const isDuplicate =
        err?.action === "DUPLICATE_HABIT" ||
        err?.response?.data?.action === "DUPLICATE_HABIT" ||
        err?.message?.toLowerCase().includes("duplicate") ||
        err?.message?.toLowerCase().includes("already have a habit with this name");

      const errorMessage = isDuplicate
        ? "You already have a habit with this name."
        : (err?.response?.data?.error?.message ||
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to update habit");
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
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
        onClick={() => !isSubmitting && handleClose()}
      />

      {/* Modal / Sheet */}
      <motion.form
        onSubmit={handleSave}
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="relative w-full max-w-lg bg-surface border border-line rounded-t-[2rem] sm:rounded-[2rem] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6  flex flex-col max-h-[88dvh] overflow-hidden"
      >
        {/* Sheet Drag Handle for Mobile */}
        <div className="w-12 h-1 bg-surface rounded-full mx-auto mb-4 block sm:hidden shrink-0" />

        {/* Modal Header */}
        <div className="flex justify-between items-center mb-5 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-heavy   text-secondary font-mono">
                AI Coach Action
              </span>
            </div>
            <h2 className="text-xl font-bold  text-text mt-0.5">
              Edit Habit Protocol
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="p-2 bg-surface rounded-full hover:bg-surface text-text hover:text-text transition-colors cursor-pointer disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="overflow-y-auto space-y-5 pb-6 scrollbar-hide flex-1">
          {/* Habit Name */}
          <FloatingField label="Habit Title" placeholder="Habit name" value={name} onChange={setName} disabled={isSubmitting} inputClassName="text-20 font-heavy" />

          {/* Icon & Color Picker */}
          <HabitIconPicker
            selectedIcon={selectedIcon}
            selectedColor={selectedColor}
            onSelectIcon={setSelectedIcon}
            onSelectColor={setSelectedColor}
          />

          {/* Repeat Schedule */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-text">
              <CalendarBlank size={15} />
              <span className="text-[10px]   font-bold">
                Schedule
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(["every_day", "weekdays", "weekends", "custom_days"] as const).map((type) => (
                <button
                  type="button"
                  key={type}
                  disabled={isSubmitting}
                  onClick={() => setRepeatType(type)}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${
                    repeatType === type
                      ? "bg-text text-bg border-line"
                      : "bg-surface border-line text-text hover:bg-surface hover:border-line"
                  }`}
                >
                  {type === "every_day"
                    ? "Daily"
                    : type === "weekdays"
                    ? "Weekdays"
                    : type === "weekends"
                    ? "Weekends"
                    : "Custom"}
                </button>
              ))}
            </div>

            {repeatType === "custom_days" && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="flex justify-between gap-1.5 pt-2"
              >
                {daysOfWeek.map(({ id, label }) => {
                  const isSelected = customDays.includes(id);
                  return (
                    <button
                      type="button"
                      key={id}
                      disabled={isSubmitting}
                      onClick={() => handleToggleDay(id)}
                      className={`flex-1 aspect-square rounded-full flex items-center justify-center text-xs font-bold border transition-all ${
                        isSelected
                          ? "bg-text text-bg border-line"
                          : "bg-surface border-line text-text hover:bg-surface"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </div>

          {/* Difficulty selector with official OneDay XP calculations */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-text">
              <Flag size={15} />
              <span className="text-[10px]   font-bold">
                Difficulty & XP Yield
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { level: "Easy", xp: "20 XP", bg: "bg-surface border-line text-secondary" },
                { level: "Medium", xp: "40 XP", bg: "bg-surface border-line text-secondary" },
                { level: "Hard", xp: "60 XP", bg: "bg-accent border-accent text-accent" },
                { level: "Elite", xp: "80 XP", bg: "bg-error/15 border-error text-error" },
              ].map(({ level, xp, bg }) => {
                const isSelected = difficulty.toLowerCase() === level.toLowerCase();
                return (
                  <button
                    type="button"
                    key={level}
                    disabled={isSubmitting}
                    onClick={() => setDifficulty(level)}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-surface text-text border-line  ring-1 ring-line"
                        : "bg-surface border-line text-text hover:bg-surface"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-hover" />
                      <span>{level}</span>
                    </div>
                    <span className={`text-[10px] font-heavy px-2 py-0.5 rounded-md border ${bg}`}>
                      {xp}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-text">
              <TextAlignLeft size={15} />
              <span className="text-[10px]   font-bold">
                Protocol Notes
              </span>
            </div>
            <FloatingField label="Notes" multiline rows={3} value={notes} onChange={setNotes} placeholder="Execution notes, cues, or instructions..." textareaClassName="text-13" />
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className="mt-3 shrink-0 pt-3 border-t border-line flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="flex-1 bg-surface border border-line hover:bg-surface text-text font-bold py-3.5 rounded-xl text-xs   transition-all h-12 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>

          <button
            type="submit"
            onClick={handleSave}
            disabled={isSubmitting}
            className="flex-1 bg-text hover:bg-text text-bg font-heavy py-3.5 rounded-xl text-xs   transition-all h-12 flex items-center justify-center gap-2  cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <CircleNotch size={16} className="animate-spin text-bg stroke-[2.5]" />
                <span>Saving Changes...</span>
              </>
            ) : (
              <>
                <Check size={16} className="stroke-[2.5]" />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </motion.form>
    </div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
};

export default CoachEditHabitModal;
