import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import { notifyRouteChange } from "../../utils/routes";
import { User } from "../../types";
import { HabitList } from "../HabitList";
import {
  CaretRight,
  Check,
  Flame,
  Lock,
  Plus,
  Snowflake,
  Trophy,
  WarningCircle,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { getTodayHabitStats } from "../../lib/habitUtils";
import { getEquippedTitle } from "../../utils/titleUtils";
import { normalizeLevelProgress } from "../../utils";
import { perfLogger } from "../../utils/perfLogger";
import { useFreezeCountdown } from "../../utils/freezeUtils";
import { getAuthErrorMessage } from "../../utils/backendErrors";
import { DashboardCampaignBanner } from "../DashboardCampaignBanner";
import { MonolithLogo } from "../MonolithLogo";
import { HabitListSkeleton } from "../SkeletonLoaders";
import { Button, ProgressBar } from "../ui";

export function DashboardScreen() {
  const {
    user,
    habits,
    setActiveTab,
    refreshFromBackend,
    loading,
    profileSynced,
    backendError,
    activeLevelUpEvent,
    isAcknowledgingLevelUp,
    levelUpError,
    acknowledgeActiveLevelUpEvent,
    openShareStreakModal,
  } = useStore();
  const { isFrozen, formattedEndDate, timeRemaining, credits } = useFreezeCountdown(user, () => {
    refreshFromBackend();
  });

  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    const elapsed = Math.round(performance.now());
    if ((import.meta as any).env?.DEV) {
      console.log(`[PERF] dashboard-ready: ${elapsed}ms`);
    }
    perfLogger.mark("dashboardReady", elapsed);

    try {
      performance.mark("protocolAlphaVisible");
      if (performance.getEntriesByName("calibrationComplete").length > 0) {
        const existing = performance.getEntriesByName("calibrationToProtocolAlpha");
        if (existing.length === 0) {
          const measure = performance.measure(
            "calibrationToProtocolAlpha",
            "calibrationComplete",
            "protocolAlphaVisible"
          );
          if ((import.meta as any).env?.DEV) {
            console.log(`[PERF] Calibration -> Protocol Alpha transition: ${measure.duration.toFixed(2)}ms (target: ~1ms)`);
          }
        }
      }
    } catch (_) {}
  }, []);

  const fallbackUser: User = {
    id: "active",
    name: "",
    xp: 0,
    level: 1,
    streak: 0,
    currentStreak: 0,
    longestStreak: 0,
    levelProgress: 0,
  };
  const activeUser: User = user || fallbackUser;

  const isSyncing = !user || loading || !profileSynced;
  const syncError = backendError && profileSynced ? getAuthErrorMessage(backendError) : null;

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const safeHabits = Array.isArray(habits) ? habits : [];
  const stats = getTodayHabitStats(safeHabits);
  const completedToday = stats.completedTodayCount;
  const totalHabits = stats.totalTodayCount;
  const completionPercentage = stats.completionPercentage;
  const allDone = totalHabits > 0 && completedToday === totalHabits;

  // The completion count, progress bar and share prompt only make sense once
  // real habits have loaded and there is something to count.
  const showCompletion =
    !isSyncing && !syncError && !stats.hasNoActiveHabits && !stats.isRestDay;

  const rawXP = typeof activeUser.xp === "number" && !isNaN(activeUser.xp) ? Math.max(0, activeUser.xp) : 0;
  const rawLevel = typeof activeUser.level === "number" && !isNaN(activeUser.level) && activeUser.level >= 1 ? Math.floor(activeUser.level) : 1;
  const currentLevel = rawLevel;
  const currentXP = rawXP;
  const progressPercentage = normalizeLevelProgress(activeUser.levelProgress);

  const equippedTitle = getEquippedTitle(activeUser);
  const hasLoadedStreak =
    Boolean(user) && (typeof user!.currentStreak === "number" || typeof user!.streak === "number");
  const hasLoadedLevel =
    Boolean(user) && typeof user!.level === "number" && typeof user!.xp === "number";
  const activeStreak = typeof activeUser.currentStreak === "number" && !isNaN(activeUser.currentStreak)
    ? activeUser.currentStreak
    : (typeof activeUser.streak === "number" && !isNaN(activeUser.streak) ? activeUser.streak : 0);
  const longestStreak = typeof activeUser.longestStreak === "number" && !isNaN(activeUser.longestStreak)
    ? activeUser.longestStreak
    : (typeof (activeUser as any).longest_streak === "number" && !isNaN((activeUser as any).longest_streak)
    ? (activeUser as any).longest_streak
    : null);

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      await refreshFromBackend();
    } finally {
      setIsRetrying(false);
    }
  };

  const openProgress = () => {
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/settings/progress");
      notifyRouteChange();
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
    setActiveTab("settings");
  };

  return (
    <div className="relative mx-auto w-full max-w-[560px] space-y-8 overflow-x-hidden px-5 pb-8 pt-4">
      {/* HERO: date and completion count */}
      <header>
        <div className="flex items-center justify-between gap-3">
          {/* Brand lockup doubles as the home control: tapping the OneDay mark always returns to Today. */}
          <MonolithLogo size={26} onClick={() => setActiveTab("dashboard")} aria-label="OneDay, back to today" />
          {equippedTitle && (
            <span className="min-w-0 truncate text-13 text-secondary">{equippedTitle}</span>
          )}
        </div>

        <h1 className="mt-6 text-28 font-semibold text-text">{today}</h1>

        {showCompletion && (
          <>
            <p className="mt-1 break-anywhere text-40 font-semibold tabular-nums text-text" aria-live="polite">
              {completedToday} of {totalHabits}{" "}
              <span className="text-22 font-medium text-secondary">done</span>
            </p>
            <ProgressBar
              value={completionPercentage}
              variant="accent"
              size="sm"
              aria-label={`${completedToday} of ${totalHabits} habits done`}
              className="mt-5"
            />
          </>
        )}
      </header>

      {/* STREAK FREEZE */}
      {isFrozen && (
        <section aria-label="Streak freeze" className="rounded-card border border-line bg-surface p-4 text-left">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Snowflake size={18} weight="regular" className="shrink-0 text-text" aria-hidden="true" />
              <h2 className="text-17 font-medium text-text">Streak freeze is active</h2>
            </div>
            <Lock size={16} weight="regular" className="shrink-0 text-secondary" aria-hidden="true" />
          </div>
          <p className="mt-2 text-13 text-secondary">
            Habits are paused. Your streak stays protected until the freeze ends.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="min-w-0">
              <p className="text-13 text-secondary">Ends</p>
              <p className="break-anywhere text-15 font-medium tabular-nums text-text">
                {formattedEndDate || "Scheduled date"}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-13 text-secondary">Remaining</p>
              <p className="break-anywhere text-15 font-medium tabular-nums text-text">
                {timeRemaining.displayRemaining.toLowerCase()}
              </p>
            </div>
          </div>
          <ProgressBar
            value={Math.min(100, Math.max(15, (timeRemaining.days / 7) * 100))}
            variant="white"
            size="sm"
            aria-label="Freeze time remaining"
            className="mt-4"
          />
          <p className="mt-3 text-13 tabular-nums text-secondary">
            {credits} {credits === 1 ? "freeze" : "freezes"} left
          </p>
        </section>
      )}

      {/* HABITS FOR TODAY */}
      <section data-tour="today-mission" aria-label="Habits for today">
        {isSyncing ? (
          <HabitListSkeleton />
        ) : syncError && safeHabits.length === 0 ? (
          <div role="alert" className="rounded-card border border-line bg-surface p-4 text-left">
            <p className="flex items-center gap-2 text-17 font-medium text-text">
              <WarningCircle size={18} weight="regular" className="shrink-0 text-error" aria-hidden="true" />
              Couldn't load your habits
            </p>
            <p className="mt-2 max-w-[52ch] text-15 text-secondary">{syncError}</p>
            <Button
              variant="secondary"
              size="md"
              className="mt-4"
              isLoading={isRetrying}
              onClick={handleRetry}
            >
              {isRetrying ? "Trying again" : "Try again"}
            </Button>
          </div>
        ) : stats.hasNoActiveHabits ? (
          <div className="py-2">
            <p className="text-17 font-medium text-text">No habits yet</p>
            <p className="mt-1 max-w-[44ch] text-15 text-secondary">
              Add a habit to start building your days. It appears here each day it is scheduled.
            </p>
            <Button
              variant="primary"
              size="lg"
              className="mt-5"
              leftIcon={<Plus size={18} aria-hidden="true" />}
              onClick={() => setActiveTab("habits")}
            >
              Add a habit
            </Button>
          </div>
        ) : stats.isRestDay ? (
          <div className="py-2">
            <p className="text-17 font-medium text-text">Rest day</p>
            <p className="mt-1 max-w-[44ch] text-15 text-secondary">
              No habits are scheduled for today.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {allDone && (
              <div className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-bg" aria-hidden="true">
                  <Check size={16} weight="bold" />
                </span>
                <p className="text-17 font-medium text-text">All done for today</p>
              </div>
            )}

            {syncError && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 text-left sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="max-w-[52ch] text-15 text-secondary">{syncError}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="self-start sm:self-auto"
                  isLoading={isRetrying}
                  onClick={handleRetry}
                >
                  {isRetrying ? "Trying again" : "Try again"}
                </Button>
              </div>
            )}

            <HabitList previewMode />
          </div>
        )}
      </section>

      {/* STREAK AND LEVEL: each row appears only when its value has loaded. */}
      {!isSyncing && (hasLoadedStreak || hasLoadedLevel) && (
        <section data-tour="streak-xp" aria-label="Streak and level" className="border-t border-line">
          {hasLoadedStreak && (
            <div className="flex items-center justify-between gap-3 py-4">
              <div className="flex items-center gap-2 text-secondary">
                <Flame size={18} weight="regular" aria-hidden="true" />
                <span className="text-15">Streak</span>
              </div>
              <div className="text-right">
                <p className="text-17 font-medium tabular-nums text-text">
                  {activeStreak} {activeStreak === 1 ? "day" : "days"}
                </p>
                {longestStreak !== null && (
                  <p className="text-13 tabular-nums text-secondary">
                    Best {longestStreak} {longestStreak === 1 ? "day" : "days"}
                  </p>
                )}
              </div>
            </div>
          )}

          {hasLoadedLevel && (
            <>
              <button
                type="button"
                onClick={openProgress}
                aria-label={`Level ${currentLevel}, ${currentXP} XP total. Open progress and achievements.`}
                className={`flex w-full items-center justify-between gap-3 ${
                  hasLoadedStreak ? "border-t border-line " : ""
                }py-4 text-left transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control`}
              >
                <span className="flex items-center gap-2 text-secondary">
                  <Trophy size={18} weight="regular" aria-hidden="true" />
                  <span className="text-15">Level {currentLevel}</span>
                </span>
                <span className="flex items-center gap-1.5 text-17 font-medium tabular-nums text-text">
                  {currentXP} XP
                  <CaretRight size={16} weight="regular" className="text-secondary" aria-hidden="true" />
                </span>
              </button>

              <ProgressBar
                value={progressPercentage}
                variant="white"
                size="sm"
                aria-label={`Level ${currentLevel} progress`}
              />
              <p className="pt-2 text-13 tabular-nums text-secondary">
                {Math.round(progressPercentage)}% toward level {currentLevel + 1}
              </p>
            </>
          )}
        </section>
      )}

      {/* SHARE PROMPT: only with loaded habits and at least one done today. */}
      {showCompletion && completedToday > 0 && (
        <DashboardCampaignBanner onOpenShareStreak={() => openShareStreakModal()} user={user} />
      )}

      {/* Level up event modal */}
      <AnimatePresence>
        {activeLevelUpEvent && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="absolute inset-0 bg-bg/80 backdrop-blur-md"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="level-up-title"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="relative z-10 w-full max-w-sm space-y-5 rounded-sheet border border-line bg-surface p-6 text-left"
            >
              <div>
                <p className="text-13 tabular-nums text-secondary">Level {activeLevelUpEvent.level}</p>
                <h2 id="level-up-title" className="mt-1 text-22 font-semibold text-text">New level</h2>
              </div>
              <p className="text-15 leading-relaxed text-secondary">
                {activeLevelUpEvent.message || "You reached a new level. Keep going."}
              </p>
              <div className="flex items-center justify-between gap-3 rounded-card border border-line bg-bg px-4 py-3">
                <span className="text-13 text-secondary">Bonus</span>
                <span className="text-15 font-medium tabular-nums text-text">
                  {activeLevelUpEvent.bonus || activeLevelUpEvent.upgradeBonus || activeLevelUpEvent.reward || "+100 Max Capacity"}
                </span>
              </div>
              {levelUpError && (
                <p role="alert" className="text-13 text-error">{levelUpError}</p>
              )}
              <Button
                fullWidth
                variant="primary"
                size="lg"
                isLoading={isAcknowledgingLevelUp}
                onClick={() => acknowledgeActiveLevelUpEvent()}
              >
                {isAcknowledgingLevelUp ? "Saving" : "Continue"}
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default DashboardScreen;
