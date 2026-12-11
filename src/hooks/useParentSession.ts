// src/hooks/useParentSession.ts
//
// Parent portal session lifecycle.
//
// Responsibilities:
//  - take a single-use token out of the URL fragment, exchange it immediately
//    with the matching backend endpoint (invitation exchange on the consent
//    screen, login exchange everywhere else), and strip it from the URL and
//    history before doing anything else;
//  - restore an existing cookie session through GET /api/parent-portal/me;
//  - expose expiry so the UI can send the guardian back to the login screen.
//
// The token lives in memory for the duration of one request. It is never put in
// localStorage, sessionStorage, Zustand persistence, analytics or console output.

import { useCallback, useEffect, useRef, useState } from "react";
import { ensureParentCsrfToken, parentApi, type ParentApiError } from "../api/parentClient";
import { clearParentCsrfToken } from "../api/parentCsrf";
import {
  markParentTokenUsed,
  readParentTokenFromHash,
  resolveParentSessionState,
  stripParentTokenFromUrl,
  wasParentTokenUsed,
} from "../utils/parentToken";
import type { ParentSession } from "../types/parental";

export type ParentSessionStatus = "checking" | "anonymous" | "authenticated" | "expired";

export interface ParentSessionHook {
  status: ParentSessionStatus;
  session: ParentSession | null;
  error: string | null;
  /** Where a freshly exchanged token should land. */
  next: "dashboard" | "consent" | "login" | null;
  /** Guardian email reported by the invitation exchange, for sign-in prefill. */
  suggestedEmail: string | null;
  clearError: () => void;
  signIn: (email: string) => Promise<{ sent: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

export interface ParentSessionOptions {
  /** True when the page was opened from a consent invitation. */
  invitation?: boolean;
}

/**
 * Bound the initial cookie-session probe. A cold or unreachable backend must not
 * leave the guardian staring at a spinner; falling back to the sign-in screen is
 * safe because the session cookie, not this check, is what authorises requests.
 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | "timeout"> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve("timeout"), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

const SESSION_PROBE_TIMEOUT_MS = 6000;
const TOKEN_EXCHANGE_TIMEOUT_MS = 20000;

export function useParentSession(options: ParentSessionOptions = {}): ParentSessionHook {
  const invitation = Boolean(options.invitation);
  const [status, setStatus] = useState<ParentSessionStatus>("checking");
  const [session, setSession] = useState<ParentSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<"dashboard" | "consent" | "login" | null>(null);
  const [suggestedEmail, setSuggestedEmail] = useState<string | null>(null);
  const bootstrapped = useRef(false);
  const invitationRef = useRef(invitation);
  invitationRef.current = invitation;

  const adopt = useCallback((value: ParentSession | null) => {
    setSession(value);
    const state = resolveParentSessionState(value);
    setStatus(state === "authenticated" ? "authenticated" : state === "expired" ? "expired" : "anonymous");
    // A cookie session restored after a reload has no token yet. Fetching it now
    // means the first approval, decline or withdrawal can be sent safely.
    if (state === "authenticated") void ensureParentCsrfToken();
  }, []);

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;

    const token = readParentTokenFromHash(typeof window !== "undefined" ? window.location.hash : "");

    if (token) {
      // Strip immediately: before the request, so a slow network cannot leave a
      // token sitting in the address bar or in history.
      stripParentTokenFromUrl();

      if (wasParentTokenUsed(token)) {
        setError("That sign-in link has already been used. Request a new one.");
        setStatus("anonymous");
        return;
      }
      markParentTokenUsed(token);

      if (invitationRef.current) {
        // Invitation exchange does not create a session: it only proves the
        // invitation is valid and answers `nextStep: sign_in`. The guardian then
        // signs in through the separate passwordless login flow.
        withTimeout(parentApi.exchangeInvitationToken(token), TOKEN_EXCHANGE_TIMEOUT_MS)
          .then((result) => {
            if (result === "timeout") {
              setError("That invitation took too long to confirm. Request a new one.");
              setStatus("anonymous");
              return;
            }
            setSuggestedEmail(result.email);
            setSession(null);
            setStatus("anonymous");
            setNext("login");
          })
          .catch((err: ParentApiError) => {
            setError(err?.message || "That invitation link is no longer valid. Ask for a new one.");
            setStatus("anonymous");
          });
        return;
      }

      withTimeout(parentApi.exchangeLoginToken(token), TOKEN_EXCHANGE_TIMEOUT_MS)
        .then((result) => {
          if (result === "timeout") {
            setError("That sign-in link took too long to confirm. Request a new one.");
            setStatus("anonymous");
            return;
          }
          if (!result.session) {
            setError("That sign-in link is no longer valid. Request a new one.");
            setStatus("anonymous");
            return;
          }
          // Only a login exchange creates a session. The backend may ask for the
          // consent screen next; otherwise the guardian lands on the dashboard.
          setNext(result.nextStep === "consent" ? "consent" : "dashboard");
          adopt(result.session);
        })
        .catch((err: ParentApiError) => {
          setError(err?.message || "That sign-in link is no longer valid. Request a new one.");
          setStatus("anonymous");
        });
      return;
    }

    withTimeout(parentApi.getSession(), SESSION_PROBE_TIMEOUT_MS)
      .then((value) => {
        if (value === "timeout") {
          setStatus("anonymous");
          return;
        }
        adopt(value);
      })
      .catch(() => {
        // A failed probe only means "no cookie session we can see". It is not an
        // action the guardian took, so it must not produce an error banner.
        setError(null);
        setStatus("anonymous");
      });
  }, [adopt]);

  const signIn = useCallback(async (email: string) => {
    setError(null);
    try {
      return await parentApi.requestLoginLink(email);
    } catch (err: any) {
      setError(err?.message || "We couldn't send that email. Check the address and try again.");
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await parentApi.logout();
    } catch {
      // A failed logout must still clear local UI state: the cookie is HttpOnly
      // and the server-side session may already be gone.
    }
    setSession(null);
    setNext(null);
    setSuggestedEmail(null);
    setError(null);
    setStatus("anonymous");
    // The token belongs to the session that just ended.
    clearParentCsrfToken();
  }, []);

  const refreshSession = useCallback(async () => {
    setStatus("checking");
    try {
      const value = await parentApi.getSession();
      adopt(value);
    } catch (err: any) {
      setError(err?.message || null);
      setStatus("anonymous");
    }
  }, [adopt]);

  return {
    status,
    session,
    error,
    next,
    suggestedEmail,
    clearError: () => setError(null),
    signIn,
    logout,
    refreshSession,
  };
}
