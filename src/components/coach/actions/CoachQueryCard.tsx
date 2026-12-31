// src/components/coach/actions/CoachQueryCard.tsx

import React, { useState } from "react";
import { motion } from "motion/react";
import {
  Fire,
  Medal,
  CheckCircle,
  Circle,
  User,
  Star,
  CaretRight,
  Pulse,
  TrendUp,
} from "@phosphor-icons/react";
import { useStore } from "../../../store/useStore";
import { getTodayHabitStats } from "../../../lib/habitUtils";
import { CoachActionType } from "./types";
import { normalizeLevelProgress } from "../../../utils";
import { CoachProfileEditorSheet } from "./CoachProfileEditorSheet";

interface CoachQueryCardProps {
  actionType: CoachActionType;
  onActionComplete?: (resultMessage: string) => void;
}

export const CoachQueryCard: React.FC<CoachQueryCardProps> = ({
  actionType,
  onActionComplete,
}) => {
  const { user, habits } = useStore();
  const [showProfileSheet, setShowProfileSheet] = useState(false);

  const stats = getTodayHabitStats(habits);
  const activeHabits = stats.todayHabits;
  const completedTodayCount = stats.completedTodayCount;
  const totalActiveCount = stats.totalTodayCount;

  const currentStreak = user?.streak || user?.currentStreak || 0;
  const level = user?.level || 1;
  const xp = user?.xp || 0;
  const progressPercent = normalizeLevelProgress(user?.levelProgress);

  // 1. GET_HABITS
  if (actionType === "GET_HABITS") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-3 w-full rounded-2xl bg-surface border border-line p-4  space-y-3"
      >
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <Pulse size={15} className="text-secondary" />
            <span className="text-[10px] font-heavy   text-secondary font-mono">
              ACTIVE HABITS ({completedTodayCount}/{totalActiveCount})
            </span>
          </div>
          <span className="text-[10px] font-bold text-text">Today's Protocol</span>
        </div>

        {activeHabits.length === 0 ? (
          <p className="text-xs text-secondary py-2 text-center">No active habits configured yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {activeHabits.map((habit) => (
              <div
                key={habit.id}
                className="flex items-center justify-between p-2 rounded-lg bg-text/[0.02] border border-line text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {habit.completedToday ? (
                    <CheckCircle size={14} className="text-secondary shrink-0" />
                  ) : (
                    <Circle size={14} className="text-secondary shrink-0" />
                  )}
                  <span className={`font-medium truncate ${habit.completedToday ? "line-through text-secondary" : "text-text"}`}>
                    {habit.name}
                  </span>
                </div>
                <span className="text-[10px]  font-bold text-secondary shrink-0">
                  {habit.difficulty || "Medium"}
                </span>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    );
  }

  // 2. GET_STREAK
  if (actionType === "GET_STREAK") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-3 w-full rounded-2xl bg-surface border border-accent p-4  flex items-center justify-between"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent border border-accent text-accent flex items-center justify-center ">
            <Fire size={20} className="animate-pulse" />
          </div>
          <div>
            <span className="text-[10px] font-heavy   text-accent font-mono block">
              STREAK TELEMETRY
            </span>
            <span className="text-sm font-heavy text-text">
              {currentStreak} Day{currentStreak === 1 ? "" : "s"} Continuous
            </span>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[10px] font-bold text-text   block">
            Multiplier
          </span>
          <span className="text-xs font-heavy text-accent">
            {currentStreak >= 30 ? "2.0x XP" : currentStreak >= 7 ? "1.5x XP" : "1.0x XP"}
          </span>
        </div>
      </motion.div>
    );
  }

  // 3. GET_PROGRESS or GET_LEVEL
  if (actionType === "GET_PROGRESS" || actionType === "GET_LEVEL") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-3 w-full rounded-2xl bg-surface border border-line p-4  space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Medal size={16} className="text-secondary" />
            <span className="text-[10px] font-heavy   text-secondary font-mono">
              LEVEL PROGRESSION
            </span>
          </div>
          <span className="text-xs font-heavy text-text">Level {level}</span>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="w-full h-2 bg-surface rounded-full overflow-hidden border border-line">
            <div
              className="h-full    rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(5, progressPercent))}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono text-text">
            <span>{xp} Total XP</span>
            <span>{Math.round(progressPercent)}% to Lvl {level + 1}</span>
          </div>
        </div>
      </motion.div>
    );
  }

  // 4. GET_PROFILE
  if (actionType === "GET_PROFILE") {
    const athleteName = user?.name || "Athlete";
    const coreReason = user?.why_oneday || user?.whyOneday || user?.reasonForJoining || "Unstoppable daily progress";

    return (
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-3 w-full rounded-2xl bg-surface border border-line p-4  space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-hover border border-line text-text flex items-center justify-center">
              <User size={16} />
            </div>
            <div>
              <span className="text-[10px] font-heavy   text-text font-mono block">
                ATHLETE PROFILE
              </span>
              <span className="text-xs font-bold text-text block truncate">
                {athleteName}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowProfileSheet(true)}
            className="px-2.5 py-1 rounded-lg bg-surface hover:bg-surface border border-line text-[11px] font-semibold text-text transition-colors cursor-pointer"
          >
            Edit
          </button>
        </div>

        <div className="p-2.5 rounded-xl bg-text/[0.02] border border-line text-[11px] text-text">
          <span className="text-[9px]  font-bold text-secondary block mb-0.5">Core Motivation</span>
          <p className="italic text-text line-clamp-2">"{coreReason}"</p>
        </div>

        {showProfileSheet && (
          <CoachProfileEditorSheet
            onClose={() => setShowProfileSheet(false)}
            onSuccess={() => {
              if (onActionComplete) {
                onActionComplete("Profile updated.");
              }
            }}
          />
        )}
      </motion.div>
    );
  }

  return null;
};

export default CoachQueryCard;
