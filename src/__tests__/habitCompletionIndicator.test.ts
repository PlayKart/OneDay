import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

if (typeof (globalThis as any).localStorage === "undefined") {
  (globalThis as any).localStorage = new MemoryStorage();
}

function buttonMarkup(html: string, ariaLabel: string): string {
  const marker = `aria-label="${ariaLabel}"`;
  const labelIndex = html.indexOf(marker);
  assert.notEqual(labelIndex, -1, `missing button with ${marker}`);
  const start = html.lastIndexOf("<button", labelIndex);
  const end = html.indexOf("</button>", labelIndex);
  assert.ok(start !== -1 && end !== -1, `could not isolate button with ${marker}`);
  return html.slice(start, end + "</button>".length);
}

describe("Habit completion indicators", () => {
  it("Today habit list shows no tick on a habit that is not done, and a tick on a done habit", async () => {
    const { HabitList } = await import("../components/HabitList");
    const { useStore } = await import("../store/useStore");

    const origUseSyncExternalStore = React.useSyncExternalStore;
    (React as any).useSyncExternalStore = (_subscribe: any, getSnapshot: () => any) => getSnapshot();

    useStore.setState({
      user: null,
      loading: false,
      profileSynced: true,
      habits: [
        {
          id: "not-done-1",
          name: "Read",
          completedToday: false,
          completedDates: [],
          repeatType: "every_day",
          difficulty: "easy",
          notes: "",
          icon: "book",
          category: "Learning",
        },
        {
          id: "done-1",
          name: "Walk",
          completedToday: true,
          completedDates: [],
          repeatType: "every_day",
          difficulty: "easy",
          notes: "",
          icon: "footprints",
          category: "Health & Fitness",
        },
      ] as any,
      pendingHabitIds: new Set<string>(),
    });

    try {
      const html = renderToStaticMarkup(React.createElement(HabitList));

      const undone = buttonMarkup(html, "Mark Read as done");
      assert.equal(undone.includes("<svg"), false, "undone habit must show an empty circle without a tick");

      const done = buttonMarkup(html, "Walk. Done. Tap to undo.");
      assert.ok(done.includes("<svg"), "done habit must show the filled tick");
    } finally {
      (React as any).useSyncExternalStore = origUseSyncExternalStore;
    }
  });

  it("Habit week strip status dot shows a tick only for done days", async () => {
    const { StatusDot } = await import("../components/screens/HabitsScreen");

    const undoneHtml = renderToStaticMarkup(
      React.createElement(StatusDot, { status: "today" as any })
    );
    assert.equal(undoneHtml.includes("<svg"), false, "undone day must not show a tick");

    const doneHtml = renderToStaticMarkup(
      React.createElement(StatusDot, { status: "done" as any })
    );
    assert.ok(doneHtml.includes("<svg"), "done day must show a tick");
  });
});
