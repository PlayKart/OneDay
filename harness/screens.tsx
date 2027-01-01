// Local harness for screens without their own file.
//
// Open /harness/screens.html?screen=coach | settings | profile | landing at
// 320, 360 or 412px wide. It renders the real screen with seeded store state
// and a mocked API, so screenshots use the shipping components and styles.

import React from "react";
import { createRoot } from "react-dom/client";
import "../src/components/index.css";
import { CoachScreen } from "../src/components/screens/CoachScreen";
import { SettingsScreen } from "../src/components/screens/SettingsScreen";
import { ProfileScreen } from "../src/components/screens/ProfileScreen";
import { LandingScreen } from "../src/components/screens/LandingScreen";
import { MainLayout } from "../src/components/MainLayout";
import { useStore } from "../src/store/useStore";
import { auth } from "../src/lib/firebase";
import { apiClient } from "../src/api/client";
import { syncService } from "../src/services/syncService";

const params = new URLSearchParams(window.location.search);
const screen = params.get("screen") || "settings";
const state = params.get("state") || "empty";
const thinkingMessages = [
  {
    id: "user-demo",
    sessionId: "demo-session",
    role: "user" as const,
    content: "Help me plan my morning.",
    createdAt: new Date().toISOString(),
  },
  {
    id: "assistant-demo",
    sessionId: "demo-session",
    role: "assistant" as const,
    content: "...",
    createdAt: new Date().toISOString(),
    isStreaming: true,
  },
];

const baseUser = {
  id: "demo-user",
  name: "Alex",
  email: "alex@example.com",
  xp: 1240,
  level: 4,
  levelProgress: 62,
  streak: 12,
  currentStreak: 12,
  longestStreak: 21,
  equippedTitle: "",
  dob: "1996-04-12",
  gender: "Prefer not to say",
  hobbies: ["Reading", "Coding"],
  favouriteSports: ["Running"],
  improvement_focus: ["fitness", "focus"],
  why_oneday: "Build a steadier routine.",
  onboardingComplete: true,
};

const MOCK_TOKEN =
  "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIiLCJpYXQiOjE3MDAwMDAwMDB9.c2ln";
const mockFirebaseUser = {
  uid: "demo-user",
  email: "alex@example.com",
  displayName: "Alex",
  photoURL: null,
  getIdToken: async () => MOCK_TOKEN,
};

(auth as any).currentUser = mockFirebaseUser;
(syncService as any).getState = () => ({
  status: "idle",
  lastSyncedAt: null,
  errorMessage: null,
  pendingCount: 0,
});

const mockResponse = (config: any, data: any) => ({
  status: 200,
  statusText: "OK",
  headers: {},
  config,
  data,
});

apiClient.defaults.adapter = async (config: any) => {
  const url = String(config.url);
  if (url.startsWith("/api/users")) return mockResponse(config, { success: true, user: baseUser });
  if (url.startsWith("/api/conversations")) {
    return mockResponse(config, { success: true, conversations: [] });
  }
  if (url.startsWith("/api/habits")) return mockResponse(config, { success: true, habits: [] });
  return mockResponse(config, { success: true, user: baseUser, habits: [], conversations: [] });
};

useStore.setState({
  initialized: true,
  firebaseUser: mockFirebaseUser as any,
  user: baseUser as any,
  habits: [],
  loading: false,
  profileSynced: true,
  backendError: null,
  chatSessions: state === "thinking" ? [{ id: "demo-session", title: "Morning plan", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }] : [],
  chatMessages: state === "thinking" ? thinkingMessages : [],
  activeChatId: state === "thinking" ? "demo-session" : null,
  chatLoading: state === "thinking",
  sessionsLoading: false,
  activeTab: screen === "coach" ? "coach" : screen === "settings" ? "settings" : "dashboard",
} as any);

function Screen() {
  if (screen === "landing") {
    return <LandingScreen onLoginSuccess={() => {}} />;
  }
  if (screen === "coach") {
    return (
      <div className="h-[100dvh] bg-bg text-text">
        <MainLayout>
          <CoachScreen />
        </MainLayout>
      </div>
    );
  }
  if (screen === "profile") {
    return (
      <div className="min-h-[100dvh] overflow-y-auto bg-bg text-text">
        <ProfileScreen onBack={() => {}} />
      </div>
    );
  }
  return (
    <div className="h-[100dvh] bg-bg text-text">
      <MainLayout>
        <SettingsScreen />
      </MainLayout>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Screen />
  </React.StrictMode>
);
