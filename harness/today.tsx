// Local harness for the Today screen.
//
// Open /harness/today.html?state=default at 320, 360 or 412px wide.
// It renders the real DashboardScreen inside MainLayout with store state set
// for each state, so screenshots and the overflow report use the shipping
// components and styles.
//
// ?state=default | all-done | empty | rest | loading | error | frozen | saving

import React from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import "../src/components/index.css";
import { DashboardScreen } from "../src/components/screens/DashboardScreen";
import { MainLayout } from "../src/components/MainLayout";
import { useStore } from "../src/store/useStore";

const params = new URLSearchParams(window.location.search);
const state = params.get("state") || "default";

const baseHabits = [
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
];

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

const freezeUntil = new Date(Date.now() + 2.5 * 24 * 60 * 60 * 1000).toISOString();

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
      return { user: baseUser, habits: [], loading: false, profileSynced: true, backendError: null };
    case "rest":
      return {
        user: baseUser,
        habits: baseHabits.map((h) => ({ ...h, repeatType: "custom_days", customDays: ["Monday"] })),
        loading: false,
        profileSynced: true,
        backendError: null,
      };
    case "loading":
      return { user: baseUser, habits: [], loading: true, profileSynced: false, backendError: null };
    case "error":
      return { user: baseUser, habits: [], loading: false, profileSynced: true, backendError: "SYNC_UNAVAILABLE" };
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
const patch = { activeTab: "dashboard", ...statePatch() } as any;
let applying = false;
const applyPatch = () => {
  const s: any = useStore.getState();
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

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <MainLayout>
        <DashboardScreen />
      </MainLayout>
    </MotionConfig>
    <OverflowReport />
  </React.StrictMode>
);
