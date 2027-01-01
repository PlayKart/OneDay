// src/components/coach/actions/CoachUndoBanner.tsx

import React, { useState } from "react";
import {
  ArrowCounterClockwise,
  Check,
  CircleNotch,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { Habit, useStore } from "../../../store/useStore";
import { habitService } from "../../../services/habitService";
import { toast } from "react-hot-toast";

interface CoachUndoBannerProps {
  deletedHabit: Habit;
  onRestored: (habit: Habit) => void;
  onDismiss?: () => void;
}

export const CoachUndoBanner: React.FC<CoachUndoBannerProps> = ({
  deletedHabit,
  onRestored,
  onDismiss,
}) => {
  const { addHabit, refreshFromBackend } = useStore();
  const [isRestoring, setIsRestoring] = useState(false);
  const [isRestored, setIsRestored] = useState(false);

  const handleUndo = async () => {
    if (isRestoring || isRestored) return;
    setIsRestoring(true);

    try {
      console.log("[CoachUndoBanner] Restoring deleted habit:", deletedHabit.name);
      const restored = await habitService.restoreHabit(deletedHabit);
      await refreshFromBackend();

      setIsRestored(true);
      toast.success(`${deletedHabit.name} restored.`);
      onRestored(restored);
    } catch (err: any) {
      console.error("[CoachUndoBanner] Failed to restore habit:", err);
      // Fallback: re-add via store
      try {
        await addHabit({
          name: deletedHabit.name,
          difficulty: deletedHabit.difficulty,
          repeatType: deletedHabit.repeatType,
          customDays: deletedHabit.customDays,
          notes: deletedHabit.notes,
          icon: deletedHabit.icon,
          category: deletedHabit.category,
        });
        await refreshFromBackend();
        setIsRestored(true);
        toast.success(`${deletedHabit.name} restored.`);
        onRestored(deletedHabit);
      } catch (fallbackErr: any) {
        toast.error("Failed to restore habit. Please retry.");
      }
    } finally {
      setIsRestoring(false);
    }
  };

  if (isRestored) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="my-2.5 p-3 rounded-xl bg-surface border border-line text-secondary text-xs flex items-center gap-2 font-medium"
      >
        <Check size={14} className="stroke-[2.5] text-secondary" />
        <span>{deletedHabit.name} restored to active routine.</span>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="my-2.5 p-3 rounded-xl bg-surface border border-line text-xs flex items-center justify-between "
    >
      <div className="flex items-center gap-2 text-text">
        <span className="w-1.5 h-1.5 rounded-full bg-error/15" />
        <span className="font-semibold text-text">{deletedHabit.name}</span>
        <span className="text-text">deleted.</span>
      </div>

      <button
        type="button"
        onClick={handleUndo}
        disabled={isRestoring}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-text/[0.08] hover:bg-text/[0.15] border border-line text-text font-bold text-xs transition-colors cursor-pointer disabled:opacity-40"
      >
        {isRestoring ? (
          <>
            <CircleNotch size={12} className="animate-spin text-text stroke-[2.5]" />
            <span>Restoring...</span>
          </>
        ) : (
          <>
            <ArrowCounterClockwise size={12} className="stroke-[2.2]" />
            <span>Undo</span>
          </>
        )}
      </button>
    </motion.div>
  );
};

export default CoachUndoBanner;
