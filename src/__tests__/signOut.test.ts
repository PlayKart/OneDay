import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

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
if (typeof (globalThis as any).sessionStorage === "undefined") {
  (globalThis as any).sessionStorage = new MemoryStorage();
}

const SAMPLE_JWT =
  "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ0ZXN0LXVzZXIiLCJpYXQiOjE3MDAwMDAwMDB9.c2ln";

describe("Real sign-out", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("sends the exact guest confirmation copy", async () => {
    const { GUEST_CONFIRM_MESSAGE } = await import("../services/signOutService");
    assert.equal(
      GUEST_CONFIRM_MESSAGE,
      "You're using a guest account. Signing out means you can't get it back."
    );
  });

  it("signs out a Google account: backend logout, Firebase end, cache clear, landing route", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const { useStore } = await import("../store/useStore");
    const { performSignOut, isGuestSession, BACKEND_LOGOUT_PATH } = await import(
      "../services/signOutService"
    );

    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    const calls: Array<{ url: string; method: string }> = [];

    (auth as any).currentUser = {
      uid: "google-user-1",
      email: "person@example.com",
      isAnonymous: false,
      providerData: [{ providerId: "google.com" }],
      getIdToken: async () => SAMPLE_JWT,
    };

    useStore.setState({
      firebaseUser: (auth as any).currentUser,
      user: { id: "google-user-1", name: "Person", email: "person@example.com" } as any,
      habits: [{ id: "h1", name: "Run" }] as any,
      chatSessions: [{ id: "s1" }] as any,
      activeTab: "settings",
      profileSynced: true,
    });

    apiClient.defaults.adapter = async (config: any) => {
      calls.push({ url: String(config.url), method: String(config.method || "get").toLowerCase() });
      return { status: 200, statusText: "OK", headers: {}, config, data: { success: true } };
    };

    localStorage.setItem("oneday_firebase_token", SAMPLE_JWT);
    localStorage.setItem("oneday_cached_chat_sessions", "[]");
    localStorage.setItem("oneday_mindset_current", "quote");
    localStorage.setItem("oneday_onboarded_google-user-1", "true");
    localStorage.setItem("oneday_intro_seen_google-user-1", "true");
    localStorage.setItem("oneday_tour_completed_v2_google-user-1", "true");
    localStorage.setItem("oneday_seen_titles_google-user-1", "[]");
    localStorage.setItem("oneday_policy_accepted_v1", "true");
    sessionStorage.setItem("oneday_session_only", "1");

    let firebaseEnded = false;
    let navigatedTo = "";
    try {
      const result = await performSignOut({
        timeoutMs: 500,
        signOutFirebase: async () => {
          firebaseEnded = true;
          (auth as any).currentUser = null;
        },
        navigateToLanding: () => {
          navigatedTo = "/landing";
        },
      });

      assert.equal(result.backendConfirmed, true);
      assert.equal(result.signedOutLocally, true);
      assert.equal(firebaseEnded, true);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, BACKEND_LOGOUT_PATH);
      assert.equal(calls[0].method, "post");
      assert.equal(navigatedTo, "/landing");

      // Stored token, user data and caches are cleared.
      assert.equal(localStorage.getItem("oneday_firebase_token"), null);
      assert.equal(localStorage.getItem("oneday_cached_chat_sessions"), null);
      assert.equal(localStorage.getItem("oneday_mindset_current"), null);
      assert.equal(localStorage.getItem("oneday_onboarded_google-user-1"), null);
      assert.equal(localStorage.getItem("oneday_intro_seen_google-user-1"), null);
      assert.equal(localStorage.getItem("oneday_tour_completed_v2_google-user-1"), null);
      assert.equal(localStorage.getItem("oneday_seen_titles_google-user-1"), null);
      assert.equal(sessionStorage.getItem("oneday_session_only"), null);
      // Non-account preferences stay.
      assert.equal(localStorage.getItem("oneday_policy_accepted_v1"), "true");

      // In-memory user data is cleared.
      const state = useStore.getState();
      assert.equal(state.firebaseUser, null);
      assert.equal(state.user, null);
      assert.equal(state.habits.length, 0);
      assert.equal(state.chatSessions.length, 0);
      assert.equal(state.activeTab, "dashboard");
      assert.equal(isGuestSession({ uid: "google-user-1", providerData: [{ providerId: "google.com" }] }, null), false);
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });

  it("signs out a guest even when the backend logout call fails", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const { useStore } = await import("../store/useStore");
    const { performSignOut, isGuestSession } = await import("../services/signOutService");

    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    let backendCalls = 0;

    (auth as any).currentUser = {
      uid: "guest-uid-9",
      email: "guest-uid-9@oneday.local",
      isAnonymous: true,
      providerData: [{ providerId: "anonymous" }],
      getIdToken: async () => SAMPLE_JWT,
    };

    useStore.setState({
      firebaseUser: (auth as any).currentUser,
      user: { id: "guest-uid-9", name: "Guest User", email: "guest-uid-9@oneday.local" } as any,
      habits: [{ id: "h1", name: "Walk" }] as any,
      activeTab: "settings",
      profileSynced: true,
    });

    apiClient.defaults.adapter = async (config: any) => {
      backendCalls += 1;
      const error: any = new Error("Server down");
      error.config = config;
      error.response = { status: 500, statusText: "Server Error", headers: {}, config, data: {} };
      throw error;
    };

    localStorage.setItem("oneday_firebase_token", SAMPLE_JWT);
    localStorage.setItem("oneday_onboarded_guest-uid-9", "true");

    let firebaseEnded = false;
    let navigated = false;
    try {
      assert.equal(
        isGuestSession((auth as any).currentUser, useStore.getState().user),
        true
      );

      const result = await performSignOut({
        timeoutMs: 300,
        signOutFirebase: async () => {
          firebaseEnded = true;
          (auth as any).currentUser = null;
        },
        navigateToLanding: () => {
          navigated = true;
        },
      });

      // Backend failed, but the device still signs out.
      assert.equal(result.backendConfirmed, false);
      assert.equal(result.signedOutLocally, true);
      assert.equal(backendCalls, 1);
      assert.equal(firebaseEnded, true);
      assert.equal(navigated, true);
      assert.equal(localStorage.getItem("oneday_firebase_token"), null);
      assert.equal(localStorage.getItem("oneday_onboarded_guest-uid-9"), null);

      const state = useStore.getState();
      assert.equal(state.firebaseUser, null);
      assert.equal(state.user, null);
      assert.equal(state.habits.length, 0);
      assert.equal(state.activeTab, "dashboard");
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });

  it("signs out a guest promptly when the backend logout call is slow", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const { useStore } = await import("../store/useStore");
    const { performSignOut } = await import("../services/signOutService");

    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;

    (auth as any).currentUser = {
      uid: "guest-slow-1",
      isAnonymous: true,
      providerData: [{ providerId: "anonymous" }],
      getIdToken: async () => SAMPLE_JWT,
    };
    useStore.setState({
      firebaseUser: (auth as any).currentUser,
      user: { id: "guest-slow-1", name: "Guest User" } as any,
      activeTab: "settings",
    });

    apiClient.defaults.adapter = () => new Promise(() => {});

    let firebaseEnded = false;
    let navigated = false;
    try {
      const startedAt = Date.now();
      const result = await performSignOut({
        timeoutMs: 40,
        signOutFirebase: async () => {
          firebaseEnded = true;
          (auth as any).currentUser = null;
        },
        navigateToLanding: () => {
          navigated = true;
        },
      });
      const elapsed = Date.now() - startedAt;

      assert.equal(result.backendConfirmed, false);
      assert.equal(result.signedOutLocally, true);
      assert.equal(firebaseEnded, true);
      assert.equal(navigated, true);
      assert.ok(elapsed < 1000, `Expected prompt sign-out, took ${elapsed}ms`);
      assert.equal(useStore.getState().user, null);
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });

  it("asks a guest to confirm before sign-out", async () => {
    const { auth } = await import("../lib/firebase");
    const { useSignOutPromptStore, requestSignOut } = await import(
      "../store/signOutPromptStore"
    );

    const originalUser = auth.currentUser;
    (auth as any).currentUser = {
      uid: "guest-confirm-1",
      isAnonymous: true,
      providerData: [{ providerId: "anonymous" }],
      getIdToken: async () => SAMPLE_JWT,
    };
    try {
      useSignOutPromptStore.getState().closeGuestPrompt();
      requestSignOut();
      assert.equal(useSignOutPromptStore.getState().guestPromptOpen, true);
      useSignOutPromptStore.getState().closeGuestPrompt();
      assert.equal(useSignOutPromptStore.getState().guestPromptOpen, false);
    } finally {
      (auth as any).currentUser = originalUser;
      useSignOutPromptStore.getState().closeGuestPrompt();
    }
  });
});
