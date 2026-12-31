// src/components/AchievementDetailModal.tsx

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Trophy,
  Star,
  Medal,
  Lightning,
  Fire,
  Target,
  Shield,
  Check,
  Lock,
  Clock,
  CircleNotch,
} from "@phosphor-icons/react";
import { useAchievementStore } from "../store/achievementStore";
import { useStore } from "../store/useStore";
import { getEquippedTitle, normalizeTitleUpper, markTitleAsSeen } from "../utils/titleUtils";
import { getAchievementProgress } from "../utils/achievementProgress";
import { toast } from "react-hot-toast";

export function AchievementDetailModal() {
  const { selectedAchievement, setSelectedAchievement } = useAchievementStore();
  const { user, habits, equipTitle } = useStore();
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [equipping, setEquipping] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      setPrefersReducedMotion(mediaQuery.matches);
      const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
      mediaQuery.addEventListener("change", listener);
      return () => mediaQuery.removeEventListener("change", listener);
    }
  }, []);

  // Keyboard accessibility: Escape key closes modal
  useEffect(() => {
    if (!selectedAchievement) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedAchievement(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedAchievement, setSelectedAchievement]);

  if (!selectedAchievement) return null;

  const isUnlocked = Boolean(selectedAchievement.isUnlocked);
  const status = selectedAchievement.status;
  const title = selectedAchievement.name || selectedAchievement.title || "Achievement";
  const description = selectedAchievement.description || "";
  const category = selectedAchievement.category;
  const requirement = selectedAchievement.requirement;
  const rarity = selectedAchievement.rarity;
  const xpReward = selectedAchievement.xpReward ?? selectedAchievement.xp_reward ?? 0;
  const progress = selectedAchievement.progress;
  const target = selectedAchievement.target;
  const percentage = selectedAchievement.progressPercentage;
  const progressInfo = getAchievementProgress(selectedAchievement, user, habits);

  // Title equip state calculations
  const equippedTitle = getEquippedTitle(user);
  const normalizedTitle = normalizeTitleUpper(title);
  const isAlreadyEquipped =
    Boolean(equippedTitle) && normalizeTitleUpper(equippedTitle) === normalizedTitle;
  const currentUserId = user?.id || user?.userId;

  const rawEarnedAt =
    selectedAchievement.unlockedAt ||
    selectedAchievement.unlocked_at ||
    selectedAchievement.earnedAt ||
    selectedAchievement.earned_at;

  const formattedEarnedDate = rawEarnedAt
    ? new Date(rawEarnedAt).toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const remaining = Math.max(0, target - progress);

  const handleEquipTitle = async () => {
    if (equipping || isAlreadyEquipped || !isUnlocked) return;
    setEquipping(true);
    try {
      const confirmedTitle = await equipTitle(normalizedTitle);
      markTitleAsSeen(confirmedTitle, currentUserId);
      toast.success(`'${confirmedTitle}' equipped as your active identity title.`);
    } catch (err: any) {
      console.error("[ACHIEVEMENT MODAL] Equip title failed:", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to equip title.");
    } finally {
      setEquipping(false);
    }
  };

  const renderIcon = () => {
    const rawIcon = selectedAchievement.icon;
    const iconName = typeof rawIcon === "string" ? rawIcon.toLowerCase() : "";
    const cls = isUnlocked ? "text-accent stroke-[2.2]" : "text-text stroke-[2]";

    if (iconName.includes("flame") || title.toLowerCase().includes("blood") || title.toLowerCase().includes("first")) {
      return <Fire size={28} className={cls} />;
    }
    if (iconName.includes("zap") || title.toLowerCase().includes("dominance") || iconName.includes("streak")) {
      return <Lightning size={28} className={cls} />;
    }
    if (iconName.includes("award") || title.toLowerCase().includes("commander") || iconName.includes("level")) {
      return <Medal size={28} className={cls} />;
    }
    if (iconName.includes("sparkles") || title.toLowerCase().includes("century") || iconName.includes("xp")) {
      return <Star size={28} className={cls} />;
    }
    if (iconName.includes("target")) {
      return <Target size={28} className={cls} />;
    }
    if (iconName.includes("shield")) {
      return <Shield size={28} className={cls} />;
    }
    return <Trophy size={28} className={cls} />;
  };

  return (
    <AnimatePresence>
      <motion.div
        id="achievement-detail-modal"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={() => setSelectedAchievement(null)}
        className="fixed inset-0 z-[260] flex items-center justify-center p-4 sm:p-6 bg-bg backdrop-blur-xl select-none"
        role="dialog"
        aria-modal="true"
        aria-label={`Achievement: ${title}`}
      >
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { scale: 0.93, y: 16, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.95, y: 8, opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 340 }}
          onClick={(e) => e.stopPropagation()}
          className={`relative w-full max-w-md bg-surface border rounded-3xl p-6 sm:p-7  overflow-hidden space-y-5 text-left ${
            isUnlocked
              ? "border-accent "
              : "border-line"
          }`}
        >
          {/* Subtle Top Accent Line */}
          <div
            className={`absolute top-0 inset-x-0 h-px ${
              isUnlocked
                ? "   "
                : "   "
            }`}
          />

          {/* Header Row: Category / Rarity + Close Button */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              {category && (
                <span className="text-[10px] font-mono font-bold   text-text bg-surface border border-line px-2.5 py-0.5 rounded-full">
                  {category}
                </span>
              )}
              {rarity && (
                <span className="text-[10px] font-mono font-bold   text-accent bg-accent border border-accent px-2.5 py-0.5 rounded-full">
                  {rarity}
                </span>
              )}
              {xpReward > 0 && (
                <span className="text-[10px] font-mono font-bold text-accent bg-accent border border-accent px-2 py-0.5 rounded-full">
                  +{xpReward} XP
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedAchievement(null)}
              className="w-8 h-8 rounded-full bg-surface hover:bg-surface border border-line flex items-center justify-center text-text hover:text-text transition-colors cursor-pointer shrink-0"
              title="Close"
            >
              <X size={15} />
            </button>
          </div>

          {/* Hero Row: Icon + Title + Status */}
          <div className="flex items-start gap-4">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 border ${
                isUnlocked
                  ? "bg-accent border-accent "
                  : status === "IN_PROGRESS"
                  ? "bg-text/[0.04] border-line text-text"
                  : "bg-text/[0.02] border-line text-secondary"
              }`}
            >
              {renderIcon()}
            </div>

            <div className="space-y-1.5 min-w-0 flex-1">
              <h3 className="text-xl sm:text-2xl font-heavy   text-text leading-tight">
                {title}
              </h3>

              {/* Status Badge */}
              <div className="inline-flex items-center gap-1.5">
                {isUnlocked ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-surface border border-line text-secondary text-[10px] font-mono font-bold   flex items-center gap-1">
                    <Check size={10} className="stroke-[3]" />
                    <span>UNLOCKED</span>
                  </span>
                ) : status === "IN_PROGRESS" ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-accent border border-accent text-accent text-[10px] font-mono font-bold   flex items-center gap-1">
                    <Clock size={10} />
                    <span>IN PROGRESS</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-surface border border-line text-secondary text-[10px] font-mono font-bold   flex items-center gap-1">
                    <Lock size={10} />
                    <span>LOCKED</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="p-4 rounded-2xl bg-text/[0.025] border border-line space-y-2">
            <span className="text-[10px] font-mono font-bold   text-secondary block">
              PROTOCOL BRIEF
            </span>
            <p className="text-xs sm:text-sm text-text leading-relaxed font-medium">
              {description}
            </p>
          </div>

          {/* Requirement & What Remains (Requirement 6) */}
          {(requirement || remaining > 0) && (
            <div className="p-4 rounded-2xl bg-text/[0.02] border border-line space-y-1.5">
              <span className="text-[10px] font-mono font-bold   text-secondary block">
                REQUIREMENT
              </span>
              <p className="text-xs text-text leading-relaxed">
                {requirement || `Attain goal target of ${target} protocol executions.`}
              </p>

              {!isUnlocked && progressInfo.remaining > 0 && (
                <p className="text-[11px] font-mono text-accent pt-1">
                  Remaining to complete: <strong>{progressInfo.remaining} {progressInfo.unit}</strong>
                </p>
              )}
            </div>
          )}

          {/* Progress Section (Feature 2) */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-text font-bold   text-[10px]">
                {progressInfo.displayText}
              </span>
              <span className={`font-bold ${isUnlocked ? "text-accent" : "text-text"}`}>
                {progressInfo.percentageText}
              </span>
            </div>

            <div className="h-2.5 w-full bg-surface rounded-full overflow-hidden p-0.5 border border-line relative">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progressInfo.percentage}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className={`h-full rounded-full ${
                  isUnlocked
                    ? "bg-accent "
                    : progressInfo.percentage > 0
                    ? "  "
                    : "bg-surface"
                }`}
              />
            </div>
          </div>

          {/* Unlocked Date Footer (Requirement 6 & 7) */}
          {isUnlocked && formattedEarnedDate && (
            <div className="flex items-center gap-2 text-xs font-mono text-secondary pt-2 border-t border-line">
              <Check size={12} className="stroke-[3]" />
              <span>Verified unlocked on {formattedEarnedDate}</span>
            </div>
          )}

          {/* Action Buttons Section */}
          <div className="space-y-2 pt-2">
            {/* Title Equip UX (Requirement: TITLE EQUIP UX FIX) */}
            {isUnlocked && (
              <button
                type="button"
                onClick={handleEquipTitle}
                disabled={isAlreadyEquipped || equipping}
                className={`w-full py-3.5 px-4 rounded-xl text-xs font-heavy   transition-all flex items-center justify-center gap-2 ${
                  isAlreadyEquipped
                    ? "bg-accent text-accent border border-accent cursor-default "
                    : equipping
                    ? "bg-accent text-bg opacity-80 cursor-wait"
                    : "bg-accent hover:bg-accent text-bg  active:scale-[0.98] cursor-pointer"
                }`}
              >
                {equipping ? (
                  <>
                    <CircleNotch size={14} className="animate-spin text-bg" />
                    <span>Equipping Title...</span>
                  </>
                ) : isAlreadyEquipped ? (
                  <>
                    <Check size={14} className="stroke-[3]" />
                    <span>EQUIPPED</span>
                  </>
                ) : (
                  <>
                    <Medal size={14} />
                    <span>EQUIP TITLE</span>
                  </>
                )}
              </button>
            )}

            {/* Dismiss Button */}
            <button
              type="button"
              onClick={() => setSelectedAchievement(null)}
              className="w-full bg-surface hover:bg-surface text-text font-bold py-3.5 rounded-xl text-xs   transition-all border border-line active:scale-95 cursor-pointer"
            >
              Close Detail
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export default AchievementDetailModal;
