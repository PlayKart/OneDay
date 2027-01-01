// src/components/coach/actions/HabitPreviewCard.tsx

import React, { useState, useEffect, useRef } from "react";
import {
  Check,
  CircleNotch,
  WarningCircle,
  ArrowClockwise,
  X,
  PencilSimple,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { useStore } from "../../../store/useStore";
import { CreateHabitActionPayload, HabitPreviewState } from "./types";
import { getHabitIconComponent, getHabitColorTheme, formatCategoryName } from "../../../lib/habitIcons";
import { getStandardActionDifficulty, normalizeSchedule, cleanHabitName } from "./actionParser";
import { toCanonicalDifficulty } from "../../../utils";
import { CoachCreatePreviewEditModal } from "./CoachCreatePreviewEditModal";
import { toast } from "react-hot-toast";

export interface HabitPreviewCardProps {
  payload: CreateHabitActionPayload;
  actionId?: string;
  sessionId?: string;
  onActionComplete?: (resultMessage: string) => void;
  onDismiss?: () => void;
}

export const HabitPreviewCard: React.FC<HabitPreviewCardProps> = ({
  payload,
  actionId: propActionId,
  sessionId: propSessionId,
  onActionComplete,
  onDismiss,
}) => {
  const {
    addHabit,
    refreshFromBackend,
    pendingActions,
    setPendingAction,
    updatePendingActionState,
    removePendingAction,
    activeChatId,
  } = useStore();

  const actionId = propActionId || payload.actionId || "act_default";
  const sessionId = propSessionId || payload.sessionId || activeChatId || "";

  const trackedAction = pendingActions[actionId];
  const currentState: HabitPreviewState = trackedAction?.state || "PENDING";

  // Editable local preview state — allows editing preview details before confirmation
  const [currentPreview, setCurrentPreview] = useState<CreateHabitActionPayload>(payload);
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(trackedAction?.errorMessage || null);
  const isSubmittingRef = useRef<boolean>(false);

  // Sync if initial payload changes and user hasn't edited yet
  useEffect(() => {
    setCurrentPreview(payload);
  }, [payload]);

  // Exact dynamic values extracted directly from current preview state
  const rawPreview = currentPreview as any;
  const habitName = cleanHabitName(currentPreview.name || rawPreview.title || "") || "Habit";
  const { displayDifficulty, xp } = getStandardActionDifficulty(currentPreview.difficulty, habitName);
  const { repeatType, displaySchedule, customDays } = normalizeSchedule(
    currentPreview.repeatType || rawPreview.repeat_type,
    currentPreview.customDays || rawPreview.custom_days
  );
  const finalXp = currentPreview.xp && typeof currentPreview.xp === "number" ? currentPreview.xp : xp;

  // Mapping rule: preview.reasonPurpose -> create payload notes
  const reasonPurpose =
    currentPreview.reasonPurpose ||
    rawPreview.reason_purpose ||
    rawPreview.reasonPurposeText ||
    currentPreview.notes ||
    rawPreview.reason ||
    rawPreview.purpose ||
    rawPreview.description ||
    "";
  const notes = currentPreview.notes || reasonPurpose;

  const rawCategory = currentPreview.category || rawPreview.category || rawPreview.color || rawPreview.colour || "emerald";

  const displayCategory = (() => {
    const raw = (rawCategory || "").toLowerCase();
    if (raw.includes("sport")) return "Sports";
    if (raw.includes("stud")) return "Studies";
    if (raw.includes("mind") || raw.includes("focus")) return "Mind & Focus";
    if (raw.includes("prod")) return "Productivity";
    if (raw.includes("life")) return "Lifestyle";
    if (raw.includes("health") || raw.includes("fit")) return "Health & Fitness";
    return formatCategoryName(rawCategory) || "Health & Fitness";
  })();

  const IconComp = getHabitIconComponent(currentPreview.icon, habitName);
  const colorTheme = getHabitColorTheme(displayCategory || rawCategory, habitName);

  useEffect(() => {
    console.log("[COACH UI] habit preview rendered", actionId);
  }, [actionId]);

  // Register in pendingActions store on mount if not registered yet
  useEffect(() => {
    if (actionId && !pendingActions[actionId] && currentState === "PENDING") {
      setPendingAction({
        actionId,
        sessionId,
        type: "CREATE_HABIT",
        state: "PENDING",
        payload: currentPreview,
        createdAt: Date.now(),
      });
      console.log("[COACH PREVIEW] created", actionId);
      console.log("[COACH PREVIEW] actionId", actionId);
      console.log("[COACH PREVIEW] sessionId", sessionId);
    }
  }, [actionId, sessionId, currentPreview, pendingActions, currentState, setPendingAction]);

  // Session isolation: If this preview belongs to another session, do not render in the active session
  if (sessionId && activeChatId && sessionId !== activeChatId) {
    return null;
  }

  // Once created or cancelled, the preview card must be completely removed
  if (currentState === "CREATED" || currentState === "CANCELLED") {
    return null;
  }

  const handleConfirm = async () => {
    // Rapid duplicate click protection
    if (isSubmittingRef.current || currentState === "CONFIRMING") {
      return;
    }
    isSubmittingRef.current = true;

    // Transition state immediately to CONFIRMING
    updatePendingActionState(actionId, "CONFIRMING");
    setErrorMessage(null);
    console.log("[COACH CONFIRM] started", actionId);

    try {
      // Send CURRENT edited preview object to backend, not original AI-generated object
      const habitPayload = {
        name: habitName.trim(),
        title: habitName.trim(),
        difficulty: toCanonicalDifficulty(displayDifficulty),
        repeatType: repeatType as any,
        repeat_type: repeatType as any,
        customDays: customDays || currentPreview.customDays || [],
        custom_days: customDays || currentPreview.customDays || [],
        notes: notes.trim(),
        reasonPurpose: reasonPurpose.trim() || notes.trim(),
        reason_purpose: reasonPurpose.trim() || notes.trim(),
        description: notes.trim() || reasonPurpose.trim(),
        icon: currentPreview.icon || "dumbbell",
        category: (displayCategory ? displayCategory.toLowerCase() : colorTheme.id) || "emerald",
        color: colorTheme.id || "emerald",
        reminderTime: currentPreview.reminderTime || rawPreview.reminder || "",
      };

      console.log("[HabitPreviewCard] Confirming and creating habit:", habitPayload);
      await addHabit(habitPayload);
      await refreshFromBackend();

      // State transition: CREATED
      updatePendingActionState(actionId, "CREATED");
      console.log("[COACH CONFIRM] success", actionId);

      // Remove from store
      removePendingAction(actionId);
      console.log("[COACH CONFIRM] removed", actionId);
      console.log("[COACH UI] habit preview cleared");

      const confirmText = `${habitName} added to your habits.`;
      toast.success(confirmText);

      if (onActionComplete) {
        onActionComplete(confirmText);
      }
    } catch (err: any) {
      console.error("[HabitPreviewCard] Create habit failed:", err);
      const resData = err?.response?.data;
      const errMsg = err?.message || String(err || "");
      const isDuplicate =
        err?.action === "DUPLICATE_HABIT" ||
        resData?.action === "DUPLICATE_HABIT" ||
        resData?.error?.action === "DUPLICATE_HABIT" ||
        errMsg.toLowerCase().includes("duplicate") ||
        errMsg.toLowerCase().includes("already have a habit with this name") ||
        errMsg.toLowerCase().includes("already exists") ||
        errMsg.toLowerCase().includes("unique constraint");

      if (isDuplicate) {
        const duplicateMsg =
          resData?.message ||
          resData?.error?.message ||
          (errMsg && !errMsg.includes("Network") && !errMsg.includes("failed") && !errMsg.includes("error")
            ? errMsg
            : "You already have a habit with this name.");
        updatePendingActionState(actionId, "DUPLICATE", { errorMessage: duplicateMsg });
        setErrorMessage(duplicateMsg);
        // Do NOT display generic error toast or "Couldn't add this habit." for DUPLICATE_HABIT
      } else {
        const failureMsg = errMsg || "Couldn't add this habit.";
        updatePendingActionState(actionId, "FAILED", { errorMessage: failureMsg });
        setErrorMessage(failureMsg);
        toast.error(failureMsg);
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleCancel = () => {
    if (currentState === "CONFIRMING") return;
    updatePendingActionState(actionId, "CANCELLED");
    removePendingAction(actionId);
    console.log("[COACH UI] habit preview cleared");
    if (onDismiss) {
      onDismiss();
    }
  };

  return (
    <>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="mt-3.5 w-full rounded-2xl bg-surface border border-line/[0.12] p-4 sm:p-5  space-y-4 select-none relative overflow-hidden backdrop-blur-md"
        >
          {/* Top subtle sheen */}
          <div className="absolute top-0 left-0 right-0 h-[1px]    " />

          {/* 1. HEADER TAG */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className={`w-2 h-2 rounded-full ${
                  currentState === "DUPLICATE"
                    ? "bg-accent"
                    : currentState === "FAILED"
                    ? "bg-error/15"
                    : "bg-surface animate-pulse"
                }`}
              />
              <span className="text-[10px] font-heavy   text-text font-mono">
                CREATE HABIT
              </span>
            </div>

            <span className="text-[10px] font-bold   px-2 py-0.5 rounded-md bg-text/[0.05] text-text border border-line font-mono">
              Preview
            </span>
          </div>

          {/* 2. HERO BADGE (Icon + Habit Name) */}
          <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-text/[0.03] border border-line/[0.08]">
            <div
              className={`w-11 h-11 rounded-xl ${colorTheme.bg} border ${colorTheme.border} ${colorTheme.text} flex items-center justify-center shrink-0 `}
            >
              <IconComp size={22} strokeWidth={2.2} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-base sm:text-lg font-heavy text-text  truncate">
                {habitName}
              </h3>
              {displayCategory && (
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-text mt-0.5  ">
                  <span>{displayCategory}</span>
                </div>
              )}
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs font-heavy   text-text font-mono">
                  {displayDifficulty.toUpperCase()}
                </span>
                <span className="text-secondary font-mono">•</span>
                <span className="text-xs font-heavy   text-secondary font-mono">
                  +{finalXp} XP
                </span>
              </div>
            </div>
          </div>

          {/* 3. SCHEDULE & REPEAT TYPE */}
          <div className="bg-text/[0.02] border border-line/[0.06] rounded-xl p-3 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold   text-secondary font-mono">
              Schedule
            </span>
            <span className="text-xs font-bold text-text  font-mono">
              {displaySchedule}
            </span>
          </div>

          {/* 4. NOTES / PURPOSE */}
          {(reasonPurpose || notes) && (
            <div className="bg-text/[0.02] border border-line/[0.06] rounded-xl p-3.5 space-y-1">
              <span className="text-[10px] font-bold   text-secondary font-mono block">
                Reason / Purpose
              </span>
              <p className="text-xs text-text leading-relaxed italic">
                "{reasonPurpose || notes}"
              </p>
            </div>
          )}

          {/* 5. EDIT DETAILS BUTTON (Directly below preview details) */}
          {currentState !== "DUPLICATE" && (
            <button
              type="button"
              onClick={() => setShowEditModal(true)}
              disabled={currentState === "CONFIRMING"}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold   bg-text/[0.04] text-text hover:text-text hover:bg-text/[0.08] border border-line/[0.08] transition-colors cursor-pointer flex items-center justify-center gap-2 font-mono min-h-[40px]"
            >
              <PencilSimple size={14} className="text-text" />
              <span>Edit Details</span>
            </button>
          )}

          {/* 6. DIVIDER */}
          <div className="border-t border-line/[0.08]" />

          {/* 7. DUPLICATE STATE */}
          {currentState === "DUPLICATE" && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-accent border border-accent text-accent text-xs font-semibold flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <WarningCircle size={16} className="shrink-0 text-accent" />
                  <span>{errorMessage || "You already have a habit with this name."}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold   bg-text/[0.04] text-text hover:text-text hover:bg-text/[0.08] border border-line/[0.08] transition-colors cursor-pointer h-10 min-h-[40px] flex items-center justify-center gap-2"
              >
                <X size={14} />
                <span>Dismiss</span>
              </button>
            </div>
          )}

          {/* 8. FAILED STATE */}
          {currentState === "FAILED" && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-error/15 border border-error text-error text-xs flex items-center gap-2">
                <WarningCircle size={15} className="shrink-0 text-error" />
                <span className="text-xs font-medium">{errorMessage || "Couldn't add this habit."}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="flex-1 py-3 px-4 rounded-xl text-xs font-bold   bg-text/[0.04] text-text hover:text-text hover:bg-text/[0.08] border border-line/[0.08] transition-colors cursor-pointer h-11 min-h-[44px] flex items-center justify-center"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 py-3 px-4 rounded-xl text-xs font-heavy   bg-text text-bg hover:bg-text transition-colors cursor-pointer  h-11 min-h-[44px] flex items-center justify-center gap-2"
                >
                  <ArrowClockwise size={14} className="stroke-[2.5]" />
                  <span>Try Again</span>
                </button>
              </div>
            </div>
          )}

          {/* 9. PENDING / CONFIRMING STATES */}
          {(currentState === "PENDING" || currentState === "CONFIRMING") && (
            <div className="flex items-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={handleCancel}
                disabled={currentState === "CONFIRMING"}
                className="flex-1 py-3 px-4 rounded-xl text-xs font-bold   bg-text/[0.04] text-text hover:text-text hover:bg-text/[0.08] border border-line/[0.08] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed h-11 min-h-[44px] flex items-center justify-center"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirm}
                disabled={currentState === "CONFIRMING"}
                className="flex-1 py-3 px-4 rounded-xl text-xs font-heavy   bg-text text-bg hover:bg-text active:scale-[0.99] transition-all cursor-pointer  disabled:opacity-60 disabled:cursor-not-allowed h-11 min-h-[44px] flex items-center justify-center gap-2"
              >
                {currentState === "CONFIRMING" ? (
                  <>
                    <CircleNotch size={14} className="animate-spin text-bg stroke-[2.5]" />
                    <span>Adding...</span>
                  </>
                ) : (
                  <>
                    <Check size={14} className="stroke-[2.5]" />
                    <span>Confirm & Add</span>
                  </>
                )}
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* CREATE PREVIEW EDIT MODAL */}
      {showEditModal && (
        <CoachCreatePreviewEditModal
          initialPreview={currentPreview}
          onClose={() => setShowEditModal(false)}
          onSave={(updated) => {
            setCurrentPreview(updated);
            setShowEditModal(false);
          }}
        />
      )}
    </>
  );
};

export default HabitPreviewCard;
