// src/utils/parentToken.ts
//
// Parent portal token handling.
//
// Login links carry a single-use token in the URL *fragment* so it never reaches
// a server access log or the Referer header. The token is exchanged immediately
// through a POST, then stripped from the URL and from history. It is never
// written to localStorage, sessionStorage or Zustand persistence.

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,512}$/;

export const PARENT_TOKEN_HASH_KEY = "token";

/** Read a token out of a URL fragment (`#token=…` or `#/consent?token=…`). */
export function readParentTokenFromHash(hash: string | null | undefined): string | null {
  if (!hash || typeof hash !== "string") return null;
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;

  const candidates: Array<[string, string]> = [];
  for (const segment of raw.split(/[&?]/)) {
    const eq = segment.indexOf("=");
    if (eq <= 0) continue;
    candidates.push([segment.slice(0, eq), segment.slice(eq + 1)]);
  }

  const match = candidates.find(([key]) => key === PARENT_TOKEN_HASH_KEY);
  if (!match) return null;

  let value = match[1];
  try {
    value = decodeURIComponent(value);
  } catch {
    // keep the raw value when it is not valid percent-encoding
  }
  const token = value.trim();
  return token || null;
}

/** Structural check before spending a network request on a token. */
export function isValidParentTokenFormat(token: string | null | undefined): boolean {
  if (!token || typeof token !== "string") return false;
  return TOKEN_PATTERN.test(token.trim());
}

/** Tokens already exchanged in this tab, so React re-renders cannot replay one. */
const usedTokens = new Set<string>();

export function markParentTokenUsed(token: string): void {
  if (token) usedTokens.add(token.trim());
}

export function wasParentTokenUsed(token: string | null | undefined): boolean {
  if (!token) return false;
  return usedTokens.has(token.trim());
}

/** Test helper only. */
export function clearUsedParentTokens(): void {
  usedTokens.clear();
}

export interface StrippedLocation {
  hash: string;
  pathname: string;
  search: string;
}

/**
 * Remove the fragment (and therefore the token) from the visible URL without
 * adding a history entry, so Back cannot return to a URL that still holds it.
 */
export function stripParentTokenFromUrl(
  locationLike: StrippedLocation & { replaceState?: (data: any, title: string, url: string) => void } = typeof window !== "undefined"
    ? window.location
    : { hash: "", pathname: "/", search: "" }
): void {
  const { pathname, search } = locationLike;
  const cleanUrl = `${pathname || "/"}${search || ""}`;
  try {
    if (locationLike.replaceState) {
      locationLike.replaceState({}, "", cleanUrl);
    } else if (typeof window !== "undefined") {
      window.history.replaceState({}, "", cleanUrl);
    }
  } catch {
    // replaceState can throw in locked-down browsers; the token is still held in
    // memory only, and the exchange below is what makes it useless.
  }
}

export type ParentSessionState = "authenticated" | "expired" | "anonymous";

/** Session state from the backend-reported expiry timestamp. */
export function resolveParentSessionState(
  session: { expiresAt?: string | null } | null | undefined,
  now: Date = new Date()
): ParentSessionState {
  if (!session) return "anonymous";
  if (!session.expiresAt) return "authenticated";
  const expiry = new Date(session.expiresAt).getTime();
  if (Number.isNaN(expiry)) return "authenticated";
  return expiry <= now.getTime() ? "expired" : "authenticated";
}

/** True while a login link is still inside its 24 hour validity window. */
export function isParentLoginLinkFresh(
  issuedAt: string | null | undefined,
  ttlHours = 24,
  now: Date = new Date()
): boolean {
  if (!issuedAt) return true;
  const issued = new Date(issuedAt).getTime();
  if (Number.isNaN(issued)) return true;
  return issued + ttlHours * 3_600_000 > now.getTime();
}
