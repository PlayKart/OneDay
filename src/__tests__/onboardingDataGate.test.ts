// Dashboard data must wait until parental access is allowed AND onboarding is
// complete. Onboarding save failures must keep the user on the step with a
// clear, distinct message for 5xx and network failures.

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

function ok(config: any, data: any = {}) {
  return { data, status: 200, statusText: "OK", headers: {}, config };
}

describe("Dashboard data gate", () => {
  it("allows dashboard data only when access is allowed and onboarding is complete", async () => {
    const { isDashboardDataAllowed } = await import("../utils/dashboardAccess");

    const complete = { id: "u1", name: "Asha", onboarded: true } as any;
    const incomplete = { id: "u1", name: "Asha", onboarded: false } as any;

    assert.equal(isDashboardDataAllowed(complete, false), false, "access not allowed yet");
    assert.equal(isDashboardDataAllowed(incomplete, true), false, "onboarding not complete");
    assert.equal(isDashboardDataAllowed(null, true), false, "no profile yet");
    assert.equal(isDashboardDataAllowed(complete, true), true, "both conditions met");
  });

  it("sends only the profile request before the gate opens", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const { useStore } = await import("../store/useStore");
    const { syncService } = await import("../services/syncService");

    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    const originalState = {
      user: useStore.getState().user,
      habits: useStore.getState().habits,
      profileSynced: useStore.getState().profileSynced,
      parentalAccessAllowed: useStore.getState().parentalAccessAllowed,
      loading: useStore.getState().loading,
      backendError: useStore.getState().backendError,
    };
    const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", {
      value: { ...(typeof navigator !== "undefined" ? navigator : {}), onLine: true },
      configurable: true,
      writable: true,
    });

    const urls: string[] = [];
    (auth as any).currentUser = {
      uid: "gate-user",
      email: "gate@example.com",
      getIdToken: async () => "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJnYXRlIn0.c2ln",
    };
    apiClient.defaults.adapter = async (config: any) => {
      urls.push(String(config.url));
      if (config.url === "/api/users") {
        return ok(config, {
          user: {
            id: "gate-user",
            name: "Asha",
            onboarded: true,
            dob: "2000-01-01",
            xp: 0,
            level: 1,
          },
        });
      }
      if (config.url === "/api/habits") return ok(config, { habits: [] });
      if (config.url === "/api/achievements") return ok(config, { achievements: [] });
      if (config.url === "/api/mindset") return ok(config, { quote: "Keep going." });
      return ok(config, {});
    };

    useStore.setState({
      user: { id: "gate-user", name: "Asha", onboarded: true } as any,
      parentalAccessAllowed: false,
      profileSynced: false,
      backendError: null,
      loading: false,
    });

    try {
      await syncService.syncUserData(true);
      assert.deepEqual(urls, ["/api/users"], "no habits or achievements before access is allowed");

      urls.length = 0;
      useStore.setState({ parentalAccessAllowed: true });
      await syncService.syncUserData(true);
      assert.ok(urls.includes("/api/users"));
      assert.ok(urls.includes("/api/habits"), "habits load after gate opens");
      assert.ok(urls.includes("/api/achievements"), "achievements load after gate opens");
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
      useStore.setState(originalState as any);
      if (originalNavigator) {
        Object.defineProperty(globalThis, "navigator", originalNavigator);
      } else {
        delete (globalThis as any).navigator;
      }
    }
  });

  it("skips progression and achievement requests while the gate is closed", async () => {
    const { apiClient } = await import("../api/client");
    const { useStore } = await import("../store/useStore");
    const { progressionService } = await import("../services/progressionService");
    const { achievementService } = await import("../services/achievementService");

    const originalAdapter = apiClient.defaults.adapter;
    const originalState = {
      user: useStore.getState().user,
      parentalAccessAllowed: useStore.getState().parentalAccessAllowed,
    };
    const urls: string[] = [];
    apiClient.defaults.adapter = async (config: any) => {
      urls.push(String(config.url));
      return ok(config, {});
    };

    useStore.setState({
      user: { id: "gate-user", name: "Asha", onboarded: true } as any,
      parentalAccessAllowed: false,
    });

    try {
      const events = await progressionService.fetchPendingLevelUpEvents();
      assert.deepEqual(events, []);
      const achievements = await achievementService.getAchievements();
      assert.deepEqual(achievements.achievements, []);
      assert.deepEqual(urls, [], "no progression or achievement request is sent");
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      useStore.setState(originalState as any);
    }
  });

  it("skips progression requests during incomplete onboarding even if access flag is set", async () => {
    const { apiClient } = await import("../api/client");
    const { useStore } = await import("../store/useStore");
    const { progressionService } = await import("../services/progressionService");

    const originalAdapter = apiClient.defaults.adapter;
    const originalState = {
      user: useStore.getState().user,
      parentalAccessAllowed: useStore.getState().parentalAccessAllowed,
    };
    const urls: string[] = [];
    apiClient.defaults.adapter = async (config: any) => {
      urls.push(String(config.url));
      return ok(config, {});
    };

    useStore.setState({
      user: { id: "new-user", name: "", onboarded: false } as any,
      parentalAccessAllowed: true,
    });

    try {
      await progressionService.fetchPendingLevelUpEvents();
      assert.deepEqual(urls, []);
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      useStore.setState(originalState as any);
    }
  });
});

describe("Onboarding save failure messages", () => {
  it("shows a clear retry message for 5xx and a different one for network failures", async () => {
    const {
      getOnboardingErrorMessage,
      ONBOARDING_SERVER_ERROR_MESSAGE,
      ONBOARDING_NETWORK_ERROR_MESSAGE,
    } = await import("../utils/onboardingErrors");

    const serverError = getOnboardingErrorMessage({ status: 500 });
    assert.equal(serverError, "Something went wrong saving your details, try again.");
    assert.equal(getOnboardingErrorMessage({ response: { status: 503 } }), ONBOARDING_SERVER_ERROR_MESSAGE);

    const networkError = getOnboardingErrorMessage({ message: "Network Error", isNetworkError: true });
    assert.equal(networkError, ONBOARDING_NETWORK_ERROR_MESSAGE);
    assert.notEqual(networkError, serverError, "network message differs from the 5xx message");
    assert.match(networkError, /connection/i);
  });

  it("does not advance or call the profile update when POST /api/onboarding/step returns 5xx", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const { userService } = await import("../services/userService");

    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    const calls: string[] = [];
    (auth as any).currentUser = {
      uid: "step-user",
      email: "step@example.com",
      getIdToken: async () => "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJzdGVwIn0.c2ln",
    };
    apiClient.defaults.adapter = async (config: any) => {
      calls.push(String(config.url));
      const error: any = new Error("Server error");
      error.config = config;
      error.response = { status: 503, statusText: "Unavailable", headers: {}, config, data: {} };
      throw error;
    };

    try {
      await assert.rejects(
        userService.updateOnboardingStep(3),
        /Something went wrong saving your details, try again\./
      );
      assert.deepEqual(calls, ["/api/onboarding/step"], "no profile update after the failed step save");
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });

  it("keeps the eligibility check failure as a retryable error and sends fullName and dob", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const { userService } = await import("../services/userService");

    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    const bodies: any[] = [];
    (auth as any).currentUser = {
      uid: "eligibility-user",
      email: "eligibility@example.com",
      getIdToken: async () => "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJlbGlnIn0.c2ln",
    };
    apiClient.defaults.adapter = async (config: any) => {
      bodies.push(JSON.parse(String(config.data)));
      const error: any = new Error("Server error");
      error.config = config;
      error.response = { status: 500, statusText: "Server Error", headers: {}, config, data: {} };
      throw error;
    };

    try {
      await assert.rejects(
        userService.checkOnboardingEligibility({ fullName: "Asha", dob: "2012-04-05" })
      );
      assert.deepEqual(bodies, [{ fullName: "Asha", dob: "2012-04-05" }]);
      const { getOnboardingErrorMessage } = await import("../utils/onboardingErrors");
      const caught = await userService
        .checkOnboardingEligibility({ fullName: "Asha", dob: "2012-04-05" })
        .catch((e) => e);
      assert.equal(getOnboardingErrorMessage(caught), "Something went wrong saving your details, try again.");
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });
});
