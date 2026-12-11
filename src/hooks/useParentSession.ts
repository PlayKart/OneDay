// src/hooks/useParentSession.ts
//
// React binding for the parent portal session.
//
// All state, CSRF bootstrap and token handling live in `ParentSessionController`
// so the CSRF race can be tested without React. This hook only subscribes to the
// controller and starts it once.
//
// The token lives in memory for the duration of one session. It is never put in
// localStorage, sessionStorage, Zustand persistence, analytics or console output.

import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  ParentSessionController,
  type ParentSessionNext,
  type ParentSessionState,
  type ParentSessionStatus,
} from "../api/parentSession";
import type { ParentSession } from "../types/parental";

export type { ParentSessionStatus };

export interface ParentSessionHook {
  status: ParentSessionStatus;
  session: ParentSession | null;
  error: string | null;
  /** Where a freshly exchanged token should land. */
  next: ParentSessionNext | null;
  /** Guardian email reported by the invitation exchange, for sign-in prefill. */
  suggestedEmail: string | null;
  /** True only when a CSRF token is in memory and actions may be enabled. */
  actionsReady: boolean;
  clearError: () => void;
  signIn: (email: string) => Promise<{ sent: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  /** One bounded retry of a failed CSRF bootstrap. Never loops. */
  retryCsrf: () => Promise<boolean>;
  /** Mark the session non-actionable after the client's one CSRF refresh. */
  csrfFailed: () => void;
}

export interface ParentSessionOptions {
  /** True when the page was opened from a consent invitation. */
  invitation?: boolean;
}

const SERVER_SNAPSHOT: ParentSessionState = {
  status: "checking",
  session: null,
  error: null,
  next: null,
  suggestedEmail: null,
  actionsReady: false,
};

export function useParentSession(options: ParentSessionOptions = {}): ParentSessionHook {
  const invitation = Boolean(options.invitation);
  const controllerRef = useRef<ParentSessionController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new ParentSessionController({ invitation });
  }
  const controller = controllerRef.current;

  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    () => SERVER_SNAPSHOT
  );

  useEffect(() => {
    controller.start();
  }, [controller]);

  return {
    status: state.status,
    session: state.session,
    error: state.error,
    next: state.next,
    suggestedEmail: state.suggestedEmail,
    actionsReady: state.actionsReady,
    clearError: () => controller.clearError(),
    signIn: (email: string) => controller.signIn(email),
    logout: () => controller.logout(),
    refreshSession: () => controller.refreshSession(),
    retryCsrf: () => controller.retryCsrf(),
    csrfFailed: () => controller.markCsrfUnavailable(),
  };
}
