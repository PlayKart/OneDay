// src/utils/habitsAnalytics.ts
//
// Pure, DOM-free logic for the Habits screen week strip and the Analytics tab.
// Every value comes from real habit history (completedDates, completedToday,
// repeatType/customDays, createdAt) and the backend-provided user streaks.
// Dates are local calendar dates in YYYY-MM-DD form, so timezone offsets never
// shift a completion to another day.

import { getLocalCalendarDate } from "./streakUtils";
import { isHabitScheduledForDate } from "../lib/habitUtils";

export const WEEKDAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"] as const;
export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type WeekCellStatus = "done" | "today" | "missed" | "outline";

export interface WeekDay {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** 0 = Monday ... 6 = Sunday. */
  weekdayIndex: number;
  label: string;
  dayName: string;
  isToday: boolean;
}

export interface WeekCell extends WeekDay {
  status: WeekCellStatus;
  scheduled: boolean;
  done: boolean;
}

export interface HabitWeekStrip {
  habitId: string;
  cells: WeekCell[];
}

export interface WeekActivityDay extends WeekDay {
  scheduled: number;
  completed: number;
}

export interface WeekActivity {
  days: WeekActivityDay[];
  completedThisWeek: number;
}

export interface StrongestDay {
  weekdayIndex: number;
  dayName: string;
  completed: number;
  scheduled: number;
  rate: number;
}

export interface HabitConsistency {
  habitId: string;
  name: string;
  completed: number;
  scheduled: number;
  /** null when the habit had no scheduled day in the window. */
  rate: number | null;
}

export interface AnalyticsHabit {
  id: string;
  name?: string;
  completedToday?: boolean;
  completedDates?: string[] | null;
  repeatType?: string;
  customDays?: string[];
  createdAt?: string | null;
  created_at?: string | null;
  isArchived?: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isCalendarDate(value: unknown): value is string {
  return typeof value === "string" && DATE_RE.test(value.trim());
}

export function normalizeCalendarDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (DATE_RE.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const local = getLocalCalendarDate(parsed);
  return DATE_RE.test(local) ? local : null;
}

/** Midnight local time for a YYYY-MM-DD string, with no UTC parsing. */
export function calendarDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function shiftCalendarDate(dateStr: string, days: number): string {
  const date = calendarDate(dateStr);
  date.setDate(date.getDate() + days);
  return getLocalCalendarDate(date);
}

export function weekdayIndexMondayFirst(dateStr: string): number {
  return (calendarDate(dateStr).getDay() + 6) % 7;
}

export function getWeekDays(todayStr: string = getLocalCalendarDate()): WeekDay[] {
  const today = isCalendarDate(todayStr) ? todayStr : getLocalCalendarDate();
  const offset = weekdayIndexMondayFirst(today);
  const monday = shiftCalendarDate(today, -offset);
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i += 1) {
    const date = shiftCalendarDate(monday, i);
    days.push({
      date,
      weekdayIndex: i,
      label: WEEKDAY_LABELS[i],
      dayName: WEEKDAY_NAMES[i],
      isToday: date === today,
    });
  }
  return days;
}

function habitStartDate(habit: AnalyticsHabit): string | null {
  const raw = habit.createdAt ?? habit.created_at ?? null;
  return normalizeCalendarDate(raw);
}

function completionSet(habit: AnalyticsHabit, todayStr: string): Set<string> {
  const done = new Set<string>();
  if (Array.isArray(habit.completedDates)) {
    for (const raw of habit.completedDates) {
      const date = normalizeCalendarDate(raw);
      if (date) done.add(date);
    }
  }
  if (habit.completedToday) done.add(todayStr);
  return done;
}

function isScheduledOn(habit: AnalyticsHabit, dateStr: string, start: string | null): boolean {
  if (start && dateStr < start) return false;
  try {
    return isHabitScheduledForDate(habit, calendarDate(dateStr));
  } catch {
    return false;
  }
}

/**
 * Monday-Sunday strip for one habit.
 * done = blue, today not done = blue ring, past scheduled not done = grey,
 * not scheduled or upcoming = outline.
 */
export function getHabitWeekStrip(
  habit: AnalyticsHabit,
  todayStr: string = getLocalCalendarDate(),
  days: WeekDay[] = getWeekDays(todayStr)
): HabitWeekStrip {
  const today = isCalendarDate(todayStr) ? todayStr : getLocalCalendarDate();
  const start = habitStartDate(habit);
  const done = completionSet(habit, today);

  return {
    habitId: habit.id,
    cells: days.map((day) => {
      const isDone = done.has(day.date);
      const scheduled = isScheduledOn(habit, day.date, start);
      let status: WeekCellStatus;
      if (isDone) status = "done";
      else if (day.date === today && scheduled) status = "today";
      else if (day.date < today && scheduled) status = "missed";
      else status = "outline";
      return { ...day, status, scheduled, done: isDone };
    }),
  };
}

/** Real completion counts for the current Monday-Sunday week. */
export function getWeekActivity(
  habits: AnalyticsHabit[],
  todayStr: string = getLocalCalendarDate()
): WeekActivity {
  const today = isCalendarDate(todayStr) ? todayStr : getLocalCalendarDate();
  const weekDays = getWeekDays(today);
  const safeHabits = Array.isArray(habits) ? habits.filter((h) => h && !h.isArchived) : [];
  let completedThisWeek = 0;

  const days: WeekActivityDay[] = weekDays.map((day) => {
    let scheduled = 0;
    let completed = 0;
    for (const habit of safeHabits) {
      if (!isScheduledOn(habit, day.date, habitStartDate(habit))) continue;
      scheduled += 1;
      if (completionSet(habit, today).has(day.date)) {
        completed += 1;
        completedThisWeek += 1;
      }
    }
    return { ...day, scheduled, completed };
  });

  return { days, completedThisWeek };
}

/**
 * Strongest weekday over the last `days` calendar days, counting only
 * scheduled habit days. Returns null when no completions exist yet.
 */
export function getStrongestDay(
  habits: AnalyticsHabit[],
  todayStr: string = getLocalCalendarDate(),
  days = 30
): StrongestDay | null {
  const today = isCalendarDate(todayStr) ? todayStr : getLocalCalendarDate();
  const safeHabits = Array.isArray(habits) ? habits.filter((h) => h && !h.isArchived) : [];
  const windowStart = shiftCalendarDate(today, -(Math.max(1, days) - 1));
  const buckets = WEEKDAY_NAMES.map((dayName, weekdayIndex) => ({
    weekdayIndex,
    dayName,
    completed: 0,
    scheduled: 0,
  }));

  for (let date = windowStart; date <= today; date = shiftCalendarDate(date, 1)) {
    const weekdayIndex = weekdayIndexMondayFirst(date);
    for (const habit of safeHabits) {
      if (!isScheduledOn(habit, date, habitStartDate(habit))) continue;
      buckets[weekdayIndex].scheduled += 1;
      if (completionSet(habit, today).has(date)) {
        buckets[weekdayIndex].completed += 1;
      }
    }
  }

  const eligible = buckets
    .filter((b) => b.scheduled > 0 && b.completed > 0)
    .map((b) => ({
      ...b,
      rate: Math.round((b.completed / b.scheduled) * 100),
    }))
    .sort(
      (a, b) =>
        b.rate - a.rate ||
        b.completed - a.completed ||
        b.scheduled - a.scheduled ||
        a.weekdayIndex - b.weekdayIndex
    );

  return eligible[0] ?? null;
}

/**
 * Per-habit consistency over the last `days` days. Only scheduled days count,
 * and days before the habit existed (createdAt when present) are skipped.
 */
export function getHabitConsistency(
  habits: AnalyticsHabit[],
  todayStr: string = getLocalCalendarDate(),
  days = 30
): HabitConsistency[] {
  const today = isCalendarDate(todayStr) ? todayStr : getLocalCalendarDate();
  const safeHabits = Array.isArray(habits) ? habits.filter((h) => h && !h.isArchived) : [];
  const windowStart = shiftCalendarDate(today, -(Math.max(1, days) - 1));

  return safeHabits.map((habit) => {
    const start = habitStartDate(habit);
    const from = start && start > windowStart ? start : windowStart;
    const done = completionSet(habit, today);
    let scheduled = 0;
    let completed = 0;

    for (let date = from; date <= today; date = shiftCalendarDate(date, 1)) {
      if (!isScheduledOn(habit, date, start)) continue;
      scheduled += 1;
      if (done.has(date)) completed += 1;
    }

    return {
      habitId: habit.id,
      name: habit.name || "Unnamed habit",
      completed,
      scheduled,
      rate: scheduled === 0 ? null : Math.round((completed / scheduled) * 100),
    };
  });
}

/** True when any real completion exists, including older history. */
export function hasAnalyticsActivity(
  habits: AnalyticsHabit[],
  todayStr: string = getLocalCalendarDate()
): boolean {
  const safeHabits = Array.isArray(habits) ? habits.filter((h) => h && !h.isArchived) : [];
  return safeHabits.some((habit) => completionSet(habit, todayStr).size > 0);
}

/** Human label for the schedule shown on a habit card. */
export function getRepeatLabel(habit: {
  repeatType?: string;
  customDays?: string[];
}): string {
  if (!habit?.repeatType || habit.repeatType === "every_day") return "Every day";
  if (habit.repeatType === "weekdays") return "Weekdays";
  if (habit.repeatType === "weekends") return "Weekends";
  if (habit.repeatType === "custom_days" && Array.isArray(habit.customDays) && habit.customDays.length > 0) {
    const shortNames: Record<string, string> = {
      mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun",
    };
    return habit.customDays
      .map((day) => {
        const key = String(day).trim().slice(0, 3).toLowerCase();
        return shortNames[key] || String(day).trim();
      })
      .filter(Boolean)
      .join(", ");
  }
  return "Every day";
}
