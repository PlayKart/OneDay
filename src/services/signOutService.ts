// src/services/signOutService.ts
//
// One real sign-out path for the child app.
//
// Order:
// 1. Ask the backend to end its session. This call is bounded: a slow or
//    failing backend never keeps the user signed in on this device.
// 2. End the Firebase session (this also ends an anonymous guest session).
// 3. Clear the stored token, user-scoped caches and in-memory stores.
// 4. Replace the current history entry with /landing and notify the app.

import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase";
import { apiClient } from "../api/client";
import { clearClientSessionStorage } from "../utils/sessionCleanup";
import { notifyRouteChange } from "../utils/routes";
import { quoteService } from "./quoteService";
import { syncService } from "./syncService";
import { useAchievementStore } from "../store/achievementStore";
import { useStore } from "../store/useStore";

export const BACKEND_LOGOUT_PATH = "/api/auth/logout";
export const BACKEND_LOGOUT_TIMEOUT_MS = 2500;

const GUEST_CONFIRM_MESSAGE =
  "You're using a guest account. Signing out means you can't get it back.";

export { GUEST_CONFIRM_MESSAGE };

/** User-scoped localStorage keys that must not survive a sign-out. */
const USER_SCOPED_LOCAL_KEY_PREFIXES = [
  "oneday_onboarded_",
  "oneday_intro_seen_",
  "oneday_newly_onboarded_",
  "oneday_tour_completed_",
  "oneday_seen_titles_",
  "oneday_equipped_title_",
];

/** Extra token keys that a guest session may leave behind. */
const EXTRA_SESSION_TOKEN_KEYS = [
  "oneday_firebase_token",
  "oneday_guest_token",
  "oneday_guest_id",
  "oneday_firebase_uid",
];

export interface PerformSignOutOptions {
  /** Maximum time to wait for the backend logout call. */
  timeoutMs?: number;
  /** Test seam: replaces firebase signOut(auth). */
  signOutFirebase?: () => Promise<void>;
  /** Test seam: replaces the browser navigation to /landing. */
  navigateToLanding?: () => void;
}

export interface SignOutResult {
  /** True only when the backend logout call resolved. */
  backendConfirmed: boolean;
  /** True when the device has no Firebase session after the local sign-out. */
  signedOutLocally: boolean;
}

/** True for a Firebase anonymous guest or a backend guest account. */
export function isGuestSession(
  fbUser: any = auth.currentUser,
  storeUser: any = useStore.getState().user
): boolean {
  if (!fbUser && !storeUser) return false;
  if (fbUser?.isAnonymous === true) return true;
  if (
    Array.isArray(fbUser?.providerData) &&
    fbUser.providerData.some((provider: any) => provider?.providerId === "anonymous")
  ) {
    return true;
  }
  if (typeof fbUser?.uid === "string" && fbUser.uid.startsWith("guest:")) return true;
  const email = fbUser?.email || storeUser?.email;
  if (typeof email === "string" && email.endsWith("@oneday.local")) return true;
  return false;
}

/** Removes all on-device user data and caches for the signed-out account. */
export function clearLocalSignOutState(): void {
  clearClientSessionStorage();

  if (typeof localStorage !== "undefined") {
    for (const key of EXTRA_SESSION_TOKEN_KEYS) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    }
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key) keys.push(key);
      }
      for (const key of keys) {
        if (USER_SCOPED_LOCAL_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  if (typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.clear();
    } catch {
      // Ignore storage errors
    }
  }

  try {
    quoteService.clearCache();
  } catch {
    // Ignore cache errors
  }
  try {
    useAchievementStore.getState().resetAchievementState();
  } catch {
    // Ignore store errors
  }
  try {
    syncService.refreshSyncState();
  } catch {
    // Ignore sync state errors
  }

  try {
    const current = useStore.getState();
    useStore.setState({
      firebaseUser: null,
      user: null,
      habits: [],
      chatSessions: [],
      activeChatId: null,
      chatMessages: [],
      pendingHabitIds: new Set<string>(),
      pendingActions: {},
      pendingHabitAction: null,
      editingHabit: null,
      editingHabitId: null,
      selectedHabit: null,
      selectedHabitId: null,
      pendingHabit: null,
      previewHabit: null,
      proposedHabit: null,
      pendingLevelUpEvents: [],
      activeLevelUpEvent: null,
      titleUnlockData: null,
      titleUnlockQueue: [],
      titleLossData: null,
      levelUpData: null,
      isShareStreakOpen: false,
      shareStreakHabitId: null,
      loading: false,
      profileSynced: false,
      backendError: null,
      initialized: true,
      profileVersion: current.profileVersion + 1,
      activeTab: "dashboard",
    });
  } catch {
    // Ignore store errors
  }
}

export async function performSignOut(
  options: PerformSignOutOptions = {}
): Promise<SignOutResult> {
  const timeoutMs = Math.max(0, options.timeoutMs ?? BACKEND_LOGOUT_TIMEOUT_MS);
  const signOutFirebase = options.signOutFirebase ?? (() => signOut(auth));
  const navigate = options.navigateToLanding ?? defaultNavigateToLanding;

  const fbUser = auth.currentUser || useStore.getState().firebaseUser;
  const uid = fbUser?.uid;

  // 1. Backend logout, bounded so a slow network cannot trap the user.
  let backendConfirmed = false;
  if (fbUser && timeoutMs > 0) {
    try {
      backendConfirmed = await Promise.race([
        apiClient
          .post(BACKEND_LOGOUT_PATH, {}, {
            timeout: timeoutMs,
            _skipAuthRetry: true,
          } as any)
          .then(() => true)
          .catch(() => false),
        new Promise<boolean>((resolve) => {
          setTimeout(() => resolve(false), timeoutMs);
        }),
      ]);
    } catch {
      backendConfirmed = false;
    }
  }
  void uid;

  // 2. End the Firebase session (Google or anonymous guest). A failure here
  // must not stop the local cleanup below.
  try {
    await signOutFirebase();
  } catch (err) {
    if (typeof import.meta !== "undefined" && (import.meta as any).env?.DEV) {
      console.warn("[SIGN OUT] Firebase signOut notice:", err);
    }
  }

  // 3. Clear token, user data, caches and in-memory state.
  clearLocalSignOutState();

  // 4. Go to the landing page and replace the current history entry so Back
  // does not return to the old protected screen.
  try {
    navigate();
  } catch {
    // Ignore navigation errors
  }

  return {
    backendConfirmed,
    signedOutLocally: !auth.currentUser,
  };
}

function defaultNavigateToLanding(): void {
  if (typeof window !== "undefined") {
    try {
      window.history.replaceState({}, "", "/landing");
    } catch {
      // Ignore history errors
    }
  }
  notifyRouteChange();
}
