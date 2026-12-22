// src/store/useStore.ts

import { create } from 'zustand';
import { notifyRouteChange } from "../utils/routes";
import toast from 'react-hot-toast';
import { auth } from '../lib/firebase';
import { onAuthStateChanged, User as FirebaseUser, getRedirectResult } from 'firebase/auth';
import { dashboardService } from '../services/dashboardService';
import { habitService } from '../services/habitService';
import { chatService } from '../services/chatService';
import { userService } from '../services/userService';
import { syncService } from '../services/syncService';
import { quoteService } from '../services/quoteService';
import { safeArray, normalizeCompletedDates, normalizeUser, hasCompletedOnboarding, getOnboardingStatus, normalizeLevelProgress, getXpForDifficulty, extractXpAwarded, getLocalCalendarDate, logStreakDebug } from '../utils';
import { isHabitScheduledForToday } from '../lib/habitUtils';
import { isTitleNew, markTitleAsSeen, getTitleDescription, setEquippedTitle, getEquippedTitle, normalizeTitleUpper } from '../utils/titleUtils';
import { isUserFrozen, getFreezeUntil, formatFreezeDate } from '../utils/freezeUtils';
import { apiRequest } from '../api/client';
import { perfLogger } from '../utils/perfLogger';
import { clearClientSessionStorage } from '../utils/sessionCleanup';
import { 
  User as BackendUser, 
  Habit, 
  ChatSession, 
  ChatMessage, 
  TabState, 
  NotificationItem, 
  Achievement, 
  Statistics,
  LevelUpEvent
} from '../types';
import { CoachPendingAction, HabitPreviewState } from '../components/coach/actions/types';
import { useAchievementStore } from './achievementStore';
import { playCompletionSound, playLevelUpSound } from '../lib/soundManager';
import { progressionService, normalizeLevelUpEvent } from '../services/progressionService';
import { isDashboardDataAllowed } from '../utils/dashboardAccess';

export { apiRequest, normalizeCompletedDates };
export type { ChatSession, ChatMessage, Habit, TabState, BackendUser as User };

let inFlightFetchPendingLevelUpEvents: Promise<void> | null = null;
const IS_DEV = typeof import.meta !== "undefined" && Boolean((import.meta as any).env?.DEV);
const TAB_REFRESH_COOLDOWN_MS = 15000;


interface StoreState {
  firebaseUser: FirebaseUser | null;
  user: BackendUser | null;
  habits: Habit[];
  quote: string;
  initialized: boolean;
  loading: boolean;
  profileSynced: boolean;
  profileVersion: number;
  backendError: string | null;
  parentalAccessAllowed: boolean;
  activeTab: TabState;
  pendingHabitIds: Set<string>;
  titleUnlockQueue: Array<{ title: string; signature: string; level: number }>;
  titleUnlockData: { title: string; signature: string; level: number } | null;
  titleLossData: { title: string; signature: string; reason?: string } | null;
  levelUpData: { previousLevel: number; currentLevel: number; xp: number; progress: number } | null;
  pendingLevelUpEvents: LevelUpEvent[];
  activeLevelUpEvent: LevelUpEvent | null;
  isAcknowledgingLevelUp: boolean;
  levelUpError: string | null;

  // Share Streak Modal state
  isShareStreakOpen: boolean;
  shareStreakHabitId: string | null;
  openShareStreakModal: (habitId?: string | null) => void;
  closeShareStreakModal: () => void;

  // Multi-session chat state
  chatSessions: ChatSession[];
  activeChatId: string | null;
  chatMessages: ChatMessage[];
  chatLoading: boolean;
  sessionsLoading: boolean;
  isSendingMessage: boolean;
  isGeneratingCoachResponse: boolean;
  isPreparingHabit: boolean;
  isConfirmingHabit: boolean;
  pendingHabitAction: CoachPendingAction | null;
  pendingActions: Record<string, CoachPendingAction>;
  coachError: string | null;
  editingHabit?: any | null;
  editingHabitId?: string | null;
  selectedHabit?: any | null;
  selectedHabitId?: string | null;
  pendingAction?: any | null;
  pendingHabit?: any | null;
  proposedHabit?: any | null;
  previewHabit?: any | null;

  // Actions
  setFirebaseUser: (fbUser: FirebaseUser | null) => void;
  setParentalAccessAllowed: (allowed: boolean) => void;
  incrementProfileVersion: () => void;
  setActiveTab: (tab: TabState) => void;
  setTitleUnlockData: (data: { title: string; signature: string; level: number } | null) => void;
  setTitleLossData: (data: { title: string; signature: string; reason?: string } | null) => void;
  setLevelUpData: (data: { previousLevel: number; currentLevel: number; xp: number; progress: number } | null) => void;
  fetchPendingLevelUpEvents: () => Promise<void>;
  enqueueLevelUpEvents: (events: LevelUpEvent[]) => void;
  acknowledgeActiveLevelUpEvent: () => Promise<boolean>;
  refreshFromBackend: () => Promise<boolean>;

  addHabit: (habitData: Partial<Habit>) => Promise<void>;
  editHabit: (habitId: string, habitData: Partial<Habit>) => Promise<Habit>;
  deleteHabit: (habitId: string) => Promise<void>;
  resetHabitEditorState: () => void;
  completeHabit: (habitId: string) => Promise<any>;
  undoHabit: (habitId: string) => Promise<any>;
  freezeStreak: (days: number) => Promise<void>;
  updateProfile: (data: Partial<BackendUser>) => Promise<void>;
  equipTitle: (title: string) => Promise<string>;
  sendChat: (message: string) => Promise<string>;
  resetProgress: () => Promise<void>;
  deleteAccount: () => Promise<void>;

  // Multi-session chat actions
  fetchSessions: (forceSelect?: boolean) => Promise<void>;
  createSession: (title?: string) => Promise<string>;
  selectSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  renameSession: (id: string, title: string) => Promise<void>;
  pinSession: (id: string) => Promise<void>;
  archiveSession: (id: string) => Promise<void>;
  sendChatMessage: (message: string) => Promise<void>;
  regenerateMessage: (messageId?: string) => Promise<void>;
  editPreviousMessage: (messageId: string, newContent: string) => Promise<void>;
  setPendingAction: (action: CoachPendingAction) => void;
  updatePendingActionState: (actionId: string, state: HabitPreviewState, extra?: { errorMessage?: string }) => void;
  removePendingAction: (actionId: string) => void;
  clearAllPendingActions: () => void;
  clearCoachError: () => void;
}

// Module-level in-flight trackers and abort controllers for race-condition prevention
let inFlightFetchSessionsPromise: Promise<void> | null = null;
let selectSessionAbortController: AbortController | null = null;
let selectSessionSequence = 0;
let isSendChatMessageInFlight = false;
let lastAuthenticatedUid: string | null = null;
let lastTabRefreshAt = 0;

const getInitialActiveTab = (): TabState => {
  if (typeof window !== "undefined") {
    const path = window.location.pathname;
    if (
      path.startsWith("/settings") ||
      path === "/profile" ||
      path === "/progress" ||
      path === "/account"
    ) {
      return "settings";
    }
    if (path === "/habits") return "habits";
    if (path === "/coach") return "coach";
    if (path === "/dashboard") return "dashboard";
  }
  return "dashboard";
};

export const useStore = create<StoreState>((set, get) => {
  const authStartTime = performance.now();
  try {
    performance.mark("calibrationStart");
  } catch (_) {}

  if (IS_DEV) {
    console.log("[BOOT] initialization started");
    console.log("[BOOT] auth initialization started");
  }

  let authListenerFired = false;
  let calibrationHandled = false;

  // 1. Process potential redirect results from signInWithRedirect non-blockingly
  try {
    getRedirectResult(auth)
      .then((result) => {
        if (result && result.user) {
          if (IS_DEV) console.log("[AUTH] Successful redirect login.");
          set({ firebaseUser: result.user, initialized: true });
          get().refreshFromBackend().catch((e) => {
            if (IS_DEV) console.warn("[AUTH] post-redirect refresh:", e);
          });
        }
      })
      .catch((err) => {
        if (IS_DEV) console.warn("[AUTH] Error handling redirect result:", err);
      });
  } catch (err) {
    if (IS_DEV) console.warn("[AUTH] getRedirectResult error:", err);
  }

  // Fallback safety timer in case Firebase Auth listener is stalled (2000ms timeout)
  const authTimeoutId = setTimeout(() => {
    if (!authListenerFired) {
      authListenerFired = true;
      calibrationHandled = true;
      if (IS_DEV) {
        console.warn("[BOOT] auth initialization fallback timeout reached");
        console.log(`[PERF] auth: ${Math.round(performance.now() - authStartTime)}ms (timeout)`);
      }
      try {
        performance.mark("calibrationComplete");
        performance.mark("protocolAlphaInit");
      } catch (_) {}
      set({ initialized: true, firebaseUser: null, loading: false });
    }
  }, 2000);

  // 2. Listen to Auth state changes and boot store sync
  // Requirement 1 & 4: Calibration completion triggers Protocol Alpha exactly once within ~1ms
  onAuthStateChanged(auth, (fbUser) => {
    if (!authListenerFired) {
      authListenerFired = true;
      clearTimeout(authTimeoutId);
    }

    const authDuration = Math.round(performance.now() - authStartTime);
    if (IS_DEV) console.log(`[PERF] auth: ${authDuration}ms`);
    perfLogger.mark("authReady", authDuration);

    // Exact calibration completion event timestamp
    try {
      performance.mark("calibrationComplete");
      performance.mark("protocolAlphaInit");
    } catch (_) {}

    if (fbUser) {
      const accountSwitched = Boolean(lastAuthenticatedUid && lastAuthenticatedUid !== fbUser.uid);
      if (accountSwitched) {
        clearClientSessionStorage();
        quoteService.clearCache();
        useAchievementStore.getState().resetAchievementState();
        syncService.refreshSyncState();
        lastTabRefreshAt = 0;
        set({
          user: null,
          habits: [],
          chatSessions: [],
          activeChatId: null,
          chatMessages: [],
          pendingHabitAction: null,
          pendingActions: {},
          pendingLevelUpEvents: [],
          activeLevelUpEvent: null,
          profileSynced: false,
          backendError: null,
          parentalAccessAllowed: false,
        });
      }
      lastAuthenticatedUid = fbUser.uid;

      // Prevent duplicate calibration restarts if token refreshes on the same UID
      if (!calibrationHandled || accountSwitched) {
        calibrationHandled = true;
        useAchievementStore.getState().resetAchievementState();

        set({
          firebaseUser: fbUser,
          initialized: true,
          loading: true,
        });

        get().refreshFromBackend().catch((e) => {
          if (IS_DEV) console.warn("[BACKGROUND SYNC] refreshFromBackend background notice:", e);
        });

        get().fetchPendingLevelUpEvents().catch((e) => {
          if (IS_DEV) console.warn("[PROGRESSION] Initial pending level-up fetch notice:", e);
        });
      } else {
        set({ firebaseUser: fbUser, initialized: true });
        get().fetchPendingLevelUpEvents().catch(() => {});
      }
    } else {
      lastAuthenticatedUid = null;
      lastTabRefreshAt = 0;
      calibrationHandled = true;
      clearClientSessionStorage();
      quoteService.clearCache();
      useAchievementStore.getState().resetAchievementState();
      syncService.refreshSyncState();
      set({
        firebaseUser: null,
        user: null,
        habits: [],
        chatSessions: [],
        activeChatId: null,
        chatMessages: [],
        pendingHabitAction: null,
        pendingActions: {},
        pendingLevelUpEvents: [],
        activeLevelUpEvent: null,
        isAcknowledgingLevelUp: false,
        levelUpError: null,
        initialized: true,
        profileSynced: false,
        loading: false,
        backendError: null,
        parentalAccessAllowed: false,
        profileVersion: get().profileVersion + 1,
      });
    }
  });

  return {
    firebaseUser: null,
    user: null,
    habits: [],
    quote: "One day broke. Don't let two.",
    initialized: false,
    loading: false,
    profileSynced: false,
    profileVersion: 0,
    backendError: null,
    parentalAccessAllowed: false,
    activeTab: getInitialActiveTab(),
    pendingHabitIds: new Set<string>(),
    titleUnlockQueue: [],
    titleUnlockData: null,
    titleLossData: null,
    levelUpData: null,
    pendingLevelUpEvents: [],
    activeLevelUpEvent: null,
    isAcknowledgingLevelUp: false,
    levelUpError: null,

    isShareStreakOpen: false,
    shareStreakHabitId: null,
    openShareStreakModal: (habitId = null) => set({ isShareStreakOpen: true, shareStreakHabitId: habitId }),
    closeShareStreakModal: () => set({ isShareStreakOpen: false, shareStreakHabitId: null }),


    chatSessions: [],
    activeChatId: null,
    chatMessages: [],
    chatLoading: false,
    sessionsLoading: false,
    isSendingMessage: false,
    isGeneratingCoachResponse: false,
    isPreparingHabit: false,
    isConfirmingHabit: false,
    pendingHabitAction: null,
    pendingActions: {},
    coachError: null,
    clearCoachError: () => set({ coachError: null }),

    setFirebaseUser: (fbUser) => {
      if (IS_DEV) console.log("[AUTH] setFirebaseUser:", fbUser ? "authenticated" : "unauthenticated");
      set({ firebaseUser: fbUser, initialized: true });
    },

    setParentalAccessAllowed: (allowed) => {
      if (get().parentalAccessAllowed !== allowed) {
        set({ parentalAccessAllowed: allowed });
      }
    },

    incrementProfileVersion: () => {
      set((state) => ({ profileVersion: state.profileVersion + 1 }));
    },

    setActiveTab: (tab) => {
      set({ activeTab: tab });
      if (typeof window !== "undefined") {
        const tabPaths: Record<TabState, string> = {
          dashboard: "/dashboard",
          habits: "/habits",
          coach: "/coach",
          settings: "/settings",
        };
        const targetPath = tabPaths[tab] || "/dashboard";
        if (
          tab !== "settings" ||
          (!window.location.pathname.startsWith("/settings") &&
            window.location.pathname !== "/profile" &&
            window.location.pathname !== "/progress" &&
            window.location.pathname !== "/account")
        ) {
          if (window.location.pathname !== targetPath) {
            window.history.pushState({ tab }, "", targetPath);
            notifyRouteChange();
          }
        }
      }
      if (tab === "habits" || tab === "dashboard" || tab === "coach") {
        const now = Date.now();
        if (
          isDashboardDataAllowed(get().user, get().parentalAccessAllowed) &&
          now - lastTabRefreshAt >= TAB_REFRESH_COOLDOWN_MS
        ) {
          lastTabRefreshAt = now;
          get().refreshFromBackend().catch((e) => {
            if (IS_DEV) console.warn("[TAB SWITCH] refresh error:", e);
          });
        }
      }
    },
    setTitleUnlockData: (data) => {
      if (data === null) {
        set((state) => {
          if (state.titleUnlockQueue && state.titleUnlockQueue.length > 0) {
            const nextUnlock = state.titleUnlockQueue[0];
            const remainingQueue = state.titleUnlockQueue.slice(1);
            return {
              titleUnlockData: nextUnlock,
              titleUnlockQueue: remainingQueue
            };
          }
          return { titleUnlockData: null };
        });
      } else {
        set({ titleUnlockData: data });
      }
    },
    setTitleLossData: (data) => set({ titleLossData: data }),
    setLevelUpData: (data) => set({ levelUpData: data }),

    fetchPendingLevelUpEvents: async () => {
      // Never ask for level-up data before access is allowed and onboarding is done.
      if (!isDashboardDataAllowed(get().user, get().parentalAccessAllowed)) return;

      // Requirement 13: Prevent duplicate modal opening and repeated API calls
      if (inFlightFetchPendingLevelUpEvents) {
        return inFlightFetchPendingLevelUpEvents;
      }

      inFlightFetchPendingLevelUpEvents = (async () => {
        try {
          const events = await progressionService.fetchPendingLevelUpEvents();
          if (events && events.length > 0) {
            get().enqueueLevelUpEvents(events);
          }
        } catch (err: any) {
          console.warn("[useStore] fetchPendingLevelUpEvents notice:", err?.message || err);
        } finally {
          inFlightFetchPendingLevelUpEvents = null;
        }
      })();

      return inFlightFetchPendingLevelUpEvents;
    },

    enqueueLevelUpEvents: (newEvents: LevelUpEvent[]) => {
      if (!newEvents || newEvents.length === 0) return;

      set((state) => {
        const existingIds = new Set(state.pendingLevelUpEvents.map((e) => e.id));
        if (state.activeLevelUpEvent) {
          existingIds.add(state.activeLevelUpEvent.id);
        }

        const filtered = newEvents.filter((e) => {
          if (!e || !e.id || existingIds.has(e.id)) return false;
          existingIds.add(e.id);
          return true;
        });

        if (filtered.length === 0) return {};

        const updatedQueue = [...state.pendingLevelUpEvents, ...filtered];
        const hadActive = !!state.activeLevelUpEvent;
        const nextActive = state.activeLevelUpEvent || updatedQueue[0];
        const nextQueue = state.activeLevelUpEvent ? updatedQueue : updatedQueue.slice(1);

        if (!hadActive && nextActive) {
          try { playLevelUpSound(); } catch { /* fail silently */ }
        }

        return {
          pendingLevelUpEvents: nextQueue,
          activeLevelUpEvent: nextActive,
        };
      });
    },

    acknowledgeActiveLevelUpEvent: async () => {
      const activeEvent = get().activeLevelUpEvent;
      if (!activeEvent) return false;

      set({ isAcknowledgingLevelUp: true, levelUpError: null });

      try {
        await progressionService.acknowledgeLevelUpEvent(activeEvent.id);

        set((state) => {
          const nextQueue = state.pendingLevelUpEvents.filter((e) => e.id !== activeEvent.id);
          const nextActive = nextQueue.length > 0 ? nextQueue[0] : null;

          return {
            pendingLevelUpEvents: nextActive ? nextQueue.slice(1) : [],
            activeLevelUpEvent: nextActive,
            isAcknowledgingLevelUp: false,
            levelUpError: null,
          };
        });

        toast.success(`Protocol upgrade to Level ${activeEvent.level} confirmed.`);
        return true;
      } catch (err: any) {
        const msg = err?.message || "Failed to acknowledge progression with server. Please try again.";
        console.error("[useStore] Failed to acknowledge level up event:", err);
        set({
          isAcknowledgingLevelUp: false,
          levelUpError: msg,
          // Requirement 8: If acknowledgement fails, preserve event so it can be retried
        });
        toast.error(msg);
        return false;
      }
    },

    refreshFromBackend: async () => {
      const activeFbUser = auth.currentUser || get().firebaseUser;

      if (!activeFbUser) {
        set({ loading: false, profileSynced: false });
        return false;
      }

      lastTabRefreshAt = Date.now();
      set({ loading: true, backendError: null });

      try {
        await syncService.syncUserData(false);
        if (isDashboardDataAllowed(get().user, get().parentalAccessAllowed)) {
          get().fetchSessions().catch(() => {});
          get().fetchPendingLevelUpEvents().catch(() => {});
        }
        return true;
      } catch (err: any) {
        if (IS_DEV) console.error("[SYNC ERROR] refreshFromBackend failed:", err?.message || err);
        set({ loading: false });
        return false;
      }
    },


    addHabit: async (habitData) => {
      try {
        await habitService.createHabit(habitData);
        // Authoritative: immediately refetch habits from backend to prevent duplicates
        const freshHabits = await habitService.getHabits();
        set({ habits: safeArray(freshHabits), pendingHabitAction: null });
        // Trigger background user stats sync
        syncService.syncUserData(true).catch((e) => console.warn("[SYNC] post-create sync:", e));
      } catch (e) {
        console.error("[useStore] addHabit error:", e);
        throw e;
      }
    },

    editHabit: async (habitId, habitData) => {
      try {
        const updatedHabit = await habitService.updateHabit(habitId, habitData);
        // Requirement 5: use the backend returned habit as the new UI state
        set((state) => ({
          habits: state.habits.map((h) => (h.id === habitId ? { ...h, ...updatedHabit } : h)),
          editingHabit: null,
          editingHabitId: null,
          selectedHabit: null,
          selectedHabitId: null,
          pendingHabit: null,
          previewHabit: null,
          proposedHabit: null,
        }));
        // Then refetch the habit from backend to ensure persistent consistency
        const freshHabits = await habitService.getHabits();
        set({ habits: safeArray(freshHabits) });
        syncService.syncUserData(true).catch((e) => console.warn("[SYNC] post-edit sync:", e));
        return updatedHabit;
      } catch (e) {
        console.error("[useStore] editHabit error:", e);
        throw e;
      }
    },

    resetHabitEditorState: () => {
      set({
        selectedHabit: null,
        selectedHabitId: null,
        pendingHabit: null,
        previewHabit: null,
        editingHabit: null,
        editingHabitId: null,
        proposedHabit: null,
        pendingHabitAction: null,
      });
    },

    deleteHabit: async (habitId) => {
      try {
        // Backend/database is the ONLY source of truth.
        // NEVER remove optimistically. Await backend confirmation first.
        await habitService.deleteHabit(habitId);
        // Invalidate and immediately refetch fresh habits from backend
        const freshHabits = await habitService.getHabits();
        // Replace displayed habit list with authoritative server response and optimistically deduct XP
        set((state) => {
          const nextPendingHabit =
            state.pendingHabitAction?.payload?.id === habitId ||
            state.pendingHabitAction?.payload?.habitId === habitId
              ? null
              : state.pendingHabitAction;
              
          return {
            habits: safeArray(freshHabits),
            pendingHabitAction: nextPendingHabit,
            isPreparingHabit: false,
            isConfirmingHabit: false,
          };
        });
        // Authoritative background sync to update user stats
        await syncService.syncUserData(true);
      } catch (e) {
        console.error("[useStore] deleteHabit error:", e);
        throw e;
      }
    },

    completeHabit: async (habitId) => {
      console.log(`[useStore] Initiating completeHabit for habitId: ${habitId}...`);

      const currentUser = get().user;
      if (isUserFrozen(currentUser)) {
        console.warn(`[useStore] Account is frozen. Habit completion is blocked.`);
        const freezeUntil = getFreezeUntil(currentUser);
        const formattedDate = formatFreezeDate(freezeUntil);
        throw new Error(`ACCOUNT_FROZEN: Your streak is protected until ${formattedDate || "scheduled expiration"}. Habit completion is paused.`);
      }

      if (get().pendingHabitIds.has(habitId)) {
        console.warn(`[useStore] Habit ${habitId} is already updating. Ignoring duplicate complete attempt.`);
        return;
      }

      const targetHabit = get().habits.find((h) => h.id === habitId);
      if (targetHabit?.completedToday) {
        console.warn(`[useStore] Habit ${habitId} is already completed today. Ignoring duplicate complete.`);
        return;
      }

      const originalHabits = get().habits;
      const originalUser = get().user;
      const today = getLocalCalendarDate();
      const earnedXp = getXpForDifficulty(targetHabit?.difficulty);

      // 1. Show temporary loading state for this habit
      // The frontend must NEVER calculate or persist the user's official streak optimistically!
      set((state) => {
        const nextPending = new Set(state.pendingHabitIds);
        nextPending.add(habitId);
        return { pendingHabitIds: nextPending };
      });

      try {
        // 2. Send completion request to backend and wait for response
        const res = await syncService.saveHabitCompletion(habitId, true);

        if (res && res.success === false) {
          const errMsg =
            res?.error?.message ||
            (typeof res?.error === "string" ? res.error : "Failed to complete habit on server");
          throw new Error(errMsg);
        }

        const root = (res as any)?.data || res;
        const userObj = root?.user || root;
        const targetTitle = root?.title || userObj?.title || root?.unlockedTitle;
        const currentUserId = userObj?.id || userObj?.userId || get().user?.id || get().user?.userId;

        // Sound feedback on confirmed completion (never on failure)
        try {
          const prevLevel = originalUser?.level ?? 1;
          const newLevel =
            typeof root?.level === "number"
              ? root.level
              : typeof userObj?.level === "number"
              ? userObj.level
              : prevLevel;
          playCompletionSound();
          if (newLevel > prevLevel) playLevelUpSound();
        } catch {
          // fail silently
        }

        // Check for newlyUnlockedTitles from backend
        let newTitlesToProcess: any[] = [];
        if (Array.isArray(root?.newlyUnlockedTitles)) {
          newTitlesToProcess = root.newlyUnlockedTitles;
        } else if (Array.isArray(userObj?.newlyUnlockedTitles)) {
          newTitlesToProcess = userObj.newlyUnlockedTitles;
        } else if (Array.isArray(root?.newly_unlocked_titles)) {
          newTitlesToProcess = root.newly_unlocked_titles;
        } else if (Array.isArray(userObj?.newly_unlocked_titles)) {
          newTitlesToProcess = userObj.newly_unlocked_titles;
        } else if (root?.newlyUnlockedTitle) {
          newTitlesToProcess = [root.newlyUnlockedTitle];
        } else if (userObj?.newlyUnlockedTitle) {
          newTitlesToProcess = [userObj.newlyUnlockedTitle];
        } else if (targetTitle && (root?.titleUnlocked || userObj?.titleUnlocked)) {
          newTitlesToProcess = [targetTitle];
        }

        if (newTitlesToProcess.length > 0) {
          const normalizeNewlyUnlockedTitle = (item: any, uObj?: any): { title: string; signature: string; level: number } => {
            if (typeof item === "string") {
              const t = item.trim();
              return {
                title: t,
                signature: getTitleDescription(t, null, uObj),
                level: uObj?.level || 1,
              };
            }
            const t = (item?.title || item?.name || "").trim();
            const sig = item?.signature || item?.description || getTitleDescription(t, null, uObj);
            const lvl = item?.level || item?.levelRequired || uObj?.level || 1;
            return {
              title: t,
              signature: sig,
              level: lvl,
            };
          };

          const formattedTitles = newTitlesToProcess
            .map((t) => normalizeNewlyUnlockedTitle(t, userObj))
            .filter((t) => t.title && isTitleNew(t.title, currentUserId));

          if (formattedTitles.length > 0) {
            set((state) => {
              const currentQueue = state.titleUnlockQueue || [];
              const updatedQueue = [...currentQueue, ...formattedTitles];
              const activeUnlock = state.titleUnlockData || updatedQueue[0];
              const nextQueue = state.titleUnlockData ? updatedQueue : updatedQueue.slice(1);
              return {
                titleUnlockQueue: nextQueue,
                titleUnlockData: activeUnlock,
              };
            });
          }
        }

        // Check for newlyEarnedAchievements from backend (Requirement 5)
        const newlyEarnedAchievements =
          root?.newlyEarnedAchievements ||
          root?.newly_earned_achievements ||
          root?.newlyUnlockedAchievements ||
          root?.newly_unlocked_achievements ||
          userObj?.newlyEarnedAchievements ||
          userObj?.newly_earned_achievements ||
          (res as any)?.newlyEarnedAchievements ||
          (res as any)?.newly_earned_achievements;

        if (Array.isArray(newlyEarnedAchievements) && newlyEarnedAchievements.length > 0) {
          console.log("[useStore] Backend returned newly earned achievements:", newlyEarnedAchievements);
          useAchievementStore.getState().processNewlyEarnedAchievements(newlyEarnedAchievements);
        }

        // Authoritative update for earnedAchievements if returned
        const returnedEarnedAchievements =
          root?.earnedAchievements ||
          root?.earned_achievements ||
          userObj?.earnedAchievements ||
          userObj?.earned_achievements ||
          (res as any)?.earnedAchievements ||
          (res as any)?.earned_achievements;

        if (Array.isArray(returnedEarnedAchievements)) {
          const currentCatalog = useAchievementStore.getState().achievements;
          const earnedIds = new Set(
            returnedEarnedAchievements.map((e: any) =>
              String(e.id || e.achievementId || e.achievement_id || (typeof e === "string" ? e : ""))
            )
          );
          if (currentCatalog.length > 0) {
            const updatedCatalog = currentCatalog.map((c) => {
              const isEarned = earnedIds.has(c.id) || c.isUnlocked;
              return {
                ...c,
                isUnlocked: isEarned,
                unlocked: isEarned,
                status: (isEarned ? "UNLOCKED" : c.status) as any,
              };
            });
            useAchievementStore.getState().setAchievements(updatedCatalog);
          }
        }

        if (root?.titleLost || userObj?.titleLost) {
          set({
            titleLossData: {
              title: root?.title || userObj?.title || "TITLE",
              signature: root?.signature || userObj?.signature || "Every setback is temporary. Earn it back.",
              reason: root?.reason || userObj?.reason || "Your XP dropped below the required threshold.",
            }
          });
        }

        // 3. Read backend-authoritative streak, longest streak, and last active date
        const prevStreak = originalUser?.streak ?? originalUser?.currentStreak ?? 0;
        const backendStreak =
          typeof root?.streak === "number" ? root.streak :
          typeof root?.user?.streak === "number" ? root.user.streak :
          typeof root?.currentStreak === "number" ? root.currentStreak :
          typeof root?.user?.currentStreak === "number" ? root.user.currentStreak :
          prevStreak;

        const prevLongest = originalUser?.longestStreak ?? originalUser?.longest_streak ?? prevStreak;
        const backendLongest =
          typeof root?.longestStreak === "number" ? root.longestStreak :
          typeof root?.longest_streak === "number" ? root.longest_streak :
          typeof root?.user?.longestStreak === "number" ? root.user.longestStreak :
          typeof root?.user?.longest_streak === "number" ? root.user.longest_streak :
          Math.max(prevLongest, backendStreak);

        const backendLastActiveDate =
          root?.lastActiveDate ||
          root?.last_active_date ||
          root?.user?.lastActiveDate ||
          root?.user?.last_active_date ||
          today;

        console.log(
          `[STREAK FRONTEND AUTHORITATIVE]\npreviousStreak: ${prevStreak}\ncompletionRequest: ${habitId}\nbackendStreak: ${backendStreak}\nlongestStreak: ${backendLongest}\nlastActiveDate: ${backendLastActiveDate}`
        );

        // 4. Update habits with completed state
        const updatedHabits = originalHabits.map((h) =>
          h.id === habitId
            ? {
                ...h,
                completedToday: true,
                completedDates: h.completedDates?.includes(today)
                  ? h.completedDates
                  : [...(h.completedDates || []), today],
              }
            : h
        );

        // 5. Update today's completion count & 6. Update today's percentage
        const scheduledTodayList = updatedHabits.filter(isHabitScheduledForToday);
        const completedTodayCount = scheduledTodayList.filter((h) => h.completedToday).length;
        const totalTodayCount = scheduledTodayList.length;
        const todayPct = totalTodayCount === 0 ? 0 : Math.round((completedTodayCount / totalTodayCount) * 100);

        // 7, 8, 9. Update streak, longest streak, and XP/level from backend response
        const normalizedUser = normalizeUser(res, originalUser);

        const prevXp = originalUser?.xp ?? 0;
        const backendXp = typeof root?.xp === "number" ? root.xp :
          typeof root?.user?.xp === "number" ? root.user.xp :
          typeof normalizedUser?.xp === "number" && normalizedUser.xp > 0 ? normalizedUser.xp :
          (prevXp + earnedXp);

        const backendLevel = typeof root?.level === "number" ? root.level :
          typeof root?.user?.level === "number" ? root.user.level :
          typeof normalizedUser?.level === "number" ? normalizedUser.level :
          Math.min(Math.floor(backendXp / 50) + 1, 1000);

        const backendProgress = normalizeLevelProgress(root?.levelProgress ?? root?.user?.levelProgress ?? normalizedUser?.levelProgress);

        // Check for genuine backend level-up events (Requirements 4, 5, 10, 11)
        const rawBackendLevelEvents =
          root?.levelUpEvents ||
          root?.level_up_events ||
          root?.pendingLevelUpEvents ||
          root?.pending_level_up_events ||
          root?.events ||
          root?.levelUpEvent ||
          root?.level_up_event ||
          userObj?.levelUpEvents ||
          userObj?.level_up_events;

        if (rawBackendLevelEvents) {
          const rawEventsArray = Array.isArray(rawBackendLevelEvents)
            ? rawBackendLevelEvents
            : [rawBackendLevelEvents];

          const genuineEvents = rawEventsArray
            .map(normalizeLevelUpEvent)
            .filter((e): e is LevelUpEvent => e !== null && !e.acknowledged);

          if (genuineEvents.length > 0) {
            console.log("[useStore] Processing genuine level-up events returned by backend:", genuineEvents);
            get().enqueueLevelUpEvents(genuineEvents);
          }
        }

        const finalUser: BackendUser | null = originalUser
          ? {
              ...originalUser,
              ...normalizedUser,
              xp: backendXp,
              level: backendLevel,
              levelProgress: backendProgress,
              streak: backendStreak,
              currentStreak: backendStreak,
              longestStreak: backendLongest,
              longest_streak: backendLongest,
              lastActiveDate: backendLastActiveDate,
            }
          : normalizedUser;

        set((state) => {
          const nextPending = new Set(state.pendingHabitIds);
          nextPending.delete(habitId);

          return {
            pendingHabitIds: nextPending,
            habits: updatedHabits,
            user: finalUser,
          };
        });


        console.log(
          `[HABIT COMPLETION SUCCESS]\nhabitId: ${habitId}\nearnedXP: ${earnedXp}\nnewXP: ${backendXp}\ncompletedToday: ${completedTodayCount}/${totalTodayCount} (${todayPct}%)\nstreak: ${backendStreak}\nlongestStreak: ${backendLongest}`
        );

        return res;
      } catch (e: any) {
        console.error(`[useStore] completeHabit error:`, e);

        // ERROR: If completion request fails:
        // Do NOT update the streak locally.
        // Do NOT award XP locally.
        // Do NOT mark the habit permanently completed.
        set((state) => {
          const nextPending = new Set(state.pendingHabitIds);
          nextPending.delete(habitId);
          return {
            pendingHabitIds: nextPending,
            habits: originalHabits,
            user: originalUser,
          };
        });

        const rawError =
          e?.response?.data?.error?.message ||
          e?.response?.data?.error ||
          e?.response?.data?.message ||
          e?.response?.data?.code ||
          e?.message ||
          "Failed to complete habit on server";

        const isAccountFrozen =
          rawError === "ACCOUNT_FROZEN" ||
          String(rawError).includes("ACCOUNT_FROZEN") ||
          e?.response?.status === 423;

        if (isAccountFrozen) {
          const freezeUntil = getFreezeUntil(get().user);
          const formattedDate = formatFreezeDate(freezeUntil);
          throw new Error(`ACCOUNT_FROZEN: Your streak is protected until ${formattedDate || "scheduled expiration"}. Habit completion is paused.`);
        }

        throw new Error(typeof rawError === "string" ? rawError : "Failed to complete habit on server");
      }
    },

    undoHabit: async (habitId) => {
      console.log(`[useStore] Initiating undoHabit for habitId: ${habitId}...`);

      const currentUser = get().user;
      if (isUserFrozen(currentUser)) {
        console.warn(`[useStore] Account is frozen. Habit undo is blocked.`);
        const freezeUntil = getFreezeUntil(currentUser);
        const formattedDate = formatFreezeDate(freezeUntil);
        throw new Error(`ACCOUNT_FROZEN: Your streak is protected until ${formattedDate || "scheduled expiration"}.`);
      }

      if (get().pendingHabitIds.has(habitId)) {
        console.warn(`[useStore] Habit ${habitId} is already updating. Ignoring duplicate undo attempt.`);
        return;
      }

      const targetHabit = get().habits.find((h) => h.id === habitId);
      if (!targetHabit?.completedToday) {
        console.warn(`[useStore] Habit ${habitId} is not completed today. Ignoring undo.`);
        return;
      }

      const originalHabits = get().habits;
      const originalUser = get().user;
      const today = getLocalCalendarDate();
      const earnedXp = getXpForDifficulty(targetHabit?.difficulty);

      // 1. Show temporary loading state for this habit
      set((state) => {
        const nextPending = new Set(state.pendingHabitIds);
        nextPending.add(habitId);
        return { pendingHabitIds: nextPending };
      });

      try {
        const res = await syncService.saveHabitCompletion(habitId, false);

        if (res && res.success === false) {
          const errMsg =
            res?.error?.message ||
            (typeof res?.error === "string" ? res.error : "Failed to undo habit completion");
          throw new Error(errMsg);
        }

        const root = (res as any)?.data || res;
        const prevStreak = originalUser?.streak ?? originalUser?.currentStreak ?? 0;
        const backendStreak =
          typeof root?.streak === "number" ? root.streak :
          typeof root?.user?.streak === "number" ? root.user.streak :
          typeof root?.currentStreak === "number" ? root.currentStreak :
          typeof root?.user?.currentStreak === "number" ? root.user.currentStreak :
          prevStreak;

        const prevLongest = originalUser?.longestStreak ?? originalUser?.longest_streak ?? prevStreak;
        const backendLongest =
          typeof root?.longestStreak === "number" ? root.longestStreak :
          typeof root?.longest_streak === "number" ? root.longest_streak :
          typeof root?.user?.longestStreak === "number" ? root.user.longestStreak :
          typeof root?.user?.longest_streak === "number" ? root.user.longest_streak :
          prevLongest;

        const updatedHabits = originalHabits.map((h) =>
          h.id === habitId
            ? {
                ...h,
                completedToday: false,
                completedDates: (h.completedDates || []).filter((d) => d !== today),
              }
            : h
        );

        const normalizedUser = normalizeUser(res, originalUser);
        const prevXp = originalUser?.xp ?? 0;
        const backendXp = typeof root?.xp === "number" ? root.xp :
          typeof root?.user?.xp === "number" ? root.user.xp :
          typeof normalizedUser?.xp === "number" ? normalizedUser.xp :
          Math.max(0, prevXp - earnedXp);

        const backendLevel = typeof root?.level === "number" ? root.level :
          typeof root?.user?.level === "number" ? root.user.level :
          typeof normalizedUser?.level === "number" ? normalizedUser.level :
          Math.min(Math.floor(backendXp / 50) + 1, 1000);

        const backendProgress = normalizeLevelProgress(root?.levelProgress ?? root?.user?.levelProgress ?? normalizedUser?.levelProgress);

        const finalUser: BackendUser | null = originalUser
          ? {
              ...originalUser,
              ...normalizedUser,
              xp: backendXp,
              level: backendLevel,
              levelProgress: backendProgress,
              streak: backendStreak,
              currentStreak: backendStreak,
              longestStreak: backendLongest,
              longest_streak: backendLongest,
            }
          : normalizedUser;

        set((state) => {
          const nextPending = new Set(state.pendingHabitIds);
          nextPending.delete(habitId);

          return {
            pendingHabitIds: nextPending,
            habits: updatedHabits,
            user: finalUser,
          };
        });

        return res;
      } catch (e: any) {
        console.error(`[useStore] undoHabit error:`, e);

        set((state) => {
          const nextPending = new Set(state.pendingHabitIds);
          nextPending.delete(habitId);
          return {
            habits: originalHabits,
            user: originalUser,
            pendingHabitIds: nextPending,
          };
        });

        const rawError =
          e?.response?.data?.error?.message ||
          e?.response?.data?.error ||
          e?.response?.data?.message ||
          e?.message ||
          "Failed to undo habit completion on server";

        throw new Error(typeof rawError === "string" ? rawError : "Failed to undo habit completion on server");
      }
    },

    freezeStreak: async (days) => {
      const updatedUser = await userService.freezeStreak(days);
      set({ user: updatedUser });
      await get().refreshFromBackend();
    },

    updateProfile: async (data) => {
      try {
        const currentUser = get().user;
        const currentAuthUser = get().firebaseUser || auth.currentUser;
        if (!currentUser && !currentAuthUser) return;
        
        const savedUser = await syncService.saveProfile(data);
        if (savedUser) {
          set({ user: savedUser, profileSynced: true });
        }
        
        const isCompletingOnboarding = Boolean(
          data.onboarded || 
          data.hasCompletedOnboarding || 
          data.onboarding_completed || 
          data.why_oneday || 
          data.whyOneday
        );
        const newVersion = isCompletingOnboarding ? get().profileVersion + 1 : get().profileVersion;
        set({ profileVersion: newVersion });

        // Only schedule background sync for non-onboarding profile mutations
        if (!isCompletingOnboarding) {
          syncService.scheduleBackgroundSync(2000);
        }
      } catch (e) {
        console.error("[useStore] updateProfile error:", e);
        throw e;
      }
    },

    equipTitle: async (title: string): Promise<string> => {
      const currentUser = get().user;
      if (!currentUser) {
        throw new Error("No active user session.");
      }
      const normalizedTitle = normalizeTitleUpper(title);

      // 1. DO NOT update local title state optimistically. The backend is authoritative.

      // 2. Call dedicated authoritative equip endpoint on the backend
      const equipRes = await userService.equipTitle(normalizedTitle);
      const finalEquippedTitle = normalizeTitleUpper(equipRes?.title) || normalizedTitle;

      // 3. Refetch full authoritative profile from backend to ensure all screens are in sync
      let authoritativeUser = currentUser;
      try {
        const freshUser = await userService.getUserProfile(currentUser);
        if (freshUser) {
          authoritativeUser = freshUser;
        }
      } catch (refetchErr) {
        console.warn("[EQUIP] Background profile refetch notice:", refetchErr);
      }

      // 4. Ensure unlockedTitles contains confirmed equipped title and all items are strings
      const rawUnlocked = Array.isArray(authoritativeUser.unlockedTitles)
        ? authoritativeUser.unlockedTitles
        : [];
      const updatedUnlockedTitles = Array.from(
        new Set([
          ...rawUnlocked.map((t) => normalizeTitleUpper(t)),
          finalEquippedTitle,
        ])
      ).filter(Boolean);

      // 5. Update single source of truth in store ONLY AFTER backend confirmation
      set({
        user: {
          ...authoritativeUser,
          title: finalEquippedTitle,
          equippedTitle: finalEquippedTitle,
          currentTitle: finalEquippedTitle,
          activeTitle: finalEquippedTitle,
          unlockedTitles: updatedUnlockedTitles,
        },
      });

      return finalEquippedTitle;
    },

    sendChat: async (messageText) => {
      let activeId = get().activeChatId;
      if (!activeId) {
        activeId = await get().createSession();
      }
      const res = await chatService.sendMessage(activeId, messageText);
      return res.reply;
    },

    resetProgress: async () => {
      await userService.resetProgress();
      set((state) => ({
        user: state.user
          ? { ...state.user, xp: 0, streak: 0, level: 1, levelProgress: 0 }
          : null,
      }));
      await get().refreshFromBackend();
    },

    deleteAccount: async () => {
      await userService.deleteAccount();
      set({ user: null, habits: [], chatSessions: [], chatMessages: [] });
    },

    fetchSessions: async (forceSelect = false) => {
      // Coach sessions are dashboard data: wait for access and onboarding.
      if (!isDashboardDataAllowed(get().user, get().parentalAccessAllowed)) return;
      // If store is not initialized or user is not logged in, skip safely
      if (!get().initialized) {
        console.log("[useStore] fetchSessions skipped: waiting for app/auth initialization");
        return;
      }
      const activeFbUser = auth.currentUser || get().firebaseUser;
      if (!activeFbUser) {
        console.log("[useStore] fetchSessions skipped: no authenticated user");
        set({ sessionsLoading: false });
        return;
      }

      // Prevent duplicate simultaneous requests: return existing in-flight promise if one is running
      if (inFlightFetchSessionsPromise) {
        console.log("[useStore] fetchSessions already in flight, joining existing request");
        return inFlightFetchSessionsPromise;
      }

      inFlightFetchSessionsPromise = (async () => {
        set({ sessionsLoading: true, coachError: null });
        try {
          console.log("[useStore] Fetching chat sessions from backend...");
          const sessions = await chatService.getSessions();
          const safeArr = safeArray(sessions) as ChatSession[];
          const sorted = [...safeArr].sort((a: any, b: any) => {
            const timeA = new Date(a.updated_at || a.created_at || a.updatedAt || a.createdAt || 0).getTime();
            const timeB = new Date(b.updated_at || b.created_at || b.updatedAt || b.createdAt || 0).getTime();
            return timeB - timeA;
          });

          set({ chatSessions: sorted, coachError: null });

          const currentActive = get().activeChatId;
          const currentMessages = get().chatMessages;

          // Only auto-select if explicitly requested (e.g. cold start) AND there is no active chat / in-memory conversation
          if (forceSelect || (!currentActive && (!currentMessages || currentMessages.length === 0))) {
            if (sorted.length > 0) {
              const savedActiveId = localStorage.getItem("activeChatId") || currentActive;
              const targetSession = sorted.find((s) => s.id === savedActiveId) || sorted[0];
              if (targetSession) {
                console.log(`[useStore] Restoring/selecting session ${targetSession.id}`);
                await get().selectSession(targetSession.id);
              }
            } else {
              console.log("[useStore] No sessions found, delaying backend creation.");
              set({ activeChatId: null, chatMessages: [] });
            }
          }
        } catch (e: any) {
          if (e?.name !== "CanceledError" && e?.name !== "AbortError") {
            console.warn("[useStore] fetchSessions non-fatal error:", e);
            // Don't crash the store, just record error state for inline UI banner
            set({ coachError: e?.message || "Failed to load coaching conversations" });
          }
        } finally {
          set({ sessionsLoading: false });
          inFlightFetchSessionsPromise = null;
        }
      })();

      return inFlightFetchSessionsPromise;
    },

    createSession: async () => {
      console.log("[COACH UI] habit preview cleared");
      console.log("[COACH NEW CHAT] cleared pending actions");
      set({
        activeChatId: null,
        chatMessages: [],
        pendingHabitAction: null,
        pendingActions: {},
        isSendingMessage: false,
        isGeneratingCoachResponse: false,
        isPreparingHabit: false,
        isConfirmingHabit: false,
        chatLoading: false,
        coachError: null,
        editingHabit: null,
        editingHabitId: null,
        selectedHabit: null,
        selectedHabitId: null,
        pendingAction: null,
        pendingHabit: null,
        proposedHabit: null,
        previewHabit: null,
      });
      localStorage.removeItem("activeChatId");
      return "";
    },

    selectSession: async (id) => {
      if (!id) return;

      // Abort any ongoing selectSession fetch to prevent race condition when quickly switching sessions
      if (selectSessionAbortController) {
        selectSessionAbortController.abort();
      }
      selectSessionAbortController = new AbortController();
      const signal = selectSessionAbortController.signal;
      const sequence = ++selectSessionSequence;

      localStorage.setItem("activeChatId", id);
      set({
        activeChatId: id,
        chatLoading: true,
        coachError: null,
        pendingHabitAction: null,
        pendingActions: {},
        isSendingMessage: false,
        isGeneratingCoachResponse: false,
        isPreparingHabit: false,
        isConfirmingHabit: false,
      });

      try {
        const msgs = await chatService.getMessages(id, signal);
        
        // Guard against race conditions: only apply if this request is still the newest one
        if (sequence === selectSessionSequence) {
          if (IS_DEV) console.log(`[useStore] Loaded ${msgs.length} messages for session ${id}`);
          set({ chatMessages: safeArray(msgs), chatLoading: false, coachError: null });
        }
      } catch (e: any) {
        if (e?.name === "CanceledError" || e?.name === "AbortError") {
          console.log(`[useStore] selectSession for ${id} cancelled due to newer selection.`);
          return;
        }
        if (sequence === selectSessionSequence) {
          console.warn(`[useStore] selectSession non-fatal failure for ${id}:`, e);
          set({ chatLoading: false });
        }
      }
    },

    deleteSession: async (id) => {
      const currentActiveId = get().activeChatId;
      set((state) => {
        const remaining = state.chatSessions.filter((s) => s.id !== id);
        const nextActive = currentActiveId === id ? remaining[0]?.id || null : currentActiveId;
        if (nextActive) {
          localStorage.setItem("activeChatId", nextActive);
        } else {
          localStorage.removeItem("activeChatId");
        }
        return {
          chatSessions: remaining,
          activeChatId: nextActive,
          chatMessages: currentActiveId === id ? [] : state.chatMessages,
        };
      });

      if (currentActiveId === id) {
        const remaining = get().chatSessions;
        if (remaining.length > 0) {
          await get().selectSession(remaining[0].id);
        } else {
          set({ activeChatId: null, chatMessages: [] });
        }
      }

      try {
        await chatService.deleteSession(id);
      } catch (e) {
        console.warn("deleteSession failed:", e);
      }
    },

    renameSession: async (id, title) => {
      set((state) => ({
        chatSessions: state.chatSessions.map((s) => (s.id === id ? { ...s, title } : s)),
      }));
      try {
        await chatService.renameSession(id, title);
      } catch (e) {
        console.warn("renameSession failed:", e);
      }
    },

    pinSession: async (id) => {
      const session = get().chatSessions.find((s) => s.id === id);
      if (!session) return;
      const newPinned = !(session.isPinned || session.is_pinned || session.pinned);

      try {
        await chatService.pinSession(id, newPinned);
        set((state) => {
          const updatedSessions = state.chatSessions.map((s) =>
            s.id === id
              ? {
                  ...s,
                  isPinned: newPinned,
                  is_pinned: newPinned,
                  pinned: newPinned,
                }
              : s
          );
          try {
            localStorage.setItem("oneday_cached_chat_sessions", JSON.stringify(updatedSessions));
          } catch {}
          return { chatSessions: updatedSessions };
        });
      } catch (e) {
        console.error("pinSession failed:", e);
        toast.error("Failed to update chat pin status. Please try again.");
      }
    },

    archiveSession: async (id) => {
      const session = get().chatSessions.find((s) => s.id === id);
      if (!session) return;
      const newArchived = !session.isArchived;

      set((state) => ({
        chatSessions: state.chatSessions.map((s) => (s.id === id ? { ...s, isArchived: newArchived } : s)),
      }));

      try {
        await chatService.archiveSession(id, newArchived);
      } catch (e) {
        console.warn("archiveSession failed:", e);
      }
    },

    sendChatMessage: async (messageText) => {
      if (isSendChatMessageInFlight) {
        console.warn("[COACH UI] sendChatMessage ignored: another message is already in flight.");
        return;
      }
      isSendChatMessageInFlight = true;

      let activeId = get().activeChatId;
      if (IS_DEV) console.log(`[COACH UI] user message dispatched`);

      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        sessionId: activeId || "",
        role: "user",
        content: messageText,
        createdAt: new Date().toISOString(),
      };

      const tempAssistantMsgId = `assistant_${Date.now()}`;
      const placeholderMsg: ChatMessage = {
        id: tempAssistantMsgId,
        sessionId: activeId || "",
        role: "assistant",
        content: "...",
        createdAt: new Date().toISOString(),
        isStreaming: true,
      };

      // Reset any previous unattached pendingHabitAction when sending ANY new user message
      set((state) => ({
        chatMessages: [...state.chatMessages, userMsg, placeholderMsg],
        chatLoading: true,
        isSendingMessage: true,
        isGeneratingCoachResponse: true,
        pendingHabitAction: null,
      }));

      try {
        const res = await chatService.sendMessage(activeId || null, messageText);
        const reply = typeof res?.reply === "string" ? res.reply : (res?.data?.reply || res?.data?.message || "");
        const returnedSessionId = res.sessionId;

        if (returnedSessionId && returnedSessionId !== activeId) {
          activeId = returnedSessionId;
          set((state) => {
            const exists = state.chatSessions.some((s) => s.id === returnedSessionId);
            const updatedSessions = exists
              ? state.chatSessions
              : [
                  {
                    id: returnedSessionId,
                    title: res.title || "",
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  },
                  ...state.chatSessions,
                ];
            return {
              activeChatId: returnedSessionId,
              chatSessions: updatedSessions,
            };
          });
          localStorage.setItem("activeChatId", returnedSessionId);
        }

        const rawType = res.type || "coach_response";
        const rawStatus = res.status || "complete";
        const rawIntent = res.intent || "NORMAL_COACH";

        console.log(`[COACH UI] response type=${rawType}`);
        console.log(`[COACH UI] response intent=${rawIntent}`);

        // Strict response validation: ONLY render habit preview for explicit CREATE_HABIT intent and pending status
        const isPendingStatus =
          String(rawStatus).toLowerCase() === "pending" ||
          String(rawStatus).toUpperCase() === "AWAITING_CONFIRMATION";

        const isCreateHabitIntent =
          rawIntent === "CREATE_HABIT" || rawIntent === "CREATE_HABITS";

        const isHabitPreviewType =
          rawType === "habit_creation_preview" ||
          rawType === "create_habit" ||
          isCreateHabitIntent;

        const habitData = res.habit || res.preview;
        const hasValidHabitName = Boolean(
          habitData &&
            typeof habitData === "object" &&
            (habitData.name || habitData.title || (Array.isArray(habitData.habits) && habitData.habits.length > 0))
        );

        const isValidHabitCreationPreview =
          isPendingStatus && isCreateHabitIntent && isHabitPreviewType && hasValidHabitName;

        if (isValidHabitCreationPreview) {
          console.log("[COACH UI] habit preview received");
          const actionId =
            (res as any).actionId ||
            habitData.actionId ||
            `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

          const newPendingAction: CoachPendingAction = {
            actionId,
            sessionId: activeId || "",
            type: rawIntent === "CREATE_HABITS" ? "CREATE_HABITS" : "CREATE_HABIT",
            state: "PENDING",
            payload: habitData,
            messageId: tempAssistantMsgId,
            createdAt: Date.now(),
          };

          set((state) => {
            const hasTemp = state.chatMessages.some((m) => m.id === tempAssistantMsgId);
            const previewMsg: ChatMessage = {
              id: tempAssistantMsgId,
              sessionId: activeId || "",
              role: "assistant",
              content: reply || res.data?.reply || res.data?.message || "",
              isStreaming: false,
              intent: "CREATE_HABIT",
              status: "AWAITING_CONFIRMATION",
              actionId,
              preview: habitData,
              action: "CREATE_HABIT",
              actionPayload: habitData,
              suggestions: res.suggestions,
              data: res.data,
            };

            const nextMsgs = hasTemp
              ? state.chatMessages.map((m) => (m.id === tempAssistantMsgId ? previewMsg : m))
              : [...state.chatMessages, previewMsg];

            return {
              pendingHabitAction: newPendingAction,
              pendingActions: {
                ...state.pendingActions,
                [actionId]: newPendingAction,
              },
              chatMessages: nextMsgs,
              isSendingMessage: false,
              isGeneratingCoachResponse: false,
              chatLoading: false,
            };
          });
        } else {
          // Normal Coach response or structured EDIT/DELETE/OTHER action
          const responseAction = res.action || res.data?.action || res.data?.intent_action || rawIntent;
          const responseActionId = res.actionId || res.data?.actionId || habitData?.actionId;
          const responseHabitId = res.habit_id || res.habitId || res.data?.habit_id || res.data?.habitId || habitData?.habit_id || habitData?.habitId || habitData?.id;

          set((state) => {
            const hasTemp = state.chatMessages.some((m) => m.id === tempAssistantMsgId);
            const assistantMsg: ChatMessage = {
              id: tempAssistantMsgId,
              sessionId: activeId || "",
              role: "assistant",
              content: reply,
              isStreaming: false,
              intent: rawIntent,
              status: rawStatus,
              actionId: responseActionId,
              habit_id: responseHabitId,
              habitId: responseHabitId,
              preview: habitData,
              action: responseAction,
              actionPayload: habitData,
              suggestions: res.suggestions,
              data: res.data,
            };

            const nextMsgs = hasTemp
              ? state.chatMessages.map((m) => (m.id === tempAssistantMsgId ? assistantMsg : m))
              : [...state.chatMessages, assistantMsg];

            return {
              pendingHabitAction: null,
              chatMessages: nextMsgs,
              isSendingMessage: false,
              isGeneratingCoachResponse: false,
              chatLoading: false,
            };
          });

          // Check if the server response itself executed a DELETE_HABIT / DELETE_ALL_HABITS or confirmed it
          const rawRes = res as any;
          const isConfirmedServerDelete =
            (rawRes?.action === "DELETE_HABIT" || rawRes?.data?.action === "DELETE_HABIT" || rawIntent === "DELETE_HABIT") &&
            (rawRes?.deleted === true || rawRes?.data?.deleted === true || rawStatus === "DELETED" || rawStatus === "COMPLETED");

          const isConfirmedBulkDelete =
            (
              rawIntent === "HABITS_DELETED" ||
              rawStatus === "HABITS_DELETED" ||
              rawStatus === "DELETED" ||
              rawRes?.action === "HABITS_DELETED" ||
              rawRes?.data?.action === "HABITS_DELETED" ||
              rawRes?.data?.status === "HABITS_DELETED" ||
              rawRes?.data?.status === "DELETED"
            ) || (
              (rawIntent === "DELETE_ALL_HABITS" || rawRes?.action === "DELETE_ALL_HABITS" || rawRes?.data?.action === "DELETE_ALL_HABITS") &&
              (rawStatus === "DELETED" || rawStatus === "COMPLETED" || rawStatus === "HABITS_DELETED" || rawRes?.deleted === true || rawRes?.data?.deleted === true)
            );

          if (isConfirmedServerDelete || isConfirmedBulkDelete) {
            if (isConfirmedBulkDelete) {
              set({ habits: [] });
            }
            habitService.getHabits().then((fresh) => {
              set((state) => ({
                habits: safeArray(fresh),
                selectedHabit: null,
                selectedHabitId: null,
                pendingAction: null,
                pendingHabit: null,
                proposedHabit: null,
                previewHabit: null,
                editingHabit: null,
                editingHabitId: null,
                pendingHabitAction: null,
                isPreparingHabit: false,
                isConfirmingHabit: false,
              } as any));
            }).catch((err) => console.warn("Failed to refetch habits after server deletion response:", err));
            syncService.syncUserData(true).catch((e) => console.warn("[SYNC] post-delete sync:", e));
          }
        }

        // Update session title from backend canonical title response immediately if provided
        if (res.title && activeId) {
          set((state) => ({
            chatSessions: state.chatSessions.map((s) =>
              s.id === activeId ? { ...s, title: res.title, updatedAt: new Date().toISOString() } : s
            ),
          }));
        }

        // Fetch fresh chat sessions from backend so newly persisted conversations appear in history without page reload
        get().fetchSessions(false).catch((err) => {
          console.warn("[useStore] post-send fetchSessions notice:", err);
        });
      } catch (e: any) {
        console.error("[AI Coach] sendChatMessage failed:", e);

        let errorMessage = "An unknown error occurred";
        if (e?.response?.data) {
          const data = e.response.data;
          if (typeof data.error === "object" && data.error?.message) {
            errorMessage = data.error.message;
          } else if (typeof data.error === "string") {
            errorMessage = data.error;
          } else if (data.message) {
            errorMessage = data.message;
          } else if (data.details) {
            errorMessage = typeof data.details === "string" ? data.details : JSON.stringify(data.details);
          } else {
            errorMessage = typeof data === "string" ? data : JSON.stringify(data);
          }
        } else if (e?.message) {
          errorMessage = e.message;
        }

        const isDuplicate =
          e?.action === "DUPLICATE_HABIT" ||
          e?.response?.data?.action === "DUPLICATE_HABIT" ||
          e?.response?.data?.error?.action === "DUPLICATE_HABIT" ||
          errorMessage.toLowerCase().includes("duplicate") ||
          errorMessage.toLowerCase().includes("already have a habit with this name") ||
          errorMessage.toLowerCase().includes("already exists");

        if (isDuplicate) {
          const duplicateMsg =
            e?.response?.data?.message ||
            e?.response?.data?.error?.message ||
            (errorMessage.includes("already have a habit") ? errorMessage : "You already have a habit with this name.");

          set((state) => {
            const hasTemp = state.chatMessages.some((m) => m.id === tempAssistantMsgId);
            const duplicateReplyMsg: ChatMessage = {
              id: tempAssistantMsgId,
              sessionId: activeId || "",
              role: "assistant",
              content: duplicateMsg,
              isStreaming: false,
              intent: "DUPLICATE_HABIT",
              action: "DUPLICATE_HABIT",
            };

            const nextMsgs = hasTemp
              ? state.chatMessages.map((m) => (m.id === tempAssistantMsgId ? duplicateReplyMsg : m))
              : [...state.chatMessages, duplicateReplyMsg];

            return {
              chatMessages: nextMsgs,
              isSendingMessage: false,
              isGeneratingCoachResponse: false,
              chatLoading: false,
              pendingHabitAction: null,
            };
          });
          return;
        }

        const isAccountFrozen =
          errorMessage.includes("ACCOUNT_FROZEN") ||
          e?.response?.data?.code === "ACCOUNT_FROZEN" ||
          e?.response?.data?.error === "ACCOUNT_FROZEN" ||
          e?.response?.status === 423;

        if (isAccountFrozen) {
          const freezeUntil = getFreezeUntil(get().user);
          const formattedDate = formatFreezeDate(freezeUntil);
          errorMessage = `❄️ Your streak is currently protected until ${formattedDate || "scheduled expiration"}. Habit completion will automatically return when the freeze ends.`;
        }

        set((state) => {
          const hasTemp = state.chatMessages.some((m) => m.id === tempAssistantMsgId);
          const errorMsg: ChatMessage = {
            id: tempAssistantMsgId,
            sessionId: activeId || "",
            role: "assistant",
            content: isAccountFrozen ? errorMessage : `⚠️ Couldn't send message: ${errorMessage}`,
            error: errorMessage,
            isStreaming: false,
          };

          const nextMsgs = hasTemp
            ? state.chatMessages.map((m) => (m.id === tempAssistantMsgId ? errorMsg : m))
            : [...state.chatMessages, errorMsg];

          return {
            chatMessages: nextMsgs,
            isSendingMessage: false,
            isGeneratingCoachResponse: false,
            chatLoading: false,
          };
        });
      } finally {
        isSendChatMessageInFlight = false;
      }
    },

    regenerateMessage: async (messageId) => {
      const messages = get().chatMessages;
      if (messages.length === 0) return;

      const targetIdx = messageId
        ? messages.findIndex((m) => m.id === messageId)
        : messages.map((m, idx) => ({ m, idx })).filter(({ m }) => m.role === "assistant").pop()?.idx ?? -1;

      if (targetIdx === -1) return;
      const targetMsg = messages[targetIdx];
      if (targetMsg.isRegenerating) return; // Prevent duplicate concurrent regeneration

      // Locate corresponding user message
      let userPrompt = "";
      for (let i = targetIdx - 1; i >= 0; i--) {
        if (messages[i].role === "user") {
          userPrompt = messages[i].content;
          break;
        }
      }
      if (!userPrompt) {
        const userMsgs = messages.filter((m) => m.role === "user");
        if (userMsgs.length > 0) {
          userPrompt = userMsgs[userMsgs.length - 1].content;
        }
      }

      if (!userPrompt) return;

      const originalContent = targetMsg.content;
      const activeId = targetMsg.sessionId || get().activeChatId;

      // Mark target message as regenerating
      set((state) => ({
        chatMessages: state.chatMessages.map((m) =>
          m.id === targetMsg.id ? { ...m, isRegenerating: true, error: null } : m
        ),
      }));

      try {
        const res = await chatService.sendMessage(activeId || null, userPrompt);
        const reply = res.reply || res.data?.reply || res.data?.message || "";

        set((state) => ({
          chatMessages: state.chatMessages.map((m) =>
            m.id === targetMsg.id
              ? {
                  ...m,
                  content: reply,
                  isRegenerating: false,
                  suggestions: res.suggestions,
                  error: null,
                }
              : m
          ),
        }));
      } catch (err: any) {
        console.error("[useStore] Message regeneration failed:", err);
        const errorMsg =
          err?.response?.data?.error?.message ||
          err?.response?.data?.message ||
          err?.message ||
          "Couldn't regenerate message.";
        set((state) => ({
          chatMessages: state.chatMessages.map((m) =>
            m.id === targetMsg.id
              ? {
                  ...m,
                  content: originalContent,
                  isRegenerating: false,
                  error: errorMsg,
                }
              : m
          ),
        }));
      }
    },

    editPreviousMessage: async (messageId, newContent) => {
      try {
        await chatService.editMessage(messageId, newContent);
        // Optimistically update local UI
        set((state) => {
          const updated = state.chatMessages.map(m => 
            m.id === messageId ? { ...m, content: newContent } : m
          );
          return { chatMessages: updated };
        });
      } catch (e) {
        console.warn("Failed to edit message:", e);
      }
    },

    setPendingAction: (action) => {
      set((state) => ({
        pendingActions: {
          ...state.pendingActions,
          [action.actionId]: action,
        },
      }));
    },

    updatePendingActionState: (actionId, state, extra) => {
      set((s) => {
        const existing = s.pendingActions[actionId];
        if (!existing) return s;
        return {
          pendingActions: {
            ...s.pendingActions,
            [actionId]: {
              ...existing,
              state,
              ...(extra || {}),
            },
          },
        };
      });
    },

    removePendingAction: (actionId) => {
      console.log("[COACH UI] habit preview cleared");
      set((state) => {
        const next = { ...state.pendingActions };
        delete next[actionId];
        const nextPendingHabit = state.pendingHabitAction?.actionId === actionId ? null : state.pendingHabitAction;
        return {
          pendingHabitAction: nextPendingHabit,
          pendingActions: next,
          isPreparingHabit: false,
          isConfirmingHabit: false,
          chatMessages: state.chatMessages.map((m) =>
            m.actionId === actionId
              ? {
                  ...m,
                  status: m.status === "FAILED" ? "FAILED" : m.status === "CANCELLED" ? "CANCELLED" : "COMPLETED",
                  preview: undefined,
                  action: undefined,
                  actionPayload: undefined,
                }
              : m
          ),
        };
      });
    },

    clearAllPendingActions: () => {
      console.log("[COACH UI] habit preview cleared");
      console.log("[COACH NEW CHAT] cleared pending actions");
      set({ pendingActions: {}, pendingHabitAction: null });
    },
  };
});
