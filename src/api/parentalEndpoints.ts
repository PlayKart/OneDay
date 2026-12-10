// src/api/parentalEndpoints.ts
//
// The single source of truth for every parental URL the frontend calls.
//
// These paths are the backend's published parental routes. The frontend must not
// add, rename or guess a route: if a screen needs data the backend does not
// expose, the screen adapts (or reports that the data is missing) instead of
// calling an invented endpoint.
//
// Backend source code was not available in this workspace and the deployed API
// answers every unauthenticated request with the same 401 before routing, so the
// mounted paths below come from the backend route list supplied with the task.
// Fields that could not be confirmed are listed in PARENT_CONTRACT_UNKNOWNS.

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
  me: "/api/parent-portal/me",
  children: "/api/parent-portal/children",
  approve: "/api/parent-portal/consent/approve",
  decline: "/api/parent-portal/consent/decline",
  logout: "/api/parent-portal/logout",
} as const;

export function childSummaryPath(childId: string): string {
  return `/api/parent-portal/children/${encodeURIComponent(childId)}/summary`;
}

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
  PARENT_PORTAL_PATHS.me,
  PARENT_PORTAL_PATHS.children,
  "/api/parent-portal/children/:childId/summary",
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
 * Contract details the backend did not make available. Each one is handled
 * defensively in the client (both cases are accepted, or the value is read from
 * another route) so the frontend never invents data — but they should be
 * confirmed with the backend team.
 */
export const PARENT_CONTRACT_UNKNOWNS = [
  "Exact JSON request body field names for /api/parental-consent/request (guardian name, email, relationship).",
  "Exact JSON response body of GET /api/parental-consent/status (status, age band, invitation counters, feature allowlist).",
  "Where the invitation id for /consent/approve and /consent/decline comes from.",
  "The CSRF header name and token endpoint. The deployed API's CORS allow-list (checked 2026-12-10) has no CSRF header and its /api-docs route list has no CSRF route, so the client reads the token from the double-submit cookie or a rotated response field.",
  "Whether /api/parent-portal/* is deployed at all. Every /api/* route, including a non-existent one, answers 401 UNAUTHORIZED_NO_TOKEN before routing, and the public route list documents only the core app routes.",
  "The parent session cookie name and SameSite policy.",
  "The field names of POST /api/parent-portal/login/request and the two token exchanges.",
  "Whether /consent/approve and /consent/decline expect childId, consentVersion, noticeHash, reviewed, explicitApproval and progressAccess; the client sends all of them when the backend reports the values.",
] as const;
