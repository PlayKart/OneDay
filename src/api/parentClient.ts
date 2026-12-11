// src/api/parentClient.ts
//
// Separate HTTP client for the parent portal.
//
// The parent portal must work without the child's Firebase session, so this
// client never imports `lib/firebase` and never attaches a bearer token. It
// authenticates with the HttpOnly `oneday_parent_session` cookie
// (`withCredentials: true`). The child's Firebase session is never reused here.
//
// CSRF: every authenticated write sends the backend's token in the exact header
// `x-parent-csrf-token` (see `parentCsrf.ts`). The token comes from the login
// exchange response, or from GET /api/parent-portal/csrf after a reload. A write
// with no token is rejected before it is sent. On 403 PARENT_CSRF_INVALID the
// client refreshes the token through the CSRF endpoint and retries once.
//
// No token, session id or secret is persisted in localStorage, sessionStorage
// or Zustand.

import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";
import { BACKEND_URL } from "../constants";
import { CONSENT_ERROR_COPY } from "../constants/parental";
import { keysToCamel } from "../utils/camelCase";
import type {
  DeletionRequest,
  ParentApprovalInput,
  ParentChildSummary,
  ParentConsentNotice,
  ParentDeclineInput,
  ParentInvitationExchange,
  ParentLoginExchange,
  ParentSession,
} from "../types/parental";
import {
  normalizeChildList,
  normalizeChildSummary,
  normalizeConsentNotice,
  normalizeParentSession,
} from "../utils/parentConsent";
import {
  CSRF_ENDPOINT,
  CSRF_ERROR_COPY,
  CSRF_HEADER_NAME,
  CSRF_MISSING_COPY,
  ParentCsrfTokenMissingError,
  clearParentCsrfToken,
  extractCsrfToken,
  getParentCsrfToken,
  isCsrfFailure,
  setParentCsrfToken,
} from "./parentCsrf";
import {
  PARENT_PORTAL_PATHS,
  childSummaryPath,
  consentNoticePath,
  correctionRequestPath,
  deleteChildPath,
  withdrawPath,
} from "./parentalEndpoints";

/** Fired when the backend reports the guardian session is gone or expired. */
export const PARENT_SESSION_EXPIRED_EVENT = "oneday:parent-session-expired";

/** Fired when a CSRF refresh fails, so the portal can ask for a reload. */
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

/**
 * Requests that run before a session exists. They are unauthenticated, so the
 * backend does not expect a CSRF token on them; the login exchange is what
 * issues the first token.
 */
const CSRF_EXEMPT_PATHS = new Set<string>([
  PARENT_PORTAL_PATHS.loginRequest,
  PARENT_PORTAL_PATHS.loginExchange,
  PARENT_PORTAL_PATHS.invitationExchange,
]);

/** Requests whose 401 means "no valid input", not "the session expired". */
const SESSION_EVENT_EXEMPT = new Set<string>([
  PARENT_PORTAL_PATHS.me,
  PARENT_PORTAL_PATHS.loginRequest,
  PARENT_PORTAL_PATHS.loginExchange,
  PARENT_PORTAL_PATHS.invitationExchange,
]);

interface ParentRequestConfig extends InternalAxiosRequestConfig {
  /** Internal: marks a request that already retried after a CSRF refresh. */
  _csrfRetried?: boolean;
}

function isCsrfExempt(config: { url?: string }): boolean {
  const url = String(config?.url || "").split("?")[0];
  return [...CSRF_EXEMPT_PATHS].some((path) => url === path || url.endsWith(path));
}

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

parentClient.interceptors.request.use((config: ParentRequestConfig) => {
  const method = (config.method || "get").toLowerCase();
  if (SAFE_METHODS.has(method)) return config;

  // Some backends expect this header from browser clients. It is in the API's
  // CORS allow-list, so it never triggers a preflight failure.
  config.headers["X-Requested-With"] = "XMLHttpRequest";

  // Pre-session flows carry no token yet by design. Everything else must have
  // one: an unprotected write is never sent.
  if (isCsrfExempt(config)) return config;

  const token = getParentCsrfToken();
  if (!token) {
    return Promise.reject(new ParentCsrfTokenMissingError());
  }
  config.headers[CSRF_HEADER_NAME] = token;
  return config;
});

function toParentApiError(error: AxiosError): ParentApiError {
  if (error instanceof ParentCsrfTokenMissingError) {
    const err = error as ParentApiError;
    err.isCsrfFailure = true;
    return err;
  }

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

/**
 * Ask the backend for a new CSRF token.
 *
 * This uses a bare axios call on purpose: it must not re-enter the interceptors
 * that are reacting to the failure, and the endpoint itself is a safe GET.
 */
export async function refreshParentCsrfToken(): Promise<string | null> {
  const response = await axios.get(`${BACKEND_URL}${CSRF_ENDPOINT}`, {
    withCredentials: true,
    timeout: 15000,
    headers: { Accept: "application/json" },
  });
  const token = extractCsrfToken(response.data, response.headers as any);
  if (token) setParentCsrfToken(token);
  return token;
}

/**
 * Make sure an authenticated session has a CSRF token in memory.
 *
 * The login exchange usually returns one, but a reloaded cookie session does
 * not. This fetches one through the CSRF endpoint before the guardian can act,
 * so the first approval or withdrawal is not blocked for a missing token.
 * Returns false when the endpoint failed; the next write reports the failure.
 */
export async function ensureParentCsrfToken(): Promise<boolean> {
  if (getParentCsrfToken()) return true;
  try {
    return Boolean(await refreshParentCsrfToken());
  } catch {
    return false;
  }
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
  async (error: AxiosError) => {
    const original = error.config as ParentRequestConfig | undefined;
    const normalized = toParentApiError(error);
    const url = `${original?.url || ""}`;

    if (normalized.isCsrfFailure) {
      // One refresh through the real CSRF endpoint, then one retry of the same
      // request. Never more, so a broken backend cannot loop.
      if (original && !original._csrfRetried && !isCsrfExempt(original)) {
        original._csrfRetried = true;
        clearParentCsrfToken();
        try {
          const token = await refreshParentCsrfToken();
          if (token) return parentClient.request(original);
        } catch {
          // fall through to the clear failure below
        }
      }

      clearParentCsrfToken();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(PARENT_CSRF_FAILED_EVENT));
      }
      return Promise.reject(
        Object.assign(normalized, {
          message: normalized instanceof ParentCsrfTokenMissingError
            ? CSRF_MISSING_COPY
            : CSRF_ERROR_COPY,
        })
      );
    }

    if (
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

export const MISSING_CONSENT_DETAILS_COPY =
  "The server did not send the consent version or notice hash. Reload the page and try again.";

export const CONSENT_NOTICE_MISMATCH_COPY =
  "The consent notice details do not match. Reload the page and try again.";

export const CONSENT_NOTICE_MISSING_COPY =
  "The consent notice could not be loaded. Reload the page and try again.";

/**
 * Body for POST /api/parent-portal/consent/approve.
 *
 * Exactly the confirmed contract: the child, the consent version and notice hash
 * the guardian reviewed, the two explicit statements, and the optional progress
 * summary choice. There is no generic `decision` field — the endpoint is the
 * decision.
 *
 * Missing values are never invented: an approval without them is refused on the
 * client with a clear message and no request is sent.
 */
export function approvalBody(input: ParentApprovalInput): Record<string, unknown> {
  const consentVersion = typeof input.consentVersion === "string" ? input.consentVersion.trim() : "";
  const noticeHash = typeof input.noticeHash === "string" ? input.noticeHash.trim() : "";
  if (!consentVersion || !noticeHash) {
    throw Object.assign(new Error(MISSING_CONSENT_DETAILS_COPY), {
      code: "CONSENT_DETAILS_MISSING",
      isValidationError: true,
    });
  }

  const body: Record<string, unknown> = {
    childId: input.childId,
    consentVersion,
    noticeHash,
    reviewed: true,
    explicitApproval: true,
  };
  if (typeof input.progressAccess === "boolean") body.progressAccess = input.progressAccess;
  return body;
}

/** Allowed child-data fields a guardian may ask to correct. */
export const ALLOWED_CORRECTION_FIELDS = [
  "full_name",
  "display_name",
  "date_of_birth",
  "gender",
] as const;

/** Body for POST /api/parent-portal/children/:childId/correction-request. */
export function correctionBody(input: {
  childId: string;
  fields?: string[] | null;
  note?: string | null;
}): Record<string, unknown> {
  const fieldsIn = Array.isArray(input.fields) ? input.fields : [];
  const normalized = fieldsIn
    .map((field) => String(field || "").trim())
    .filter(Boolean);
  const unique: string[] = [];
  for (const field of normalized) {
    if (!ALLOWED_CORRECTION_FIELDS.includes(field as any)) {
      throw Object.assign(new Error("That field cannot be corrected through this request."), {
        code: "INVALID_CORRECTION_FIELD",
        isValidationError: true,
      });
    }
    if (!unique.includes(field)) unique.push(field);
  }
  if (unique.length === 0) {
    throw Object.assign(new Error("Choose at least one field to correct."), {
      code: "CORRECTION_FIELDS_REQUIRED",
      isValidationError: true,
    });
  }
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (!note) {
    throw Object.assign(new Error("Describe what should be corrected."), {
      code: "CORRECTION_NOTE_REQUIRED",
      isValidationError: true,
    });
  }
  if (note.length < 5) {
    throw Object.assign(new Error("Describe what should be corrected."), {
      code: "CORRECTION_NOTE_REQUIRED",
      isValidationError: true,
    });
  }
  // Never send client identity fields.
  const body: Record<string, unknown> = { fields: unique, note };
  return body;
}

/** Body for POST /api/parent-portal/consent/decline. No approval fields. */
export function declineBody(input: ParentDeclineInput): Record<string, unknown> {
  const body: Record<string, unknown> = { childId: input.childId };
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason) body.reason = reason;
  return body;
}

/** True when an approval has the two values the backend requires. */
export function hasConsentDetails(input: {
  consentVersion?: string | null;
  noticeHash?: string | null;
}): boolean {
  return Boolean(
    typeof input.consentVersion === "string" &&
      input.consentVersion.trim() &&
      typeof input.noticeHash === "string" &&
      input.noticeHash.trim()
  );
}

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

  /**
   * POST /api/parent-portal/login/exchange — consume a single-use login token.
   * This is the only place a parent session is created.
   */
  async exchangeLoginToken(token: string): Promise<ParentLoginExchange> {
    const response = await parentClient.post(PARENT_PORTAL_PATHS.loginExchange, { token });
    const data = unwrapPayload(response.data) || {};
    const nextStep =
      typeof data?.nextStep === "string"
        ? data.nextStep
        : typeof data?.next_step === "string"
        ? data.next_step
        : null;
    return {
      session: normalizeParentSession(data),
      nextStep,
    };
  },

  /**
   * POST /api/parent-portal/invitation/exchange — consume an invitation token.
   *
   * This does not create a session. It returns `nextStep: sign_in` and the
   * guardian then signs in through the email link flow.
   */
  async exchangeInvitationToken(token: string): Promise<ParentInvitationExchange> {
    const response = await parentClient.post(PARENT_PORTAL_PATHS.invitationExchange, { token });
    const data = unwrapPayload(response.data) || {};
    const nextStep =
      typeof data?.nextStep === "string"
        ? data.nextStep
        : typeof data?.next_step === "string"
        ? data.next_step
        : null;
    const emailRaw =
      data?.email ?? data?.guardianEmail ?? data?.guardian?.email ?? data?.parentEmail;
    return {
      nextStep,
      email: typeof emailRaw === "string" && emailRaw.trim() ? emailRaw.trim() : null,
    };
  },

  /** GET /api/parent-portal/csrf — a fresh token for the current session. */
  async getCsrfToken(): Promise<string | null> {
    const token = await refreshParentCsrfToken();
    return token;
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

  /** GET /api/parent-portal/children/:childId/consent-notice — the notice to review. */
  async getConsentNotice(childId: string): Promise<ParentConsentNotice | null> {
    const response = await parentClient.get(consentNoticePath(childId));
    const data = unwrapPayload(response.data) || {};
    return normalizeConsentNotice({ ...data, childId });
  },

  /** Aliases kept for callers that use a different verb. */
  async fetchConsentNotice(childId: string): Promise<ParentConsentNotice | null> {
    return this.getConsentNotice(childId);
  },
  async loadConsentNotice(childId: string): Promise<ParentConsentNotice | null> {
    return this.getConsentNotice(childId);
  },
  async retrieveConsentNotice(childId: string): Promise<ParentConsentNotice | null> {
    return this.getConsentNotice(childId);
  },
  async getNotice(childId: string): Promise<ParentConsentNotice | null> {
    return this.getConsentNotice(childId);
  },

  /** POST /api/parent-portal/consent/approve — the backend re-checks everything. */
  async approveConsent(input: ParentApprovalInput): Promise<void> {
    await parentClient.post(PARENT_PORTAL_PATHS.approve, approvalBody(input));
  },

  /** POST /api/parent-portal/consent/decline — the decision is the endpoint. */
  async declineConsent(input: ParentDeclineInput): Promise<void> {
    await parentClient.post(PARENT_PORTAL_PATHS.decline, declineBody(input));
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
  async requestDataCorrection(...args: any[]): Promise<void> {
    let childId: string;
    let fields: string[];
    let note: string;
    if (typeof args[0] === "object" && args[0] !== null && !Array.isArray(args[0])) {
      childId = String(args[0].childId ?? args[0].child_id ?? "").trim();
      fields = Array.isArray(args[0].fields) ? args[0].fields : [];
      note = String(args[0].note ?? args[0].message ?? "").trim();
    } else if (Array.isArray(args[1])) {
      childId = String(args[0] ?? "").trim();
      fields = args[1];
      note = String(args[2] ?? "").trim();
    } else if (args[1] && typeof args[1] === "object") {
      childId = String(args[0] ?? "").trim();
      fields = Array.isArray(args[1].fields) ? args[1].fields : [];
      note = String(args[1].note ?? args[1].message ?? "").trim();
    } else {
      childId = String(args[0] ?? "").trim();
      fields = [];
      note = String(args[1] ?? "").trim();
    }
    await parentClient.post(correctionRequestPath(childId), correctionBody({ childId, fields, note }));
  },
};
