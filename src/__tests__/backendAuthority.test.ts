import { describe, it } from "node:test";
import assert from "node:assert/strict";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}
if (typeof (globalThis as any).localStorage === "undefined") {
  (globalThis as any).localStorage = new MemoryStorage();
}

describe("Backend authority and account bootstrap", () => {
  it("signs up only for an explicit 409 SIGNUP_REQUIRED code", async () => {
    const { isSignupRequiredConflict } = await import("../services/authSignupService");
    assert.equal(isSignupRequiredConflict({ status: 409, code: "SIGNUP_REQUIRED" }), true);
    assert.equal(isSignupRequiredConflict({ response: { status: 409, data: { error: { code: "SIGNUP_REQUIRED" } } } }), true);
    assert.equal(isSignupRequiredConflict({ status: 409, code: "IDENTITY_LINK_REQUIRED" }), false);
    assert.equal(isSignupRequiredConflict({ status: 409, code: "IDENTITY_CONFLICT" }), false);
    assert.equal(isSignupRequiredConflict({ status: 500, code: "SIGNUP_REQUIRED" }), false);
    assert.equal(isSignupRequiredConflict({ message: "Network Error" }), false);
  });

  it("deduplicates concurrent signup calls and posts the Firebase idToken", async () => {
    const { signupRequiredAccount } = await import("../services/authSignupService");
    let tokenCalls = 0;
    const bodies: Array<{ idToken: string }> = [];
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const token = async () => { tokenCalls += 1; return "firebase-id-token"; };
    const signup = async (body: { idToken: string }) => { bodies.push(body); await pending; };

    const first = signupRequiredAccount("signup-dedupe-test", token, signup);
    const second = signupRequiredAccount("signup-dedupe-test", token, signup);
    await Promise.resolve();
    assert.equal(tokenCalls, 1);
    assert.deepEqual(bodies, [{ idToken: "firebase-id-token" }]);
    finish();
    await Promise.all([first, second]);
    assert.equal(bodies.length, 1);
  });

  it("does not replay a signup POST after an auth failure", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    let calls = 0;
    (auth as any).currentUser = { getIdToken: async () => "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1In0.c2ln" };
    apiClient.defaults.adapter = async (config) => {
      calls += 1;
      const error: any = new Error("Unauthorized");
      error.config = config;
      error.response = { status: 401, statusText: "Unauthorized", headers: {}, config, data: {} };
      throw error;
    };
    try {
      await assert.rejects(apiClient.post("/api/auth/signup", { idToken: "token" }, { _skipAuthRetry: true } as any));
      assert.equal(calls, 1);
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });

  it("uses backend level, levelProgress and title; fallback level uses 50 XP and caps at 1000", async () => {
    const { normalizeUser } = await import("../utils");
    const authoritative = normalizeUser({
      user: { id: "backend-user", xp: 2000, level: 8, levelProgress: 37, title: "Pathfinder", onboarded: true },
    });
    assert.equal(authoritative.level, 8);
    assert.equal(authoritative.levelProgress, 37);
    assert.equal(authoritative.title, "PATHFINDER");

    assert.equal(normalizeUser({ id: "fallback", xp: 1000 }).level, 21);
    assert.equal(normalizeUser({ id: "capped", xp: 1000000 }).level, 1000);
  });

  it("does not treat a cached onboarded user as a successful profile fetch", async () => {
    const { userService } = await import("../services/userService");
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const { useStore } = await import("../store/useStore");
    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    const originalStoreUser = useStore.getState().user;
    (auth as any).currentUser = { uid: "cached-profile", getIdToken: async () => "token" };
    useStore.setState({ user: { id: "cached-profile", name: "Cached", onboarded: true } as any });
    apiClient.defaults.adapter = async (config) => {
      const error: any = new Error("profile unavailable");
      error.config = config;
      error.response = { status: 503, statusText: "Unavailable", headers: {}, config, data: {} };
      throw error;
    };
    try {
      await assert.rejects(userService.getUserProfile(), /Server encountered an error/);
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
      useStore.setState({ user: originalStoreUser });
    }
  });

  it("never opens a cached dashboard after the first backend sync fails", async () => {
    localStorage.clear();
    localStorage.setItem("oneday_onboarded_cached-user", "true");
    localStorage.setItem("oneday_intro_seen_cached-user", "true");
    const { getAppState } = await import("../App");
    const common = {
      initialized: true,
      firebaseUser: { uid: "cached-user" },
      user: { id: "cached-user", onboarded: true },
      loading: false,
    };
    assert.equal(getAppState({ ...common, profileSynced: false, backendError: "IDENTITY_CONFLICT" }), "AUTHENTICATED_SYNC_ERROR");
    assert.equal(getAppState({ ...common, profileSynced: false, backendError: null }), "AUTHENTICATED_LOADING");
    localStorage.clear();
  });

  it("includes what_to_improve and all onboarding fields in the backend payload", async () => {
    const { buildOnboardingPayload } = await import("../utils/onboardingPayload");
    const payload = buildOnboardingPayload({
      name: "  Asha  ",
      dob: "2000-01-01",
      age: 26,
      gender: "Female",
      hobbies: ["Reading"],
      sports: ["Cricket"],
      improvementFocus: ["focus", "something_else"],
      improvementFocusOther: "  Better sleep  ",
      whyOneday: "Build consistency",
    });
    assert.equal(payload.name, "Asha");
    assert.equal(payload.what_to_improve, "Better sleep");
    assert.equal(payload.whatToImprove, "Better sleep");
    for (const field of [
      "dob", "date_of_birth", "age", "gender", "hobbies", "favouriteSports", "sports",
      "improvement_focus", "improvement_focus_other", "what_to_improve", "why_oneday",
      "onboarded", "hasCompletedOnboarding", "onboarding_completed", "needs_onboarding",
    ]) {
      assert.ok(Object.hasOwn(payload, field), `payload must include ${field}`);
    }
  });

  it("uses the local calendar date components for date refresh keys", async () => {
    const { getLocalCalendarDate } = await import("../utils/streakUtils");
    const localDate = new Date(2024, 0, 2, 0, 30, 0);
    assert.equal(getLocalCalendarDate(localDate), "2024-01-02");
  });
});
