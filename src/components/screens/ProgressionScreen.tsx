import React, { useState, useEffect, useCallback } from "react";
import { useStore } from "../../store/useStore";
import {
  ArrowLeft,
  Trophy,
  Star,
  Shield,
  Check,
  Medal,
  CircleNotch,
  Fire,
  TrendUp,
  Lock,
  Lightning,
  Target,
  Clock,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { toast } from "react-hot-toast";
import { userService } from "../../services/userService";
import { useAchievements } from "../../hooks/useAchievements";
import { getAchievementProgress } from "../../utils/achievementProgress";
import {
  KNOWN_TITLES,
  getAllUserTitles,
  getEquippedTitle,
  isTitleNew,
  markTitleAsSeen,
  normalizeTitleUpper,
} from "../../utils/titleUtils";

interface ProgressionScreenProps {
  onBack: () => void;
}

export function ProgressionScreen({ onBack }: ProgressionScreenProps) {
  const { user, habits, equipTitle } = useStore();
  const [loadingTitles, setLoadingTitles] = useState(false);
  const [equippingTitle, setEquippingTitle] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "UNLOCKED" | "IN_PROGRESS" | "LOCKED">("ALL");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  const {
    achievements,
    earnedAchievements,
    lockedAchievements,
    inProgressAchievements,
    categories,
    unlockedCount,
    totalCount,
    loading: achievementsLoading,
    error: achievementsError,
    setSelectedAchievement,
    fetchAchievements,
  } = useAchievements(true);

  // Filter achievements based on status and category (Requirement 5)
  const filteredAchievements = React.useMemo(() => {
    return achievements.filter((ach) => {
      // 1. Status Filter
      if (statusFilter === "UNLOCKED" && !ach.isUnlocked) return false;
      if (statusFilter === "IN_PROGRESS" && (ach.isUnlocked || ach.status !== "IN_PROGRESS")) return false;
      if (statusFilter === "LOCKED" && (ach.isUnlocked || ach.status === "IN_PROGRESS")) return false;

      // 2. Category Filter (dynamically provided by backend)
      if (selectedCategory !== "ALL") {
        const achCat = ach.category ? ach.category.trim().toLowerCase() : "";
        if (achCat !== selectedCategory.trim().toLowerCase()) return false;
      }

      return true;
    });
  }, [achievements, statusFilter, selectedCategory]);

  // Helper to render achievement icon
  const renderAchievementIcon = (category?: string, title?: string, isEarned = false) => {
    const t = (title || "").toLowerCase();
    const c = (category || "").toLowerCase();
    const cls = isEarned ? "text-accent" : "text-secondary";

    if (t.includes("first") || t.includes("blood") || t.includes("step")) {
      return <Fire size={20} className={cls} />;
    }
    if (t.includes("streak") || t.includes("dominance") || c.includes("streak")) {
      return <Lightning size={20} className={cls} />;
    }
    if (t.includes("commander") || t.includes("level") || c.includes("progression")) {
      return <Medal size={20} className={cls} />;
    }
    if (t.includes("century") || t.includes("xp") || c.includes("xp")) {
      return <Star size={20} className={cls} />;
    }
    if (t.includes("habit") || t.includes("master") || c.includes("habit")) {
      return <Target size={20} className={cls} />;
    }
    if (t.includes("shield") || t.includes("freeze")) {
      return <Shield size={20} className={cls} />;
    }
    return <Trophy size={20} className={cls} />;
  };

  // Refresh user titles and progression from backend
  const refreshProgression = useCallback(async () => {
    try {
      setLoadingTitles(true);
      fetchAchievements().catch(() => {});
      const [profileData, titlesData] = await Promise.all([
        userService.getUserProfile(),
        userService.getUserTitles().catch((e) => {
          console.warn("[PROGRESSION] getUserTitles notice:", e);
          return null;
        }),
      ]);

      const combinedUnlockedSet = new Set<string>();
      if (Array.isArray(profileData?.unlockedTitles)) {
        profileData.unlockedTitles.forEach((t: any) => {
          const norm = normalizeTitleUpper(t);
          if (norm) combinedUnlockedSet.add(norm);
        });
      }
      if (titlesData && Array.isArray(titlesData.unlockedTitles)) {
        titlesData.unlockedTitles.forEach((t: any) => {
          const norm = normalizeTitleUpper(t);
          if (norm) combinedUnlockedSet.add(norm);
        });
      }
      if (titlesData && Array.isArray(titlesData.titles)) {
        titlesData.titles.forEach((it: any) => {
          if (it.isCurrent || it.unlockedAt) {
            const norm = normalizeTitleUpper(it.title);
            if (norm) combinedUnlockedSet.add(norm);
          }
        });
      }

      const backendEquipped =
        normalizeTitleUpper(titlesData?.equippedTitle) ||
        normalizeTitleUpper(titlesData?.currentTitle) ||
        normalizeTitleUpper(profileData?.equippedTitle) ||
        normalizeTitleUpper(profileData?.currentTitle);

      if (backendEquipped) {
        combinedUnlockedSet.add(backendEquipped);
      }

      const mergedUser = {
        ...profileData,
        ...(titlesData && Array.isArray(titlesData.titles) && titlesData.titles.length > 0
          ? { titles: titlesData.titles }
          : {}),
        unlockedTitles: Array.from(combinedUnlockedSet),
        ...(backendEquipped
          ? {
              equippedTitle: backendEquipped,
              currentTitle: backendEquipped,
              activeTitle: backendEquipped,
              title: backendEquipped,
            }
          : {}),
      };

      useStore.setState({ user: mergedUser });
    } catch (err: any) {
      console.warn("[PROGRESSION] Error refreshing progression data:", err);
    } finally {
      setLoadingTitles(false);
    }
  }, []);

  useEffect(() => {
    refreshProgression();
  }, [refreshProgression]);

  const activeUser = user;
  const currentUserId = activeUser?.id || activeUser?.userId;
  const equippedTitle = getEquippedTitle(activeUser);
  const unlockedTitles = getAllUserTitles(activeUser);

  // Authoritative progression stats
  const currentLevel = activeUser?.level && activeUser.level >= 1 ? activeUser.level : 1;
  const currentXp = typeof activeUser?.xp === "number" && !isNaN(activeUser.xp) ? activeUser.xp : 0;
  
  // Level progression calculation: 100 XP per level
  const currentLevelProgress = currentXp % 100;
  const xpNeededForNextLevel = 100 - currentLevelProgress;
  const progressPercent = Math.min(100, Math.max(0, currentLevelProgress));

  // Streaks
  const currentStreak = activeUser?.currentStreak ?? activeUser?.streak ?? 0;
  const longestStreak = activeUser?.longestStreak ?? activeUser?.longest_streak ?? currentStreak;

  // Equip title handler
  const handleEquipTitle = async (title: string) => {
    const normalized = normalizeTitleUpper(title);
    if (!normalized) return;
    if (equippingTitle) return;
    if (equippedTitle && normalizeTitleUpper(equippedTitle) === normalized) return;

    setEquippingTitle(normalized);
    try {
      const confirmedTitle = await equipTitle(normalized);
      markTitleAsSeen(confirmedTitle, currentUserId);
      toast.success(`Equipped '${confirmedTitle}' as identity title`);
    } catch (err: any) {
      console.error("[PROGRESSION] Equip title error:", err);
      toast.error(err?.message || "Failed to equip title.");
    } finally {
      setEquippingTitle(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 15 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="p-4 sm:p-6 md:p-8 max-w-2xl mx-auto space-y-7 pb-[calc(7.5rem+env(safe-area-inset-bottom))]"
    >
      {/* Header */}
      <header className="flex items-center gap-4 pt-2 pb-1">
        <button
          type="button"
          onClick={onBack}
          className="w-11 h-11 rounded-2xl bg-surface hover:bg-surface border border-line flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
          title="Back to Settings"
        >
          <ArrowLeft size={18} strokeWidth={2.5} className="text-text" />
        </button>
        <div>
          <h1 className="text-2xl md:text-3xl font-heavy  text-text ">
            Progress & Achievements
          </h1>
          <p className="text-text text-xs   font-mono mt-0.5">
            Progression metrics, level trajectory and titles
          </p>
        </div>
      </header>

      {/* 1. HERO LEVEL & XP CARD */}
      <section className="bg-surface border border-line rounded-3xl p-6 sm:p-7 relative overflow-hidden  space-y-6">
        <div className="absolute top-0 right-0 w-64 h-64 bg-accent blur-3xl rounded-full pointer-events-none" />
        
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[10px] font-mono font-bold  text-accent  block">
              CURRENT LEVEL TRAJECTORY
            </span>
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-3xl sm:text-4xl font-heavy text-text ">
                Level {currentLevel}
              </h2>
              <span className="text-xs font-mono font-bold text-text">
                {currentXp} TOTAL XP
              </span>
            </div>
          </div>

          <div className="w-14 h-14 rounded-2xl bg-accent border border-accent flex items-center justify-center text-accent  shrink-0">
            <Trophy size={26} strokeWidth={2.2} />
          </div>
        </div>

        {/* Level XP Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-text font-bold">
              Level Progress ({progressPercent}%)
            </span>
            <span className="text-accent font-heavy">
              {xpNeededForNextLevel} XP to Level {currentLevel + 1}
            </span>
          </div>

          <div className="h-3.5 w-full bg-surface rounded-full overflow-hidden p-0.5 border border-line relative">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className="h-full     rounded-full "
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono text-secondary">
            <span>{currentLevelProgress} XP in level</span>
            <span>100 XP threshold</span>
          </div>
        </div>
      </section>

      {/* 2. STREAK & CONSISTENCY STATS */}
      <section className="grid grid-cols-2 gap-3.5">
        <div className="bg-surface border border-line/[0.08] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-text">
            <Fire size={15} className="text-accent" />
            <span className="text-[10px] font-mono font-bold   text-text">
              Active Streak
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 pt-1">
            <span className="text-2xl sm:text-3xl font-heavy text-text">
              {currentStreak}
            </span>
            <span className="text-xs font-mono font-bold text-text">
              {currentStreak === 1 ? "day" : "days"}
            </span>
          </div>
          <p className="text-[11px] text-secondary font-medium">
            Daily consistency in execution
          </p>
        </div>

        <div className="bg-surface border border-line/[0.08] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-text">
            <TrendUp size={15} className="text-secondary" />
            <span className="text-[10px] font-mono font-bold   text-text">
              Longest Streak
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 pt-1">
            <span className="text-2xl sm:text-3xl font-heavy text-text">
              {longestStreak}
            </span>
            <span className="text-xs font-mono font-bold text-text">
              {longestStreak === 1 ? "day" : "days"}
            </span>
          </div>
          <p className="text-[11px] text-secondary font-medium">
            Personal all-time record
          </p>
        </div>
      </section>

      {/* 3. CURRENT EQUIPPED TITLE */}
      <section className="bg-surface border border-line/[0.08] rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-text">
            <Shield size={16} className="text-accent" />
            <span className="text-[11px] font-mono font-bold   text-text">
              Current Identity Title
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold   text-accent bg-accent border border-accent px-2.5 py-0.5 rounded-full">
            Active Badge
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-accent border border-accent flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h3 className="text-base sm:text-lg font-heavy text-accent   truncate">
              {equippedTitle || "NEWCOMER"}
            </h3>
            <p className="text-xs text-text italic leading-relaxed">
              "{KNOWN_TITLES[normalizeTitleUpper(equippedTitle || "NEWCOMER")] || "Every legend begins with Day One."}"
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-accent border border-accent flex items-center justify-center text-accent shrink-0">
            <Medal size={20} />
          </div>
        </div>
      </section>

      {/* 4. TITLE COLLECTION & EQUIPPING */}
      <section className="bg-surface border border-line/[0.08] rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-text">
            <Medal size={16} className="text-accent" />
            <span className="text-[11px] font-mono font-bold   text-text">
              Unlocked Titles Collection
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold   text-text bg-surface px-2.5 py-0.5 rounded-full">
            {unlockedTitles.length} {unlockedTitles.length === 1 ? "Earned" : "Earned"}
          </span>
        </div>

        {unlockedTitles.length === 0 ? (
          <div className="p-8 rounded-2xl border border-line bg-text/[0.01] text-center space-y-2">
            <p className="text-text text-xs">
              No additional titles unlocked yet. Keep building consistency to unlock new titles.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 pt-1">
            {unlockedTitles.map((rawTitle) => {
              const normalized = normalizeTitleUpper(rawTitle);
              const isCurrent = normalizeTitleUpper(equippedTitle) === normalized;
              const isEquipping = equippingTitle === normalized;
              const isNew = isTitleNew(normalized, currentUserId);
              const signature = KNOWN_TITLES[normalized];

              return (
                <div
                  key={normalized}
                  onClick={() => {
                    const normTitle = normalizeTitleUpper(rawTitle);
                    const signature = KNOWN_TITLES[normTitle] || "Verified OneDay identity title.";
                    setSelectedAchievement({
                      id: normTitle.toLowerCase().replace(/\s+/g, "_"),
                      name: normTitle,
                      title: normTitle,
                      description: signature,
                      category: "TITLE",
                      requirement: "Unlocked through dedication & consistency in the OneDay protocol.",
                      status: "UNLOCKED",
                      isUnlocked: true,
                      unlocked: true,
                      progress: 1,
                      target: 1,
                      maxProgress: 1,
                      progressPercentage: 100,
                      unlockedAt: null,
                      icon: "Award",
                    });
                  }}
                  className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    isCurrent
                      ? "bg-accent border-accent  cursor-pointer"
                      : equippingTitle
                      ? "bg-text/[0.02] border-line opacity-50 cursor-not-allowed"
                      : "bg-text/[0.02] border-line hover:border-line hover:bg-text/[0.04] cursor-pointer"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs sm:text-sm font-heavy   ${isCurrent ? "text-accent" : "text-text"}`}>
                        {normalized}
                      </span>
                      {isNew && !isCurrent && (
                        <span className="px-1.5 py-0.5 bg-accent border border-accent text-accent text-[8px] font-heavy   rounded-full animate-pulse">
                          NEW
                        </span>
                      )}
                      {isCurrent && (
                        <span className="px-2 py-0.5 bg-accent text-bg text-[8px] font-heavy   rounded-full flex items-center gap-1 font-mono">
                          <Check size={8} className="stroke-[3]" />
                          EQUIPPED
                        </span>
                      )}
                    </div>
                    {signature && (
                      <p className="text-[11px] text-text italic truncate max-w-sm">
                        "{signature}"
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent || Boolean(equippingTitle)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isCurrent && !equippingTitle) {
                        handleEquipTitle(normalized);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-[10px] font-heavy   transition-all shrink-0 flex items-center gap-1.5 ${
                      isCurrent
                        ? "bg-accent text-accent border border-accent cursor-default"
                        : isEquipping
                        ? "bg-accent text-accent border border-accent cursor-wait"
                        : "bg-surface hover:bg-surface text-text border border-line cursor-pointer active:scale-95"
                    }`}
                  >
                    {isEquipping ? (
                      <>
                        <CircleNotch size={10} className="animate-spin text-accent" />
                        <span>Equipping...</span>
                      </>
                    ) : isCurrent ? (
                      "EQUIPPED"
                    ) : (
                      "EQUIP"
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. AUTHORITATIVE ACHIEVEMENTS */}
      <section className="bg-surface border border-line/[0.08] rounded-3xl p-6 space-y-6">
        {/* Header & Overall Count (Requirement 16) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-line/[0.06]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-text">
              <Trophy size={16} className="text-accent" />
              <h2 className="text-[11px] font-mono font-bold   text-text">
                Authoritative Achievements
              </h2>
            </div>
            <p className="text-[11px] text-text font-medium">
              Milestone achievements verified directly by OneDay backend protocol
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="text-[10px] font-mono font-bold   text-accent bg-accent border border-accent px-3 py-1 rounded-full">
              {unlockedCount} / {totalCount} ACHIEVEMENTS
            </span>
          </div>
        </div>

        {/* Status Filters (Requirement 3) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-surface p-1 rounded-xl overflow-x-auto scrollbar-hide max-w-full">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`px-3 py-1 rounded-lg text-[10px] font-mono font-bold   transition-all cursor-pointer shrink-0 ${
                statusFilter === "ALL"
                  ? "bg-surface text-text "
                  : "text-text hover:text-text"
              }`}
            >
              All ({achievements.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("UNLOCKED")}
              className={`px-3 py-1 rounded-lg text-[10px] font-mono font-bold   transition-all cursor-pointer shrink-0 ${
                statusFilter === "UNLOCKED"
                  ? "bg-surface text-secondary  border border-line"
                  : "text-text hover:text-text"
              }`}
            >
              Unlocked ({earnedAchievements.length})
            </button>
            {inProgressAchievements.length > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter("IN_PROGRESS")}
                className={`px-3 py-1 rounded-lg text-[10px] font-mono font-bold   transition-all cursor-pointer shrink-0 ${
                  statusFilter === "IN_PROGRESS"
                    ? "bg-accent text-accent  border border-accent"
                    : "text-text hover:text-text"
                }`}
              >
                In Progress ({inProgressAchievements.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusFilter("LOCKED")}
              className={`px-3 py-1 rounded-lg text-[10px] font-mono font-bold   transition-all cursor-pointer shrink-0 ${
                statusFilter === "LOCKED"
                  ? "bg-surface text-text "
                  : "text-text hover:text-text"
              }`}
            >
              Locked ({lockedAchievements.length})
            </button>
          </div>

          {/* Dynamic Category Filtering from Backend (Requirement 5) */}
          {categories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide py-0.5">
              <span className="text-[9px] font-mono  text-secondary font-bold mr-1 shrink-0">
                CATEGORY:
              </span>
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold   transition-all cursor-pointer shrink-0 ${
                  selectedCategory === "ALL"
                    ? "bg-surface text-text border border-line"
                    : "bg-surface text-text hover:text-text border border-line"
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold   transition-all cursor-pointer shrink-0 ${
                    selectedCategory === cat
                      ? "bg-accent text-accent border border-accent"
                      : "bg-surface text-text hover:text-text border border-line"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Error State with Clean Retry (Requirement 13) */}
        {achievementsError ? (
          <div className="p-6 rounded-2xl border border-error bg-error/15 text-center space-y-3">
            <p className="text-xs font-mono font-bold text-error  ">
              {achievementsError}
            </p>
            <p className="text-[11px] text-text max-w-sm mx-auto">
              The OneDay protocol could not sync authoritative achievements. Please check connection and retry.
            </p>
            <button
              type="button"
              onClick={() => fetchAchievements()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface hover:bg-surface text-text text-xs font-mono font-bold   transition-all border border-line cursor-pointer active:scale-95"
            >
              <ArrowClockwise size={12} className={achievementsLoading ? "animate-spin" : ""} />
              <span>Retry Sync</span>
            </button>
          </div>
        ) : achievementsLoading && achievements.length === 0 ? (
          /* Skeleton Loading State (Requirement 11) */
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="p-4 rounded-2xl border border-line bg-text/[0.02] flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-3.5 flex-1">
                  <div className="w-12 h-12 rounded-2xl bg-surface shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-32 bg-surface rounded" />
                    <div className="h-3 w-48 bg-surface rounded" />
                  </div>
                </div>
                <div className="h-7 w-20 bg-surface rounded-xl shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredAchievements.length === 0 ? (
          /* Empty State (Requirement 12) */
          <div className="p-8 rounded-2xl border border-line bg-text/[0.01] text-center space-y-2">
            <h3 className="text-xs font-mono font-bold text-text  ">
              NO ACHIEVEMENTS YET
            </h3>
            <p className="text-[11px] text-secondary max-w-sm mx-auto leading-relaxed">
              Your achievements will appear here as you progress.
            </p>
          </div>
        ) : (
          /* Achievement Cards (Requirement 4 & 6) */
          <div className="grid grid-cols-1 gap-3 pt-1">
            {filteredAchievements.map((ach) => {
              const isEarned = Boolean(ach.isUnlocked);
              const title = ach.name || ach.title || "Achievement";
              const description = ach.description || "";
              const category = ach.category || "General";
              const requirement = ach.requirement;
              const xpReward = ach.xpReward ?? ach.xp_reward ?? 0;
              const progress = ach.progress;
              const target = ach.target;
              const percentage = ach.progressPercentage;
              const isMultiStep = target > 1;

              const rawEarnedAt =
                ach.unlockedAt ||
                ach.unlocked_at ||
                ach.earnedAt ||
                ach.earned_at;

              const formattedEarnedDate = rawEarnedAt
                ? new Date(rawEarnedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : null;

              // Authoritative progress calculation for Feature 2
              const progressInfo = getAchievementProgress(ach, user, habits);

              return (
                <div
                  key={ach.id}
                  onClick={() => setSelectedAchievement(ach)}
                  className={`p-4 sm:p-4.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer select-none active:scale-[0.99] ${
                    isEarned
                      ? "bg-accent/[0.04] hover:bg-accent/[0.07] border-accent "
                      : ach.status === "IN_PROGRESS"
                      ? "bg-text/[0.025] hover:bg-text/[0.04] border-line"
                      : "bg-text/[0.015] hover:bg-text/[0.03] border-line opacity-80"
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    {/* Icon container */}
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                        isEarned
                          ? "bg-accent border-accent text-accent "
                          : ach.status === "IN_PROGRESS"
                          ? "bg-text/[0.04] border-line text-text"
                          : "bg-text/[0.03] border-line text-secondary"
                      }`}
                    >
                      {renderAchievementIcon(category, title, isEarned)}
                    </div>

                    {/* Content */}
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`text-sm font-heavy   truncate ${
                            isEarned ? "text-text" : "text-text"
                          }`}
                        >
                          {title}
                        </h3>

                        {/* Category badge */}
                        {category && (
                          <span className="text-[9px] font-mono font-bold   text-text bg-surface border border-line px-2 py-0.5 rounded-full">
                            {category}
                          </span>
                        )}

                        {/* XP Reward Badge */}
                        {xpReward > 0 && (
                          <span
                            className={`text-[9px] font-mono font-bold   px-2 py-0.5 rounded-full ${
                              isEarned
                                ? "bg-accent border border-accent text-accent"
                                : "bg-surface border border-line text-text"
                            }`}
                          >
                            +{xpReward} XP
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-xs leading-relaxed ${
                          isEarned ? "text-text" : "text-text"
                        }`}
                      >
                        {description}
                      </p>

                      {/* Requirement note if provided */}
                      {requirement && !isEarned && (
                        <p className="text-[11px] text-secondary italic">
                          Goal: {requirement}
                        </p>
                      )}

                      {/* Visual Progress Bar (Feature 2) - Mandatory on EVERY achievement card */}
                      <div className="space-y-1.5 pt-2 w-full max-w-sm">
                        <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-mono">
                          <span className="text-text font-medium">
                            {progressInfo.displayText}
                          </span>
                          <span
                            className={`font-bold  ${
                              isEarned ? "text-accent" : "text-text"
                            }`}
                          >
                            {progressInfo.percentageText}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-surface border border-line rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isEarned
                                ? "bg-accent"
                                : progressInfo.percentage > 0
                                ? "  "
                                : "bg-surface"
                            }`}
                            style={{ width: `${progressInfo.percentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Earned date: ONLY show when authoritative earned_at is present from backend (Requirement 7) */}
                      {isEarned && formattedEarnedDate && (
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-secondary pt-0.5">
                          <Check size={10} className="stroke-[3]" />
                          <span>Unlocked on {formattedEarnedDate}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status badge: UNLOCKED vs IN PROGRESS vs LOCKED (Requirement 3 & 4) */}
                  <div className="self-end sm:self-center shrink-0">
                    {isEarned ? (
                      <span className="px-3 py-1.5 rounded-xl bg-surface text-secondary border border-line text-[10px] font-mono font-bold   flex items-center gap-1.5 ">
                        <Check size={11} className="stroke-[3]" />
                        <span>UNLOCKED</span>
                      </span>
                    ) : ach.status === "IN_PROGRESS" ? (
                      <span className="px-3 py-1.5 rounded-xl bg-accent text-accent border border-accent text-[10px] font-mono font-bold   flex items-center gap-1.5">
                        <Clock size={11} />
                        <span>IN PROGRESS</span>
                      </span>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl bg-surface text-secondary border border-line text-[10px] font-mono font-bold   flex items-center gap-1.5">
                        <Lock size={11} />
                        <span>LOCKED</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </motion.div>
  );
}

export default ProgressionScreen;
