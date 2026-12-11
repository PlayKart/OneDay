// src/api/parentalEndpoints.ts
//
// The single source of truth for every parental URL the frontend calls.
//
// The parent portal paths are the backend contract confirmed by the backend
// developer. The frontend must not add, rename or guess a route: if a screen
// needs data the backend does not expose, the screen adapts (or reports that
// the data is missing) instead of calling an invented endpoint.

/** Child endpoints. Called with the existing Firebase bearer-token client. */
export const CHILD_PARENTAL_PATHS = {
  status: "/api/parental-consent/status",
  request: "/api/parental-consent/request",
  resend: "/api/parental-consent/resend",
} as const;

/** Parent endpoints. Called with the separate cookie-session client. */
export const PARENT_PORTAL_PATHS = {
  invitationExchange: "/api/parent-portal/invitation/exchange",
  loginRequest: "/api/parent-portal/login/request",
  loginExchange: "/api/parent-portal/login/exchange",
  csrf: "/api/parent-portal/csrf",
  me: "/api/parent-portal/me",
  children: "/api/parent-portal/children",
  approve: "/api/parent-portal/consent/approve",
  decline: "/api/parent-portal/consent/decline",
  logout: "/api/parent-portal/logout",
} as const;

export function childSummaryPath(childId: string): string {
  return `/api/parent-portal/children/${encodeURIComponent(childId)}/summary`;
}

export function consentNoticePath(childId: string): string {
  return `/api/parent-portal/children/${encodeURIComponent(childId)}/consent-notice`;
}

export const childConsentNoticePath = consentNoticePath;

export function withdrawPath(childId: string): string {
  return `/api/parent-portal/children/${encodeURIComponent(childId)}/withdraw`;
}

export function deleteChildPath(childId: string): string {
  return `/api/parent-portal/children/${encodeURIComponent(childId)}/delete`;
}

export function correctionRequestPath(childId: string): string {
  return `/api/parent-portal/children/${encodeURIComponent(childId)}/correction-request`;
}

/**
 * Every path shape the frontend is allowed to request. `:childId` marks the one
 * dynamic segment. Used by the contract test to fail the build if someone adds a
 * path the backend does not implement.
 */
export const IMPLEMENTED_BACKEND_PATHS: string[] = [
  CHILD_PARENTAL_PATHS.status,
  CHILD_PARENTAL_PATHS.request,
  CHILD_PARENTAL_PATHS.resend,
  PARENT_PORTAL_PATHS.invitationExchange,
  PARENT_PORTAL_PATHS.loginRequest,
  PARENT_PORTAL_PATHS.loginExchange,
  PARENT_PORTAL_PATHS.csrf,
  PARENT_PORTAL_PATHS.me,
  PARENT_PORTAL_PATHS.children,
  "/api/parent-portal/children/:childId/summary",
  "/api/parent-portal/children/:childId/consent-notice",
  PARENT_PORTAL_PATHS.approve,
  PARENT_PORTAL_PATHS.decline,
  "/api/parent-portal/children/:childId/withdraw",
  "/api/parent-portal/children/:childId/delete",
  "/api/parent-portal/children/:childId/correction-request",
  PARENT_PORTAL_PATHS.logout,
];

/**
 * Normalize a concrete URL so it can be compared with IMPLEMENTED_BACKEND_PATHS.
 */
export function toPathShape(url: string): string {
  return `/api/${url.split("/api/")[1] || ""}`.replace(
    /\/children\/[^/]+(\/|$)/,
    "/children/:childId$1"
  );
}

/**
 * Contract details on the child-facing side that are still unconfirmed.
 *
 * The backend report `docs/final-security-audit-2026-12-11.md` at commit
 * 55be92e was not readable from this frontend workspace (the backend repository
 * is private), so these two items could not be checked against it and must not
 * be presented as final. The parent portal contract itself is confirmed and is
 * not listed here.
 */
export const PARENT_CONTRACT_UNKNOWNS = [
  "Exact JSON request body field names for /api/parental-consent/request (guardian name, email, relationship).",
  "Exact JSON response body of GET /api/parental-consent/status (status, age band, invitation counters, feature allowlist).",
] as const;
