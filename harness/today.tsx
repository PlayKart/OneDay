// Local harness for the Today screen.
//
// Open /harness/today.html?state=default at 320, 360 or 412px wide.
// It renders the real DashboardScreen inside MainLayout with store state set
// for each state, so screenshots and the overflow report use the shipping
// components and styles.
//
// ?state=default | all-done | empty | rest | loading | error | frozen | saving
// Add &mock=1 to send completion, undo, starter-habit creation and mindset
// calls to a mocked successful API.
// Optional: &habits=0|1|4|10, &longname=1, &longquote=1, &mindset=ai,
// &longtitle=1, &notitle=1

import React from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import "../src/components/index.css";
import { DashboardScreen } from "../src/components/screens/DashboardScreen";
import { MainLayout } from "../src/components/MainLayout";
import { useStore } from "../src/store/useStore";
import { auth } from "../src/lib/firebase";
import { apiClient } from "../src/api/client";
import { syncService } from "../src/services/syncService";
import { ParentalAccessProvider } from "../src/components/parental/ParentalAccessContext";

const params = new URLSearchParams(window.location.search);
const state = params.get("state") || "default";
const mockApi = params.get("mock") === "1";
const longName = params.get("longname") === "1";
const longQuote = params.get("longquote") === "1";
const aiProof = params.get("mindset") === "ai";
const longTitle = params.get("longtitle") === "1";
const noTitle = params.get("notitle") === "1";
const lockFeature = params.get("lock"); // "coach" or "habits", for parental-allowlist checks
const habitCountParam = params.get("habits");
const habitCount =
  habitCountParam === null ? 4 : Math.max(0, parseInt(habitCountParam, 10) || 0);

const HABIT_POOL = [
  {
    id: "h2",
    name: "Workout",
    completedToday: false,
    completedDates: [],
    repeatType: "every_day",
    difficulty: "Hard",
    notes: "Push day. Warm up for five minutes first.",
    icon: "dumbbell",
    category: "Health & Fitness",
    currentStreak: 5,
  },
  {
    id: "h3",
    name: "Walk after lunch",
    completedToday: false,
    completedDates: [],
    repeatType: "every_day",
    difficulty: "Easy",
    notes: "",
    icon: "footprints",
    category: "Health & Fitness",
    currentStreak: 0,
  },
  {
    id: "h4",
    name: "Meditate for ten minutes",
    completedToday: false,
    completedDates: [],
    repeatType: "every_day",
    difficulty: "Medium",
    notes: "",
    icon: "brain",
    category: "Mindfulness",
    currentStreak: 3,
  },
  {
    id: "h1",
    name: "Read 20 pages",
    completedToday: true,
    completedDates: [],
    repeatType: "every_day",
    difficulty: "Easy",
    notes: "",
    icon: "book",
    category: "Learning",
    currentStreak: 12,
  },
];

const EXTRA_HABITS = [
  { name: "Stretch for five minutes", difficulty: "Easy", icon: "footprints", category: "Health & Fitness" },
  { name: "Drink a glass of water", difficulty: "Easy", icon: "drop", category: "Health" },
  { name: "Journal for five minutes", difficulty: "Medium", icon: "book", category: "Learning" },
  { name: "No phone after ten", difficulty: "Hard", icon: "moon", category: "Mindfulness" },
  { name: "Sleep by eleven", difficulty: "Medium", icon: "moon", category: "Health & Fitness" },
  { name: "Plan tomorrow", difficulty: "Easy", icon: "book", category: "Productivity" },
];

function buildHabits(count: number) {
  if (count <= 0) return [];
  const base = HABIT_POOL.slice(0, Math.min(count, HABIT_POOL.length));
  const extras = EXTRA_HABITS.slice(0, Math.max(0, count - base.length)).map((h, i) => ({
    id: `x${i + 1}`,
    ...h,
    completedToday: false,
    completedDates: [],
    repeatType: "every_day",
    notes: "",
    currentStreak: 0,
  }));
  return [...base, ...extras].slice(0, count);
}

const baseHabits = buildHabits(habitCount);

// The backend sends titles in uppercase. The Today header shows them in
// sentence case.
const fixtureTitle = noTitle
  ? ""
  : longTitle
  ? "FOUNDER OF SELF AND DISCIPLINE INCARNATE"
  : "NEWCOMER";

const baseUser = {
  id: "demo-user",
  name: longName ? "Alexanderthegreat" : "Alex",
  xp: 1240,
  level: 4,
  levelProgress: 62,
  streak: 12,
  currentStreak: 12,
  longestStreak: 21,
  equippedTitle: fixtureTitle,
};

const firstDayUser = {
  id: "demo-user",
  name: longName ? "Alexanderthegreat" : "Alex",
  xp: 0,
  level: 1,
  levelProgress: 0,
  streak: 0,
  currentStreak: 0,
  longestStreak: 0,
  equippedTitle: fixtureTitle,
};

const MINDSET_DEFAULT =
  "You don't need a perfect week. You need the next honest ten minutes.";
const MINDSET_LONG =
  "You do not need a perfect week. You need the next honest ten minutes, repeated until the work becomes who you are and the standard becomes the floor you refuse to drop below.";
const mindsetQuote = longQuote ? MINDSET_LONG : MINDSET_DEFAULT;

const MOCK_TOKEN =
  "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIiLCJpYXQiOjE3MDAwMDAwMDB9.c2ln";
const mockFirebaseUser = { uid: "demo-user", getIdToken: async () => MOCK_TOKEN };

const freezeUntil = new Date(Date.now() + 2.5 * 24 * 60 * 60 * 1000).toISOString();
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const restDayName = WEEKDAYS[(new Date().getDay() + 1) % 7];

function statePatch() {
  switch (state) {
    case "all-done":
      return {
        user: baseUser,
        habits: baseHabits.map((h) => ({ ...h, completedToday: true })),
        loading: false,
        profileSynced: true,
        backendError: null,
      };
    case "empty":
      return { user: firstDayUser, habits: [], loading: false, profileSynced: true, backendError: null };
    case "rest":
      return {
        user: baseUser,
        habits: baseHabits.map((h) => ({ ...h, repeatType: "custom_days", customDays: [restDayName] })),
        loading: false,
        profileSynced: true,
        backendError: null,
      };
    case "loading":
      return { user: firstDayUser, habits: [], loading: true, profileSynced: false, backendError: null };
    case "error":
      // The account sync failed, so no streak or level values have loaded.
      return {
        user: { id: baseUser.id, name: baseUser.name },
        habits: [],
        loading: false,
        profileSynced: true,
        backendError: "SYNC_UNAVAILABLE",
      };
    case "frozen":
      return {
        user: { ...baseUser, freeze_until: freezeUntil, freeze_count: 2 },
        habits: baseHabits,
        loading: false,
        profileSynced: true,
        backendError: null,
      };
    case "saving":
      return {
        user: baseUser,
        habits: baseHabits,
        loading: false,
        profileSynced: true,
        backendError: null,
        pendingHabitIds: new Set(["h2"]),
      };
    default:
      return { user: baseUser, habits: baseHabits, loading: false, profileSynced: true, backendError: null };
  }
}

localStorage.removeItem("oneday_campaign_dismissed");

// The real store boots Firebase auth on import and resets the user. Keep the
// harness state pinned so each screen state stays on screen.
const pinMockAuth = mockApi && state !== "error" && state !== "loading";
const patch = {
  activeTab: "dashboard",
  ...statePatch(),
  ...(pinMockAuth ? { firebaseUser: mockFirebaseUser } : {}),
} as any;

let apiXp = baseUser.xp;
let apiStreak = baseUser.currentStreak;
let mockHabits = baseHabits.map((h) => ({ ...h, completedDates: [...(h.completedDates || [])] }));

const mockResponse = (config: any, data: any) => ({
  status: 200,
  statusText: "OK",
  headers: {},
  config,
  data,
});

if (mockApi) {
  if (pinMockAuth) (auth as any).currentUser = mockFirebaseUser;
  // Keep the sync status pill hidden in the harness so it never covers content
  // during screenshots. The fixture state still pins the visible screen.
  (syncService as any).getState = () => ({
    status: "idle",
    lastSyncedAt: null,
    errorMessage: null,
    pendingCount: 0,
  });
  apiClient.defaults.adapter = async (config: any) => {
    const url = String(config.url);
    const method = String(config.method || "get").toLowerCase();

    if (method === "get" && url === "/api/mindset") {
      return mockResponse(
        config,
        aiProof ? { quote: mindsetQuote, aiGenerated: true } : { quote: mindsetQuote }
      );
    }

    if (method === "post" && url === "/api/habit") {
      const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data || {};
      const created = {
        ...body,
        id: `mock-${mockHabits.length + 1}`,
        completedToday: false,
        completedDates: [],
        currentStreak: 0,
      };
      mockHabits = [...mockHabits, created];
      window.dispatchEvent(new CustomEvent("harness-api", { detail: { url, habitName: created.name } }));
      return mockResponse(config, { success: true, habit: created });
    }

    if (method === "get" && url === "/api/habits") {
      return mockResponse(config, { success: true, habits: mockHabits });
    }

    if (method === "post" && (url === "/api/complete" || url === "/api/undo")) {
      const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data || {};
      if (url === "/api/complete") {
        apiXp += 10;
        apiStreak += 1;
      } else {
        apiXp = Math.max(0, apiXp - 10);
        apiStreak = Math.max(0, apiStreak - 1);
      }
      const user = {
        id: baseUser.id,
        name: baseUser.name,
        xp: apiXp,
        level: baseUser.level,
        levelProgress: baseUser.levelProgress,
        streak: apiStreak,
        currentStreak: apiStreak,
        longestStreak: baseUser.longestStreak,
      };
      window.dispatchEvent(new CustomEvent("harness-api", { detail: { url, habitId: body.habitId } }));
      return mockResponse(config, { success: true, habitId: body.habitId, ...user, user });
    }
    throw new Error(`Unexpected request: ${config.method} ${url}`);
  };
}

let applying = false;
const applyPatch = () => {
  const s: any = useStore.getState();
  // In mock mode, only restore the fixture after an auth reset. Never
  // overwrite habits or user values that a completion, undo or create just changed.
  if (mockApi && s.user !== null) return;
  const differs = Object.keys(patch).some((key) => s[key] !== patch[key]);
  if (!differs || applying) return;
  applying = true;
  useStore.setState(patch);
  applying = false;
};
useStore.subscribe(applyPatch);
applyPatch();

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

const parentalSnapshot = lockFeature
  ? ({
      status: "approved",
      ageBand: "minor",
      isMinor: true,
      consentRequired: true,
      features: {
        ai_coach: lockFeature !== "coach",
        habits: lockFeature !== "habits",
      },
    } as any)
  : null;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <ParentalAccessProvider snapshot={parentalSnapshot}>
        <MainLayout>
          <DashboardScreen />
        </MainLayout>
      </ParentalAccessProvider>
    </MotionConfig>
    <OverflowReport />
  </React.StrictMode>
);
