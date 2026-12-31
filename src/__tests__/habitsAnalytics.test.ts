// Habits screen week strip, analytics maths and note panel contracts.
//
// Pure date and schedule logic is tested directly. The note panel is tested
// through source contracts (focus trap, return focus, Android Back, reduced
// motion, 25%-75% placement), the same way other DOM layout guards in this
// repo are tested without a browser.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  calendarDate,
  getWeekDays,
  getHabitWeekStrip,
  getWeekActivity,
  getStrongestDay,
  getHabitConsistency,
  hasAnalyticsActivity,
  getRepeatLabel,
  normalizeCalendarDate,
  shiftCalendarDate,
} from "../utils/habitsAnalytics";

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const SUNDAY = "2026-03-15"; // 2026-03-15 is a Sunday.
const WEDNESDAY = "2026-03-11";

describe("Week strip", () => {
  it("builds Monday to Sunday for a Sunday and a midweek day", () => {
    const sundayWeek = getWeekDays(SUNDAY);
    assert.deepEqual(
      sundayWeek.map((d) => d.date),
      [
        "2026-03-09",
        "2026-03-10",
        "2026-03-11",
        "2026-03-12",
        "2026-03-13",
        "2026-03-14",
        "2026-03-15",
      ]
    );
    assert.deepEqual(sundayWeek.map((d) => d.label), ["M", "T", "W", "T", "F", "S", "S"]);
    assert.equal(sundayWeek[6].isToday, true);

    const wednesdayWeek = getWeekDays(WEDNESDAY);
    assert.deepEqual(
      wednesdayWeek.map((d) => d.date),
      [
        "2026-03-09",
        "2026-03-10",
        "2026-03-11",
        "2026-03-12",
        "2026-03-13",
        "2026-03-14",
        "2026-03-15",
      ]
    );
    assert.equal(wednesdayWeek[2].isToday, true);
  });

  it("crosses month and year boundaries with local dates", () => {
    const week = getWeekDays("2026-01-01"); // Thursday
    assert.deepEqual(
      week.map((d) => d.date),
      [
        "2025-12-29",
        "2025-12-30",
        "2025-12-31",
        "2026-01-01",
        "2026-01-02",
        "2026-01-03",
        "2026-01-04",
      ]
    );
    assert.equal(week[3].isToday, true);
  });

  it("marks done, today ring, missed and not scheduled cells", () => {
    const everyDay = {
      id: "h1",
      repeatType: "every_day",
      completedDates: ["2026-03-09", "2026-03-10", "2026-03-12", "2026-03-13", "2026-03-14"],
    };
    const strip = getHabitWeekStrip(everyDay, SUNDAY);
    assert.deepEqual(
      strip.cells.map((c) => c.status),
      ["done", "done", "missed", "done", "done", "done", "today"]
    );

    const doneToday = getHabitWeekStrip(
      { id: "h2", repeatType: "every_day", completedToday: true, completedDates: [] },
      SUNDAY
    );
    assert.equal(doneToday.cells[6].status, "done");
  });

  it("uses outline for days the habit is not scheduled", () => {
    const weekdays = {
      id: "h3",
      repeatType: "weekdays",
      completedDates: ["2026-03-09", "2026-03-11", "2026-03-13"],
    };
    const strip = getHabitWeekStrip(weekdays, SUNDAY);
    assert.deepEqual(
      strip.cells.map((c) => c.status),
      ["done", "missed", "done", "missed", "done", "outline", "outline"]
    );

    const custom = {
      id: "h4",
      repeatType: "custom_days",
      customDays: ["Mon", "Wed"],
      completedDates: ["2026-03-09"],
    };
    const customStrip = getHabitWeekStrip(custom, SUNDAY);
    assert.deepEqual(
      customStrip.cells.map((c) => c.status),
      ["done", "outline", "missed", "outline", "outline", "outline", "outline"]
    );
  });

  it("treats days before the habit existed and future days as outline", () => {
    const createdMidweek = {
      id: "h5",
      repeatType: "every_day",
      createdAt: "2026-03-11T10:00:00.000Z",
      completedDates: ["2026-03-11"],
    };
    const onWednesday = getHabitWeekStrip(createdMidweek, WEDNESDAY);
    assert.deepEqual(
      onWednesday.cells.map((c) => c.status),
      ["outline", "outline", "done", "outline", "outline", "outline", "outline"]
    );
  });

  it("keeps a YYYY-MM-DD completion on its local calendar day across timezones", () => {
    const localNoon = new Date(2026, 2, 8, 12, 0, 0);
    assert.equal(normalizeCalendarDate(localNoon.toISOString()), "2026-03-08");
    assert.equal(normalizeCalendarDate("2026-03-08"), "2026-03-08");

    const date = calendarDate("2026-03-08");
    assert.equal(date.getFullYear(), 2026);
    assert.equal(date.getMonth(), 2);
    assert.equal(date.getDate(), 8);
    assert.equal(shiftCalendarDate("2026-03-08", 1), "2026-03-09");

    const strip = getHabitWeekStrip(
      {
        id: "tz",
        repeatType: "every_day",
        createdAt: localNoon.toISOString(),
        completedDates: ["2026-03-08"],
      },
      "2026-03-08"
    );
    assert.equal(strip.cells.find((c) => c.date === "2026-03-08")?.status, "done");
  });
});

describe("Analytics maths", () => {
  it("counts only scheduled completions in the current week", () => {
    const habits = [
      {
        id: "daily",
        repeatType: "every_day",
        completedDates: ["2026-03-09", "2026-03-10"],
        completedToday: true,
      },
      {
        id: "weekdays",
        repeatType: "weekdays",
        completedDates: ["2026-03-09", "2026-03-14"], // Saturday is unscheduled.
      },
    ];
    const week = getWeekActivity(habits, WEDNESDAY);
    assert.equal(week.completedThisWeek, 4);
    assert.deepEqual(
      week.days.map((d) => d.completed),
      [2, 1, 1, 0, 0, 0, 0]
    );
    assert.deepEqual(
      week.days.map((d) => d.scheduled),
      [2, 2, 2, 2, 2, 1, 1]
    );
  });

  it("computes 30-day consistency over scheduled days only", () => {
    const daily = {
      id: "daily",
      name: "Read",
      repeatType: "every_day",
      createdAt: "2026-03-01T09:00:00.000Z",
      completedDates: ["2026-02-20", "2026-03-01", "2026-03-03"],
      completedToday: true,
    };
    const weekly = {
      id: "weekdays",
      name: "Workout",
      repeatType: "weekdays",
      completedDates: ["2026-03-09", "2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13", "2026-03-14"],
    };
    const custom = {
      id: "custom",
      name: "Walk",
      repeatType: "custom_days",
      customDays: ["Mon", "Wed"],
      completedDates: ["2026-03-09", "2026-03-11", "2026-03-15"], // Sunday is unscheduled.
    };

    const result = getHabitConsistency([daily, weekly, custom], SUNDAY, 30);
    const byId = Object.fromEntries(result.map((r) => [r.habitId, r]));

    // Mar 1..15: 15 scheduled days, completions Mar 1, Mar 3, Mar 15.
    assert.deepEqual(
      { completed: byId.daily.completed, scheduled: byId.daily.scheduled, rate: byId.daily.rate },
      { completed: 3, scheduled: 15, rate: 20 }
    );

    // Last 30 days ending Mar 15 start Feb 14. Weekdays scheduled = 20,
    // completed Mar 9-13 = 5; Saturday completion is ignored.
    assert.equal(byId.weekdays.scheduled, 20);
    assert.equal(byId.weekdays.completed, 5);
    assert.equal(byId.weekdays.rate, 25);

    // Mondays and Wednesdays from Feb 14 to Mar 15: 4 Mondays + 4 Wednesdays = 8.
    assert.equal(byId.custom.scheduled, 8);
    assert.equal(byId.custom.completed, 2);
    assert.equal(byId.custom.rate, 25);
  });

  it("clamps a habit's window to its creation date and returns null when nothing was scheduled", () => {
    const createdMidweek = {
      id: "new",
      name: "Journal",
      repeatType: "weekdays",
      createdAt: "2026-03-11T10:00:00.000Z",
      completedDates: ["2026-03-10", "2026-03-12", "2026-03-13"],
    };
    const result = getHabitConsistency([createdMidweek], SUNDAY, 30);
    // Wed 11, Thu 12, Fri 13 = 3 scheduled, Thu and Fri completed.
    assert.equal(result[0].scheduled, 3);
    assert.equal(result[0].completed, 2);
    assert.equal(result[0].rate, 67);

    const createdToday = {
      id: "today",
      name: "Rest",
      repeatType: "weekdays",
      createdAt: "2026-03-15T08:00:00.000Z",
      completedDates: [],
    };
    const rest = getHabitConsistency([createdToday], SUNDAY, 30);
    assert.equal(rest[0].scheduled, 0);
    assert.equal(rest[0].rate, null);
  });

  it("finds the strongest weekday from scheduled completions", () => {
    const habit = {
      id: "h",
      repeatType: "custom_days",
      customDays: ["Mon", "Tue"],
      completedDates: ["2026-03-02", "2026-03-09", "2026-03-15"], // Mar 15 Sunday is unscheduled.
    };
    const strongest = getStrongestDay([habit], SUNDAY, 15);
    assert.ok(strongest);
    assert.equal(strongest.dayName, "Monday");
    assert.equal(strongest.completed, 2);
    assert.equal(strongest.scheduled, 2);
    assert.equal(strongest.rate, 100);
  });

  it("shows no analytics for a new user and activity for real history", () => {
    assert.equal(hasAnalyticsActivity([{ id: "a", completedToday: false, completedDates: [] }], SUNDAY), false);
    assert.equal(hasAnalyticsActivity([{ id: "a", completedToday: true, completedDates: [] }], SUNDAY), true);
    assert.equal(
      hasAnalyticsActivity([{ id: "a", completedToday: false, completedDates: ["2025-12-01"] }], SUNDAY),
      true
    );
  });

  it("labels repeat schedules for cards", () => {
    assert.equal(getRepeatLabel({ repeatType: "every_day" }), "Every day");
    assert.equal(getRepeatLabel({ repeatType: "weekdays" }), "Weekdays");
    assert.equal(getRepeatLabel({ repeatType: "weekends" }), "Weekends");
    assert.equal(getRepeatLabel({ repeatType: "custom_days", customDays: ["Mon", "Wed"] }), "Mon, Wed");
  });
});

describe("Note panel", () => {
  const panel = source("../components/NotePanel.tsx");
  const habitsScreen = source("../components/screens/HabitsScreen.tsx");
  const editModal = source("../components/EditHabitModal.tsx");

  it("fills the middle half of the screen and dims the rest", () => {
    assert.match(panel, /inset-x-4 top-\[25dvh\]/);
    assert.match(panel, /h-\[50dvh\]/);
    assert.match(panel, /bg-bg\/75 backdrop-blur-sm/);
  });

  it("uses a soft spring and fades only under reduced motion", () => {
    assert.match(panel, /useReducedMotion\(\)/);
    assert.match(panel, /type: "spring" as const, stiffness: 260, damping: 26, mass: 0\.9/);
    assert.match(panel, /reduceMotion\s*\?[\s\S]*initial: \{ opacity: 0 \}[\s\S]*animate: \{ opacity: 1 \}/);
    assert.doesNotMatch(panel, /highlighted/);
  });

  it("closes on backdrop tap, Escape and Android Back", () => {
    assert.match(panel, /onClick=\{closeFromUi\}/);
    assert.match(panel, /e\.key === "Escape"/);
    assert.match(panel, /window\.addEventListener\("popstate", handlePopState\)/);
    assert.match(panel, /window\.history\.pushState/);
  });

  it("traps focus and returns it to the trigger", () => {
    assert.match(panel, /e\.key !== "Tab"/);
    assert.match(panel, /FOCUSABLE_SELECTOR/);
    assert.match(panel, /returnTarget\.focus\(\)/);
    assert.match(panel, /triggerRef\?\.current/);
  });

  it("shows the habit name, note, Edit and Close, with an empty note state", () => {
    assert.match(panel, /habit\.name/);
    assert.match(panel, /No note yet\./);
    assert.match(panel, /Add note/);
    assert.match(panel, />\s*Edit\s*</);
    assert.match(panel, />\s*Close\s*</);
    assert.match(panel, /overflow-y-auto/);
    assert.match(habitsScreen, /<NotePanel/);
    assert.match(habitsScreen, /import \{ EditHabitModal \}/);
    assert.match(editModal, /initialFocusNotes/);
    assert.match(editModal, /notesTextareaRef\.current/);
    assert.match(editModal, /field\.scrollIntoView/);
  });

  it("grows out of the Notes button origin", () => {
    assert.match(panel, /transformOrigin: origin/);
    assert.match(panel, /trigger\.getBoundingClientRect\(\)/);
    assert.match(habitsScreen, /notesTriggerRef/);
  });
});
