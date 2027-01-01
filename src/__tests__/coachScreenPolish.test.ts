import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  THINKING_WORDS,
  THINKING_WORD_INTERVAL_MS,
  THINKING_STILL_WORKING_MS,
  pickNextThinkingWord,
} from "../utils/coachThinking";

const SRC = join(process.cwd(), "src");
const BAR_PATH = "M 433.5 217.3 L 542.7 217.3 L 576.4 256.0 L 576.4 795.6 L 433.5 795.6 Z";
const SPARKLE_PATH = "M12 2C12 7.52 7.52 12 2 12C7.52 12 12 16.48 12 22";

describe("Coach thinking words", () => {
  it("uses the exact word list and timings", () => {
    assert.deepEqual([...THINKING_WORDS], [
      "Thinking",
      "Triangulating",
      "Connecting dots",
      "Mulling",
      "Untangling",
      "Piecing together",
      "Brewing",
      "Sharpening",
    ]);
    assert.equal(THINKING_WORD_INTERVAL_MS, 2000);
    assert.equal(THINKING_STILL_WORKING_MS, 10000);
  });

  it("never repeats the previous word", () => {
    for (const word of THINKING_WORDS) {
      for (const r of [0, 0.25, 0.5, 0.999]) {
        const next = pickNextThinkingWord(word, () => r);
        assert.notEqual(next, word);
        assert.ok((THINKING_WORDS as readonly string[]).includes(next));
      }
    }
  });

  it("stays random without immediate repeats over many picks", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    let previous = pickNextThinkingWord(null, random);
    const seen = new Set<string>([previous]);
    for (let i = 0; i < 200; i++) {
      const next = pickNextThinkingWord(previous, random);
      assert.notEqual(next, previous);
      seen.add(next);
      previous = next;
    }
    assert.equal(seen.size, THINKING_WORDS.length);
  });
});

describe("Coach thinking indicator", () => {
  it("shows one accessible status, the gold logo bar and one word", async () => {
    const { CoachThinkingIndicator } = await import("../components/coach/CoachThinkingIndicator");
    const html = renderToStaticMarkup(React.createElement(CoachThinkingIndicator));

    assert.equal(html.split("Coach is thinking").length - 1, 1, "screen readers hear the status once");
    assert.ok(html.includes('role="status"'));
    assert.ok(html.includes(BAR_PATH), "logo bar renders");
    assert.ok(
      THINKING_WORDS.some((word) => html.includes(`>${word}</span>`)),
      "one thinking word renders"
    );
    assert.equal(html.includes("THINKING..."), false);
    assert.equal(html.includes("OneDay Coach"), false);
  });

  it("waits 10s before Still working and respects reduced motion", () => {
    const source = readFileSync(
      join(SRC, "components/coach/CoachThinkingIndicator.tsx"),
      "utf8"
    );
    assert.ok(source.includes("THINKING_STILL_WORKING_MS"));
    assert.ok(source.includes("Still working"));
    assert.ok(source.includes("useReducedMotion"));
    assert.ok(source.includes("THINKING_WORD_INTERVAL_MS"));
  });
});

describe("Coach composer", () => {
  it("has one placeholder, a screen-reader label, no floating label and no version", async () => {
    const { CoachComposer } = await import("../components/coach/CoachComposer");
    const html = renderToStaticMarkup(
      React.createElement(CoachComposer, {
        onSendMessage: async () => {},
        loading: false,
        habits: [],
        hasMessages: true,
      })
    );

    assert.ok(html.includes('placeholder="Message your coach"'));
    assert.ok(html.includes('aria-label="Message your coach"'));
    assert.equal(html.includes("Message your OneDay Coach"), false);
    assert.equal(html.includes("<label"), false, "the chat box has no floating label");
    assert.equal(html.includes("v2.5"), false);
    assert.equal(html.includes("Next:"), false, "suggestion chips have no Next label");
    const source = readFileSync(join(SRC, "components/coach/CoachComposer.tsx"), "utf8");
    assert.equal(/\bStar\b/.test(source), false, "no star icon in suggestion chips");
    assert.ok(html.includes("keyboard-hint"), "keyboard hint is hidden on touch with CSS");
    assert.ok(source.includes("items-center gap-2"), "the send button shares the text centre");
    assert.ok(source.includes("pl-3"), "the composer has about 16px left padding");
    assert.ok(source.includes("leading-[24px]"), "the placeholder sits at the vertical centre");
  });

  it("shows a plain Suggestions heading with Tap to start and no lone star", async () => {
    const { CoachEmptyState } = await import("../components/coach/CoachEmptyState");
    const html = renderToStaticMarkup(
      React.createElement(CoachEmptyState, {
        user: null,
        habits: [],
        onSelectPrompt: () => {},
      })
    );
    assert.ok(html.includes("Suggestions"));
    assert.ok(html.includes("Tap to start"));
    assert.equal(html.includes("Suggested Habits"), false);
    const source = readFileSync(join(SRC, "components/coach/CoachEmptyState.tsx"), "utf8");
    assert.equal(/\bStar\b/.test(source), false, "the suggestion list has no star icon");
  });
});

describe("Coach screen tidy-up", () => {
  it("header shows the logo bar and OneDay Coach in normal case", async () => {
    const { CoachHeader } = await import("../components/coach/CoachHeader");
    const html = renderToStaticMarkup(
      React.createElement(CoachHeader, {
        activeTitle: "Morning plan",
        isDesktopSidebarOpen: true,
        onToggleMobileDrawer: () => {},
        onToggleDesktopSidebar: () => {},
        onNewChat: () => {},
        onClearChat: () => {},
        onDeleteChat: () => {},
        hasActiveSession: true,
        chatLoading: false,
      })
    );

    assert.ok(html.includes("OneDay Coach"));
    assert.equal(html.includes("ONE DAY COACH"), false);
    assert.ok(html.includes(BAR_PATH), "logo bar replaces the sparkle avatar");
    assert.equal(html.includes(SPARKLE_PATH), false);
    assert.ok(html.includes("text-white"), "the monolith bar is ultra white");
  });

  it("assistant message uses the logo bar and normal-case OneDay Coach", async () => {
    const { CoachMessageItem } = await import("../components/coach/CoachMessageItem");
    const origUseSyncExternalStore = React.useSyncExternalStore;
    (React as any).useSyncExternalStore = (_subscribe: any, getSnapshot: () => any) => getSnapshot();
    try {
      const html = renderToStaticMarkup(
        React.createElement(CoachMessageItem, {
          message: {
            id: "a1",
            role: "assistant",
            content: "Start with one small step.",
            createdAt: new Date().toISOString(),
          } as any,
          isLast: true,
        })
      );
      assert.ok(html.includes("OneDay Coach"));
      assert.ok(html.includes(BAR_PATH));
      assert.equal(html.includes(SPARKLE_PATH), false);
    } finally {
      (React as any).useSyncExternalStore = origUseSyncExternalStore;
    }
  });

  it("drawer rename field reserves space for its floating label", () => {
    const source = readFileSync(
      join(SRC, "components/coach/CoachHistoryDrawer.tsx"),
      "utf8"
    );
    assert.equal(source.includes('inputClassName="min-h-[40px] py-1 text-13"'), false);
    assert.ok(source.includes('inputClassName="min-h-[44px] pb-1 pt-4 text-13"'));
  });
});
