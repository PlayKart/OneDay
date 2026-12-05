// src/hooks/useParentSession.ts
//
// Parent portal session lifecycle.
//
// Responsibilities:
//  - take a single-use token out of the URL fragment, exchange it immediately
//    with a POST, and strip it from the URL/history before doing anything else;
//  - restore an existing HttpOnly cookie session without any token at all;
//  - expose expiry so the UI can send the guardian back to the login screen.
//
// The token lives in memory for the duration of one request. It is never put in
// localStorage, sessionStorage, Zustand persistence, analytics or console output.

import { useCallback, useEffect, useRef, useState } from "react";
import { parentApi, type ParentApiError } from "../api/parentClient";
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
  /** Where the backend wants the guardian to land after an exchange. */
  next: "dashboard" | "consent" | null;
  clearError: () => void;
  signIn: (email: string) => Promise<{ sent: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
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

export function useParentSession(): ParentSessionHook {
  const [status, setStatus] = useState<ParentSessionStatus>("checking");
  const [session, setSession] = useState<ParentSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<"dashboard" | "consent" | null>(null);
  const bootstrapped = useRef(false);

  const adopt = useCallback((value: ParentSession | null) => {
    setSession(value);
    const state = resolveParentSessionState(value);
    setStatus(state === "authenticated" ? "authenticated" : state === "expired" ? "expired" : "anonymous");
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

      withTimeout(parentApi.exchangeToken(token), TOKEN_EXCHANGE_TIMEOUT_MS)
        .then((result) => {
          if (result === "timeout") {
            setError("That sign-in link took too long to confirm. Request a new one.");
            setStatus("anonymous");
            return;
          }
          setNext(result.next);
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
    setError(null);
    setStatus("anonymous");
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
    clearError: () => setError(null),
    signIn,
    logout,
    refreshSession,
  };
}
