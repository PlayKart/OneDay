// src/components/parent/ParentPortal.tsx
//
// Router for the parent-facing portal (/parent/login, /parent/consent,
// /parent/dashboard).
//
// This portal is rendered outside the child application shell and never reads or
// writes the child's Firebase session, Zustand user, or onboarding state.

import React, { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useParentSession } from "../../hooks/useParentSession";
import { PARENT_SESSION_EXPIRED_EVENT } from "../../api/parentClient";
import { ParentLoginScreen } from "./ParentLoginScreen";
import { ParentConsentApproval } from "./ParentConsentApproval";
import { ParentDashboard } from "./ParentDashboard";
import { ParentShell } from "./ParentShell";
import { Button } from "../ui/Button";
import { ROUTE_CHANGE_EVENT, notifyRouteChange } from "../../utils/routes";

export const PARENT_ROUTES = {
  login: "/parent/login",
  consent: "/parent/consent",
  dashboard: "/parent/dashboard",
} as const;

/** True for every path owned by the parent portal. */
export function isParentPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const clean = pathname.split("?")[0].split("#")[0].replace(/\/+$/, "");
  return clean === "/parent" || clean.startsWith("/parent/");
}

function currentParentPath(): string {
  if (typeof window === "undefined") return PARENT_ROUTES.login;
  const clean = window.location.pathname.split("?")[0].split("#")[0].replace(/\/+$/, "");
  if (clean === PARENT_ROUTES.consent || clean === PARENT_ROUTES.dashboard) return clean;
  if (clean === PARENT_ROUTES.login) return clean;
  return PARENT_ROUTES.dashboard;
}

function usePortalPath() {
  const [path, setPath] = useState<string>(() => currentParentPath());

  useEffect(() => {
    const sync = () => setPath(currentParentPath());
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
    setPath(next);
  }, []);

  return { path, navigate };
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
  const { path, navigate } = usePortalPath();
  // The consent screen is reached from an invitation link, so its fragment token
  // is exchanged through the invitation endpoint; every other page uses the
  // login exchange.
  const { status, session, error, next, signIn, logout } = useParentSession({
    invitation: path === PARENT_ROUTES.consent,
  });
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

  // The backend decides where a freshly exchanged session should land.
  useEffect(() => {
    if (status !== "authenticated" || !next) return;
    navigate(next === "consent" ? PARENT_ROUTES.consent : PARENT_ROUTES.dashboard);
  }, [status, next, navigate]);

  const handleLogout = useCallback(() => {
    void logout().then(() => navigate(PARENT_ROUTES.login));
  }, [logout, navigate]);

  // A 401 from any parent request means the cookie session is gone or expired.
  useEffect(() => {
    const onExpired = () => {
      setSessionExpired(true);
      void logout().then(() => navigate(PARENT_ROUTES.login));
    };
    window.addEventListener(PARENT_SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(PARENT_SESSION_EXPIRED_EVENT, onExpired);
  }, [logout, navigate]);

  if (status === "checking") {
    return (
      <div className="min-h-[100dvh] bg-black text-white flex items-center justify-center gap-3">
        <Loader2 size={18} className="animate-spin text-neutral-500" />
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">
          Verifying guardian session
        </span>
      </div>
    );
  }

  if (status !== "authenticated" || !session) {
    if (path === PARENT_ROUTES.consent) {
      return (
        <ParentShell
          title="Guardian sign-in required"
          subtitle="Reviewing a consent request needs a guardian session. Sign in with the email that received the invitation."
          maxWidth="max-w-md"
        >
          <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-3">
            <p className="text-[13px] text-neutral-400 leading-relaxed">
              The invitation link signs you in automatically when you open it from your email. If you
              opened this page directly, request a new link — links expire after 24 hours and work
              once.
            </p>
            <Button size="lg" fullWidth onClick={() => navigate(PARENT_ROUTES.login)}>
              Go to guardian sign-in
            </Button>
          </div>
        </ParentShell>
      );
    }

    return (
      <ParentLoginScreen
        onSendLink={signIn}
        error={sessionExpired ? "Your parent session expired. Request a new sign-in link." : error}
        expired={status === "expired" || sessionExpired}
      />
    );
  }

  if (path === PARENT_ROUTES.consent) {
    return (
      <ParentConsentApproval
        email={session.email}
        childId={childId}
        onDone={() => navigate(PARENT_ROUTES.dashboard)}
        onLogout={handleLogout}
      />
    );
  }

  return <ParentDashboard session={session} onLogout={handleLogout} />;
}
