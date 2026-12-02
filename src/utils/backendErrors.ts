export type BackendAuthCode = "SIGNUP_REQUIRED" | "IDENTITY_LINK_REQUIRED" | "IDENTITY_CONFLICT";

const KNOWN_AUTH_CODES = new Set<string>([
  "SIGNUP_REQUIRED",
  "IDENTITY_LINK_REQUIRED",
  "IDENTITY_CONFLICT",
]);

/**
 * Returns an explicit backend auth code only. Free-text `data.error` strings and
 * human-readable messages are never treated as codes.
 */
export function getBackendErrorCode(error: any): BackendAuthCode | undefined {
  const data = error?.response?.data;
  const candidates = [
    data?.code,
    data?.error?.code,
    data?.errorCode,
    data?.error_code,
    data?.error?.action,
    error?.code,
  ];
  for (const value of candidates) {
    if (typeof value !== "string") continue;
    const normalized = value.trim().toUpperCase();
    if (KNOWN_AUTH_CODES.has(normalized)) return normalized as BackendAuthCode;
  }
  return undefined;
}

/** Identity codes that require an account review rather than a plain retry. */
export function isIdentityReviewCode(value: string | null | undefined): boolean {
  const normalized = typeof value === "string" ? value.trim().toUpperCase() : "";
  return normalized === "IDENTITY_LINK_REQUIRED" || normalized === "IDENTITY_CONFLICT";
}

/** Friendly, non-technical copy for a sync error state. Never echoes raw errors. */
export function getAuthErrorMessage(error: string | null | undefined): string {
  const normalized = typeof error === "string" ? error.trim().toUpperCase() : "";
  const code = KNOWN_AUTH_CODES.has(normalized) ? normalized : undefined;
  switch (code) {
    case "SIGNUP_REQUIRED":
      return "Your sign-in is valid, but your OneDay account still needs to be created. Retry to finish account setup.";
    case "IDENTITY_LINK_REQUIRED":
    case "IDENTITY_CONFLICT":
      return "This account needs review before we can load it. Retry, sign out and sign in with this account’s original sign-in method, or contact support if it keeps happening.";
    default:
      return "We couldn't load your account. Check your connection and retry.";
  }
}
