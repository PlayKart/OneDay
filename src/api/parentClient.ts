// src/api/parentClient.ts
//
// Separate HTTP client for the parent portal.
//
// The parent portal must work without the child's Firebase session, so this
// client never imports `lib/firebase` and never attaches a bearer token. It
// authenticates with the HttpOnly parent session cookie (`withCredentials`) and
// protects state-changing requests with the backend's CSRF token.
//
// No token, session id or CSRF value is persisted in localStorage,
// sessionStorage or Zustand. Everything below lives in memory for the page's
// lifetime only.

import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";
import { BACKEND_URL } from "../constants";
import { CONSENT_ERROR_COPY } from "../constants/parental";
import { keysToCamel } from "../utils/camelCase";
import type {
  DeletionRequest,
  ParentChildSummary,
  ParentInvitationDetail,
  ParentSession,
  VerificationStatus,
} from "../types/parental";
import {
  normalizeAccount,
  normalizeConsentRecord,
  normalizeDeletionRequest,
  normalizeProgress,
} from "../utils/parentConsent";

export const PARENT_CSRF_COOKIE = "oneday_parent_csrf";
export const PARENT_CSRF_HEADER = "X-CSRF-Token";

/** Fired when the backend reports the guardian session is gone or expired. */
export const PARENT_SESSION_EXPIRED_EVENT = "oneday:parent-session-expired";

export interface ParentApiError extends Error {
  status?: number;
  code?: string;
  isNetworkError?: boolean;
  isSessionExpired?: boolean;
  isEndpointMissing?: boolean;
}

const SAFE_METHODS = new Set(["get", "head", "options"]);

/** Read a non-HttpOnly cookie by name. Returns null when the browser has none. */
export function readCookie(name: string, cookieString?: string): string | null {
  if (typeof document === "undefined" && cookieString === undefined) return null;
  const jar = cookieString ?? document.cookie ?? "";
  if (!jar) return null;
  for (const part of jar.split(";")) {
    const [key, ...rest] = part.split("=");
    if (key?.trim() === name) {
      const value = rest.join("=").trim();
      try {
        return decodeURIComponent(value) || null;
      } catch {
        return value || null;
      }
    }
  }
  return null;
}

export const parentClient: AxiosInstance = axios.create({
  baseURL: BACKEND_URL,
  timeout: 30000,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

let csrfInFlight: Promise<string | null> | null = null;

/** Fetch a CSRF token from the backend when the readable cookie is absent. */
async function fetchCsrfToken(): Promise<string | null> {
  if (csrfInFlight) return csrfInFlight;
  csrfInFlight = (async () => {
    try {
      const response = await parentClient.get("/api/parent/auth/csrf", {
        headers: { "X-CSRF-Bootstrap": "1" },
      } as any);
      const token =
        (response.data?.csrfToken as string) ||
        (response.data?.token as string) ||
        (response.data?.data?.csrfToken as string) ||
        null;
      return token || null;
    } catch {
      return null;
    } finally {
      csrfInFlight = null;
    }
  })();
  return csrfInFlight;
}

parentClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const method = (config.method || "get").toLowerCase();
  if (!SAFE_METHODS.has(method)) {
    let token = readCookie(PARENT_CSRF_COOKIE);
    if (!token && !(config as any)._csrfBootstrap) {
      token = await fetchCsrfToken();
    }
    if (token) {
      config.headers[PARENT_CSRF_HEADER] = token;
    }
  }
  return config;
});

function toParentApiError(error: AxiosError): ParentApiError {
  const data: any = error.response?.data;
  const status = error.response?.status;
  const codeRaw = data?.code || data?.error?.code || data?.errorCode || data?.error_code;
  const code = typeof codeRaw === "string" ? codeRaw.trim().toUpperCase() : undefined;

  const serverMessage =
    (typeof data?.error === "string" && data.error.trim()) ||
    (typeof data?.error?.message === "string" && data.error.message.trim()) ||
    (typeof data?.message === "string" && data.message.trim()) ||
    (typeof data?.detail === "string" && data.detail.trim()) ||
    "";

  const friendly =
    (code && CONSENT_ERROR_COPY[code]) ||
    (status === 404 || status === 501 ? "This feature isn't available on the server yet." : "") ||
    (status === 429 ? CONSENT_ERROR_COPY.RATE_LIMITED : "") ||
    serverMessage ||
    (error.response ? "The server couldn't complete that request." : "Check your connection and try again.");

  const err: ParentApiError = new Error(friendly);
  err.status = status;
  err.code = code;
  err.isNetworkError = !error.response;
  err.isSessionExpired = status === 401;
  err.isEndpointMissing = status === 404 || status === 501;
  return err;
}

parentClient.interceptors.response.use(
  (response) => {
    if (response.data) {
      response.data = keysToCamel(response.data);
    }
    return response;
  },
  (error: AxiosError) => {
    const normalized = toParentApiError(error);
    if (normalized.isSessionExpired && typeof window !== "undefined") {
      // Let the portal clear its UI state and return to the sign-in screen. The
      // HttpOnly cookie is cleared server-side, never by JavaScript.
      window.dispatchEvent(new Event(PARENT_SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(normalized);
  }
);

function normalizeSession(raw: any): ParentSession | null {
  const source = raw?.session || raw?.data?.session || raw?.data || raw;
  if (!source || typeof source !== "object") return null;
  const parentId = source.parentId || source.parent_id || source.id;
  if (!parentId) return null;
  return {
    parentId: String(parentId),
    email: String(source.email || ""),
    expiresAt: source.expiresAt || source.expires_at || null,
    verifiedAt: source.verifiedAt || source.verified_at || null,
  };
}

function normalizeChildren(raw: any): ParentChildSummary[] {
  const list =
    (Array.isArray(raw) && raw) ||
    raw?.children ||
    raw?.data?.children ||
    raw?.data ||
    [];
  if (!Array.isArray(list)) return [];

  return list
    .map((item: any) => {
      const account = normalizeAccount(item?.account || item?.child || item);
      if (!account) return null;
      const record = normalizeConsentRecord(item?.consent);
      const summary: ParentChildSummary = {
        ...account,
        consentStatus: account.consentStatus,
        consent: record,
        progress: normalizeProgress(item?.progress),
        deletion: normalizeDeletionRequest(item?.deletion || item?.deletionRequest),
      };
      return summary;
    })
    .filter((child): child is ParentChildSummary => child !== null);
}

export const parentApi = {
  /** POST /api/parent/auth/request-link — passwordless login email. */
  async requestLoginLink(email: string): Promise<{ sent: boolean; message?: string }> {
    const response = await parentClient.post("/api/parent/auth/request-link", {
      email: email.trim().toLowerCase(),
    });
    return {
      sent: true,
      message: response.data?.message || undefined,
    };
  },

  /** POST /api/parent/auth/exchange — consume the single-use login token. */
  async exchangeToken(token: string): Promise<{
    session: ParentSession | null;
    next: "dashboard" | "consent";
  }> {
    const response = await parentClient.post("/api/parent/auth/exchange", { token });
    const session = normalizeSession(response.data);
    const nextRaw = String(
      response.data?.next || response.data?.redirectTo || response.data?.data?.next || ""
    ).toLowerCase();
    return { session, next: nextRaw === "consent" ? "consent" : "dashboard" };
  },

  /** GET /api/parent/session — restore an existing cookie session. */
  async getSession(): Promise<ParentSession | null> {
    try {
      const response = await parentClient.get("/api/parent/session");
      return normalizeSession(response.data);
    } catch (error: any) {
      if (error?.status === 401) return null;
      throw error;
    }
  },

  /** POST /api/parent/auth/logout — clears the HttpOnly cookie server-side. */
  async logout(): Promise<void> {
    await parentClient.post("/api/parent/auth/logout", {});
  },

  /** GET /api/parent/children — every child this guardian may see. */
  async getChildren(): Promise<ParentChildSummary[]> {
    const response = await parentClient.get("/api/parent/children");
    return normalizeChildren(response.data);
  },

  /** GET /api/parent/children/:id — one child, scoped server-side to this guardian. */
  async getChild(childId: string): Promise<ParentChildSummary | null> {
    const response = await parentClient.get(
      `/api/parent/children/${encodeURIComponent(childId)}`
    );
    const raw = response.data?.child || response.data?.data?.child || response.data;
    const account = normalizeAccount(raw?.account || raw?.child || raw);
    if (!account) return null;
    return {
      ...account,
      consent: normalizeConsentRecord(raw?.consent),
      progress: normalizeProgress(raw?.progress),
      deletion: normalizeDeletionRequest(raw?.deletion || raw?.deletionRequest),
    };
  },

  /** GET /api/parent/invitation — the pending invitation for this guardian. */
  async getInvitation(): Promise<ParentInvitationDetail | null> {
    const response = await parentClient.get("/api/parent/invitation");
    const raw = response.data?.invitation || response.data?.data?.invitation || response.data;
    const invitationId = raw?.invitationId || raw?.invitation_id || raw?.id;
    const child = normalizeAccount(raw?.child || raw?.account);
    if (!invitationId || !child) return null;

    const verificationRaw = String(
      raw?.verificationStatus || raw?.verification_status || "not_started"
    ).toLowerCase();
    const allowed: VerificationStatus[] = ["not_started", "pending", "verified", "failed", "unavailable"];
    return {
      invitationId: String(invitationId),
      child,
      consentVersion: String(raw?.consentVersion || raw?.consent_version || ""),
      verificationStatus: (allowed.includes(verificationRaw as VerificationStatus)
        ? verificationRaw
        : "not_started") as VerificationStatus,
      actionable: raw?.actionable !== false,
      expiresAt: raw?.expiresAt || raw?.expires_at || null,
      alreadyDecided: Boolean(raw?.alreadyDecided ?? raw?.already_decided),
    };
  },

  /** POST /api/parent/invitation/verify/start — begin provider verification. */
  async startVerification(
    invitationId: string
  ): Promise<{ verificationUrl: string | null; verificationId: string | null }> {
    const response = await parentClient.post("/api/parent/invitation/verify/start", {
      invitationId,
    });
    const data = response.data?.data || response.data || {};
    return {
      verificationUrl: data.verificationUrl || data.verification_url || null,
      verificationId: data.verificationId || data.verification_id || null,
    };
  },

  /** GET /api/parent/invitation/verify/status — poll the provider result. */
  async getVerificationStatus(invitationId: string): Promise<VerificationStatus> {
    const response = await parentClient.get(
      `/api/parent/invitation/verify/status?invitationId=${encodeURIComponent(invitationId)}`
    );
    const raw = String(
      response.data?.verificationStatus ||
        response.data?.verification_status ||
        response.data?.status ||
        "not_started"
    ).toLowerCase();
    const allowed: VerificationStatus[] = ["not_started", "pending", "verified", "failed", "unavailable"];
    return (allowed.includes(raw as VerificationStatus) ? raw : "not_started") as VerificationStatus;
  },

  /**
   * POST /api/parent/invitation/decision — approve or decline.
   * The backend re-checks verification, expiry and guardian scope; the button
   * state in React never substitutes for that check.
   */
  async decide(
    invitationId: string,
    decision: "approve" | "decline",
    consentVersion: string
  ): Promise<void> {
    await parentClient.post("/api/parent/invitation/decision", {
      invitationId,
      decision,
      consentVersion,
      confirmedByGuardian: true,
    });
  },

  /** POST /api/parent/children/:id/consent/withdraw — withdraw + start deletion. */
  async withdrawConsent(childId: string, reason?: string): Promise<DeletionRequest | null> {
    const response = await parentClient.post(
      `/api/parent/children/${encodeURIComponent(childId)}/consent/withdraw`,
      { confirm: true, reason: reason || undefined }
    );
    return normalizeDeletionRequest(response.data?.deletion || response.data?.data?.deletion);
  },

  /** POST /api/parent/children/:id/data-correction — privacy control request. */
  async requestDataCorrection(childId: string, message: string): Promise<void> {
    await parentClient.post(
      `/api/parent/children/${encodeURIComponent(childId)}/data-correction`,
      { message: message.trim() }
    );
  },

  /** GET /api/parent/children/:id/deletion — deletion progress from the backend. */
  async getDeletionStatus(childId: string): Promise<DeletionRequest | null> {
    const response = await parentClient.get(
      `/api/parent/children/${encodeURIComponent(childId)}/deletion`
    );
    return normalizeDeletionRequest(response.data?.deletion || response.data?.data?.deletion || response.data);
  },
};
