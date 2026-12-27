import { useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowCounterClockwise,
  CaretDown,
  Check,
  CircleNotch,
  DotsThreeVertical,
  Lock,
  Note,
  PencilSimple,
  Plus,
  ShareNetwork,
  Trash,
} from '@phosphor-icons/react';
import { useStore, Habit } from '../store/useStore';
import { toast } from 'react-hot-toast';
import { isHabitScheduledForToday, getScheduledDaysMessage, getTodayHabitStats } from '../lib/habitUtils';
import { EditHabitModal } from './EditHabitModal';
import { getXpForDifficulty, extractXpAwarded, toDisplayDifficulty } from '../utils';
import { perfLogger } from '../utils/perfLogger';
import { isUserFrozen } from '../utils/freezeUtils';
import { HabitListSkeleton } from './SkeletonLoaders';
import { Button, ProgressBar, Sheet } from './ui';

function EmptyBlock({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="py-10">
      <p className="text-17 font-medium text-text">{title}</p>
      <p className="mt-1 max-w-[40ch] text-15 text-secondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const HabitList = ({ previewMode = false, onCreateClick }: { previewMode?: boolean; onCreateClick?: () => void }) => {
  const { user, habits, completeHabit, undoHabit, deleteHabit, loading, pendingHabitIds, profileSynced, openShareStreakModal } = useStore();
  const userFrozen = isUserFrozen(user);
  const reduceMotion = useReducedMotion();

  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);
  const [deleteConfirmationHabit, setDeleteConfirmationHabit] = useState<Habit | null>(null);
  const [expandedHabitIds, setExpandedHabitIds] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);
  const [completionError, setCompletionError] = useState<{ habitId: string; message: string } | null>(null);

  const toggleExpandHabit = (habitId: string) => {
    setExpandedHabitIds((prev) => {
      const next = new Set(prev);
      if (next.has(habitId)) {
        next.delete(habitId);
      } else {
        next.add(habitId);
      }
      return next;
    });
  };

  const dropdownRef = useRef<HTMLDivElement>(null);

  const [mounted, setMounted] = useState(false);

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    description?: string;
    actionText?: string;
    cancelText?: string;
    habitName?: string;
    action: () => Promise<void>;
  }>({
    isOpen: false,
    title: "",
    action: async () => {}
  });

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Lock background scroll when a sheet is open
  useEffect(() => {
    if (confirmModal.isOpen || Boolean(deleteConfirmationHabit)) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [confirmModal.isOpen, deleteConfirmationHabit]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveDropdownId(null);
        setDeleteConfirmationHabit(null);
        if (!isSubmittingModal) {
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setActiveDropdownId(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isSubmittingModal]);

  const handleConfirmDelete = async (habit: Habit) => {
    setIsDeleting(true);
    try {
      await deleteHabit(habit.id);
      toast.success("Habit deleted");
      setDeleteConfirmationHabit(null);
    } catch (err: any) {
      console.error("Failed to delete habit:", err);
      const errorMessage =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to delete habit";
      toast.error(errorMessage);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndoCompletion = async (habit: Habit) => {
    try {
      const res = await undoHabit(habit.id);
      const xp = extractXpAwarded(res, habit.difficulty);
      setCompletionError(null);
      toast.success(`Completion undone (-${xp} XP)`);
    } catch (err: any) {
      console.error("Failed to undo habit completion:", err);
      const errorMessage =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to undo completion";
      toast.error(errorMessage);
    }
  };

  const handleRowTap = async (habit: Habit, isToday: boolean) => {
    if (loading || pendingHabitIds?.has(habit.id)) return;

    if (userFrozen) {
      toast("Your habits are paused until your streak freeze expires.");
      return;
    }

    if (!isToday && !habit.completedToday) {
      toast.error(`This habit is scheduled for ${getScheduledDaysMessage(habit)}.`);
      return;
    }

    if (habit.completedToday) {
      const habitXp = extractXpAwarded(null, habit.difficulty);
      setConfirmModal({
        isOpen: true,
        title: "Undo this completion?",
        habitName: habit.name,
        actionText: "Undo completion",
        cancelText: "Keep completed",
        description: `Revert completion for "${habit.name}"? Today's progress and earned XP (-${habitXp} XP) will be deducted.`,
        action: async () => {
          try {
            const res = await undoHabit(habit.id);
            const xp = extractXpAwarded(res, habit.difficulty);
            setCompletionError(null);
            toast.success(`Completion undone (-${xp} XP)`);
          } catch (e: any) {
            const errorMessage = e?.response?.data?.error || e?.message || "Failed to undo completion";
            toast.error(errorMessage);
          }
        }
      });
      return;
    }

    if (loading) return;

    const tapStart = performance.now();
    try {
      const res = await completeHabit(habit.id);
      perfLogger.markHabitTap(habit.id, performance.now() - tapStart);
      const xpAwarded = extractXpAwarded(res, habit.difficulty);
      setCompletionError(null);
      toast.success(`+${xpAwarded} XP`);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([15, 30]);
      }
    } catch (e: any) {
      perfLogger.markHabitTap(habit.id, performance.now() - tapStart);
      const errorMessage = e?.response?.data?.error || e?.message || "Failed to complete habit";
      setCompletionError({ habitId: habit.id, message: errorMessage });
      toast.error(errorMessage);
    }
  };

  const safeHabits = Array.isArray(habits) ? habits : [];
  const displayHabits = previewMode
    ? safeHabits
        .filter(h => h && isHabitScheduledForToday(h))
        .sort((a, b) => {
          if (Boolean(a.completedToday) === Boolean(b.completedToday)) return 0;
          return a.completedToday ? 1 : -1;
        })
    : safeHabits;

  const guardedDisplayHabits = Array.isArray(displayHabits) ? displayHabits : [];

  const todayStats = getTodayHabitStats(safeHabits);
  const totalScheduledToday = todayStats.totalTodayCount;
  const completedScheduledToday = todayStats.completedTodayCount;
  const completionPercentage = todayStats.completionPercentage;

  return (
    <>
      <div className="w-full">
        {!previewMode && !todayStats.isRestDay && totalScheduledToday > 0 && (
          <div className="flex items-center gap-3 pb-4">
            <span className="shrink-0 text-13 tabular-nums text-secondary">
              {completedScheduledToday} of {totalScheduledToday} done today
            </span>
            <ProgressBar
              value={completionPercentage}
              variant={userFrozen ? "white" : "accent"}
              size="sm"
              className="flex-1"
            />
          </div>
        )}

        {guardedDisplayHabits.length === 0 ? (
          (loading || !profileSynced) ? (
            <HabitListSkeleton />
          ) : todayStats.isRestDay ? (
            <EmptyBlock
              title="Rest day"
              description="No habits are scheduled for today."
            />
          ) : (
            <EmptyBlock
              title="No habits yet"
              description="Add a habit to start tracking your days."
              action={
                onCreateClick && (
                  <Button
                    variant="primary"
                    size="lg"
                    leftIcon={<Plus size={18} aria-hidden="true" />}
                    onClick={onCreateClick}
                  >
                    Add a habit
                  </Button>
                )
              }
            />
          )
        ) : (
          <ul className="border-t border-line">
            {guardedDisplayHabits.map((habit) => {
              const isToday = isHabitScheduledForToday(habit);
              const isPending = pendingHabitIds?.has(habit.id);
              const hasNotes = Boolean(
                habit.notes &&
                typeof habit.notes === "string" &&
                habit.notes.trim() !== "" &&
                habit.notes.trim() !== "null" &&
                habit.notes.trim() !== "undefined"
              );
              const isExpanded = expandedHabitIds.has(habit.id);
              const habitStreak = typeof habit.currentStreak === 'number' ? habit.currentStreak : 0;
              const isDone = Boolean(habit.completedToday);

              const meta: string[] = [];
              if (isPending) {
                meta.push("Saving");
              } else if (userFrozen && !isDone) {
                meta.push("Paused");
              } else if (isDone) {
                meta.push("Done");
              }
              if (habit.difficulty) {
                meta.push(`${toDisplayDifficulty(habit.difficulty)} (+${getXpForDifficulty(habit.difficulty)} XP)`);
              }
              if (!isToday && !isDone && !isPending) {
                meta.push(getScheduledDaysMessage(habit));
              }
              if (habitStreak > 0) {
                meta.push(`${habitStreak} ${habitStreak === 1 ? "day" : "days"} streak`);
              }
              const statusLine = meta.join(" · ");

              const rowLabel = userFrozen
                ? `${habit.name}. Paused until your streak freeze ends.`
                : isDone
                  ? `${habit.name}. Done. Tap to undo.`
                  : isToday
                    ? `Mark ${habit.name} as done`
                    : `${habit.name}. ${getScheduledDaysMessage(habit)}.`;

              return (
                <li key={habit.id} className="border-b border-line">
                  <div className="flex items-start gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleRowTap(habit, isToday)}
                      disabled={loading || isPending}
                      aria-label={rowLabel}
                      aria-pressed={isDone}
                      className="group flex min-h-[64px] flex-1 items-center gap-3 rounded-control py-3 pr-1 text-left transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default"
                    >
                      <motion.span
                        aria-hidden="true"
                        animate={!reduceMotion && isDone ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ease-out ${
                          isPending
                            ? "border-line text-secondary"
                            : userFrozen
                              ? "border-line text-secondary"
                              : isDone
                                ? "border-accent bg-accent text-bg"
                                : isToday
                                  ? "border-secondary/50 text-transparent group-hover:border-secondary"
                                  : "border-line text-transparent opacity-50"
                        }`}
                      >
                        {isPending ? (
                          <CircleNotch size={16} weight="regular" className="animate-spin" />
                        ) : userFrozen ? (
                          <Lock size={14} weight="regular" />
                        ) : (
                          <Check size={16} weight="bold" />
                        )}
                      </motion.span>

                      <span className="min-w-0 flex-1">
                        <span
                          className={`block break-anywhere text-17 font-medium leading-snug transition-colors duration-200 ease-out ${
                            isDone && !userFrozen ? "text-secondary" : "text-text"
                          }`}
                        >
                          {habit.name}
                        </span>
                        {statusLine && (
                          <span className="mt-0.5 block break-anywhere text-13 text-secondary">
                            {statusLine}
                          </span>
                        )}
                        {completionError?.habitId === habit.id && (
                          <span role="alert" className="mt-1 block text-13 text-error">
                            Couldn't save. Tap to try again.
                          </span>
                        )}
                      </span>
                    </button>

                    {hasNotes && (
                      <button
                        type="button"
                        aria-label={isExpanded ? `Hide notes for ${habit.name}` : `Show notes for ${habit.name}`}
                        aria-expanded={isExpanded}
                        onClick={() => toggleExpandHabit(habit.id)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-secondary transition-colors duration-200 ease-out hover:bg-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <Note size={18} weight="regular" aria-hidden="true" />
                      </button>
                    )}

                    <div className="relative shrink-0">
                      <button
                        type="button"
                        aria-label={`Options for ${habit.name}`}
                        aria-expanded={activeDropdownId === habit.id}
                        aria-haspopup="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveDropdownId(prev => prev === habit.id ? null : habit.id);
                        }}
                        className="flex h-11 w-11 items-center justify-center rounded-control text-secondary transition-colors duration-200 ease-out hover:bg-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <DotsThreeVertical size={18} weight="regular" aria-hidden="true" />
                      </button>

                      {activeDropdownId === habit.id && (
                        <div
                          ref={dropdownRef}
                          role="menu"
                          aria-label={`Options for ${habit.name}`}
                          className="absolute right-0 top-11 z-50 w-52 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-surface p-1.5"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownId(null);
                              const streak = habit.currentStreak ?? (habit as any).streak ?? 0;
                              if (streak > 0) {
                                openShareStreakModal(habit.id);
                              } else {
                                toast.error("Complete this habit and build a streak before sharing.");
                              }
                            }}
                            className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-15 text-text transition-colors duration-200 ease-out hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                          >
                            <ShareNetwork size={18} weight="regular" className="shrink-0 text-secondary" aria-hidden="true" />
                            <span>Share your streak</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownId(null);
                              setEditingHabit(habit);
                            }}
                            className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-15 text-text transition-colors duration-200 ease-out hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                          >
                            <PencilSimple size={18} weight="regular" className="shrink-0 text-secondary" aria-hidden="true" />
                            <span>Edit habit</span>
                          </button>

                          {habit.completedToday && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={async (e) => {
                                e.stopPropagation();
                                setActiveDropdownId(null);
                                await handleUndoCompletion(habit);
                              }}
                              className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-15 text-text transition-colors duration-200 ease-out hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                            >
                              <ArrowCounterClockwise size={18} weight="regular" className="shrink-0 text-secondary" aria-hidden="true" />
                              <span>Undo completion</span>
                            </button>
                          )}

                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownId(null);
                              setDeleteConfirmationHabit(habit);
                            }}
                            className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-15 text-error transition-colors duration-200 ease-out hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                          >
                            <Trash size={18} weight="regular" className="shrink-0" aria-hidden="true" />
                            <span>Delete habit</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {isExpanded && hasNotes && (
                    <p className="break-anywhere whitespace-pre-wrap pb-4 pr-2 text-15 leading-relaxed text-secondary">
                      {habit.notes}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editingHabit && (
        <EditHabitModal habit={editingHabit} onClose={() => setEditingHabit(null)} />
      )}

      {deleteConfirmationHabit && mounted && createPortal(
        <Sheet
          isOpen={true}
          onClose={() => {
            if (!isDeleting) setDeleteConfirmationHabit(null);
          }}
          title="Delete habit?"
          description={`"${deleteConfirmationHabit?.name || (deleteConfirmationHabit as any)?.title || "This habit"}" will be removed. This cannot be undone.`}
          footer={
            <>
              <Button
                variant="secondary"
                size="md"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmationHabit(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="md"
                isLoading={isDeleting}
                leftIcon={<Trash size={16} aria-hidden="true" />}
                onClick={() => handleConfirmDelete(deleteConfirmationHabit)}
              >
                Delete habit
              </Button>
            </>
          }
        >
          {null}
        </Sheet>,
        document.body
      )}

      {confirmModal.isOpen && mounted && createPortal(
        <Sheet
          isOpen={true}
          onClose={() => {
            if (!isSubmittingModal) setConfirmModal(prev => ({ ...prev, isOpen: false }));
          }}
          title={confirmModal.title || "Undo this completion?"}
          description={
            confirmModal.description ||
            "Undo completion for this habit? Today's progress and earned XP will be deducted."
          }
          footer={
            <>
              <Button
                variant="secondary"
                size="md"
                disabled={isSubmittingModal}
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
              >
                {confirmModal.cancelText || "Keep completed"}
              </Button>
              <Button
                variant="primary"
                size="md"
                isLoading={isSubmittingModal}
                leftIcon={<ArrowCounterClockwise size={16} aria-hidden="true" />}
                onClick={async () => {
                  setIsSubmittingModal(true);
                  try {
                    await confirmModal.action();
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                  } finally {
                    setIsSubmittingModal(false);
                  }
                }}
              >
                {confirmModal.actionText || "Undo completion"}
              </Button>
            </>
          }
        >
          {null}
        </Sheet>,
        document.body
      )}
    </>
  );
};

export default HabitList;
