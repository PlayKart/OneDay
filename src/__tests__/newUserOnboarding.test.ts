// New Google or Guest user: onboarding must come before the parental gate.
//
// A user who has not finished onboarding has no saved date of birth, so the
// backend refuses the first sync with PARENTAL_ACCESS_DOB_REQUIRED (Google) or
// PARENTAL_ACCESS_GUEST_RESTRICTED (Guest). Both refusals must open onboarding
// (name, then date of birth). The "We need your date of birth" correction
// screen is only for an account that already finished onboarding and lost its
// saved date.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, String(value));
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  clear() {
    this.values.clear();
  }
}
if (typeof (globalThis as any).localStorage === "undefined") {
  (globalThis as any).localStorage = new MemoryStorage();
}

describe("New user routing after login", () => {
  it("opens onboarding when the first sync refuses with DOB_REQUIRED", async () => {
    const { getAppState, readOnboardedHint } = await import("../App");

    localStorage.clear();
    assert.equal(readOnboardedHint("new-google-user"), false);

    const state = getAppState({
      initialized: true,
      firebaseUser: { uid: "new-google-user" },
      user: null,
      loading: false,
      profileSynced: false,
      backendError: "PARENTAL_ACCESS_DOB_REQUIRED",
      onboardedHint: readOnboardedHint("new-google-user"),
    });

    assert.equal(state, "AUTHENTICATED_ONBOARDING_INCOMPLETE");
  });

  it("keeps the date-of-birth correction screen for an onboarded account", async () => {
    const { getAppState, readOnboardedHint } = await import("../App");

    localStorage.clear();
    localStorage.setItem("oneday_onboarded_onboarded-user", "true");

    const state = getAppState({
      initialized: true,
      firebaseUser: { uid: "onboarded-user" },
      user: null,
      loading: false,
      profileSynced: false,
      backendError: "PARENTAL_ACCESS_DOB_REQUIRED",
      onboardedHint: readOnboardedHint("onboarded-user"),
    });

    assert.equal(state, "AUTHENTICATED_SYNC_ERROR");
  });

  it("opens onboarding when a new guest first sync is guest-restricted", async () => {
    const { getAppState, readOnboardedHint } = await import("../App");

    localStorage.clear();
    assert.equal(readOnboardedHint("new-guest-user"), false);

    const state = getAppState({
      initialized: true,
      firebaseUser: { uid: "new-guest-user" },
      user: null,
      loading: false,
      profileSynced: false,
      backendError: "PARENTAL_ACCESS_GUEST_RESTRICTED",
      onboardedHint: readOnboardedHint("new-guest-user"),
    });

    assert.equal(state, "AUTHENTICATED_ONBOARDING_INCOMPLETE");
  });

  it("still locks every other parental refusal before onboarding", async () => {
    const { getAppState } = await import("../App");

    localStorage.clear();

    for (const code of [
      "PARENTAL_ACCESS_INELIGIBLE",
      "PARENTAL_ACCESS_DELETION_PENDING",
      "PARENTAL_ACCESS_CHECK_FAILED",
      "PARENTAL_ACCESS_CONSENT_WITHDRAWN",
    ]) {
      assert.equal(
        getAppState({
          initialized: true,
          firebaseUser: { uid: "blocked-user" },
          user: null,
          loading: false,
          profileSynced: false,
          backendError: code,
          onboardedHint: false,
        }),
        "AUTHENTICATED_SYNC_ERROR",
        code
      );
    }
  });

  it("records the onboarded marker only from a completed backend sync", async () => {
    const { getAppState, readOnboardedHint } = await import("../App");

    localStorage.clear();
    assert.equal(readOnboardedHint("fresh-user"), false);

    assert.equal(
      getAppState({
        initialized: true,
        firebaseUser: { uid: "fresh-user" },
        user: null,
        loading: false,
        profileSynced: false,
        backendError: "PARENTAL_ACCESS_DOB_REQUIRED",
      }),
      "AUTHENTICATED_ONBOARDING_INCOMPLETE"
    );
    assert.equal(readOnboardedHint("fresh-user"), false, "onboarding is not complete yet");

    assert.equal(
      getAppState({
        initialized: true,
        firebaseUser: { uid: "fresh-user" },
        user: { id: "fresh-user", onboarded: true },
        loading: false,
        profileSynced: true,
        backendError: null,
      }),
      "AUTHENTICATED_READY"
    );
    assert.equal(readOnboardedHint("fresh-user"), true);

    localStorage.clear();
  });
});
