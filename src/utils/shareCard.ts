// src/utils/shareCard.ts
//
// Pure, DOM-free logic for the "Share Your Streak" card: canvas formats,
// milestone copy, the 7-day dot grid and the pre-filled share text.
// Streak numbers are never recalculated here — callers pass the authoritative
// backend value straight through.

import { getLocalCalendarDate, getPreviousCalendarDate } from "./streakUtils";

export const SHARE_TEMPLATES = ["signature", "monochrome", "editorial"] as const;
export type ShareTemplateId = (typeof SHARE_TEMPLATES)[number];

export const SHARE_FORMAT_IDS = ["post", "story"] as const;
export type ShareFormatId = (typeof SHARE_FORMAT_IDS)[number];

/** Destination used for the QR code and the pre-filled share text. */
export const SHARE_URL = "https://onee-day.vercel.app/?ref=share";
/** Domain shown as plain text under the call to action. */
export const SHARE_DOMAIN_LABEL = "onee-day.vercel.app";
export const SHARE_CTA = "Start your streak free";

export interface ShareCardLayout {
  padX: number;
  padY: number;
  logo: number;
  wordmark: number;
  firstName: number;
  flame: number;
  streak: number;
  streakLabel: number;
  milestone: number;
  chip: number;
  dot: number;
  dotGap: number;
  cta: number;
  url: number;
  qr: number;
}

export interface ShareFormatSpec {
  id: ShareFormatId;
  /** Full label for the format toggle. */
  label: string;
  /** Compact label for narrow screens. */
  shortLabel: string;
  width: number;
  height: number;
  layout: ShareCardLayout;
}

export const SHARE_FORMAT_SPECS: Record<ShareFormatId, ShareFormatSpec> = {
  post: {
    id: "post",
    label: "4:5 Post",
    shortLabel: "4:5",
    width: 1080,
    height: 1350,
    layout: {
      padX: 88,
      padY: 76,
      logo: 58,
      wordmark: 38,
      firstName: 30,
      flame: 144,
      streak: 420,
      streakLabel: 78,
      milestone: 46,
      chip: 30,
      dot: 62,
      dotGap: 26,
      cta: 54,
      url: 38,
      qr: 180,
    },
  },
  story: {
    id: "story",
    label: "9:16 Story",
    shortLabel: "9:16",
    width: 1080,
    height: 1920,
    layout: {
      padX: 96,
      padY: 124,
      logo: 66,
      wordmark: 44,
      firstName: 32,
      flame: 178,
      streak: 560,
      streakLabel: 94,
      milestone: 56,
      chip: 32,
      dot: 76,
      dotGap: 32,
      cta: 52,
      url: 46,
      qr: 214,
    },
  },
};

export function isShareFormatId(value: unknown): value is ShareFormatId {
  return value === "post" || value === "story";
}

export function getShareFormatSpec(format: ShareFormatId = "post"): ShareFormatSpec {
  return SHARE_FORMAT_SPECS[format] ?? SHARE_FORMAT_SPECS.post;
}

/** Shrinks the hero number so 1–4 digit streaks stay inside the canvas. */
export function getStreakFontSize(streak: number, base: number): number {
  const digits = String(Math.max(0, Math.floor(Math.abs(streak)))).length;
  if (digits <= 2) return base;
  if (digits === 3) return Math.round(base * 0.88);
  if (digits === 4) return Math.round(base * 0.7);
  return Math.round(base * 0.56);
}

/**
 * Short milestone line for a streak. Every streak gets a line — the card never
 * shows a bare number, and no percentile or rank is ever claimed.
 */
const MILESTONES: Record<number, string> = {
  1: "Day 1. The hardest one.",
  7: "One week. No excuses.",
  14: "Two weeks. Still here.",
  30: "Thirty days. This is a habit.",
  50: "Fifty days. Quietly unstoppable.",
  100: "One hundred days. No shortcuts.",
  365: "One year. No days off.",
};

export function getMilestoneCopy(streak: number): string {
  const n = Math.floor(Number(streak));
  if (!Number.isFinite(n) || n <= 0) return "Every streak starts with one day.";
  const exact = MILESTONES[n];
  if (exact) return exact;
  if (n >= 2 && n <= 6) return "Building momentum.";
  return "Showing up, again.";
}

/** Pre-filled caption for the native share sheet. */
export function buildShareText(streak: number): string {
  const n = Number.isFinite(Number(streak)) ? Math.max(0, Math.floor(Number(streak))) : 0;
  return `Day ${n} on OneDay 🔥 Start yours: ${SHARE_URL}`;
}

const PLACEHOLDER_NAMES = new Set(["user", "profile", "member", "untitled", "my progress"]);

/** First name for the small line at the top of the card ("" when unknown). */
export function getFirstName(name?: string | null, email?: string | null): string {
  const cleaned = String(name ?? "").trim().replace(/\s+/g, " ");
  if (cleaned && !PLACEHOLDER_NAMES.has(cleaned.toLowerCase())) {
    const first = cleaned.split(" ")[0];
    if (first) return first;
  }
  const handle = String(email ?? "").split("@")[0].replace(/[^a-zA-Z0-9]/g, "");
  return handle || "";
}

export interface StreakDayCell {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  done: boolean;
  isToday: boolean;
}

export interface BuildLast7DaysInput {
  completedDates?: string[] | null;
  completedToday?: boolean;
  /** Injectable for tests; defaults to the local calendar date. */
  today?: string;
}

/**
 * Maps the habit's authoritative completion dates onto the last 7 calendar days,
 * oldest first. This is presentation only: it never derives or changes a streak.
 */
export function buildLast7Days({
  completedDates,
  completedToday,
  today,
}: BuildLast7DaysInput): StreakDayCell[] {
  const todayStr =
    today && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : getLocalCalendarDate();

  const done = new Set<string>();
  for (const raw of completedDates ?? []) {
    const date = getLocalCalendarDate(raw);
    if (date) done.add(date);
  }
  if (completedToday) done.add(todayStr);

  const cells: StreakDayCell[] = [];
  let cursor = todayStr;
  for (let i = 0; i < 7 && cursor; i += 1) {
    cells.unshift({ date: cursor, done: done.has(cursor), isToday: cursor === todayStr });
    cursor = getPreviousCalendarDate(cursor);
  }
  return cells;
}

/** The dot row only appears once a streak is long enough to be worth showing. */
export function shouldShowDotGrid(streak: number): boolean {
  const n = Math.floor(Number(streak));
  return Number.isFinite(n) && n >= 2;
}
