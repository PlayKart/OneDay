// src/api/parentCsrf.ts
//
// CSRF protection for the parent portal.
//
// The parent portal authenticates with the HttpOnly `oneday_parent_session`
// cookie, so every authenticated state-changing request also needs the
// backend's CSRF token in the exact header it validates:
//   x-parent-csrf-token
//
// Token sources, as confirmed by the backend developer:
//   1. the `csrfToken` field of the parent login exchange response;
//   2. GET /api/parent-portal/csrf after a page reload.
//
// The token lives in module memory only. It is never read from a cookie (the
// session cookie is HttpOnly and JavaScript must not touch it) and never written
// to localStorage, sessionStorage or any persisted store.
//
// A POST is never sent without the header: a missing token raises an error
// before any network request leaves the browser. Protection is never disabled.

const DEFAULT_CSRF_HEADER = "x-parent-csrf-token";

function readEnv(key: string): string {
  const env =
    (typeof import.meta !== "undefined" ? (import.meta as any).env : undefined) ||
    (typeof process !== "undefined" ? (process as any).env : undefined) ||
    {};
  const value = env?.[key];
  return typeof value === "string" ? value.trim() : "";
}

/** Exact header name the backend expects. */
export const CSRF_HEADER_NAME = readEnv("VITE_PARENT_CSRF_HEADER") || DEFAULT_CSRF_HEADER;

/** The backend endpoint that issues a new CSRF token. */
export const CSRF_ENDPOINT = "/api/parent-portal/csrf";

export const CSRF_ERROR_COPY =
  "Your security check expired. Reload the page and try again.";

export const CSRF_MISSING_COPY =
  "Your security check is missing. Reload the page to continue.";

/** Raised before a write is sent when the backend has issued no token yet. */
export class ParentCsrfTokenMissingError extends Error {
  readonly code = "CSRF_TOKEN_MISSING";
  readonly isCsrfFailure = true;
  constructor() {
    super(CSRF_MISSING_COPY);
    this.name = "ParentCsrfTokenMissingError";
  }
}

const SAFE_METHODS = new Set(["get", "head", "options"]);

/** True for the methods the backend protects with a CSRF token. */
export function isStateChangingMethod(method: string | undefined | null): boolean {
  return !SAFE_METHODS.has(String(method || "get").toLowerCase());
}

// The token lives in module memory only.
let memoryToken: string | null = null;

export function setParentCsrfToken(token: unknown): void {
  if (typeof token !== "string") return;
  const value = token.trim();
  if (value) memoryToken = value;
}

export function clearParentCsrfToken(): void {
  memoryToken = null;
}

/** The newest token the backend issued, or null when there is none. */
export function getParentCsrfToken(): string | null {
  return memoryToken;
}

/** Pull a CSRF token out of a JSON payload or the CSRF response header. */
export function extractCsrfToken(payload: any, headers?: Record<string, any>): string | null {
  const fromHeaders =
    headers?.[CSRF_HEADER_NAME] ??
    headers?.[CSRF_HEADER_NAME.toLowerCase()] ??
    headers?.["x-parent-csrf-token"] ??
    headers?.["x-csrf-token"];
  if (typeof fromHeaders === "string" && fromHeaders.trim()) return fromHeaders.trim();

  const sources = [payload, payload?.data, payload?.data?.data];
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    for (const key of ["csrfToken", "csrf_token", "X-Parent-Csrf-Token"]) {
      const value = (source as any)[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return null;
}

/**
 * True when a response is a CSRF rejection rather than a plain authorisation
 * failure. The backend uses 403 PARENT_CSRF_INVALID; 419 is accepted as the
 * conventional CSRF status. A plain 403 is not mislabelled.
 */
export function isCsrfFailure(status?: number, code?: string, message?: string): boolean {
  if (status === 419) return true;
  if (status !== 403) return false;
  const detail = `${code || ""} ${message || ""}`;
  return /csrf|xsrf|security[ _-]?token/i.test(detail);
}

/** Headers to add to one request. Empty for safe methods. */
export function csrfHeaders(method: string | undefined | null): Record<string, string> {
  if (!isStateChangingMethod(method)) return {};
  const token = getParentCsrfToken();
  return token ? { [CSRF_HEADER_NAME]: token } : {};
}
