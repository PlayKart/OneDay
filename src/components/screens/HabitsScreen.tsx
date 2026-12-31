import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import { Plus, CircleNotch } from "@phosphor-icons/react";
import { AnimatePresence } from "motion/react";
import { toast } from "react-hot-toast";
import { useStore, Habit } from "../../store/useStore";
import { getLocalCalendarDate } from "../../utils/streakUtils";
import { useFreezeCountdown } from "../../utils/freezeUtils";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { extractXpAwarded, toDisplayDifficulty } from "../../utils";
import { getScheduledDaysMessage } from "../../lib/habitUtils";
import {
  getHabitWeekStrip,
  getWeekActivity,
  getStrongestDay,
  getHabitConsistency,
  hasAnalyticsActivity,
  getRepeatLabel,
  type WeekCell,
} from "../../utils/habitsAnalytics";
import { EditHabitModal } from "../EditHabitModal";
import { NotePanel, type NotePanelHabit } from "../NotePanel";
import { HabitListSkeleton } from "../SkeletonLoaders";
import { Button, Sheet } from "../ui";

const HabitTrendsView = lazyWithRetry(() => import("../HabitTrendsView"), "HabitTrendsView");
const CreateHabitModal = lazyWithRetry(() => import("../CreateHabitModal"), "CreateHabitModal");

const WEEK_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

function cellCircleClass(status: WeekCell["status"]): string {
  switch (status) {
    case "done":
      return "border-2 border-accent bg-accent";
    case "today":
      return "border-2 border-accent bg-transparent";
    case "missed":
      return "border-2 border-transparent bg-secondary/30";
    default:
      return "border border-secondary/40 bg-transparent";
  }
}

function StatusDot({ status, pending }: { status: WeekCell["status"]; pending?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-200 ease-out ${cellCircleClass(status)}`}
    >
      {pending && (
        <CircleNotch size={13} weight="regular" className="animate-spin text-text" aria-hidden="true" />
      )}
    </span>
  );
}

interface HabitCardProps {
  habit: Habit;
  todayStr: string;
  isFrozen: boolean;
  isPending: boolean;
  completionError: string | null;
  onEdit: (habit: Habit) => void;
  onNotes: (habit: Habit, trigger: HTMLButtonElement) => void;
  onToggleToday: (habit: Habit) => void;
}

function HabitCard({
  habit,
  todayStr,
  isFrozen,
  isPending,
  completionError,
  onEdit,
  onNotes,
  onToggleToday,
}: HabitCardProps) {
  const strip = getHabitWeekStrip(habit, todayStr);
  const repeat = getRepeatLabel(habit);
  const difficulty = toDisplayDifficulty(habit.difficulty);
  const run = typeof habit.currentStreak === "number" && Number.isFinite(habit.currentStreak)
    ? Math.max(0, habit.currentStreak)
    : 0;
  const todayCell = strip.cells.find((c) => c.isToday);
  const todayScheduled = Boolean(todayCell?.scheduled);
  const isDoneToday = Boolean(todayCell?.done);

  const todayLabel = isDoneToday
    ? `${habit.name} done today. Tap to undo.`
    : todayScheduled
      ? `Mark ${habit.name} as done`
      : `${habit.name} is not scheduled today`;

  return (
    <article
      data-habit-card={habit.id}
      onClick={() => onEdit(habit)}
      className="cursor-pointer rounded-today bg-surface p-4 text-left transition-colors duration-200 ease-out"
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(habit);
          }}
          aria-label={`Edit ${habit.name}`}
          className="min-w-0 flex-1 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="block break-anywhere text-18 font-heavy leading-snug text-text">
            {habit.name}
          </span>
          <span className="mt-0.5 block break-anywhere text-14 text-secondary">
            {repeat} · {difficulty}
          </span>
        </button>

        <div className="flex shrink-0 items-start gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNotes(habit, e.currentTarget);
            }}
            aria-label={`Notes for ${habit.name}`}
            className="inline-flex min-h-11 items-center rounded-full bg-hover px-3.5 text-14 font-medium text-text transition-colors duration-200 ease-out hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Notes
          </button>
          <div className="flex flex-col items-end leading-none">
            <span className="text-28 font-heavy tabular-nums leading-none text-text">{run}</span>
            <span className="mt-1 text-13 text-secondary">{run === 1 ? "day" : "days"}</span>
          </div>
        </div>
      </div>

      {completionError && (
        <p role="alert" className="mt-2 break-anywhere text-13 text-error">
          {completionError}
        </p>
      )}

      <div className="mt-4 grid grid-cols-7 items-center gap-1">
        {strip.cells.map((cell, idx) => {
          const dayLabel = [`Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, `Saturday`, `Sunday`][idx];
          if (cell.isToday && todayScheduled) {
            return (
              <div key={cell.date} className="flex flex-col items-center gap-1.5">
                <span className="text-13 text-secondary" aria-hidden="true">
                  {WEEK_LABELS[idx]}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleToday(habit);
                  }}
                  disabled={isPending}
                  aria-label={isFrozen ? `${habit.name} is paused while your streak freeze is active` : todayLabel}
                  aria-pressed={isDoneToday}
                  className="flex min-h-11 w-full items-center justify-center rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default"
                >
                  <StatusDot status={cell.status} pending={isPending} />
                </button>
              </div>
            );
          }

          return (
            <div key={cell.date} className="flex flex-col items-center gap-1.5">
              <span className="text-13 text-secondary" aria-hidden="true">
                {WEEK_LABELS[idx]}
              </span>
              <span
                role="img"
                aria-label={`${dayLabel}: ${
                  cell.status === "done" ? "done" : cell.scheduled ? "not done" : "not scheduled"
                }`}
                className="flex h-11 items-center justify-center"
              >
                <StatusDot status={cell.status} />
              </span>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function AnalyticsTab({ habits, user, loading, profileSynced, backendError, onRetry }: {
  habits: Habit[];
  user: ReturnType<typeof useStore.getState>["user"];
  loading: boolean;
  profileSynced: boolean;
  backendError: string | null;
  onRetry: () => void;
}) {
  const todayStr = getLocalCalendarDate();
  const [detailsOpen, setDetailsOpen] = useState(false);

  const safeHabits = useMemo(
    () => (Array.isArray(habits) ? habits.filter((h) => h && !h.isArchived) : []),
    [habits]
  );
  const week = useMemo(() => getWeekActivity(safeHabits, todayStr), [safeHabits, todayStr]);
  const strongest = useMemo(() => getStrongestDay(safeHabits, todayStr, 30), [safeHabits, todayStr]);
  const consistency = useMemo(
    () => getHabitConsistency(safeHabits, todayStr, 30),
    [safeHabits, todayStr]
  );
  const hasActivity = useMemo(() => hasAnalyticsActivity(safeHabits, todayStr), [safeHabits, todayStr]);

  const rawLongest = user?.longestStreak ?? (user as any)?.longest_streak;
  const longest =
    typeof rawLongest === "number" && Number.isFinite(rawLongest) ? Math.max(0, rawLongest) : null;

  if (loading || !profileSynced) {
    return (
      <div className="py-10 text-15 text-secondary" role="status">
        Loading your analytics
      </div>
    );
  }

  if (backendError && safeHabits.length === 0) {
    return (
      <div role="alert" className="rounded-today border border-line bg-surface p-5">
        <p className="text-17 font-medium text-text">Couldn't load your habits</p>
        <p className="mt-1 text-15 text-secondary">Check your connection and try again.</p>
        <Button variant="secondary" size="md" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (!hasActivity) {
    return (
      <div className="rounded-today bg-surface p-5">
        <p className="text-17 font-medium text-text">No analytics yet</p>
        <p className="mt-1 text-15 text-secondary">
          Complete a habit to start your history.
        </p>
      </div>
    );
  }

  const maxCompleted = Math.max(1, ...week.days.map((d) => d.completed));

  return (
    <div className="space-y-3">
      <section aria-label="Done this week" className="rounded-today bg-surface p-5">
        <h2 className="text-15 text-secondary">Done this week</h2>
        <p className="mt-1 text-40 font-heavy tabular-nums leading-none text-text">
          {week.completedThisWeek}
        </p>

        <div className="mt-5 grid grid-cols-7 items-end gap-1" role="img"
          aria-label={`Completions this week: ${week.days.map((d) => `${d.dayName} ${d.completed}`).join(", ")}`}>
          {week.days.map((day, idx) => {
            const isFuture = day.date > todayStr;
            const height = day.completed > 0 ? Math.max(8, Math.round((day.completed / maxCompleted) * 100)) : 4;
            return (
              <div key={day.date} className="flex flex-col items-center gap-2">
                <div className="flex h-24 w-full items-end justify-center">
                  <div
                    aria-hidden="true"
                    className={`w-5 rounded-full ${day.completed > 0 ? "bg-accent" : "bg-hover"}`}
                    style={{ height: `${isFuture ? 4 : height}%` }}
                  />
                </div>
                <span className={`text-13 ${day.isToday ? "font-medium text-text" : "text-secondary"}`}>
                  {WEEK_LABELS[idx]}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <section aria-label="Longest run" className="min-w-0 rounded-today bg-surface p-4">
          <h2 className="text-14 text-secondary">Longest run</h2>
          <p className="mt-2 text-28 font-heavy tabular-nums leading-none text-text">
            {longest !== null ? longest : "—"}
          </p>
          <p className="mt-1 text-13 text-secondary">
            {longest === null ? "Not enough data yet" : longest === 1 ? "day" : "days"}
          </p>
        </section>

        <section aria-label="Strongest day" className="min-w-0 rounded-today bg-surface p-4">
          <h2 className="text-14 text-secondary">Strongest day</h2>
          <p className="mt-2 break-anywhere text-22 font-heavy leading-tight text-text">
            {strongest ? strongest.dayName : "—"}
          </p>
          <p className="mt-1 text-13 tabular-nums text-secondary">
            {strongest
              ? `${strongest.completed} of ${strongest.scheduled} done (${strongest.rate}%)`
              : "Not enough data yet"}
          </p>
        </section>
      </div>

      <section aria-label="30-day consistency" className="rounded-today bg-surface p-5">
        <h2 className="text-15 text-secondary">30-day consistency</h2>
        <ul className="mt-2">
          {consistency.map((item) => (
            <li key={item.habitId} className="border-b border-line py-3 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 flex-1 break-anywhere text-15 font-medium text-text">
                  {item.name}
                </span>
                <span className="shrink-0 text-15 font-medium tabular-nums text-text">
                  {item.rate !== null ? `${item.rate}%` : "—"}
                </span>
              </div>
              <p className="mt-1 text-13 tabular-nums text-secondary">
                {item.scheduled > 0
                  ? `${item.completed} of ${item.scheduled} scheduled days`
                  : "No scheduled days yet"}
              </p>
              {item.rate !== null && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-hover">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${item.rate}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="rounded-today border border-line bg-surface p-5">
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control text-left text-15 font-medium text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span>Detailed trends</span>
          <span className="text-13 text-secondary">{detailsOpen ? "Hide" : "Show"}</span>
        </button>
        {detailsOpen && (
          <div className="mt-4">
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-10">
                  <CircleNotch size={22} weight="regular" className="animate-spin text-secondary" />
                </div>
              }
            >
              <HabitTrendsView />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
}

export function HabitsScreen() {
  const {
    user,
    habits,
    refreshFromBackend,
    completeHabit,
    undoHabit,
    pendingHabitIds,
    loading,
    profileSynced,
    backendError,
    setActiveTab,
  } = useStore();

  const handleFreezeExpired = useCallback(() => {
    refreshFromBackend().catch(() => {});
  }, [refreshFromBackend]);
  const { isFrozen } = useFreezeCountdown(user, handleFreezeExpired);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<"list" | "analytics">("list");
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editFocusNotes, setEditFocusNotes] = useState(false);
  const [notesHabit, setNotesHabit] = useState<Habit | null>(null);
  const [undoConfirmHabit, setUndoConfirmHabit] = useState<Habit | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [completionError, setCompletionError] = useState<{ habitId: string; message: string } | null>(null);
  const notesTriggerRef = useRef<HTMLButtonElement | null>(null);

  const todayStr = getLocalCalendarDate();
  const safeHabits = Array.isArray(habits) ? habits : [];

  useEffect(() => {
    refreshFromBackend().catch((e) => console.warn("[HabitsScreen] initial sync:", e));
  }, [refreshFromBackend]);

  const openEdit = useCallback((habit: Habit, focusNotes = false) => {
    setEditFocusNotes(focusNotes);
    setEditingHabit(habit);
  }, []);

  const handleNotes = useCallback((habit: Habit, trigger: HTMLButtonElement) => {
    notesTriggerRef.current = trigger;
    setNotesHabit(habit);
  }, []);

  const handleEditFromNote = useCallback(
    (habit: NotePanelHabit, focusNotes: boolean) => {
      setNotesHabit(null);
      const fullHabit = safeHabits.find((h) => h.id === habit.id) || (habit as Habit);
      openEdit(fullHabit, focusNotes);
    },
    [openEdit, safeHabits]
  );

  const handleToggleToday = useCallback(
    async (habit: Habit) => {
      if (loading || pendingHabitIds?.has(habit.id)) return;

      if (isFrozen) {
        toast("Your habits are paused until your streak freeze expires.");
        return;
      }

      if (habit.completedToday) {
        setUndoConfirmHabit(habit);
        return;
      }

      try {
        const res = await completeHabit(habit.id);
        const xp = extractXpAwarded(res, habit.difficulty);
        setCompletionError(null);
        toast.success(`+${xp} XP`);
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate([15, 30]);
        }
      } catch (e: any) {
        const message = e?.response?.data?.error || e?.message || "Failed to complete habit";
        setCompletionError({ habitId: habit.id, message });
        toast.error(message);
      }
    },
    [completeHabit, isFrozen, loading, pendingHabitIds]
  );

  const handleConfirmUndo = useCallback(async () => {
    if (!undoConfirmHabit || isUndoing) return;
    setIsUndoing(true);
    try {
      const res = await undoHabit(undoConfirmHabit.id);
      const xp = extractXpAwarded(res, undoConfirmHabit.difficulty);
      setCompletionError(null);
      toast.success(`Completion undone (-${xp} XP)`);
      setUndoConfirmHabit(null);
    } catch (e: any) {
      const message = e?.response?.data?.error || e?.message || "Failed to undo completion";
      toast.error(message);
    } finally {
      setIsUndoing(false);
    }
  }, [isUndoing, undoHabit, undoConfirmHabit]);

  const handleRetry = useCallback(() => {
    refreshFromBackend().catch(() => {});
  }, [refreshFromBackend]);

  const undoXp = undoConfirmHabit
    ? extractXpAwarded(null, undoConfirmHabit.difficulty)
    : 0;

  return (
    <div className="relative mx-auto flex w-full max-w-[560px] flex-col gap-[18px] px-[22px] pb-8 pt-5">
      <header className="flex items-center justify-between gap-3">
        <h1 className="today-display min-w-0 text-40 font-heavy leading-tight text-text">
          Your habits.
        </h1>
        <div data-tour="add-habit-btn" className="shrink-0">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            aria-label="Create new habit"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-text transition-colors duration-200 ease-out hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Plus size={24} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </header>

      {isFrozen && (
        <p className="text-14 text-secondary">
          Habits are paused while your streak is protected.{" "}
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className="inline-flex min-h-11 items-center text-14 text-text underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Settings
          </button>
        </p>
      )}

      <div
        role="tablist"
        aria-label="Habits view"
        className="flex items-center rounded-card bg-surface p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === "list"}
          onClick={() => setActiveSubTab("list")}
          className={`min-h-11 flex-1 rounded-control text-15 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            activeSubTab === "list"
              ? "bg-hover font-medium text-text"
              : "text-secondary hover:text-text"
          }`}
        >
          Habits
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === "analytics"}
          data-tour="trends-tab"
          onClick={() => setActiveSubTab("analytics")}
          className={`min-h-11 flex-1 rounded-control text-15 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            activeSubTab === "analytics"
              ? "bg-hover font-medium text-text"
              : "text-secondary hover:text-text"
          }`}
        >
          Analytics
        </button>
      </div>

      {activeSubTab === "list" ? (
        <section data-tour="habit-cards" aria-label="Your habits" className="space-y-3">
          {(loading || !profileSynced) && safeHabits.length === 0 ? (
            <HabitListSkeleton />
          ) : backendError && profileSynced && safeHabits.length === 0 ? (
            <div role="alert" className="rounded-today border border-line bg-surface p-5">
              <p className="text-17 font-medium text-text">Couldn't load your habits</p>
              <p className="mt-1 text-15 text-secondary">Check your connection and try again.</p>
              <Button variant="secondary" size="md" className="mt-4" onClick={handleRetry}>
                Try again
              </Button>
            </div>
          ) : safeHabits.length === 0 ? (
            <div className="rounded-today bg-surface p-5">
              <p className="text-17 font-medium text-text">No habits yet</p>
              <p className="mt-1 text-15 text-secondary">Add a habit to start tracking your days.</p>
              <Button
                variant="primary"
                size="md"
                className="mt-4"
                leftIcon={<Plus size={18} weight="bold" aria-hidden="true" />}
                onClick={() => setIsModalOpen(true)}
              >
                Add a habit
              </Button>
            </div>
          ) : (
            safeHabits.map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                todayStr={todayStr}
                isFrozen={isFrozen}
                isPending={Boolean(pendingHabitIds?.has(habit.id))}
                completionError={
                  completionError?.habitId === habit.id
                    ? "Couldn't save. Tap today's circle to try again."
                    : null
                }
                onEdit={(h) => openEdit(h, false)}
                onNotes={handleNotes}
                onToggleToday={handleToggleToday}
              />
            ))
          )}
        </section>
      ) : (
        <AnalyticsTab
          habits={safeHabits}
          user={user}
          loading={loading}
          profileSynced={profileSynced}
          backendError={backendError}
          onRetry={handleRetry}
        />
      )}

      <AnimatePresence>
        {notesHabit && (
          <NotePanel
            key={notesHabit.id}
            habit={notesHabit}
            triggerRef={notesTriggerRef}
            onClose={() => setNotesHabit(null)}
            onEdit={handleEditFromNote}
          />
        )}
      </AnimatePresence>

      {editingHabit && (
        <EditHabitModal
          habit={editingHabit}
          initialFocusNotes={editFocusNotes}
          onClose={() => {
            setEditingHabit(null);
            setEditFocusNotes(false);
          }}
        />
      )}

      {undoConfirmHabit && (
        <Sheet
          isOpen={true}
          onClose={() => {
            if (!isUndoing) setUndoConfirmHabit(null);
          }}
          title="Undo this completion?"
          description={`Revert completion for "${undoConfirmHabit.name}"? Today's progress and earned XP (-${undoXp} XP) will be deducted.`}
          footer={
            <>
              <Button
                variant="secondary"
                size="md"
                disabled={isUndoing}
                onClick={() => setUndoConfirmHabit(null)}
              >
                Keep done
              </Button>
              <Button
                variant="primary"
                size="md"
                isLoading={isUndoing}
                onClick={handleConfirmUndo}
              >
                Undo
              </Button>
            </>
          }
        >
          {null}
        </Sheet>
      )}

      {isModalOpen && (
        <Suspense fallback={null}>
          <CreateHabitModal onClose={() => setIsModalOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

export default HabitsScreen;
