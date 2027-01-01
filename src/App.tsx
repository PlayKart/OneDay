import { useEffect, useState, lazy, Suspense, type ReactNode } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  Warning,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { useStore } from './store/useStore';
import { Toaster } from 'react-hot-toast';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { ScreenErrorBoundary } from './components/ScreenErrorBoundary';
import { colors } from './components/ui/tokens';
import { resolveOnboardingStatus, OnboardingLogicalStatus } from './utils';
import {
  ROUTE_CHANGE_EVENT,
  getCurrentPath,
  getTabForPath,
  isUnknownPath,
  TAB_PATHS,
  notifyRouteChange,
} from './utils/routes';
import { applyPageMeta, resolvePageMeta } from './utils/pageMeta';
import { isParentPath } from './utils/parentRoutes';
import { resolveLegalRoute } from './utils/legalRoutes';
import { normalizeParentalAccessCode, PARENTAL_ACCESS_CODES } from './utils/parentalAccess';
import type { ParentalAccessCode } from './types/parental';
import { REGISTRATION_PATH } from './constants/parental';
import { getLocalCalendarDate } from './utils/streakUtils';
import { getAuthErrorMessage, isIdentityReviewCode } from './utils/backendErrors';
import { userService } from './services/userService';
import { ONEDAY_CONTACT } from './constants';
import { performSignOut } from './services/signOutService';
import { requestSignOut } from './store/signOutPromptStore';
import { SignOutConfirmHost } from './components/SignOutConfirmHost';

// Lazy loading screen components with resilient retry logic
const DashboardScreen = lazyWithRetry(() => import('./components/screens/DashboardScreen'), 'DashboardScreen');
const HabitsScreen = lazyWithRetry(() => import('./components/screens/HabitsScreen'), 'HabitsScreen');
const CoachScreen = lazyWithRetry(() => import('./components/screens/CoachScreen'), 'CoachScreen');
const SettingsScreen = lazyWithRetry(() => import('./components/screens/SettingsScreen'), 'SettingsScreen');
const LandingScreen = lazyWithRetry(() => import('./components/screens/LandingScreen'), 'LandingScreen');

import { MainLayout } from './components/MainLayout';
import { useTodayMounted } from './hooks/useOpeningReveal';
import { markTodayMounted, openingSequenceRan } from './utils/openingReveal';
const TitleUnlockModal = lazy(() => import('./components/TitleUnlockModal').then(m => ({ default: m.TitleUnlockModal })));
const TitleLossModal = lazy(() => import('./components/TitleLossModal').then(m => ({ default: m.TitleLossModal })));
const LevelUpModal = lazy(() => import('./components/LevelUpAnimation').then(m => ({ default: m.LevelUpModal })));
const AchievementUnlockModal = lazy(() => import('./components/AchievementUnlockModal').then(m => ({ default: m.AchievementUnlockModal })));
const AchievementDetailModal = lazy(() => import('./components/AchievementDetailModal').then(m => ({ default: m.AchievementDetailModal })));
const OnboardingModal = lazy(() => import('./components/OnboardingModal').then(m => ({ default: m.OnboardingModal })));
const AppIntroFlow = lazy(() => import('./components/AppIntroFlow').then(m => ({ default: m.AppIntroFlow })));
const ShareStreakModal = lazy(() => import('./components/ShareStreakModal').then(m => ({ default: m.ShareStreakModal })));
const ProductTour = lazy(() => import('./components/ProductTour').then(m => ({ default: m.ProductTour })));
const ParentPortal = lazyWithRetry(() => import('./components/parent/ParentPortal'), 'ParentPortal');
const ParentalAccessGate = lazyWithRetry(() => import('./components/parental/ParentalAccessGate'), 'ParentalAccessGate');
const NotFoundScreen = lazyWithRetry(() => import('./components/screens/NotFoundScreen').then(m => ({ default: m.NotFoundScreen })), 'NotFoundScreen');
const LegalPageView = lazyWithRetry(() => import('./components/LegalPageView').then(m => ({ default: m.LegalPageView })), 'LegalPageView');
const ParentalAccessLock = lazyWithRetry(() => import('./components/parental/ParentalAccessLock').then(m => ({ default: m.ParentalAccessLock })), 'ParentalAccessLock');
const OnboardingTransition = lazyWithRetry(() => import('./components/OnboardingTransition').then(m => ({ default: m.OnboardingTransition })), 'OnboardingTransition');
const AppOpeningLoader = lazyWithRetry(() => import('./components/AppOpeningLoader').then(m => ({ default: m.AppOpeningLoader })), 'AppOpeningLoader');

const ONBOARDED_MARKER_PREFIX = "oneday_onboarded_";

function onboardedMarkerKey(uid: string): string {
  return `${ONBOARDED_MARKER_PREFIX}${uid}`;
}

/**
 * True when this device has already seen a completed backend sync for the
 * account. The marker is written only after the backend reported a finished
 * onboarding, so it is a routing hint, never authorization: every screen the
 * hint leads to still asks the backend for the access answer.
 */
export function readOnboardedHint(uid: string | null | undefined): boolean {
  if (!uid) return false;
  try {
    return localStorage.getItem(onboardedMarkerKey(uid)) === "true";
  } catch (_) {
    return false;
  }
}

export type AppState =
  | "INITIALIZING"
  | "UNAUTHENTICATED"
  | "AUTHENTICATED_SYNC_ERROR"
  | "AUTHENTICATED_LOADING"
  | "AUTHENTICATED_ONBOARDING_INCOMPLETE"
  | "AUTHENTICATED_INTRO"
  | "AUTHENTICATED_READY";

/**
 * Authoritative Pure Selector for deterministic App State transitions
 */
export function getAppState({
  initialized,
  firebaseUser,
  user,
  loading,
  profileSynced,
  backendError,
  onboardedHint = false,
}: {
  initialized: boolean;
  firebaseUser: any;
  user: any;
  loading: boolean;
  profileSynced: boolean;
  backendError: string | null;
  /** True when this device already saw a completed onboarding for the account. */
  onboardedHint?: boolean;
}): AppState {
  // 1. Auth not yet initialized -> "Calibrating Your System"
  if (!initialized) {
    return "INITIALIZING";
  }

  // 2. Unauthenticated user -> Landing Screen
  if (!firebaseUser) {
    return "UNAUTHENTICATED";
  }

  const uid = firebaseUser.uid || user?.id || "";

  // A new user has no finished onboarding yet. The first sync can refuse with
  // PARENTAL_ACCESS_DOB_REQUIRED (Google, no date of birth) or
  // PARENTAL_ACCESS_GUEST_RESTRICTED (guest, no date of birth). Both must open
  // onboarding (name, then date of birth). The "correct your date of birth"
  // screen is only for an account that already finished onboarding and lost its
  // saved date, so it needs the marker below.
  const normalizedBackendError =
    typeof backendError === "string" ? backendError.trim().toUpperCase() : "";
  const opensOnboardingOnFirstSync =
    normalizedBackendError === "PARENTAL_ACCESS_DOB_REQUIRED" ||
    normalizedBackendError === "PARENTAL_ACCESS_GUEST_RESTRICTED";
  if (opensOnboardingOnFirstSync && !profileSynced && !onboardedHint) {
    return "AUTHENTICATED_ONBOARDING_INCOMPLETE";
  }

  // A cached profile/intro flag is never authorization to mount the protected
  // app: a successful backend sync must happen for this authenticated session.
  if (backendError && !profileSynced) {
    return "AUTHENTICATED_SYNC_ERROR";
  }

  const onboardingStatus: OnboardingLogicalStatus = user ? resolveOnboardingStatus(user) : "unknown";
  if (profileSynced && onboardingStatus === "complete") {
    if (uid) {
      try { localStorage.setItem(onboardedMarkerKey(uid), "true"); } catch (_) {}
    }
    return "AUTHENTICATED_READY";
  }

  if (profileSynced && onboardingStatus === "incomplete") {
    return "AUTHENTICATED_ONBOARDING_INCOMPLETE";
  }

  // A completed sync without an onboarding status is a protocol error, not an
  // endless loading state or permission to show an empty dashboard.
  if (profileSynced && onboardingStatus === "unknown") {
    return "AUTHENTICATED_SYNC_ERROR";
  }

  return "AUTHENTICATED_LOADING";
}

/**
 * Observe-only marker for the opening animation: it fires only when the
 * protected app subtree really mounted, so the zip may reveal Today. It makes
 * no auth, routing or parental decision; the gate still owns access.
 */
function TodayMountedSignal() {
  useEffect(() => {
    markTodayMounted();
  }, []);
  return null;
}

function AppContent() {
  const { 
    user, 
    firebaseUser, 
    initialized, 
    loading, 
    backendError, 
    profileSynced, 
    refreshFromBackend, 
    activeTab, 
    setActiveTab,
    incrementProfileVersion,
    isShareStreakOpen,
    shareStreakHabitId,
    closeShareStreakModal
  } = useStore();

  // Routing hint only: it decides between onboarding and the DOB correction
  // screen. It never unlocks a screen; the parental gate still asks the backend.
  const onboardedHint = readOnboardedHint(firebaseUser?.uid);

  const appState = getAppState({
    initialized,
    firebaseUser,
    user,
    loading,
    profileSynced,
    backendError,
    onboardedHint,
  });

  const isDev = Boolean((import.meta as any).env?.DEV);

  // A sync failure can carry a parental-access refusal code. It decides the
  // screen, and it never opens a protected route for a guest or a minor.
  const parentalAccessCode = normalizeParentalAccessCode(backendError);

  // App-opening animation state. It plays once per page load and never on a
  // tab switch, because this component stays mounted across tabs.
  const [openingDone, setOpeningDone] = useState(() => openingSequenceRan());
  const todayMounted = useTodayMounted();
  const [gateGraceElapsed, setGateGraceElapsed] = useState(false);

  // The parental gate answers after the app state is READY. The opening screen
  // must not hold a blocked or still-checking account, so it falls back to a
  // plain fade when Today has not mounted in time.
  useEffect(() => {
    if (gateGraceElapsed) return;
    if (appState !== "AUTHENTICATED_READY" || !profileSynced) return;
    const timer = window.setTimeout(() => setGateGraceElapsed(true), 1500);
    return () => window.clearTimeout(timer);
  }, [appState, profileSynced, gateGraceElapsed]);

  // Current pathname (kept in state so 404 detection re-renders on navigation)
  const [currentPath, setCurrentPath] = useState<string>(() => getCurrentPath());

  // The parent portal owns /parent/* and must render regardless of the child's
  // authentication or sync state.
  const isParentRoute = isParentPath(currentPath);

  // Legal pages render for everyone, with no auth, onboarding or parental gate.
  const legalRoute = resolveLegalRoute(currentPath);

  useEffect(() => {
    const syncPath = () => setCurrentPath(getCurrentPath());
    window.addEventListener('popstate', syncPath);
    window.addEventListener(ROUTE_CHANGE_EVENT, syncPath);
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener(ROUTE_CHANGE_EVENT, syncPath);
    };
  }, []);

  // Performance measurement: measure transition between calibration complete and Protocol Alpha visible
  useEffect(() => {
    if (appState === "AUTHENTICATED_READY" || appState === "AUTHENTICATED_LOADING") {
      try {
        performance.mark("protocolAlphaAppVisible");
        if (performance.getEntriesByName("calibrationComplete").length > 0) {
          const measures = performance.getEntriesByName("calibrationToProtocolAlphaTotal");
          if (measures.length === 0) {
            const measure = performance.measure(
              "calibrationToProtocolAlphaTotal",
              "calibrationComplete",
              "protocolAlphaAppVisible"
            );
            if (isDev) {
              console.log(
                `[PERF] Calibration complete -> Protocol Alpha UI transition latency: ${measure.duration.toFixed(2)}ms`
              );
            }
          }
        }
      } catch (_) {}
    }
  }, [appState, isDev]);

  // URL History Synchronization (telemetry logs gated to DEV)
  useEffect(() => {
    if (isParentRoute) return;

    if (isDev) {
      const onboardingLogical: OnboardingLogicalStatus = user ? resolveOnboardingStatus(user) : "unknown";
      console.log(`[ONBOARDING STATUS] resolved = ${onboardingLogical} | state = ${appState}`);
    }

    // Synchronize browser URL bar without unrequested redirects.
    // Unknown paths are preserved so the custom 404 screen can render instead
    // of silently rewriting the URL to the landing page.
    if (appState === "UNAUTHENTICATED") {
      const path = window.location.pathname;
      const keepPath =
        path === "/landing" ||
        path === "/terms" ||
        path === "/privacy" ||
        isUnknownPath(path);
      if (!keepPath) {
        window.history.replaceState({}, "", "/landing");
        notifyRouteChange();
      }
    } else if (appState === "AUTHENTICATED_ONBOARDING_INCOMPLETE") {
      if (window.location.pathname !== "/onboarding") {
        window.history.replaceState({}, "", "/onboarding");
      }
    } else if (appState === "AUTHENTICATED_INTRO") {
      if (window.location.pathname !== "/intro") {
        window.history.replaceState({}, "", "/intro");
      }
    } else if (appState === "AUTHENTICATED_READY") {
      const path = window.location.pathname;
      if (path === "/onboarding" || path === "/intro" || path === "/landing") {
        window.history.replaceState({}, "", "/dashboard");
        notifyRouteChange();
      }
    }
  }, [appState, initialized, firebaseUser, user, loading, profileSynced, backendError]);

  // Log Navigation/Route Changes (DEV only — never noisy in production consoles)
  useEffect(() => {
    if (!isDev) return;
    console.log(`[STARTUP SEQUENCE - Navigation] Tab/Route changed to: ${activeTab}`);
  }, [activeTab, isDev]);

  // Browser navigation sync (back/forward). Unknown paths fall back to the dashboard
  // and are rendered as the custom 404 screen by the branch below.
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (isUnknownPath(path)) {
        // Leave the tab as-is; the 404 branch renders instead of a screen.
        return;
      }
      const nextTab = getTabForPath(path);
      if (useStore.getState().activeTab !== nextTab) {
        useStore.getState().setActiveTab(nextTab);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Refresh on day change / focus
  useEffect(() => {
    if (!firebaseUser) return;

    let lastCheckedDate = getLocalCalendarDate();

    const checkNewDayAndRefresh = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const currentDate = getLocalCalendarDate();
      if (currentDate !== lastCheckedDate) {
        lastCheckedDate = currentDate;
        refreshFromBackend();
      }
    };

    const interval = setInterval(checkNewDayAndRefresh, 60000);

    const handleFocus = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      checkNewDayAndRefresh();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [firebaseUser, refreshFromBackend]);

  // Document title, meta description and robots directives.
  // Public pages stay indexable; every authenticated screen is noindex.
  useEffect(() => {
    if (isParentRoute) return; // ParentPortal sets its own private page meta.


    if (legalRoute) {
      applyPageMeta(resolvePageMeta(currentPath, "UNAUTHENTICATED", activeTab));
      return;
    }

    const appStateGroup: "UNAUTHENTICATED" | "READY" | "OTHER" =
      appState === "UNAUTHENTICATED" ? "UNAUTHENTICATED" : appState === "AUTHENTICATED_READY" ? "READY" : "OTHER";

    const unknownRoute =
      isUnknownPath(currentPath) &&
      (appState === "AUTHENTICATED_READY" || appState === "UNAUTHENTICATED");

    // Signed-in users get a dashboard-level title while auth/sync screens are
    // resolving, so no screen is ever left with the raw marketing title.
    if (appStateGroup === "OTHER") {
      if (appState === "INITIALIZING") {
        document.title = "Initializing — OneDay";
      } else {
        document.title = "Syncing — OneDay";
      }
      return;
    }

    applyPageMeta(resolvePageMeta(currentPath, appStateGroup, activeTab, { unknownRoute }));
  }, [currentPath, appState, activeTab, firebaseUser, legalRoute]);

  // ── LEGAL PAGES: /privacy, /terms and their /settings/* aliases ──────────
  // These render before every auth, onboarding and parental gate. LegalPageView
  // makes no API calls.
  if (legalRoute) {
    return (
      <Suspense fallback={null}>
        <LegalPageView route={legalRoute} />
      </Suspense>
    );
  }

  // ── PARENT PORTAL: /parent/* renders outside the child application ───────
  if (isParentRoute) {
    return (
      <Suspense fallback={
        <div className="min-h-screen bg-surface flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-line border-t-white rounded-full animate-spin" />
        </div>
      }>
        <ParentPortal />
      </Suspense>
    );
  }

  // ── App opening animation ────────────────────────────────────────────────
  // The overlay covers the first screen of a session. It closes when Today's
  // data is ready, and it fades without a zoom when the app opens another
  // screen (landing, onboarding, intro) or an error.
  const showOpening = !openingDone && !legalRoute && !isParentRoute;
  const openingCovers = !openingDone;
  const todayDataReady =
    appState === "AUTHENTICATED_READY" && profileSynced && Boolean(user) && !backendError;
  const loaderLeaving =
    appState === "UNAUTHENTICATED" ||
    appState === "AUTHENTICATED_SYNC_ERROR" ||
    appState === "AUTHENTICATED_ONBOARDING_INCOMPLETE" ||
    appState === "AUTHENTICATED_INTRO";
  const loaderReady = todayDataReady && (todayMounted || gateGraceElapsed);

  // ── BRANCH 1: INITIALIZING -> App opening animation ──────────────────────
  // The old splash screen stays as the fallback for a load that starts after
  // the opening animation already played (for example a later sign-in).
  let content: ReactNode;

  if (appState === "INITIALIZING") {
    content = openingCovers ? null : (
      <OnboardingTransition
        variant="calibrating"
        status="syncing"
        persistent={true}
        buttonText="Setting up OneDay"
        onAction={() => {}}
      />
    );
  }

  // ── BRANCH 2: UNAUTHENTICATED -> Landing Screen (or 404 for unknown URLs) ─
  if (appState === "UNAUTHENTICATED") {
    if (isUnknownPath(currentPath)) {
      content = (
        <NotFoundScreen
          destinationLabel="Back to OneDay"
          onReturn={() => {
            window.history.pushState({}, "", "/landing");
            notifyRouteChange();
          }}
          secondaryHref="/landing"
          secondaryLabel="Open the OneDay homepage"
        />
      );
    }
    content = (
      <ScreenErrorBoundary name="LandingScreen">
        <Suspense fallback={
          <div className="min-h-screen bg-surface flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-line border-t-white rounded-full animate-spin" />
          </div>
        }>
          <LandingScreen />
        </Suspense>
      </ScreenErrorBoundary>
    );
  }

  // ── BRANCH 3: AUTHENTICATED_SYNC_ERROR -> Sync Error Screen ───────────────
  if (appState === "AUTHENTICATED_SYNC_ERROR") {
    if (parentalAccessCode) {
      content = (
        <Suspense fallback={null}>
        <ParentalAccessLock
          code={
            parentalAccessCode && (PARENTAL_ACCESS_CODES as readonly string[]).includes(
              String(parentalAccessCode).toUpperCase()
            )
              ? (String(parentalAccessCode).toUpperCase() as ParentalAccessCode)
              : "PARENTAL_ACCESS_CHECK_FAILED"
          }
          onSignOut={() => {
            requestSignOut();
          }}
          onCreateAccount={() => {
            void performSignOut().finally(() => {
              if (typeof window !== "undefined") window.location.assign(REGISTRATION_PATH);
            });
          }}
          onRetry={() => {
            useStore.setState({ backendError: null, loading: true, profileSynced: false });
            void refreshFromBackend();
          }}
          onSaveDob={async (dob) => {
            await userService.correctDateOfBirth(dob);
            useStore.setState({ backendError: null, loading: true, profileSynced: false });
            await refreshFromBackend();
          }}
        />
        </Suspense>
      );
    }
    const needsAccountReview = isIdentityReviewCode(backendError);
    content = (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center font-sans p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-accent border border-accent flex items-center justify-center text-accent mb-6">
          <Warning size={32} />
        </div>
        <h2 className="text-xl font-bold text-text mb-2">
          {needsAccountReview ? "This account needs review" : "We couldn't load your account"}
        </h2>
        <p role="alert" className="text-text text-sm max-w-sm mb-6 leading-relaxed">
          {getAuthErrorMessage(backendError)}
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={async () => {
              useStore.setState({ backendError: null, loading: true, profileSynced: false });
              await refreshFromBackend();
            }}
            className="flex items-center justify-center gap-2 bg-text text-bg text-xs font-bold   px-6 py-3 rounded-xl hover:bg-text transition-all cursor-pointer  "
          >
            <ArrowClockwise size={14} />
            <span>Retry</span>
          </button>
          <button
            onClick={() => { requestSignOut(); }}
            className="flex items-center justify-center gap-2 bg-surface text-text text-xs font-bold   px-6 py-3 rounded-xl border border-line hover:bg-surface transition-all cursor-pointer"
          >
            Sign out
          </button>
          <a
            href={ONEDAY_CONTACT.emailMailto}
            className="flex items-center justify-center gap-2 bg-surface text-text text-xs font-bold   px-6 py-3 rounded-xl border border-line hover:bg-surface transition-all cursor-pointer"
          >
            Contact support
          </a>
        </div>
      </div>
    );
  }

  // ── BRANCH 4: AUTHENTICATED_LOADING -> Syncing / Resolving Profile Screen ─
  if (appState === "AUTHENTICATED_LOADING") {
    content = openingCovers ? null : (
      <OnboardingTransition
        variant="protocol"
        status={backendError ? "error" : "syncing"}
        errorMessage={backendError ? getAuthErrorMessage(backendError) : null}
        persistent={true}
        buttonText="Try again"
        onRetry={async () => {
          console.log("[SYNC] Retrying sync from loading screen...");
          useStore.setState({ backendError: null, loading: false, profileSynced: false });
          await refreshFromBackend();
        }}
        onSignOut={() => { requestSignOut(); }}
        onAction={async () => {
          console.log("[AUTH] Manual retry invoked from loading screen");
          useStore.setState({ backendError: null, loading: false, profileSynced: false });
          await refreshFromBackend();
        }}
      />
    );
  }

  // ── BRANCH 5: AUTHENTICATED_ONBOARDING_INCOMPLETE -> Onboarding Modal ─────
  // CRITICAL: Rendered ONLY when authentication is resolved, user exists, and status is explicitly "incomplete"
  if (appState === "AUTHENTICATED_ONBOARDING_INCOMPLETE") {
    content = (
      <div className="min-h-screen bg-surface flex items-center justify-center relative overflow-hidden">
        <Toaster 
          position="top-center" 
          toastOptions={{
            style: {
              background: colors.bg,
              color: colors.text,
              border: `1px solid ${colors.line}`,
              backdropFilter: 'blur(10px)',
              fontSize: '12px',
              fontWeight: 'bold',
              borderRadius: '12px',
            }
          }} 
        />
        <OnboardingModal 
          isOpen={true} 
          onComplete={() => {
            console.log("[ONBOARDING] Completion callback triggered.");
            localStorage.removeItem("oneday_onboarding_step");
            localStorage.removeItem("oneday_onboarding_data");
            const uid = firebaseUser?.uid || user?.id;
            if (uid) {
              sessionStorage.setItem(`oneday_newly_onboarded_${uid}`, "true");
              localStorage.setItem(`oneday_newly_onboarded_${uid}`, "true");
            }
            incrementProfileVersion();
          }} 
        />
      </div>
    );
  }

  // ── BRANCH 6: AUTHENTICATED_INTRO -> App Intro Flow ──────────────────────
  if (appState === "AUTHENTICATED_INTRO") {
    content = (
      <AppIntroFlow 
        userId={firebaseUser.uid} 
        userName={user?.name} 
        onComplete={() => {
          console.log("[App Intro] Completed intro. Navigating to /dashboard");
          localStorage.setItem(`oneday_intro_seen_${firebaseUser.uid}`, "true");
          if (window.location.pathname !== "/dashboard") {
            window.history.replaceState({}, "", "/dashboard");
          }
          incrementProfileVersion();
        }} 
      />
    );
  }

  // ── BRANCH 6.5: AUTHENTICATED_READY + unknown path -> Custom 404 ─────────
  // Rendered inside MainLayout so the user keeps their session AND the bottom
  // navigation stays reachable — picking a tab simply leaves the 404 state.
  if (appState === "AUTHENTICATED_READY" && isUnknownPath(currentPath)) {
    content = (
      <div className="min-h-screen relative overflow-hidden bg-surface">
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: colors.bg,
              color: colors.text,
              border: `1px solid ${colors.line}`,
              backdropFilter: 'blur(10px)',
              fontSize: '12px',
              fontWeight: 'bold',
              borderRadius: '12px',
            }
          }}
        />
        <MainLayout>
          <NotFoundScreen
            embedded
            destinationLabel="Back to dashboard"
            onReturn={() => {
              window.history.pushState({}, "", TAB_PATHS.dashboard);
              notifyRouteChange();
              setActiveTab("dashboard");
            }}
          />
        </MainLayout>
      </div>
    );
  }

  // ── BRANCH 7: AUTHENTICATED_READY -> Main Protected App ──────────────────
  // The parental consent gate wraps the protected app: a child session only
  // mounts these screens when the backend reports access is allowed.
  if (appState === "AUTHENTICATED_READY") {
  content = (
    <Suspense fallback={
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-line border-t-white rounded-full animate-spin" />
      </div>
    }>
    <ParentalAccessGate>
    <TodayMountedSignal />
    <div className="min-h-screen relative overflow-hidden bg-surface">
      <Toaster 
        position="top-center" 
        toastOptions={{
          style: {
            background: colors.bg,
            color: colors.text,
            border: `1px solid ${colors.line}`,
            backdropFilter: 'blur(10px)',
            fontSize: '12px',
            fontWeight: 'bold',
            borderRadius: '12px',
          }
        }} 
      />
      {/* Background Orbs */}
      <div className="orb w-[500px] h-[500px] bg-surface top-[-100px] right-[-100px]" />
      <div className="orb w-[400px] h-[400px] bg-surface bottom-[-50px] left-[-50px]" />

      <div className="relative z-10 h-[100dvh] overflow-hidden">
        <MainLayout>
          <ScreenErrorBoundary name="MainApp">
            <Suspense fallback={
              <div className="flex items-center justify-center h-[50vh] w-full">
                <div className="w-8 h-8 border-2 border-line border-t-white rounded-full animate-spin" />
              </div>
            }>
              {activeTab === "dashboard" && <DashboardScreen />}
              {activeTab === "habits" && <HabitsScreen />}
              {activeTab === "coach" && <CoachScreen />}
              {activeTab === "settings" && <SettingsScreen />}
            </Suspense>
          </ScreenErrorBoundary>
        </MainLayout>

        <ProductTour />
        <TitleUnlockModal />
        <TitleLossModal />
        <LevelUpModal />
        <AchievementUnlockModal />
        <AchievementDetailModal />
        <ShareStreakModal isOpen={isShareStreakOpen} onClose={closeShareStreakModal} preselectedHabitId={shareStreakHabitId} />
      </div>
    </div>
    </ParentalAccessGate>
    </Suspense>
  );
  }

  return (
    <>
      <Suspense fallback={null}>{content}</Suspense>
      <SignOutConfirmHost />
      {showOpening && (
        <Suspense fallback={null}>
          <AppOpeningLoader
            ready={loaderReady}
            revealToday={todayMounted}
            leaving={loaderLeaving}
            onFinished={() => setOpeningDone(true)}
          />
        </Suspense>
      )}
    </>
  );
}

/**
 * Root application shell.
 *
 * MotionConfig honors the OS-level "reduce motion" preference for every
 * animation in the tree (issue 20: reduced-motion support), without having to
 * touch each individual component.
 */
export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppContent />
    </MotionConfig>
  );
}
