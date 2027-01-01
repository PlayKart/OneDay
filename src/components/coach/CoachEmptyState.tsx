// src/components/coach/CoachEmptyState.tsx

import React from "react";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  Fire,
  CheckCircle,
  WarningCircle,
  Star,
  Lightning,
  Target,
  Shield,
  ChartBar,
  Timer,
  Trophy,
  Compass,
} from "@phosphor-icons/react";
import { MonolithLogo } from "../MonolithLogo";
import { User, Habit } from "../../types";
import { getSmartGreeting, getContextAwarePrompts } from "../../utils/coachUtils";

interface CoachEmptyStateProps {
  user: User | null;
  habits: Habit[];
  onSelectPrompt: (promptText: string) => void;
  disabled?: boolean;
}

export const CoachEmptyState: React.FC<CoachEmptyStateProps> = ({
  user,
  habits,
  onSelectPrompt,
  disabled = false,
}) => {
  const greeting = getSmartGreeting(user, habits);
  const quickPrompts = getContextAwarePrompts(habits);

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-6 sm:py-10 flex flex-col items-center select-none">
      {/* Monolith Emblem & Branding */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col items-center text-center mb-6 sm:mb-8"
      >
        <div className="relative mb-4">
          <MonolithLogo size={52} className="" />
          <div className="absolute -inset-2 rounded-2xl bg-surface blur-xl -z-10" />
        </div>

        <h1 className="text-xl sm:text-2xl font-bold  text-text mb-1.5 font-display">
          What are we working on?
        </h1>
        <p className="text-xs sm:text-sm text-text font-medium max-w-md">
          Your discipline. Your system. Your next move.
        </p>
      </motion.div>

      {/* Dynamic Smart Greeting Banner */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="w-full mb-6 sm:mb-8"
      >
        <div
          className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
            greeting.statusType === "ahead"
              ? "bg-surface border-line text-secondary "
              : greeting.statusType === "behind"
              ? "bg-surface border-accent text-accent "
              : "bg-surface border-line/[0.1] text-text "
          }`}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                greeting.statusType === "ahead"
                  ? "bg-surface text-secondary border border-line"
                  : greeting.statusType === "behind"
                  ? "bg-accent text-accent border border-accent"
                  : "bg-surface text-text border border-line"
              }`}
            >
              {greeting.statusType === "ahead" ? (
                <CheckCircle size={16} />
              ) : greeting.statusType === "behind" ? (
                <WarningCircle size={16} />
              ) : (
                <Fire size={16} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-text leading-tight">
                  {greeting.headline}
                </span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-heavy   bg-surface text-text font-mono">
                  {greeting.tag}
                </span>
              </div>
              <p className="text-[11px] text-text mt-1 leading-relaxed">
                {greeting.subtext}
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Starter Protocol Cards Grid */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.15 }}
        className="w-full space-y-2.5"
      >
        <div className="flex items-center justify-between px-1 mb-1">
          <span className="text-[10px] font-bold   text-text font-mono flex items-center gap-1.5">
            <Star size={11} className="text-text" />
            Suggested Habits
          </span>
          <span className="text-[10px] text-text font-medium">Tap to start</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {quickPrompts.map((item, idx) => (
            <motion.button
              key={idx}
              disabled={disabled}
              onClick={() => onSelectPrompt(item.prompt)}
              whileHover={{ scale: 1.01, y: -1 }}
              whileTap={{ scale: 0.98 }}
              className="p-3.5 rounded-2xl bg-surface hover:bg-surface active:bg-surface border border-line/[0.08] hover:border-line text-left transition-all duration-200 group flex items-start justify-between gap-3  disabled:opacity-50 cursor-pointer"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                  {(() => {
                    const iconName = item.icon;
                    if (iconName === "Zap") return <Lightning size={14} className="text-text shrink-0" />;
                    if (iconName === "Target") return <Target size={14} className="text-text shrink-0" />;
                    if (iconName === "Shield") return <Shield size={14} className="text-text shrink-0" />;
                    if (iconName === "BarChart2") return <ChartBar size={14} className="text-text shrink-0" />;
                    if (iconName === "Timer") return <Timer size={14} className="text-text shrink-0" />;
                    if (iconName === "Flame") return <Fire size={14} className="text-text shrink-0" />;
                    if (iconName === "Trophy") return <Trophy size={14} className="text-text shrink-0" />;
                    if (iconName === "Compass") return <Compass size={14} className="text-text shrink-0" />;
                    return <Star size={14} className="text-text shrink-0" />;
                  })()}
                  <p className="text-xs font-bold text-text group-hover:text-text transition-colors ">
                    {item.label}
                  </p>
                </div>
                <p className="text-[11px] text-text group-hover:text-text transition-colors line-clamp-2 leading-relaxed">
                  {item.desc}
                </p>
              </div>

              <div className="w-6 h-6 rounded-lg bg-text/[0.04] group-hover:bg-surface border border-line/[0.06] group-hover:border-line flex items-center justify-center text-text group-hover:text-text transition-all shrink-0 mt-0.5">
                <ArrowUpRight size={12} strokeWidth={2.5} />
              </div>
            </motion.button>
          ))}
        </div>
      </motion.div>
    </div>
  );
};
