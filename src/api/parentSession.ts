// src/api/parentSession.ts
//
// Framework-free controller for the parent portal session.
//
// The guardian session lives in an HttpOnly cookie. Every state-changing
// request also needs the backend's CSRF token in memory, and the token is not
// available when a session is restored from the cookie after a reload. The
// controller therefore has two authenticated states:
//
//   authenticated_initializing_csrf  the cookie session exists, the CSRF token
//                                    request is still in flight, and no
//                                    action may be offered yet
//   authenticated                    a real token is in memory, so actions
//                                    may be shown
//
// and one recoverable failure state:
//
//   csrf_unavailable                 the token request failed; the UI offers a
//                                    retry instead of looping
//
// `actionsReady` is true only in `authenticated`, and only when the token is
// really in memory. The portal must not render an enabled approval, decline,
// withdrawal, deletion or correction action in any other state.
//
// This file has no React import so the race can be tested directly, and it is
// the same controller the hook and the portal use.

import {
  ensureParentCsrfToken,
  parentApi,
  type ParentApiError,
} from "./parentClient";
import { clearParentCsrfToken, getParentCsrfToken } from "./parentCsrf";
import {
  markParentTokenUsed,
  readParentTokenFromHash,
  resolveParentSessionState,
  stripParentTokenFromUrl,
  wasParentTokenUsed,
} from "../utils/parentToken";
import type { ParentSession } from "../types/parental";

export type ParentSessionStatus =
  | "checking"
  | "anonymous"
  | "authenticated_initializing_csrf"
  | "authenticated"
  | "csrf_unavailable"
  | "expired";

export type ParentSessionNext = "dashboard" | "consent" | "login";

export interface ParentSessionState {
  status: ParentSessionStatus;
  session: ParentSession | null;
  error: string | null;
  next: ParentSessionNext | null;
  suggestedEmail: string | null;
  /** True only when a CSRF token is in memory and actions may be enabled. */
  actionsReady: boolean;
}

export interface ParentSessionControllerOptions {
  /** True when the page was opened from a consent invitation. */
  invitation?: boolean;
  /** Bound on the CSRF token request, so the UI can never spin forever. */
  csrfTimeoutMs?: number;
  /** Bound on the cookie-session probe. */
  probeTimeoutMs?: number;
  /** Bound on a token exchange (login or invitation). */
  exchangeTimeoutMs?: number;
}

export const CSRF_RECOVERY_COPY =
  "We couldn't finish the security check for your guardian session. Retry, or sign out and sign in again.";

const DEFAULT_CSRF_TIMEOUT_MS = 12000;
const DEFAULT_PROBE_TIMEOUT_MS = 6000;
const DEFAULT_EXCHANGE_TIMEOUT_MS = 20000;

function initialState(): ParentSessionState {
  return {
    status: "checking",
    session: null,
    error: null,
    next: null,
    suggestedEmail: null,
    actionsReady: false,
  };
}

/** Resolve with the value, or with the "timeout" sentinel after `ms`. */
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

export class ParentSessionController {
  private state: ParentSessionState = initialState();
  private listeners = new Set<() => void>();
  private started = false;
  /** Bumped so a late CSRF result cannot overwrite a newer state. */
  private csrfGeneration = 0;
  private readonly invitation: boolean;
  private readonly csrfTimeoutMs: number;
  private readonly probeTimeoutMs: number;
  private readonly exchangeTimeoutMs: number;

  constructor(options: ParentSessionControllerOptions = {}) {
    this.invitation = Boolean(options.invitation);
    this.csrfTimeoutMs = options.csrfTimeoutMs ?? DEFAULT_CSRF_TIMEOUT_MS;
    this.probeTimeoutMs = options.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
    this.exchangeTimeoutMs = options.exchangeTimeoutMs ?? DEFAULT_EXCHANGE_TIMEOUT_MS;
  }

  getSnapshot = (): ParentSessionState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(patch: Partial<ParentSessionState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  /**
   * Read the URL fragment token once, or restore the cookie session once.
   * Calling it again is a no-op, so a React re-render cannot replay a token.
   */
  start(): void {
    if (this.started) return;
    this.started = true;

    const hash = typeof window !== "undefined" ? window.location?.hash || "" : "";
    const token = readParentTokenFromHash(hash);

    if (token) {
      // Strip before the request, so a slow network cannot leave the token in
      // the address bar or in history.
      stripParentTokenFromUrl();

      if (wasParentTokenUsed(token)) {
        this.emit({
          status: "anonymous",
          actionsReady: false,
          error: "That sign-in link has already been used. Request a new one.",
        });
        return;
      }
      markParentTokenUsed(token);

      if (this.invitation) {
        // Invitation exchange does not create a session: it only proves the
        // invitation is valid and asks the guardian to sign in.
        void withTimeout(parentApi.exchangeInvitationToken(token), this.exchangeTimeoutMs)
          .then((result) => {
            if (result === "timeout") {
              this.emit({
                status: "anonymous",
                actionsReady: false,
                error: "That invitation took too long to confirm. Request a new one.",
              });
              return;
            }
            this.emit({
              status: "anonymous",
              session: null,
              actionsReady: false,
              suggestedEmail: result.email,
              next: "login",
            });
          })
          .catch((err: ParentApiError) => {
            this.emit({
              status: "anonymous",
              actionsReady: false,
              error: err?.message || "That invitation link is no longer valid. Ask for a new one.",
            });
          });
        return;
      }

      void withTimeout(parentApi.exchangeLoginToken(token), this.exchangeTimeoutMs)
        .then((result) => {
          if (result === "timeout") {
            this.emit({
              status: "anonymous",
              actionsReady: false,
              error: "That sign-in link took too long to confirm. Request a new one.",
            });
            return;
          }
          if (!result.session) {
            this.emit({
              status: "anonymous",
              actionsReady: false,
              error: "That sign-in link is no longer valid. Request a new one.",
            });
            return;
          }
          this.emit({ next: result.nextStep === "consent" ? "consent" : "dashboard" });
          void this.adopt(result.session);
        })
        .catch((err: ParentApiError) => {
          this.emit({
            status: "anonymous",
            actionsReady: false,
            error: err?.message || "That sign-in link is no longer valid. Request a new one.",
          });
        });
      return;
    }

    void this.probeSession();
  }

  private async probeSession(): Promise<void> {
    try {
      const value = await withTimeout(parentApi.getSession(), this.probeTimeoutMs);
      if (value === "timeout") {
        this.emit({ status: "anonymous", actionsReady: false });
        return;
      }
      await this.adopt(value);
    } catch {
      // A failed probe only means "no cookie session we can see". The guardian
      // did not act, so it must not produce an error banner.
      this.emit({ status: "anonymous", actionsReady: false, error: null });
    }
  }

  /**
   * Accept a session from the login exchange or from GET /me.
   *
   * A session is not actionable until the CSRF token is in memory. The state
   * moves through `authenticated_initializing_csrf` and only reaches
   * `authenticated` when `ensureParentCsrfToken` reports a real token.
   */
  private async adopt(session: ParentSession | null): Promise<void> {
    const resolved = resolveParentSessionState(session);
    if (!session || resolved !== "authenticated") {
      this.emit({
        status: resolved === "expired" ? "expired" : "anonymous",
        session: session ?? null,
        actionsReady: false,
      });
      return;
    }

    const generation = ++this.csrfGeneration;
    this.emit({
      status: "authenticated_initializing_csrf",
      session,
      error: null,
      actionsReady: false,
    });

    const ready = await this.requestCsrf();
    if (generation !== this.csrfGeneration) return;

    if (!ready) {
      this.emit({
        status: "csrf_unavailable",
        actionsReady: false,
        error: CSRF_RECOVERY_COPY,
      });
      return;
    }

    this.emit({ status: "authenticated", actionsReady: true, error: null });
  }

  /**
   * One CSRF attempt, bounded in time. It never retries on its own, so a broken
   * backend cannot create a loop.
   */
  private async requestCsrf(): Promise<boolean> {
    try {
      const result = await withTimeout(ensureParentCsrfToken(), this.csrfTimeoutMs);
      if (result !== true) return false;
      return getParentCsrfToken() !== null;
    } catch {
      return false;
    }
  }

  /**
   * Retry the CSRF bootstrap after a failure. This is one attempt per call and
   * is only invoked by the guardian's Retry button.
   */
  async retryCsrf(): Promise<boolean> {
    if (!this.state.session) return false;

    const generation = ++this.csrfGeneration;
    this.emit({
      status: "authenticated_initializing_csrf",
      actionsReady: false,
      error: null,
    });

    const ready = await this.requestCsrf();
    if (generation !== this.csrfGeneration) return ready;

    if (!ready) {
      this.emit({
        status: "csrf_unavailable",
        actionsReady: false,
        error: CSRF_RECOVERY_COPY,
      });
      return false;
    }

    this.emit({ status: "authenticated", actionsReady: true, error: null });
    return true;
  }

  /**
   * The client already refreshed a rejected token once. Do not fetch again from
   * here: make the session non-actionable and let the guardian retry.
   */
  markCsrfUnavailable(message: string = CSRF_RECOVERY_COPY): void {
    if (this.state.status !== "authenticated" && this.state.status !== "authenticated_initializing_csrf") {
      return;
    }
    this.csrfGeneration += 1;
    this.emit({ status: "csrf_unavailable", actionsReady: false, error: message });
  }

  async refreshSession(): Promise<void> {
    this.emit({ status: "checking", actionsReady: false });
    try {
      const value = await parentApi.getSession();
      await this.adopt(value);
    } catch (err: any) {
      this.emit({
        status: "anonymous",
        actionsReady: false,
        error: err?.message || null,
      });
    }
  }

  async signIn(email: string): Promise<{ sent: boolean; message?: string }> {
    this.emit({ error: null });
    try {
      return await parentApi.requestLoginLink(email);
    } catch (err: any) {
      this.emit({
        error: err?.message || "We couldn't send that email. Check the address and try again.",
      });
      throw err;
    }
  }

  clearError(): void {
    if (this.state.error !== null) this.emit({ error: null });
  }

  /**
   * End the session. The in-memory token is cleared even when the server
   * request fails, so a stale token can never outlive the session.
   */
  async logout(): Promise<void> {
    this.csrfGeneration += 1;
    try {
      await parentApi.logout();
    } catch {
      // The cookie is HttpOnly and the server-side session may already be gone.
    }
    clearParentCsrfToken();
    this.emit({
      status: "anonymous",
      session: null,
      next: null,
      suggestedEmail: null,
      error: null,
      actionsReady: false,
    });
  }
}
