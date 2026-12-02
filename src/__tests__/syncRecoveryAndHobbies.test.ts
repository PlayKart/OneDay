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

describe("Sync failures after a successful sync", () => {
  it("keeps the app mounted and only reports a non-blocking status", async () => {
    const { resolveSyncFailureState, SYNC_UNAVAILABLE_MESSAGE } = await import("../utils/syncFailure");

    assert.deepEqual(resolveSyncFailureState({ alreadySynced: true }), {
      profileSynced: true,
      backendError: null,
    });
    assert.deepEqual(resolveSyncFailureState({ alreadySynced: true, code: "SIGNUP_REQUIRED" }), {
      profileSynced: true,
      backendError: null,
    });

    assert.deepEqual(resolveSyncFailureState({ alreadySynced: false }), {
      profileSynced: false,
      backendError: SYNC_UNAVAILABLE_MESSAGE,
    });
  });

  it("forces the full error screen for 409 identity codes even after a successful sync", async () => {
    const { resolveSyncFailureState } = await import("../utils/syncFailure");

    for (const code of ["IDENTITY_LINK_REQUIRED", "IDENTITY_CONFLICT"] as const) {
      assert.deepEqual(resolveSyncFailureState({ alreadySynced: true, code }), {
        profileSynced: false,
        backendError: code,
      });
      assert.deepEqual(resolveSyncFailureState({ alreadySynced: false, code }), {
        profileSynced: false,
        backendError: code,
      });
    }
  });

  it("only routes to the full error screen for a failed first sync or identity codes", async () => {
    const { getAppState } = await import("../App");
    const common = {
      initialized: true,
      firebaseUser: { uid: "recovery-user" },
      user: { id: "recovery-user", onboarded: true },
      loading: false,
    };

    localStorage.removeItem("oneday_intro_seen_recovery-user");

    assert.equal(getAppState({ ...common, profileSynced: true, backendError: null }), "AUTHENTICATED_READY");
    // A later failure leaves profileSynced true, so the app stays open.
    assert.equal(
      getAppState({ ...common, profileSynced: true, backendError: "We couldn't load your account." }),
      "AUTHENTICATED_READY"
    );
    assert.equal(
      getAppState({ ...common, profileSynced: false, backendError: "We couldn't load your account." }),
      "AUTHENTICATED_SYNC_ERROR"
    );
    assert.equal(
      getAppState({ ...common, profileSynced: false, backendError: "IDENTITY_CONFLICT" }),
      "AUTHENTICATED_SYNC_ERROR"
    );

    // Main's behavior: completed onboarding goes straight to the app, never the intro.
    assert.equal(getAppState({ ...common, profileSynced: true, backendError: null }), "AUTHENTICATED_READY");
  });

  it("refreshFromBackend reports failure instead of swallowing it", async () => {
    const { useStore } = await import("../store/useStore");
    const { syncService } = await import("../services/syncService");
    const { auth } = await import("../lib/firebase");

    const originalSync = syncService.syncUserData;
    const originalCurrentUser = auth.currentUser;
    const originalState = {
      firebaseUser: useStore.getState().firebaseUser,
      profileSynced: useStore.getState().profileSynced,
      backendError: useStore.getState().backendError,
      loading: useStore.getState().loading,
    };

    (auth as any).currentUser = { uid: "sync-result-user" };
    (syncService as any).syncUserData = async () => {
      throw new Error("network down");
    };
    useStore.setState({
      firebaseUser: { uid: "sync-result-user" } as any,
      profileSynced: true,
      backendError: null,
      loading: false,
    });

    try {
      const result = await useStore.getState().refreshFromBackend();
      assert.equal(result, false, "a failed refresh must not report success");
      assert.equal(useStore.getState().profileSynced, true);
      assert.equal(useStore.getState().backendError, null);
      assert.equal(useStore.getState().loading, false);
    } finally {
      (syncService as any).syncUserData = originalSync;
      (auth as any).currentUser = originalCurrentUser;
      useStore.setState(originalState);
    }
  });
});

describe("Account review error copy", () => {
  it("ignores free-text error strings when detecting auth codes", async () => {
    const { getBackendErrorCode } = await import("../utils/backendErrors");

    assert.equal(
      getBackendErrorCode({ response: { data: { error: "IDENTITY_CONFLICT" } } }),
      undefined,
      "a free-text data.error string is not a code"
    );
    assert.equal(
      getBackendErrorCode({ response: { data: { message: "IDENTITY_LINK_REQUIRED" } } }),
      undefined
    );
    assert.equal(
      getBackendErrorCode({ response: { data: { error: { code: "IDENTITY_CONFLICT" } } } }),
      "IDENTITY_CONFLICT"
    );
    assert.equal(getBackendErrorCode({ response: { data: { code: "signup_required" } } }), "SIGNUP_REQUIRED");
    assert.equal(getBackendErrorCode({ response: { data: { code: "SOMETHING_ELSE" } } }), undefined);
  });

  it("tells users the account needs review without raw codes or account-linking advice", async () => {
    const { getAuthErrorMessage } = await import("../utils/backendErrors");

    for (const code of ["IDENTITY_LINK_REQUIRED", "IDENTITY_CONFLICT"]) {
      const message = getAuthErrorMessage(code);
      assert.match(message, /needs review/i);
      assert.match(message, /retry/i);
      assert.match(message, /contact support/i);
      assert.equal(message.includes("IDENTITY_"), false);
      assert.equal(/account settings/i.test(message), false);
      assert.equal(/link this identity/i.test(message), false);
    }
  });

  it("never echoes technical errors for generic sync failures", async () => {
    const { getAuthErrorMessage } = await import("../utils/backendErrors");

    const generic = getAuthErrorMessage("Server encountered an error. Please try again shortly.");
    assert.equal(generic, "We couldn't load your account. Check your connection and retry.");
    assert.equal(getAuthErrorMessage(null).includes("Server"), false);
    assert.match(getAuthErrorMessage("SIGNUP_REQUIRED"), /finish account setup/i);
  });
});

describe("Onboarding hobbies selection", () => {
  it("allows 0 or 2–10 hobbies and rejects exactly one", async () => {
    const { getHobbiesValidationError } = await import("../utils/hobbyValidation");

    assert.equal(getHobbiesValidationError([]), null);
    assert.equal(getHobbiesValidationError(undefined), null);

    const message = getHobbiesValidationError(["Reading"]);
    assert.ok(message, "one hobby must produce a message");
    assert.match(message!, /at least 2/i);
    assert.match(message!, /skip/i);

    assert.equal(getHobbiesValidationError(["Reading", "Running"]), null);
    assert.equal(getHobbiesValidationError(Array.from({ length: 10 }, (_, i) => `Hobby ${i}`)), null);
    assert.match(getHobbiesValidationError(Array.from({ length: 11 }, (_, i) => `Hobby ${i}`))!, /up to 10/i);
  });
});
