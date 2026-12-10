// src/api/parentClient.ts
//
// Separate HTTP client for the parent portal.
//
// The parent portal must work without the child's Firebase session, so this
// client never imports `lib/firebase` and never attaches a bearer token. It
// authenticates with the HttpOnly parent session cookie (`withCredentials`).
// The child's Firebase session is never reused here.
//
// CSRF: cookie authentication needs request forgery protection. This client
// reads the backend's CSRF token through the standard double-submit cookie (or
// a token the backend rotates back in a response body/header) and sends it in
// the exact header named by `VITE_PARENT_CSRF_HEADER`. See `parentCsrf.ts`.
// When the backend rejects the token, the request fails with a clear message
// and the portal re-reads its session; protection is never disabled.
//
// No token, session id or secret is persisted in localStorage, sessionStorage
// or Zustand.

import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";
import { BACKEND_URL } from "../constants";
import { CONSENT_ERROR_COPY } from "../constants/parental";
import { keysToCamel } from "../utils/camelCase";
import type {
  DeletionRequest,
  ParentChildSummary,
  ParentConsentDecision,
  ParentSession,
} from "../types/parental";
import {
  normalizeChildList,
  normalizeChildSummary,
  normalizeParentSession,
} from "../utils/parentConsent";
import {
  CSRF_ERROR_COPY,
  clearParentCsrfToken,
  csrfHeaders,
  extractCsrfToken,
  isCsrfFailure,
  setParentCsrfToken,
} from "./parentCsrf";
import {
  PARENT_PORTAL_PATHS,
  childSummaryPath,
  correctionRequestPath,
  deleteChildPath,
  withdrawPath,
} from "./parentalEndpoints";

/** Fired when the backend reports the guardian session is gone or expired. */
export const PARENT_SESSION_EXPIRED_EVENT = "oneday:parent-session-expired";

/** Fired when the backend rejects the CSRF token. */
export const PARENT_CSRF_FAILED_EVENT = "oneday:parent-csrf-failed";

export interface ParentApiError extends Error {
  status?: number;
  code?: string;
  isNetworkError?: boolean;
  isSessionExpired?: boolean;
  isRateLimited?: boolean;
  isConflict?: boolean;
  isValidationError?: boolean;
  isServerUnavailable?: boolean;
  isCsrfFailure?: boolean;
}

const SAFE_METHODS = new Set(["get", "head", "options"]);

/** Requests whose 401 means "no valid input", not "the session expired". */
const SESSION_EVENT_EXEMPT = new Set<string>([
  PARENT_PORTAL_PATHS.me,
  PARENT_PORTAL_PATHS.loginRequest,
  PARENT_PORTAL_PATHS.loginExchange,
  PARENT_PORTAL_PATHS.invitationExchange,
]);

export const parentClient: AxiosInstance = axios.create({
  baseURL: BACKEND_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

/** Backend success payloads are wrapped in `{ success, data }`; unwrap them. */
export function unwrapPayload(payload: any): any {
  if (!payload || typeof payload !== "object") return payload;
  if (
    "data" in payload &&
    payload.data !== null &&
    typeof payload.data === "object" &&
    ("success" in payload || "status" in payload)
  ) {
    return payload.data;
  }
  return payload;
}

function browserCookie(): string {
  return typeof document !== "undefined" ? document.cookie : "";
}

parentClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const method = (config.method || "get").toLowerCase();
  if (!SAFE_METHODS.has(method)) {
    // Some backends expect this header from browser clients. It is in the API's
    // CORS allow-list, so it never triggers a preflight failure.
    config.headers["X-Requested-With"] = "XMLHttpRequest";
    // CSRF token for cookie-authenticated writes. Empty when the backend has
    // not issued one yet; the request then relies on SameSite cookies and the
    // backend's own rejection, never on a disabled check.
    for (const [name, value] of Object.entries(csrfHeaders(method, browserCookie()))) {
      config.headers[name] = value;
    }
  }
  return config;
});

function toParentApiError(error: AxiosError): ParentApiError {
  const raw: any = error.response?.data;
  const data = unwrapPayload(raw);
  const status = error.response?.status;

  const codeRaw = data?.code || data?.error?.code || data?.errorCode || raw?.errorCode;
  const code = typeof codeRaw === "string" ? codeRaw.trim().toUpperCase() : undefined;

  const serverMessage =
    (typeof raw?.error === "string" && raw.error.trim()) ||
    (typeof raw?.error?.message === "string" && raw.error.message.trim()) ||
    (typeof data?.message === "string" && data.message.trim()) ||
    (typeof raw?.message === "string" && raw.message.trim()) ||
    (typeof data?.detail === "string" && data.detail.trim()) ||
    "";

  const csrf = isCsrfFailure(status, code, serverMessage);

  let friendly = connectionCopy(error);
  if (csrf) friendly = CSRF_ERROR_COPY;
  else if (code && CONSENT_ERROR_COPY[code]) friendly = CONSENT_ERROR_COPY[code];
  else if (status === 429) friendly = CONSENT_ERROR_COPY.RATE_LIMITED;
  else if (status === 404 || status === 501)
    friendly = "That parental feature isn't available on the server right now.";
  else if (status === 401) friendly = "Your parent session has expired. Request a new sign-in link.";
  else if (status === 423 || status === 409)
    friendly = serverMessage || "This request conflicts with the current consent record.";
  else if (status === 503 || status === 502)
    friendly = "Our servers are busy right now. Please try again in a moment.";
  else if (serverMessage) friendly = serverMessage;

  const err: ParentApiError = new Error(friendly);
  err.status = status;
  err.code = code;
  err.isNetworkError = !error.response;
  err.isCsrfFailure = csrf;
  err.isSessionExpired = status === 401;
  err.isRateLimited = status === 429;
  err.isConflict = status === 409 || status === 423;
  err.isValidationError = status === 422 || status === 400;
  err.isServerUnavailable = status === 502 || status === 503;
  return err;
}

function connectionCopy(error: AxiosError): string {
  if (!error.response) return "Check your connection and try again.";
  return "The server couldn't complete that request.";
}

parentClient.interceptors.response.use(
  (response) => {
    const headers = (response.headers || {}) as Record<string, any>;
    const rotated = extractCsrfToken(response.data, headers);
    if (rotated) setParentCsrfToken(rotated);

    if (response.data) {
      response.data = keysToCamel(response.data);
    }
    return response;
  },
  (error: AxiosError) => {
    const normalized = toParentApiError(error);
    const url = `${(error.config as any)?.url || ""}`;

    if (normalized.isCsrfFailure) {
      // The token is stale. Drop it so the next request picks up a fresh one
      // from the cookie, and let the portal re-read its session.
      clearParentCsrfToken();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(PARENT_CSRF_FAILED_EVENT));
      }
    } else if (
      normalized.isSessionExpired &&
      typeof window !== "undefined" &&
      ![...SESSION_EVENT_EXEMPT].some((path) => url.endsWith(path))
    ) {
      // Let the portal clear its UI state and return to the sign-in screen. The
      // HttpOnly cookie is cleared server-side, never by JavaScript.
      window.dispatchEvent(new Event(PARENT_SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(normalized);
  }
);

/**
 * Request body for a guardian decision.
 *
 * It carries everything the backend needs to record a defensible approval:
 * which child, which consent version and notice hash the guardian reviewed, and
 * two explicit booleans proving the review and the approval were deliberate.
 * Values come from the backend; a value it did not send is left out rather than
 * invented.
 */
export function decisionBody(
  input: ParentApprovalInput & { decision: "approve" | "decline" }
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    childId: input.childId,
    decision: input.decision,
    reviewed: true,
    explicitApproval: input.decision === "approve",
    progressAccess: input.progressAccess === true,
  };
  if (input.invitationId) body.invitationId = input.invitationId;
  if (input.consentVersion) body.consentVersion = input.consentVersion;
  if (input.noticeHash) body.noticeHash = input.noticeHash;
  return body;
}

/** What a screen supplies: the flags are set by `decisionBody`, not by callers. */
export type ParentApprovalInput = Omit<
  ParentConsentDecision,
  "decision" | "reviewed" | "explicitApproval"
>;


export const parentApi = {
  /** POST /api/parent-portal/login/request — passwordless login email. */
  async requestLoginLink(email: string): Promise<{ sent: boolean; message?: string }> {
    const response = await parentClient.post(PARENT_PORTAL_PATHS.loginRequest, {
      email: email.trim().toLowerCase(),
    });
    const data = unwrapPayload(response.data);
    return {
      sent: true,
      message: typeof data?.message === "string" ? data.message : undefined,
    };
  },

  /** POST /api/parent-portal/login/exchange — consume a single-use login token. */
  async exchangeLoginToken(token: string): Promise<ParentSession | null> {
    const response = await parentClient.post(PARENT_PORTAL_PATHS.loginExchange, { token });
    return normalizeParentSession(unwrapPayload(response.data));
  },

  /** POST /api/parent-portal/invitation/exchange — consume an invitation token. */
  async exchangeInvitationToken(token: string): Promise<ParentSession | null> {
    const response = await parentClient.post(PARENT_PORTAL_PATHS.invitationExchange, { token });
    return normalizeParentSession(unwrapPayload(response.data));
  },

  /** GET /api/parent-portal/me — restore an existing cookie session. */
  async getSession(): Promise<ParentSession | null> {
    try {
      const response = await parentClient.get(PARENT_PORTAL_PATHS.me);
      return normalizeParentSession(unwrapPayload(response.data));
    } catch (error: any) {
      if (error?.status === 401 || error?.status === 403) return null;
      throw error;
    }
  },

  /** POST /api/parent-portal/logout — clears the HttpOnly cookie server-side. */
  async logout(): Promise<void> {
    await parentClient.post(PARENT_PORTAL_PATHS.logout, {});
  },

  /** GET /api/parent-portal/children — every child this guardian may see. */
  async getChildren(): Promise<ParentChildSummary[]> {
    const response = await parentClient.get(PARENT_PORTAL_PATHS.children);
    return normalizeChildList(unwrapPayload(response.data));
  },

  /** GET /api/parent-portal/children/:childId/summary — allowlisted detail. */
  async getChildSummary(
    childId: string,
    fallback?: ParentChildSummary | null
  ): Promise<ParentChildSummary | null> {
    const response = await parentClient.get(childSummaryPath(childId));
    const raw = unwrapPayload(response.data) || {};
    const detail = raw.child || raw.account || raw;
    return normalizeChildSummary({ ...(fallback || {}), ...detail, ...raw, childId });
  },

  /** POST /api/parent-portal/consent/approve — the backend re-checks everything. */
  async approveConsent(input: ParentApprovalInput): Promise<void> {
    await parentClient.post(
      PARENT_PORTAL_PATHS.approve,
      decisionBody({ ...input, decision: "approve" })
    );
  },

  /** POST /api/parent-portal/consent/decline — the decision is recorded, not inferred. */
  async declineConsent(input: ParentApprovalInput): Promise<void> {
    await parentClient.post(
      PARENT_PORTAL_PATHS.decline,
      decisionBody({ ...input, decision: "decline" })
    );
  },

  /** POST /api/parent-portal/children/:childId/withdraw — stop consent. */
  async withdrawConsent(childId: string, reason?: string): Promise<DeletionRequest | null> {
    const response = await parentClient.post(withdrawPath(childId), {
      confirm: true,
      reason: reason || undefined,
    });
    const data = unwrapPayload(response.data) || {};
    return normalizeChildSummary({ ...data, childId })?.deletion ?? null;
  },

  /** POST /api/parent-portal/children/:childId/delete — start account deletion. */
  async requestDeletion(childId: string, reason?: string): Promise<DeletionRequest | null> {
    const response = await parentClient.post(deleteChildPath(childId), {
      confirm: true,
      reason: reason || undefined,
    });
    const data = unwrapPayload(response.data) || {};
    return normalizeChildSummary({ ...data, childId })?.deletion ?? null;
  },

  /** POST /api/parent-portal/children/:childId/correction-request — privacy control. */
  async requestDataCorrection(childId: string, message: string): Promise<void> {
    await parentClient.post(correctionRequestPath(childId), { message: message.trim() });
  },
};
