import { lazy, Suspense, useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import { notifyRouteChange } from "../../utils/routes";
import { User } from "../../types";
import { HabitList } from "../HabitList";
import {
  Check,
  CircleNotch,
  Lock,
  Plus,
  Snowflake,
  WarningCircle,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { getTodayHabitStats } from "../../lib/habitUtils";
import { perfLogger } from "../../utils/perfLogger";
import { useFreezeCountdown } from "../../utils/freezeUtils";
import { getAuthErrorMessage } from "../../utils/backendErrors";
import {
  getCleanFirstName,
  getPersonalizedGreeting,
  getTimeOfDayGreeting,
  messageStatesProgress,
  stripNameFromMessage,
} from "../../utils/greetingUtils";
import { formatTitleDisplay, getEquippedTitle } from "../../utils/titleUtils";
import { MonolithLogo } from "../MonolithLogo";
import { HabitListSkeleton } from "../SkeletonLoaders";
import { OpeningRevealBlock } from "../OpeningRevealBlock";
import { Button, ProgressBar } from "../ui";
import { quoteService } from "../../services/quoteService";
import { DEFAULT_QUOTE } from "../../constants";
import { toast } from "react-hot-toast";
import { isFeatureAllowed } from "../../utils/parentConsent";
import { useParentalSnapshot } from "../parental/ParentalAccessContext";
import { subscribeTourState, type TourStateDetail } from "../../utils/tourEvents";

const CreateHabitModal = lazy(() =>
  import("../CreateHabitModal").then((m) => ({ default: m.CreateHabitModal }))
);

interface StarterSuggestion {
  id: string;
  name: string;
  detail: string;
  payload: {
    name: string;
    repeatType: "every_day";
    customDays: string[];
    difficulty: string;
    notes: string;
    icon: string;
    category: string;
    color: string;
  };
}

const STARTER_SUGGESTIONS: StarterSuggestion[] = [
  {
    id: "read",
    name: "Read 2 pages",
    detail: "About 3 minutes",
    payload: {
      name: "Read 2 pages",
      repeatType: "every_day",
      customDays: [],
      difficulty: "easy",
      notes: "",
      icon: "book",
      category: "Learning",
      color: "blue",
    },
  },
  {
    id: "walk",
    name: "Walk for 5 minutes",
    detail: "After a meal",
    payload: {
      name: "Walk for 5 minutes",
      repeatType: "every_day",
      customDays: [],
      difficulty: "easy",
      notes: "",
      icon: "footprints",
      category: "Health & Fitness",
      color: "blue",
    },
  },
];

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
    addHabit,
  } = useStore();
  const { isFrozen, formattedEndDate, timeRemaining, credits } = useFreezeCountdown(user, () => {
    refreshFromBackend();
  });
  const parentalSnapshot = useParentalSnapshot();
  const canUseCoach = isFeatureAllowed(parentalSnapshot, "ai_coach");
  const canUseHabits = isFeatureAllowed(parentalSnapshot, "habits");
  const canUseProgress =
    isFeatureAllowed(parentalSnapshot, "progress") &&
    isFeatureAllowed(parentalSnapshot, "xp") &&
    isFeatureAllowed(parentalSnapshot, "level");

  const [isRetrying, setIsRetrying] = useState(false);
  const [mindsetQuote, setMindsetQuote] = useState(DEFAULT_QUOTE);
  const [mindsetAiGenerated, setMindsetAiGenerated] = useState(false);
  const [mindsetLoading, setMindsetLoading] = useState(true);
  const [addingStarter, setAddingStarter] = useState<string | null>(null);
  const [starterError, setStarterError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [tourState, setTourState] = useState<TourStateDetail>({ active: false, stepId: null, example: false });
  const tourExample = tourState.active && tourState.example;

  useEffect(() => subscribeTourState(setTourState), []);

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

  useEffect(() => {
    let cancelled = false;
    quoteService
      .getMindset()
      .then((result) => {
        if (cancelled) return;
        setMindsetQuote(result.quote);
        setMindsetAiGenerated(result.aiGenerated);
        setMindsetLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setMindsetQuote(DEFAULT_QUOTE);
        setMindsetAiGenerated(false);
        setMindsetLoading(false);
      });
    return () => {
      cancelled = true;
    };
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

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const safeHabits = Array.isArray(habits) ? habits : [];
  const stats = getTodayHabitStats(safeHabits);
  const completedToday = stats.completedTodayCount;
  const totalHabits = stats.totalTodayCount;
  const completionPercentage = stats.completionPercentage;
  const allDone = totalHabits > 0 && completedToday === totalHabits;

  // The completion count, progress bar and level row only make sense once real
  // habits have loaded and there is something to count.
  const showCompletion =
    !isSyncing && !syncError && !stats.hasNoActiveHabits && !stats.isRestDay;
  const isFirstDay = !isSyncing && !syncError && stats.hasNoActiveHabits;

  const rawXP = typeof activeUser.xp === "number" && !isNaN(activeUser.xp) ? Math.max(0, activeUser.xp) : 0;
  const rawLevel =
    typeof activeUser.level === "number" && !isNaN(activeUser.level) && activeUser.level >= 1
      ? Math.floor(activeUser.level)
      : 1;
  const currentLevel = rawLevel;
  const currentXP = rawXP;
  const hasLoadedLevel =
    Boolean(user) && typeof user!.level === "number" && typeof user!.xp === "number";

  // Same title source as the old Today header. No title means no pill.
  const equippedTitle = getEquippedTitle(activeUser);
  const titleLabel = formatTitleDisplay(equippedTitle);

  const timeGreeting = getTimeOfDayGreeting();
  const firstName = getCleanFirstName(activeUser.name);
  const longNameClass = firstName && firstName.length > 11 ? "today-greeting-name-long" : "";

  const personalizedMessage = getPersonalizedGreeting({
    user,
    habits: safeHabits,
    completedTodayCount: completedToday,
    totalHabitsCount: totalHabits,
    isFrozen,
  });

  // The headline already shows the first name, so the smaller line under it
  // must never repeat it.
  let subtitle: string | null = stripNameFromMessage(personalizedMessage, firstName);
  if (showCompletion) {
    if (!messageStatesProgress(personalizedMessage)) {
      const progressLine = allDone
        ? "All done for today."
        : `${completedToday} of ${totalHabits} done.`;
      subtitle = `${personalizedMessage} ${progressLine}`;
    }
  } else if (isFirstDay) {
    subtitle = `${personalizedMessage} Your first day starts now.`;
  }

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      await refreshFromBackend();
    } finally {
      setIsRetrying(false);
    }
  };

  const handleAddStarter = async (suggestion: StarterSuggestion) => {
    if (addingStarter) return;
    setAddingStarter(suggestion.id);
    setStarterError(null);
    try {
      await addHabit(suggestion.payload);
      toast.success(`Added ${suggestion.name}`);
    } catch (err: any) {
      const message =
        err?.response?.data?.error?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Couldn't add this habit. Try again.";
      setStarterError(message);
      toast.error(message);
    } finally {
      setAddingStarter(null);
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
    <div className="relative mx-auto flex w-full max-w-[560px] flex-col gap-[18px] overflow-x-hidden px-[22px] pb-8 pt-4">
      <header className="flex items-center justify-between gap-3">
        {/* Brand lockup doubles as the home control: tapping the OneDay mark always returns to Today. */}
        <button
          type="button"
          onClick={() => setActiveTab("dashboard")}
          aria-label="OneDay, back to today"
          className="flex h-11 w-11 shrink-0 items-center justify-start rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <MonolithLogo size={28} aria-hidden="true" />
        </button>
        {titleLabel && (
          <span className="min-w-0 truncate rounded-full bg-surface px-3 py-1.5 text-14 font-heavy text-text">
            {titleLabel}
          </span>
        )}
      </header>

      <OpeningRevealBlock stage={1}>
      <section data-tour="today-greeting" aria-label="Greeting" className="min-w-0">
        <p className="mb-2 text-14 text-secondary">{today}</p>
        <h1 className="today-display min-w-0 text-text">
          <span className="today-greeting-line block whitespace-nowrap font-heavy">
            {timeGreeting}{firstName ? "," : "."}
          </span>
          {firstName && (
            <>
              {" "}
              <span
                className={`today-greeting-line block max-w-full truncate font-heavy ${longNameClass}`}
              >
                {firstName}.
              </span>
            </>
          )}
        </h1>
        {subtitle && (
          <p
            className="mt-3 flex items-start gap-2 break-anywhere text-15 text-secondary"
            aria-live="polite"
          >
            {showCompletion && allDone && (
              <Check size={16} weight="bold" className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
            )}
            <span>{subtitle}</span>
          </p>
        )}
        {showCompletion && (
          <div
            role="progressbar"
            aria-valuenow={completionPercentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${completedToday} of ${totalHabits} habits done`}
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200 ease-out"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
        )}
      </section>
      </OpeningRevealBlock>

      {/* STREAK FREEZE */}
      {isFrozen && (
        <section aria-label="Streak freeze" className="rounded-today border border-line bg-surface p-5 text-left">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Snowflake size={18} weight="regular" className="shrink-0 text-text" aria-hidden="true" />
              <h2 className="text-18 font-heavy text-text">Streak freeze is active</h2>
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
            variant="accent"
            size="sm"
            aria-label="Freeze time remaining"
            className="mt-4"
          />
          <p className="mt-3 text-13 tabular-nums text-secondary">
            {credits} {credits === 1 ? "freeze" : "freezes"} left
          </p>
        </section>
      )}

      {/* MINDSET */}
      <OpeningRevealBlock stage={2}>
      <section
        aria-label="Today's mindset"
        className="rounded-today bg-text px-5 py-5 text-left text-bg"
      >
        <div className="flex items-center justify-between gap-3 text-13 font-semibold text-bg/65">
          <span>Today's mindset</span>
          {!mindsetLoading && mindsetAiGenerated && <span>OneDay AI</span>}
        </div>
        {mindsetLoading ? (
          <div className="mt-3 space-y-2" role="status" aria-label="Loading today's mindset">
            <div className="h-5 w-11/12 animate-pulse rounded-control bg-surface/15" />
            <div className="h-5 w-2/3 animate-pulse rounded-control bg-surface/15" />
          </div>
        ) : (
          <p className="today-heading mt-3 break-anywhere text-[21px] font-heavy leading-[1.25] text-bg" aria-live="polite">
            {mindsetQuote}
          </p>
        )}
      </section>
      </OpeningRevealBlock>

      {/* HABITS / STARTER SUGGESTIONS */}
      {canUseHabits && (
        <OpeningRevealBlock stage={3}>
        <section data-tour="today-mission" aria-label="Habits for today">
          {isSyncing ? (
            <HabitListSkeleton />
          ) : syncError && safeHabits.length === 0 ? (
            <div role="alert" className="rounded-today border border-line bg-surface p-5 text-left">
              <p className="flex items-center gap-2 text-18 font-heavy text-text">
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
          ) : stats.hasNoActiveHabits && tourExample ? (
            <div className="space-y-3">
              <div className="rounded-today bg-surface p-4 text-left">
                <span className="inline-flex items-center rounded-full border border-accent px-2.5 py-1 text-13 font-medium text-accent">
                  Example
                </span>
                <p className="mt-2 break-anywhere text-18 font-heavy leading-snug text-text">
                  Read 2 pages
                </p>
                <p className="mt-0.5 text-14 text-secondary">Every day · Easy</p>
              </div>
              <p className="text-13 text-secondary">Example only. Nothing here is saved.</p>
            </div>
          ) : stats.hasNoActiveHabits ? (
            <div className="space-y-3">
              <p className="text-15 font-semibold text-text">Start with one</p>
              <ul>
                {STARTER_SUGGESTIONS.map((suggestion) => {
                  const isAdding = addingStarter === suggestion.id;
                  return (
                    <li
                      key={suggestion.id}
                      className="flex min-h-[64px] items-center justify-between gap-3 border-b border-line py-2"
                    >
                      <div className="min-w-0">
                        <p className="break-anywhere text-18 font-heavy leading-tight text-text">
                          {suggestion.name}
                        </p>
                        <p className="mt-1 text-13 text-secondary">{suggestion.detail}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddStarter(suggestion)}
                        disabled={Boolean(addingStarter)}
                        aria-label={`Add ${suggestion.name}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-text transition-colors duration-200 ease-out hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                      >
                        {isAdding ? (
                          <CircleNotch size={18} weight="regular" className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Plus size={18} weight="bold" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {starterError && (
                <p role="alert" className="break-anywhere text-13 text-error">
                  {starterError}
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex min-h-11 items-center text-15 text-secondary transition-colors duration-200 ease-out hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control"
              >
                Write your own
              </button>
            </div>
          ) : stats.isRestDay ? (
            <div className="rounded-today bg-surface px-5 py-5 text-left">
              <p className="text-18 font-heavy text-text">Rest day</p>
              <p className="mt-1 text-15 text-secondary">No habits are scheduled for today.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {syncError && (
                <div
                  role="alert"
                  className="flex flex-col gap-3 rounded-today border border-line bg-surface p-4 text-left sm:flex-row sm:items-center sm:justify-between"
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
        </OpeningRevealBlock>
      )}

      {/* COACH */}
      {canUseCoach && (
        <button
          type="button"
          onClick={() => setActiveTab("coach")}
          className="flex min-h-[76px] w-full flex-col items-start justify-center rounded-today bg-surface px-5 py-4 text-left transition-colors duration-200 ease-out hover:bg-hover active:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="text-18 font-heavy leading-tight text-text">Talk to your AI coach</span>
          <span className="mt-1 text-13 text-secondary">Plan today in two minutes</span>
        </button>
      )}

      {/* LEVEL AND XP: shown once habits and the account values have loaded. */}
      {canUseHabits && canUseProgress && !isSyncing && !syncError && !stats.hasNoActiveHabits && hasLoadedLevel && (
        <section data-tour="streak-xp" aria-label="Level and XP">
          <button
            type="button"
            onClick={openProgress}
            aria-label={`Level ${currentLevel}, ${currentXP} XP total. Open progress and achievements.`}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control text-left text-13 text-secondary transition-colors duration-200 ease-out hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span>Level {currentLevel}</span>
            <span className="tabular-nums">{currentXP} XP</span>
          </button>
        </section>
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

      {showCreateModal && (
        <Suspense fallback={null}>
          <CreateHabitModal onClose={() => setShowCreateModal(false)} />
        </Suspense>
      )}
    </div>
  );
}

export default DashboardScreen;
