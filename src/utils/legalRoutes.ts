// src/utils/legalRoutes.ts
//
// Resolver for the public legal pages. These paths must render for everyone,
// signed in or signed out, and must not depend on onboarding, parental access
// or any API call.

export type LegalPageKind = "privacy" | "terms";

export interface LegalRoute {
  kind: LegalPageKind;
  /** Canonical path used for metadata. */
  canonicalPath: string;
  /** True for the in-app Settings addresses (/settings/privacy, /settings/terms). */
  isSettingsPath: boolean;
}

const LEGAL_ROUTES: Record<string, LegalRoute> = {
  "/privacy": {
    kind: "privacy",
    canonicalPath: "/privacy",
    isSettingsPath: false,
  },
  "/terms": {
    kind: "terms",
    canonicalPath: "/terms",
    isSettingsPath: false,
  },
  "/settings/privacy": {
    kind: "privacy",
    canonicalPath: "/settings/privacy",
    isSettingsPath: true,
  },
  "/settings/terms": {
    kind: "terms",
    canonicalPath: "/settings/terms",
    isSettingsPath: true,
  },
};

function normalizeLegalPath(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  const clean = String(pathname).split("?")[0].split("#")[0];
  if (clean.length > 1 && clean.endsWith("/")) {
    return clean.replace(/\/+$/, "") || "/";
  }
  return clean || "/";
}

/** Resolve a pathname to a legal page, or null when it is not a legal page. */
export function resolveLegalRoute(pathname: string | null | undefined): LegalRoute | null {
  return LEGAL_ROUTES[normalizeLegalPath(pathname)] || null;
}

/** True when the pathname must render a legal page for everyone. */
export function isLegalRoutePath(pathname: string | null | undefined): boolean {
  return resolveLegalRoute(pathname) !== null;
}

/**
 * Where the Back button goes when the browser has no in-app history.
 * When history exists the view calls history.back().
 */
export const LEGAL_BACK_FALLBACK_PATH = "/";
