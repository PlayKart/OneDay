// src/components/parent/ParentPortal.tsx
//
// Router for the parent-facing portal (/parent/login, /parent/consent,
// /parent/dashboard).
//
// This portal is rendered outside the child application shell and never reads or
// writes the child's Firebase session, Zustand user, or onboarding state.
//
// Unknown `/parent/*` URLs render a not-found page. They no longer fall back to
// the dashboard, so a mistyped or stale link cannot look like a real guardian
// screen.

import React, { useCallback, useEffect, useState } from "react";
import { useParentSession } from "../../hooks/useParentSession";
import { PARENT_CSRF_FAILED_EVENT, PARENT_SESSION_EXPIRED_EVENT } from "../../api/parentClient";
import { ParentLoginScreen } from "./ParentLoginScreen";
import { ParentConsentApproval } from "./ParentConsentApproval";
import { ParentDashboard } from "./ParentDashboard";
import { ParentNotFound } from "./ParentNotFound";
import { ParentShell } from "./ParentShell";
import { Button } from "../ui/Button";
import { ROUTE_CHANGE_EVENT, notifyRouteChange } from "../../utils/routes";
import {
  PARENT_ROUTE_PATHS,
  isParentPath,
  resolveParentPath,
  type ParentRouteResolution,
} from "../../utils/parentRoutes";

export const PARENT_ROUTES = PARENT_ROUTE_PATHS;

// Kept as a re-export for the application shell, which uses it to skip the
// child-app 404 and title handling.
export { isParentPath };

/** Resolve the current URL, rewriting the bare `/parent` entry point. */
function readPath(): ParentRouteResolution {
  if (typeof window === "undefined") return resolveParentPath(PARENT_ROUTE_PATHS.login);
  const resolution = resolveParentPath(window.location.pathname);
  if (resolution.redirectTo && resolution.redirectTo !== window.location.pathname) {
    try {
      window.history.replaceState({}, "", resolution.redirectTo);
    } catch {
      // A locked-down browser can refuse replaceState; the resolved route is
      // still correct for this render.
    }
    return resolveParentPath(resolution.redirectTo);
  }
  return resolution;
}

function usePortalPath() {
  const [resolution, setResolution] = useState<ParentRouteResolution>(() => readPath());

  useEffect(() => {
    const sync = () => setResolution(readPath());
    window.addEventListener("popstate", sync);
    window.addEventListener(ROUTE_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener(ROUTE_CHANGE_EVENT, sync);
    };
  }, []);

  const navigate = useCallback((next: string) => {
    if (typeof window !== "undefined" && window.location.pathname !== next) {
      window.history.pushState({}, "", next);
      notifyRouteChange();
    }
    setResolution(resolveParentPath(next));
  }, []);

  return { resolution, navigate };
}

/** `?child=<id>` selects the account on the consent screen. */
function readChildIdFromQuery(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = new URLSearchParams(window.location.search).get("child");
    return value ? value.trim() || null : null;
  } catch {
    return null;
  }
}

export function ParentPortal() {
  const { resolution, navigate } = usePortalPath();
  const route = resolution.route;

  // The consent screen is reached from an invitation link, so its fragment token
  // is exchanged through the invitation endpoint; every other page uses the
  // login exchange.
  const {
    status,
    session,
    error,
    next,
    suggestedEmail,
    signIn,
    logout,
    refreshSession,
    retryCsrf,
    csrfFailed,
  } = useParentSession({ invitation: route === "consent" });
  const [sessionExpired, setSessionExpired] = useState(false);
  const [childId] = useState<string | null>(() => readChildIdFromQuery());

  useEffect(() => {
    document.title = "Parent portal — OneDay";
    let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", "noindex, nofollow");
  }, []);

  // An invitation exchange only validates the invitation and sends the guardian
  // to sign in. A login exchange creates the session and decides the landing
  // screen (consent when the backend asks for a decision, else dashboard).
  useEffect(() => {
    if (!next) return;
    if (next === "login") {
      if (status === "anonymous") navigate(PARENT_ROUTE_PATHS.login);
      return;
    }
    if (status !== "authenticated") return;
    navigate(next === "consent" ? PARENT_ROUTE_PATHS.consent : PARENT_ROUTE_PATHS.dashboard);
  }, [status, next, navigate]);

  const handleLogout = useCallback(() => {
    void logout().then(() => navigate(PARENT_ROUTE_PATHS.login));
  }, [logout, navigate]);

  // A 401 from any parent request means the cookie session is gone or expired.
  useEffect(() => {
    const onExpired = () => {
      setSessionExpired(true);
      void logout().then(() => navigate(PARENT_ROUTE_PATHS.login));
    };
    window.addEventListener(PARENT_SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(PARENT_SESSION_EXPIRED_EVENT, onExpired);
  }, [logout, navigate]);

  // A rejected CSRF token is recoverable. The client already refreshed the token
  // once and retried the same request; it does not refresh again here, so a
  // broken backend cannot loop. The session becomes non-actionable and the
  // guardian gets an explicit retry.
  useEffect(() => {
    const onCsrfFailed = () => csrfFailed();
    window.addEventListener(PARENT_CSRF_FAILED_EVENT, onCsrfFailed);
    return () => window.removeEventListener(PARENT_CSRF_FAILED_EVENT, onCsrfFailed);
  }, [csrfFailed]);

  if (status === "checking") {
    return (
      <div className="min-h-[100dvh] bg-bg text-text flex flex-col items-start justify-center gap-4 px-6">
        <div className="w-8 h-8 border-2 border-line border-t-text rounded-full animate-spin" />
        <span className="text-15 text-secondary">Checking your account...</span>
      </div>
    );
  }

  // The cookie session exists but the CSRF token is still being fetched. No
  // approval, decline, withdrawal, deletion or correction action is rendered
  // yet, because the client would refuse to send it without the token.
  if (status === "authenticated_initializing_csrf") {
    return (
      <div className="min-h-[100dvh] bg-bg text-text flex flex-col items-start justify-center gap-4 px-6">
        <div className="w-8 h-8 border-2 border-line border-t-text rounded-full animate-spin" />
        <span className="text-15 text-secondary">Securing your sign-in...</span>
      </div>
    );
  }

  // The token request failed. The portal stays locked and offers one retry.
  if (status === "csrf_unavailable") {
    return (
      <ParentShell
        title="We couldn't finish the security check"
        subtitle="You are signed in, but the security check did not finish. You cannot approve, decline, withdraw or delete until it does."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p role="alert" className="text-15 text-error leading-relaxed max-w-[65ch]">
            {error || "We couldn't finish the security check. Try again."}
          </p>
          <div className="space-y-3">
            <Button size="lg" variant="secondary" fullWidth onClick={handleLogout}>
              Sign out
            </Button>
            <Button size="lg" fullWidth onClick={() => void retryCsrf()}>
              Try again
            </Button>
          </div>
        </div>
      </ParentShell>
    );
  }

  if (route === "not_found") {
    return (
      <ParentNotFound
        path={resolution.canonicalPath}
        onNavigate={navigate}
        email={session?.email}
        onLogout={session ? handleLogout : undefined}
      />
    );
  }

  if (status !== "authenticated" || !session) {
    if (route === "consent") {
      return (
        <ParentShell
          title="Sign in to review this request"
          subtitle="Reviewing an approval request needs a parent or guardian sign-in. Use the email that received the invitation."
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
              The invitation link signs you in automatically when you open it from your email. If
              you opened this page directly, request a new link. Links expire after 24 hours and
              work once.
            </p>
            <Button size="lg" fullWidth onClick={() => navigate(PARENT_ROUTE_PATHS.login)}>
              Go to sign in
            </Button>
          </div>
        </ParentShell>
      );
    }

    return (
      <ParentLoginScreen
        onSendLink={signIn}
        initialEmail={suggestedEmail}
        error={sessionExpired ? "Your sign-in expired. Request a new sign-in link." : error}
        expired={status === "expired" || sessionExpired}
      />
    );
  }

  if (route === "consent") {
    return (
      <ParentConsentApproval
        email={session.email}
        childId={childId}
        onDone={() => navigate(PARENT_ROUTE_PATHS.dashboard)}
        onLogout={handleLogout}
      />
    );
  }

  return <ParentDashboard session={session} onLogout={handleLogout} />;
}
