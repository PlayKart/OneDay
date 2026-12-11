// src/utils/parentRoutes.ts
//
// Pure resolver for the `/parent/*` URL space.
//
// The parent portal used to fall back to the dashboard for any unknown path,
// which made a mistyped or stale link look like a real screen. The resolver
// answers with one of three outcomes instead:
//   - a real screen: login, consent, dashboard;
//   - a canonical redirect, for the bare `/parent` entry point;
//   - `not_found`, rendered by the portal's own not-found page.

export const PARENT_ROUTE_PATHS = {
  root: "/parent",
  login: "/parent/login",
  consent: "/parent/consent",
  dashboard: "/parent/dashboard",
} as const;

export type ParentScreen = "login" | "consent" | "dashboard";

export type ParentRouteResolution =
  | { route: ParentScreen; canonicalPath: string; redirectTo: null }
  | { route: "not_found"; canonicalPath: string; redirectTo: null }
  | { route: ParentScreen | "not_found"; canonicalPath: string; redirectTo: string };

/** Lowercase path without query, hash or trailing slash. */
export function normalizeParentPath(pathname: string | null | undefined): string {
  if (!pathname) return PARENT_ROUTE_PATHS.root;
  const clean = String(pathname).split("?")[0].split("#")[0];
  if (clean.length > 1 && clean.endsWith("/")) return clean.replace(/\/+$/, "") || "/";
  return clean || "/";
}

/** True for every pathname the parent portal owns. */
export function isParentPath(pathname: string | null | undefined): boolean {
  const path = normalizeParentPath(pathname);
  return path === PARENT_ROUTE_PATHS.root || path.startsWith(`${PARENT_ROUTE_PATHS.root}/`);
}

/**
 * Map a URL to a portal screen. Unknown `/parent/*` URLs, and known-but-odd
 * shapes such as `/parent/dashboard/extra`, resolve to `not_found`.
 */
export function resolveParentPath(pathname: string | null | undefined): ParentRouteResolution {
  const path = normalizeParentPath(pathname);

  // The bare entry point is not a screen: send it to the sign-in screen, which
  // shows the dashboard instead when a cookie session already exists.
  if (path === PARENT_ROUTE_PATHS.root) {
    return {
      route: "login",
      canonicalPath: PARENT_ROUTE_PATHS.login,
      redirectTo: PARENT_ROUTE_PATHS.login,
    };
  }

  if (path === PARENT_ROUTE_PATHS.login) {
    return { route: "login", canonicalPath: PARENT_ROUTE_PATHS.login, redirectTo: null };
  }
  if (path === PARENT_ROUTE_PATHS.consent) {
    return { route: "consent", canonicalPath: PARENT_ROUTE_PATHS.consent, redirectTo: null };
  }
  if (path === PARENT_ROUTE_PATHS.dashboard) {
    return { route: "dashboard", canonicalPath: PARENT_ROUTE_PATHS.dashboard, redirectTo: null };
  }

  return { route: "not_found", canonicalPath: path, redirectTo: null };
}
