// Local harness for the Habits screen.
//
// Open /harness/habits.html?state=default at 320, 360 or 412px wide.
// It renders the real HabitsScreen inside MainLayout with store state set for
// each state, so screenshots and the overflow report use the shipping
// components and styles.
//
// ?state=default | empty | frozen | analytics
// Optional: &panel=note | note-empty | new
// Add &mock=1 to send completion, undo, create, edit and delete to a mocked API.

import React from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import "../src/components/index.css";
import { HabitsScreen } from "../src/components/screens/HabitsScreen";
import { MainLayout } from "../src/components/MainLayout";
import { useStore } from "../src/store/useStore";
import { auth } from "../src/lib/firebase";
import { apiClient } from "../src/api/client";
import { syncService } from "../src/services/syncService";

const params = new URLSearchParams(window.location.search);
const state = params.get("state") || "default";
const panel = params.get("panel");
const mockApi = params.get("mock") === "1";

function localDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Monday of the current week.
const todayDow = (new Date().getDay() + 6) % 7;
const mondayOffset = -todayDow;
const todayStr = localDate();

function thisWeek(days: number[]): string[] {
  return days
    .map((i) => localDate(mondayOffset + i))
    .filter((d) => d <= todayStr);
}

const baseHabits = [
  {
    id: "h1",
    name: "Read 2 pages",
    completedToday: false,
    completedDates: thisWeek([0, 1, 2, 3, 4, 5]),
    repeatType: "every_day",
    difficulty: "Easy",
    notes: "Chapter 4 tonight. Put the phone in the other room first.",
    icon: "book",
    category: "Learning",
    currentStreak: 12,
    bestStreak: 21,
    createdAt: localDate(-75),
  },
  {
    id: "h2",
    name: "Workout",
    completedToday: false,
    completedDates: thisWeek([0, 2, 3, 4]),
    repeatType: "weekdays",
    difficulty: "Hard",
    notes: "",
    icon: "dumbbell",
    category: "Health & Fitness",
    currentStreak: 4,
    bestStreak: 9,
    createdAt: localDate(-45),
  },
  {
    id: "h3",
    name: "Walk after lunch",
    completedToday: false,
    completedDates: thisWeek([0, 1, 3, 4]),
    repeatType: "every_day",
    difficulty: "Medium",
    notes: "",
    icon: "footprints",
    category: "Health & Fitness",
    currentStreak: 2,
    bestStreak: 6,
    createdAt: localDate(-30),
  },
];

// Fill out real history for the analytics view.
const analyticsHabits = baseHabits.map((habit, index) => {
  const completed = new Set<string>(habit.completedDates);
  for (let i = 1; i <= 28; i += 1) {
    const date = localDate(-i);
    const d = new Date(date + "T12:00:00");
    const day = d.getDay();
    const scheduled =
      habit.repeatType === "every_day" ||
      (habit.repeatType === "weekdays" && day >= 1 && day <= 5);
    if (!scheduled) continue;
    if (index === 0 && i % 5 !== 0) completed.add(date);
    if (index === 1 && i % 2 === 0) completed.add(date);
    if (index === 2 && i % 3 !== 0) completed.add(date);
  }
  return { ...habit, completedDates: Array.from(completed).sort() };
});

const baseUser = {
  id: "demo-user",
  name: "Alex",
  xp: 1240,
  level: 4,
  levelProgress: 62,
  streak: 12,
  currentStreak: 12,
  longestStreak: 21,
  equippedTitle: "",
};

const newUser = {
  id: "demo-user",
  name: "Alex",
  xp: 0,
  level: 1,
  levelProgress: 0,
  streak: 0,
  currentStreak: 0,
  longestStreak: 0,
  equippedTitle: "",
};

const freezeUntil = new Date(Date.now() + 2.5 * 24 * 60 * 60 * 1000).toISOString();

function statePatch() {
  switch (state) {
    case "empty":
      return { user: newUser, habits: [], loading: false, profileSynced: true, backendError: null };
    case "frozen":
      return {
        user: { ...baseUser, freeze_until: freezeUntil, freeze_count: 2 },
        habits: baseHabits,
        loading: false,
        profileSynced: true,
        backendError: null,
      };
    case "analytics":
      return {
        user: baseUser,
        habits: analyticsHabits,
        loading: false,
        profileSynced: true,
        backendError: null,
      };
    default:
      return {
        user: baseUser,
        habits: baseHabits,
        loading: false,
        profileSynced: true,
        backendError: null,
      };
  }
}

const MOCK_TOKEN =
  "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIiLCJpYXQiOjE3MDAwMDAwMDB9.c2ln";
const mockFirebaseUser = { uid: "demo-user", getIdToken: async () => MOCK_TOKEN };

const patch = {
  activeTab: "habits",
  ...statePatch(),
  ...(mockApi ? { firebaseUser: mockFirebaseUser } : {}),
} as any;

let mockHabits = statePatch().habits.map((h: any) => ({
  ...h,
  completedDates: [...(h.completedDates || [])],
}));

const mockResponse = (config: any, data: any) => ({
  status: 200,
  statusText: "OK",
  headers: {},
  config,
  data,
});

if (mockApi) {
  (auth as any).currentUser = mockFirebaseUser;
  (syncService as any).getState = () => ({
    status: "idle",
    lastSyncedAt: null,
    errorMessage: null,
    pendingCount: 0,
  });
  apiClient.defaults.adapter = async (config: any) => {
    const url = String(config.url);
    const method = String(config.method || "get").toLowerCase();
    const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data || {};

    if (method === "get" && url === "/api/habits") {
      return mockResponse(config, { success: true, habits: mockHabits });
    }
    if (method === "get" && url.startsWith("/api/habit")) {
      const id = url.split("/").pop();
      const found = mockHabits.find((h: any) => h.id === id) || mockHabits[0];
      return mockResponse(config, { success: true, habit: found });
    }
    if (method === "post" && url === "/api/habit") {
      const created = {
        ...body,
        id: `mock-${mockHabits.length + 1}`,
        completedToday: false,
        completedDates: [],
        currentStreak: 0,
        createdAt: new Date().toISOString(),
      };
      mockHabits = [...mockHabits, created];
      window.dispatchEvent(new CustomEvent("harness-api", { detail: { url, habitName: created.name } }));
      return mockResponse(config, { success: true, habit: created });
    }
    if (method === "put" && url === "/api/habit") {
      const id = body.id || body.habitId;
      mockHabits = mockHabits.map((h: any) => (h.id === id ? { ...h, ...body } : h));
      return mockResponse(config, { success: true, habit: mockHabits.find((h: any) => h.id === id) });
    }
    if (method === "delete" && url.startsWith("/api/habit/")) {
      const id = url.split("/").pop();
      mockHabits = mockHabits.filter((h: any) => h.id !== id);
      return mockResponse(config, { success: true });
    }
    if (method === "post" && (url === "/api/complete" || url === "/api/undo")) {
      const habitId = body.habitId;
      const today = localDate();
      mockHabits = mockHabits.map((h: any) => {
        if (h.id !== habitId) return h;
        const dates = new Set<string>(h.completedDates || []);
        if (url === "/api/complete") {
          dates.add(today);
          h.completedToday = true;
        } else {
          dates.delete(today);
          h.completedToday = false;
        }
        return { ...h, completedDates: Array.from(dates).sort() };
      });
      const user = {
        ...baseUser,
        streak: baseUser.currentStreak + (url === "/api/complete" ? 1 : -1),
        currentStreak: baseUser.currentStreak + (url === "/api/complete" ? 1 : -1),
      };
      window.dispatchEvent(new CustomEvent("harness-api", { detail: { url, habitId } }));
      return mockResponse(config, { success: true, habitId, ...user, user });
    }
    throw new Error(`Unexpected request: ${config.method} ${url}`);
  };
}

let applying = false;
const applyPatch = () => {
  const s: any = useStore.getState();
  if (mockApi && s.user !== null) return;
  const differs = Object.keys(patch).some((key) => s[key] !== patch[key]);
  if (!differs || applying) return;
  applying = true;
  useStore.setState(patch);
  applying = false;
};
useStore.subscribe(applyPatch);
applyPatch();

function autoOpenTarget(): string | null {
  if (panel === "new") return '[data-tour="add-habit-btn"] button';
  if (panel === "note") return '[data-habit-card="h1"] button[aria-label^="Notes for"]';
  if (panel === "note-empty") return '[data-habit-card="h2"] button[aria-label^="Notes for"]';
  if (panel === "analytics" || state === "analytics") return '[role="tab"][data-tour="trends-tab"]';
  return null;
}

function AutoOpen() {
  React.useEffect(() => {
    const selector = autoOpenTarget();
    if (!selector) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(selector) as HTMLElement | null;
      el?.click();
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}

function OverflowReport() {
  const [size, setSize] = React.useState({ scrollWidth: 0, clientWidth: 0 });
  React.useEffect(() => {
    const read = () => {
      const el = document.documentElement;
      setSize({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
    };
    read();
    const timer = window.setTimeout(read, 500);
    window.addEventListener("resize", read);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", read);
    };
  }, []);
  const pass = size.scrollWidth === size.clientWidth;
  return (
    <div
      id="overflow-report"
      data-pass={pass ? "true" : "false"}
      style={{ position: "fixed", left: 0, bottom: 0, zIndex: 9999, font: "12px system-ui", background: "#fff", color: "#000", padding: "2px 6px" }}
    >
      {pass ? "PASS" : "FAIL"} scrollWidth {size.scrollWidth} / clientWidth {size.clientWidth}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <MainLayout>
        <HabitsScreen />
      </MainLayout>
      <AutoOpen />
    </MotionConfig>
    <OverflowReport />
  </React.StrictMode>
);
