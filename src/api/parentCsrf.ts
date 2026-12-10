// src/api/parentCsrf.ts
//
// CSRF protection for the parent portal.
//
// The parent portal authenticates with an HttpOnly session cookie, so every
// state-changing request needs a CSRF token as well. This module reads that
// token through the standard double-submit mechanism and mirrors a token the
// backend hands back in a response body or header.
//
// The token source and header name are configuration, not guesses:
//   VITE_PARENT_CSRF_HEADER  exact header name the backend validates
//   VITE_PARENT_CSRF_COOKIE  comma-separated cookie names to look for
//
// Nothing here invents a token endpoint: if the backend sends no token, no
// header is added, the request is still sent, and the backend's CSRF rejection
// (403/419) is surfaced to the guardian as a clear message. Protection is never
// switched off on the client.

const DEFAULT_CSRF_HEADER = "X-CSRF-Token";
const DEFAULT_CSRF_COOKIES = "csrf_token,csrfToken,XSRF-TOKEN,__Host-csrf,__Host-csrf-token";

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

/** Cookie names that may hold the double-submit token, in priority order. */
export const CSRF_COOKIE_NAMES: string[] = (
  readEnv("VITE_PARENT_CSRF_COOKIE") || DEFAULT_CSRF_COOKIES
)
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);

export const CSRF_ERROR_COPY =
  "Your security check expired. Reload the page and try again.";

const SAFE_METHODS = new Set(["get", "head", "options"]);

/** True for the methods the backend protects with a CSRF token. */
export function isStateChangingMethod(method: string | undefined | null): boolean {
  return !SAFE_METHODS.has(String(method || "get").toLowerCase());
}

/** Read one cookie value from a `document.cookie`-style string. */
export function parseCookieValue(cookie: string, name: string): string | null {
  if (!cookie || !name) return null;
  for (const part of cookie.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    let value = part.slice(eq + 1).trim();
    // A quoted cookie value is still the same value.
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1);
    }
    try {
      value = decodeURIComponent(value);
    } catch {
      // keep the raw value when it is not valid percent-encoding
    }
    return value || null;
  }
  return null;
}

/** The double-submit token from a readable cookie, if the backend set one. */
export function readCsrfCookieToken(cookie: string): string | null {
  for (const name of CSRF_COOKIE_NAMES) {
    const value = parseCookieValue(cookie, name);
    if (value) return value;
  }
  return null;
}

// The token lives in module memory only. It is never written to localStorage,
// sessionStorage or any persisted store, so it cannot leak across sessions.
let memoryToken: string | null = null;

export function setParentCsrfToken(token: unknown): void {
  if (typeof token !== "string") return;
  const value = token.trim();
  if (value) memoryToken = value;
}

export function clearParentCsrfToken(): void {
  memoryToken = null;
}

/** Token to send: the newest one the backend issued, else the cookie token. */
export function getParentCsrfToken(cookie?: string): string | null {
  if (memoryToken) return memoryToken;
  return readCsrfCookieToken(cookie ?? "");
}

/** Pull a rotated CSRF token out of a JSON payload or a response header. */
export function extractCsrfToken(payload: any, headers?: Record<string, any>): string | null {
  const fromHeaders =
    headers?.["x-csrf-token"] ?? headers?.["X-CSRF-Token"] ?? headers?.["x-xsrf-token"];
  if (typeof fromHeaders === "string" && fromHeaders.trim()) return fromHeaders.trim();

  const sources = [payload, payload?.data, payload?.data?.data];
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    for (const key of ["csrfToken", "csrf_token", "csrf", "X-CSRF-Token", "xsrfToken"]) {
      const value = (source as any)[key];
      if (typeof value === "string" && value.trim()) return value.trim();
      if (value && typeof value === "object" && typeof value.token === "string" && value.token.trim()) {
        return value.token.trim();
      }
    }
  }
  return null;
}

/**
 * True when a response is a CSRF rejection rather than a plain authorisation
 * failure. 419 is the conventional CSRF status; 403 counts only when the error
 * code or message names CSRF, so a real permission error is not mislabelled.
 */
export function isCsrfFailure(status?: number, code?: string, message?: string): boolean {
  if (status === 419) return true;
  if (status !== 403) return false;
  const detail = `${code || ""} ${message || ""}`;
  return /csrf|xsrf|security[ _-]?token|invalid[ _-]?token/i.test(detail);
}

/** Headers to add to one request. Empty when no token is known. */
export function csrfHeaders(
  method: string | undefined | null,
  cookie?: string
): Record<string, string> {
  if (!isStateChangingMethod(method)) return {};
  const token = getParentCsrfToken(cookie);
  return token ? { [CSRF_HEADER_NAME]: token } : {};
}
