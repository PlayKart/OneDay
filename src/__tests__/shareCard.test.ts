import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Milestone copy and 7-day dot-grid logic for the share card. Both are pure, so
// they can be verified without a DOM. Streak values are always passed in from
// the backend; nothing here recalculates a streak.

describe("Share card — milestone copy", () => {
  it("gives day 1 its own line", async () => {
    const { getMilestoneCopy } = await import("../utils/shareCard");
    assert.equal(getMilestoneCopy(1), "Day 1. The hardest one.");
  });

  it("covers the 2–6 momentum window", async () => {
    const { getMilestoneCopy } = await import("../utils/shareCard");
    for (const streak of [2, 3, 4, 5, 6]) {
      assert.equal(getMilestoneCopy(streak), "Building momentum.", `streak ${streak}`);
    }
  });

  it("gives named milestones their own short line", async () => {
    const { getMilestoneCopy } = await import("../utils/shareCard");
    const expected: Record<number, string> = {
      7: "One week. No excuses.",
      14: "Two weeks. Still here.",
      30: "Thirty days. This is a habit.",
      50: "Fifty days. Quietly unstoppable.",
      100: "One hundred days. No shortcuts.",
      365: "One year. No days off.",
    };

    for (const [streak, copy] of Object.entries(expected)) {
      assert.equal(getMilestoneCopy(Number(streak)), copy);
    }

    const lines = Object.values(expected);
    assert.equal(new Set(lines).size, lines.length, "milestone lines should be distinct");
  });

  it("falls back to a line for every other streak", async () => {
    const { getMilestoneCopy } = await import("../utils/shareCard");
    for (const streak of [8, 9, 13, 15, 29, 31, 49, 99, 101, 364, 366, 1000]) {
      assert.equal(getMilestoneCopy(streak), "Showing up, again.", `streak ${streak}`);
    }
  });

  it("always returns a non-empty line, never a bare number", async () => {
    const { getMilestoneCopy } = await import("../utils/shareCard");
    for (const streak of [-5, 0, 0.5, 1, 2, 7, 30, 999, 12345]) {
      const copy = getMilestoneCopy(streak);
      assert.equal(typeof copy, "string");
      assert.ok(copy.trim().length > 0, `streak ${streak} produced no copy`);
      assert.notEqual(copy.trim(), String(streak));
      assert.ok(/[a-z]/i.test(copy), `streak ${streak} copy has no words`);
    }
  });

  it("makes no percentile or rank claims", async () => {
    const { getMilestoneCopy } = await import("../utils/shareCard");
    const banned = /percent|percentile|top\s?\d|rank|#\d|better than|most people|among/i;
    for (const streak of [1, 2, 7, 14, 30, 50, 100, 365, 8, 1000]) {
      assert.doesNotMatch(getMilestoneCopy(streak), banned, `streak ${streak}`);
    }
  });
});

describe("Share card — share text and formats", () => {
  it("pre-fills the exact share caption", async () => {
    const { buildShareText, SHARE_URL } = await import("../utils/shareCard");
    assert.equal(
      buildShareText(23),
      `Day 23 on OneDay 🔥 Start yours: ${SHARE_URL}`
    );
    assert.equal(
      buildShareText(1),
      `Day 1 on OneDay 🔥 Start yours: ${SHARE_URL}`
    );
    assert.match(SHARE_URL, /^https:\/\/[^/]+\/\?ref=share$/);
  });

  it("exposes the two requested export sizes at 1080px wide", async () => {
    const { getShareFormatSpec } = await import("../utils/shareCard");
    assert.deepEqual(
      { w: getShareFormatSpec("post").width, h: getShareFormatSpec("post").height },
      { w: 1080, h: 1350 }
    );
    assert.deepEqual(
      { w: getShareFormatSpec("story").width, h: getShareFormatSpec("story").height },
      { w: 1080, h: 1920 }
    );
  });

  it("keeps every fixed type size at 28px or above except the habit chip", async () => {
    const { SHARE_FORMAT_SPECS } = await import("../utils/shareCard");
    const exempt = new Set(["chip", "padX", "padY", "logo", "dot", "dotGap", "qr", "flame"]);
    for (const spec of Object.values(SHARE_FORMAT_SPECS)) {
      for (const [key, value] of Object.entries(spec.layout)) {
        if (exempt.has(key)) continue;
        // hero numbers are scaled separately but never below 28px
        if (key === "streak") {
          assert.ok(value >= 28, `${spec.id}.${key} = ${value}`);
          continue;
        }
        assert.ok(value >= 28, `${spec.id}.${key} = ${value} should be ≥ 28px`);
      }
    }
  });

  it("shows the domain, not a full tracking URL, under the call to action", async () => {
    const { SHARE_DOMAIN_LABEL, SHARE_CTA, SHARE_URL } = await import("../utils/shareCard");
    assert.equal(SHARE_DOMAIN_LABEL, "onee-day.vercel.app");
    assert.ok(SHARE_URL.startsWith(`https://${SHARE_DOMAIN_LABEL}`));
    assert.equal(SHARE_CTA, "Start your streak free");
  });

  it("uses the first name and falls back to the email handle", async () => {
    const { getFirstName } = await import("../utils/shareCard");
    assert.equal(getFirstName("Harsha Kumar", "harsha@example.com"), "Harsha");
    assert.equal(getFirstName("  ", "harsha.k@example.com"), "harshak");
    assert.equal(getFirstName("Member"), "");
    assert.equal(getFirstName(undefined, undefined), "");
  });
});

describe("Share card — 7-day dot grid", () => {
  const today = "2026-03-10";

  it("returns exactly 7 cells, oldest first, ending today", async () => {
    const { buildLast7Days } = await import("../utils/shareCard");
    const cells = buildLast7Days({ completedDates: [], today });
    assert.equal(cells.length, 7);
    assert.deepEqual(cells.map((c) => c.date), [
      "2026-03-04",
      "2026-03-05",
      "2026-03-06",
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
      today,
    ]);
    assert.equal(cells.filter((c) => c.isToday).length, 1);
    assert.equal(cells[cells.length - 1].isToday, true);
  });

  it("marks completed days only, leaving missed days as outlines", async () => {
    const { buildLast7Days } = await import("../utils/shareCard");
    const cells = buildLast7Days({
      completedDates: ["2026-03-04", "2026-03-05", "2026-03-08", "2026-03-09"],
      today,
    });
    assert.deepEqual(cells.map((c) => c.done), [true, true, false, false, true, true, false]);
  });

  it("treats completedToday as today being done", async () => {
    const { buildLast7Days } = await import("../utils/shareCard");
    const cells = buildLast7Days({
      completedDates: ["2026-03-09"],
      completedToday: true,
      today,
    });
    assert.equal(cells[cells.length - 1].done, true);
    assert.equal(cells[cells.length - 1].isToday, true);
    assert.equal(cells[5].done, true);
    assert.equal(cells[4].done, false);
  });

  it("crosses month and year boundaries correctly", async () => {
    const { buildLast7Days } = await import("../utils/shareCard");
    const cells = buildLast7Days({ completedDates: ["2025-12-31"], today: "2026-01-02" });
    assert.deepEqual(cells.map((c) => c.date), [
      "2025-12-27",
      "2025-12-28",
      "2025-12-29",
      "2025-12-30",
      "2025-12-31",
      "2026-01-01",
      "2026-01-02",
    ]);
    assert.equal(cells[4].done, true);
    assert.equal(cells[6].done, false);
  });

  it("ignores timestamps and invalid dates in completedDates", async () => {
    const { buildLast7Days } = await import("../utils/shareCard");
    const cells = buildLast7Days({
      completedDates: ["2026-03-09T18:30:00.000Z", "not-a-date", ""],
      today,
    });
    assert.equal(cells[5].done, true);
    assert.equal(cells.filter((c) => c.done).length, 1);
  });

  it("only shows the dot row from a 2-day streak upwards", async () => {
    const { shouldShowDotGrid } = await import("../utils/shareCard");
    assert.equal(shouldShowDotGrid(0), false);
    assert.equal(shouldShowDotGrid(1), false);
    assert.equal(shouldShowDotGrid(2), true);
    assert.equal(shouldShowDotGrid(37), true);
    assert.equal(shouldShowDotGrid(Number.NaN), false);
  });

  it("shrinks the hero number as digits grow", async () => {
    const { getStreakFontSize } = await import("../utils/shareCard");
    const base = 372;
    assert.equal(getStreakFontSize(9, base), base);
    assert.equal(getStreakFontSize(42, base), base);
    assert.ok(getStreakFontSize(365, base) < base);
    assert.ok(getStreakFontSize(1000, base) < getStreakFontSize(365, base));
    assert.ok(getStreakFontSize(99999, base) >= 28);
  });
});

describe("Share card — QR code", () => {
  it("embeds a square, well-formed module matrix", async () => {
    const { SHARE_QR_MATRIX, SHARE_QR_SIZE, SHARE_QR_PATH } = await import("../utils/shareQr");
    assert.equal(SHARE_QR_SIZE, 29);
    assert.equal(SHARE_QR_MATRIX.length, 29);
    for (const row of SHARE_QR_MATRIX) {
      assert.equal(row.length, 29);
      assert.match(row, /^[01]+$/);
    }
    // Finder patterns live in the three corners.
    assert.ok(SHARE_QR_MATRIX[0].startsWith("1111111"));
    assert.ok(SHARE_QR_MATRIX[28].startsWith("1111111"));
    assert.ok(SHARE_QR_MATRIX[0].endsWith("1111111"));
    assert.ok(SHARE_QR_PATH.startsWith("M"));
    assert.ok(SHARE_QR_PATH.length > 0);
  });
});
