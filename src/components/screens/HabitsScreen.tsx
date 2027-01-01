import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleNotch,
  DotsThree,
  PencilSimple,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, Reorder, useDragControls, motion } from "motion/react";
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
import { subscribeTourState, type TourStateDetail } from "../../utils/tourEvents";

const TOUR_EXAMPLE_NOTE_HABIT: NotePanelHabit = {
  id: "tour-example",
  name: "Example habit",
  notes: "Example note. Read 2 pages after dinner.",
};

const HabitTrendsView = lazyWithRetry(() => import("../HabitTrendsView"), "HabitTrendsView");
const CreateHabitModal = lazyWithRetry(() => import("../CreateHabitModal"), "CreateHabitModal");

const WEEK_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
const ORDER_KEY = "oneday_habit_order_v1";
const HINT_KEY = "oneday_habit_gesture_hint_v1";

/** Local, device-only display order. Stored habit records are never changed. */
function loadLocalOrder(): string[] {
  try {
    const raw = localStorage.getItem(ORDER_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function saveLocalOrder(ids: string[]): void {
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(ids));
  } catch {
    // Local order is a convenience; ignore storage failures.
  }
}

function orderHabits(habits: Habit[], order: string[]): Habit[] {
  if (order.length === 0) return habits;
  const rank = new Map(order.map((id, index) => [id, index]));
  return habits
    .map((habit, index) => ({ habit, index }))
    .sort((a, b) => {
      const ra = rank.has(a.habit.id) ? (rank.get(a.habit.id) as number) : Number.MAX_SAFE_INTEGER;
      const rb = rank.has(b.habit.id) ? (rank.get(b.habit.id) as number) : Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return a.index - b.index;
    })
    .map((entry) => entry.habit);
}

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

export function StatusDot({ status, pending }: { status: WeekCell["status"]; pending?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-200 ease-out ${cellCircleClass(status)}`}
    >
      {pending ? (
        <CircleNotch size={13} weight="regular" className="animate-spin text-text" aria-hidden="true" />
      ) : status === "done" ? (
        <Check size={13} weight="bold" className="text-bg" aria-hidden="true" />
      ) : null}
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
  onDeleteRequest: (habit: Habit) => void;
  onMore: (habit: Habit, trigger: HTMLButtonElement) => void;
  onDragEnd: () => void;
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
  onDeleteRequest,
  onMore,
  onDragEnd,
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

  // Long-press drag reorder
  const controls = useDragControls();
  const [lifted, setLifted] = useState(false);
  const pressRef = useRef<{ x: number; y: number; timer: number | null } | null>(null);

  // Swipe state
  const [swipeX, setSwipeX] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const swipeRef = useRef<{ x: number; y: number; active: boolean; horizontal: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  const clearPress = () => {
    if (pressRef.current?.timer != null) window.clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, a, input, textarea, summary")) return;
    pressRef.current = {
      x: e.clientX,
      y: e.clientY,
      timer: window.setTimeout(() => {
        pressRef.current = null;
        setLifted(true);
        setRevealed(false);
        suppressClickRef.current = true;
        controls.start(e);
      }, 380),
    };
    swipeRef.current = { x: e.clientX, y: e.clientY, active: true, horizontal: false };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (lifted) return;
    const s = swipeRef.current;
    if (!s || !s.active) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (pressRef.current && Math.hypot(dx, dy) > 8) {
      clearPress();
    }
    if (!s.horizontal) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        s.horizontal = true;
      } else {
        return;
      }
    }
    suppressClickRef.current = true;
    setSwipeX(Math.max(-120, Math.min(120, revealed ? -120 + dx : dx)));
  };

  const endSwipe = (commit: boolean) => {
    clearPress();
    const s = swipeRef.current;
    swipeRef.current = null;
    if (lifted) return;
    if (commit && s?.horizontal) {
      if (swipeX > 80) {
        setRevealed(false);
        onToggleToday(habit);
      } else if (swipeX < -80) {
        setRevealed(true);
      } else if (revealed && swipeX > -56) {
        setRevealed(false);
      }
    }
    setSwipeX(0);
  };

  return (
    <Reorder.Item
      value={habit}
      dragListener={false}
      dragControls={controls}
      data-habit-card={habit.id}
      data-lifted={lifted ? "true" : undefined}
      onDragEnd={() => {
        setLifted(false);
        onDragEnd();
      }}
      whileDrag={{ scale: 1.02 }}
      initial={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0.22, ease: "easeOut" } }}
      style={{ touchAction: "pan-y" }}
      className={`relative list-none rounded-today bg-surface text-left transition- duration-200 ease-out ${
        lifted ? "z-20 ring-2 ring-accent" : ""
      }`}
    >
      <motion.div
        animate={{ x: swipeX }}
        transition={swipeX === 0 ? { type: "spring", stiffness: 420, damping: 34 } : { duration: 0 }}
      >
        <article
          data-habit-card-inner={habit.id}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => endSwipe(true)}
          onPointerCancel={() => endSwipe(false)}
          onPointerLeave={() => {
            if (swipeRef.current?.horizontal) endSwipe(true);
            else clearPress();
          }}
          onClick={() => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            onEdit(habit);
          }}
          className="cursor-pointer rounded-today p-4"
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

            <div className="flex shrink-0 flex-col items-end leading-none">
              <span className="text-28 font-heavy tabular-nums leading-none text-text">{run}</span>
              <span className="mt-1 text-13 text-secondary">{run === 1 ? "day" : "days"}</span>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-end gap-2">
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
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMore(habit, e.currentTarget);
              }}
              aria-label={`More actions for ${habit.name}`}
              aria-haspopup="dialog"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-hover text-text transition-colors duration-200 ease-out hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <DotsThree size={22} weight="bold" aria-hidden="true" />
            </button>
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

          {revealed && (
            <div className="mt-2 flex items-center gap-2 rounded-control border border-line p-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRevealed(false);
                  onEdit(habit);
                }}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-control bg-accent px-3 text-14 font-medium text-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <PencilSimple size={16} aria-hidden="true" />
                Edit
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRevealed(false);
                  onDeleteRequest(habit);
                }}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-control border border-error/40 px-3 text-14 font-medium text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Trash size={16} aria-hidden="true" />
                Delete
              </button>
            </div>
          )}
        </article>
      </motion.div>
    </Reorder.Item>
  );
}

function AnalyticsTab({ habits, user, loading, profileSynced, backendError, onRetry, tourExample = false }: {
  habits: Habit[];
  user: ReturnType<typeof useStore.getState>["user"];
  loading: boolean;
  profileSynced: boolean;
  backendError: string | null;
  onRetry: () => void;
  tourExample?: boolean;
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
    if (tourExample) {
      return (
        <div className="space-y-3">
          <section aria-label="Example weekly activity" className="rounded-today bg-surface p-5">
            <div data-tour="analytics-summary">
              <span className="inline-flex items-center rounded-full border border-accent px-2.5 py-1 text-13 font-medium text-accent">
                Example
              </span>
              <h2 className="mt-2 text-15 text-secondary">Done this week</h2>
              <p className="mt-1 text-40 font-heavy tabular-nums leading-none text-text">4</p>
            </div>
            <div className="mt-5 grid grid-cols-7 items-end gap-1">
              {[1, 0, 1, 1, 0, 1, 0].map((count, idx) => (
                <div key={idx} className="flex flex-col items-center gap-2">
                  <div className="flex h-14 w-full items-end justify-center">
                    <div
                      aria-hidden="true"
                      className={`w-5 rounded-full ${count > 0 ? "bg-accent" : "bg-hover"}`}
                      style={{ height: count > 0 ? "70%" : "6%" }}
                    />
                  </div>
                  <span className="text-13 text-secondary">{WEEK_LABELS[idx]}</span>
                </div>
              ))}
            </div>
          </section>
          <p className="text-13 text-secondary">Example only. Nothing here is saved.</p>
        </div>
      );
    }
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
        <div data-tour="analytics-summary">
          <h2 className="text-15 text-secondary">Done this week</h2>
          <p className="mt-1 text-40 font-heavy tabular-nums leading-none text-text">
            {week.completedThisWeek}
          </p>
        </div>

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
    deleteHabit,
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
  const [notesHabit, setNotesHabit] = useState<NotePanelHabit | null>(null);
  const [tourNotesExample, setTourNotesExample] = useState(false);
  const [tourNotesOpen, setTourNotesOpen] = useState(false);
  const [tourState, setTourState] = useState<TourStateDetail>({ active: false, stepId: null, example: false });
  const tourCreateOpenRef = useRef(false);
  const tourNotesOpenRef = useRef(false);
  const [undoConfirmHabit, setUndoConfirmHabit] = useState<Habit | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [completionError, setCompletionError] = useState<{ habitId: string; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Habit | null>(null);
  const [isDeletingHabit, setIsDeletingHabit] = useState(false);
  const [moreHabit, setMoreHabit] = useState<Habit | null>(null);
  const [order, setOrder] = useState<string[]>(() => loadLocalOrder());
  const [showHint, setShowHint] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HINT_KEY) === null;
    } catch {
      return true;
    }
  });
  const notesTriggerRef = useRef<HTMLButtonElement | null>(null);

  const todayStr = getLocalCalendarDate();
  const safeHabits = Array.isArray(habits) ? habits : [];

  useEffect(() => subscribeTourState(setTourState), []);

  // The tour opens real panels on this screen and removes its example content
  // when the tour ends. Nothing here writes to the server.
  useEffect(() => {
    const active = tourState.active;
    const openCreate = active && tourState.stepId === "add-habit";
    if (openCreate) {
      setIsModalOpen(true);
      tourCreateOpenRef.current = true;
    } else if (tourCreateOpenRef.current) {
      setIsModalOpen(false);
      tourCreateOpenRef.current = false;
    }

    const openNotes = active && tourState.stepId === "notes";
    if (openNotes) {
      const first = safeHabits[0];
      setNotesHabit(first || TOUR_EXAMPLE_NOTE_HABIT);
      setTourNotesExample(!first);
      setTourNotesOpen(true);
      tourNotesOpenRef.current = true;
    } else if (tourNotesOpenRef.current) {
      setNotesHabit(null);
      setTourNotesExample(false);
      setTourNotesOpen(false);
      tourNotesOpenRef.current = false;
    }

    if (active) {
      setActiveSubTab(tourState.stepId === "analytics" ? "analytics" : "list");
    }
  }, [tourState, safeHabits]);

  const orderedHabits = useMemo(
    () => (activeSubTab === "analytics" ? safeHabits : orderHabits(safeHabits, order)),
    [safeHabits, order, activeSubTab]
  );

  useEffect(() => {
    refreshFromBackend().catch((e) => console.warn("[HabitsScreen] initial sync:", e));
  }, [refreshFromBackend]);

  const persistOrder = useCallback((list: Habit[]) => {
    const ids = list.map((h) => h.id);
    setOrder(ids);
    saveLocalOrder(ids);
  }, []);

  const handleReorder = useCallback(
    (next: Habit[]) => {
      persistOrder(next);
    },
    [persistOrder]
  );

  const handleMove = useCallback(
    (habit: Habit, direction: -1 | 1) => {
      const list = orderHabits(safeHabits, order);
      const index = list.findIndex((h) => h.id === habit.id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= list.length) return;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      persistOrder(next);
    },
    [order, persistOrder, safeHabits]
  );

  const openEdit = useCallback((habit: Habit, focusNotes = false) => {
    setEditFocusNotes(focusNotes);
    setEditingHabit(habit);
  }, []);

  const handleNotes = useCallback((habit: Habit, trigger: HTMLButtonElement) => {
    notesTriggerRef.current = trigger;
    setNotesHabit(habit);
  }, []);

  const handleMore = useCallback((habit: Habit) => {
    setMoreHabit(habit);
  }, []);

  const dismissHint = useCallback(() => {
    setShowHint(false);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      // The hint stays hidden for this session if storage is unavailable.
    }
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

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget || isDeletingHabit) return;
    setIsDeletingHabit(true);
    try {
      // The card stays in place until the server confirms the delete.
      // The store removes the habit only after the request succeeds, and the
      // card then collapses through its exit animation.
      await deleteHabit(deleteTarget.id);
      toast.success("Habit deleted");
      setDeleteTarget(null);
    } catch (e: any) {
      const message = e?.response?.data?.error || e?.message || "Failed to delete habit";
      toast.error(message);
    } finally {
      setIsDeletingHabit(false);
    }
  }, [deleteHabit, deleteTarget, isDeletingHabit]);

  const handleRetry = useCallback(() => {
    refreshFromBackend().catch(() => {});
  }, [refreshFromBackend]);

  const undoXp = undoConfirmHabit
    ? extractXpAwarded(null, undoConfirmHabit.difficulty)
    : 0;

  return (
    <div className="relative mx-auto flex w-full max-w-[560px] flex-col gap-[18px] px-[22px] pb-8 pt-5">
      <header data-tour="habits-header" className="flex items-center justify-between gap-3">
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
        <section data-tour="habit-cards" aria-label="Your habits">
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
          ) : safeHabits.length === 0 && tourState.active && tourState.example ? (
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
            <>
              {showHint && (
                <div className="mb-3 flex items-start justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3">
                  <p className="text-13 text-secondary">
                    Hold a card to reorder. Swipe right to complete, left to edit or delete. Order
                    is saved on this device only.
                  </p>
                  <button
                    type="button"
                    onClick={dismissHint}
                    aria-label="Dismiss gesture hint"
                    className="-mr-5 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-secondary transition-colors duration-200 ease-out hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <X size={18} weight="bold" aria-hidden="true" />
                  </button>
                </div>
              )}
              <Reorder.Group
                axis="y"
                values={orderedHabits}
                onReorder={handleReorder}
                className="space-y-3"
              >
                <AnimatePresence initial={false}>
                  {orderedHabits.map((habit) => (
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
                      onDeleteRequest={(h) => setDeleteTarget(h)}
                      onMore={handleMore}
                      onDragEnd={() => {}}
                    />
                  ))}
                </AnimatePresence>
              </Reorder.Group>
            </>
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
          tourExample={tourState.active && tourState.example}
        />
      )}

      <AnimatePresence>
        {notesHabit && (
          <NotePanel
            key={notesHabit.id}
            habit={notesHabit}
            triggerRef={notesTriggerRef}
            badge={tourNotesExample ? "Example" : undefined}
            tourMode={tourNotesOpen}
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

      {moreHabit && (() => {
        const list = orderHabits(safeHabits, order);
        const index = list.findIndex((h) => h.id === moreHabit.id);
        return (
          <Sheet
            isOpen={true}
            onClose={() => setMoreHabit(null)}
            title={moreHabit.name}
            description="Choose an action."
            footer={
              <Button variant="secondary" size="md" onClick={() => setMoreHabit(null)}>
                Close
              </Button>
            }
          >
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const habit = moreHabit;
                  setMoreHabit(null);
                  openEdit(habit, false);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-control bg-hover px-4 text-15 text-text transition-colors duration-200 ease-out hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <PencilSimple size={18} aria-hidden="true" />
                Edit habit
              </button>
              <button
                type="button"
                disabled={index <= 0}
                onClick={() => {
                  handleMove(moreHabit, -1);
                  setMoreHabit(null);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-control bg-hover px-4 text-15 text-text transition-colors duration-200 ease-out hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:text-secondary"
              >
                <ArrowUp size={18} aria-hidden="true" />
                Move up
              </button>
              <button
                type="button"
                disabled={index < 0 || index >= list.length - 1}
                onClick={() => {
                  handleMove(moreHabit, 1);
                  setMoreHabit(null);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-control bg-hover px-4 text-15 text-text transition-colors duration-200 ease-out hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:text-secondary"
              >
                <ArrowDown size={18} aria-hidden="true" />
                Move down
              </button>
              <button
                type="button"
                onClick={() => {
                  const habit = moreHabit;
                  setMoreHabit(null);
                  setDeleteTarget(habit);
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-control bg-error/15 px-4 text-15 text-error transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Trash size={18} aria-hidden="true" />
                Delete habit
              </button>
            </div>
          </Sheet>
        );
      })()}

      {deleteTarget && (
        <Sheet
          isOpen={true}
          onClose={() => {
            if (!isDeletingHabit) setDeleteTarget(null);
          }}
          title="Delete this habit?"
          description={`Delete "${deleteTarget.name}" and its history? You cannot undo this.`}
          footer={
            <>
              <Button
                variant="secondary"
                size="md"
                disabled={isDeletingHabit}
                onClick={() => setDeleteTarget(null)}
              >
                Keep habit
              </Button>
              <Button
                variant="danger"
                size="md"
                isLoading={isDeletingHabit}
                onClick={handleConfirmDelete}
              >
                Delete habit
              </Button>
            </>
          }
        >
          {null}
        </Sheet>
      )}

      {isModalOpen && (
        <Suspense fallback={null}>
          <CreateHabitModal
            onClose={() => setIsModalOpen(false)}
            tourExample={tourState.active && tourState.example}
          />
        </Suspense>
      )}
    </div>
  );
}

export default HabitsScreen;
