import type { ParentalAccessCode } from "../types/parental";
import { PARENTAL_ACCESS_CODES, readParentalAccessCode } from "./parentalAccess";

export type BackendAuthCode =
  | "SIGNUP_REQUIRED"
  | "IDENTITY_LINK_REQUIRED"
  | "IDENTITY_CONFLICT"
  | ParentalAccessCode;

const KNOWN_AUTH_CODES = new Set<string>([
  "SIGNUP_REQUIRED",
  "IDENTITY_LINK_REQUIRED",
  "IDENTITY_CONFLICT",
  ...PARENTAL_ACCESS_CODES,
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

  // Parental refusal codes can also arrive as a plain `error` string or inside
  // the response body. Read them with the same tolerant parser the gate uses.
  const parentalCode = readParentalAccessCode(error);
  if (parentalCode) return parentalCode as BackendAuthCode;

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
    case "PARENTAL_ACCESS_GUEST_RESTRICTED":
      return "Guest sessions cannot use personal features. Create a free account to continue.";
    case "PARENTAL_ACCESS_NOT_CLASSIFIED":
    case "PARENTAL_ACCESS_CHECK_FAILED":
      return "We couldn't confirm your account type. Retry in a moment.";
    case "PARENTAL_ACCESS_DOB_REQUIRED":
      return "Your date of birth is missing or not valid. Correct it to continue.";
    case "PARENTAL_ACCESS_CONSENT_PENDING":
      return "A parent or guardian still has to approve this account.";
    case "PARENTAL_ACCESS_INELIGIBLE":
      return "This account is below the minimum age for OneDay.";
    case "PARENTAL_ACCESS_CONSENT_WITHDRAWN":
      return "Guardian consent was withdrawn, so this account stays restricted.";
    case "PARENTAL_ACCESS_ACCOUNT_RESTRICTED":
      return "This account is restricted. You can request account deletion or contact support.";
    case "PARENTAL_ACCESS_DELETION_PENDING":
      return "We received a deletion request for this account, so access stays locked while it is reviewed.";
    case "PARENTAL_ACCESS_MINOR_FEATURES_DISABLED":
      return "Under-18 features are turned off for this account right now.";
    case "PARENTAL_ACCESS_FEATURE_NOT_ALLOWLISTED":
      return "This feature is not available for this account.";
    default:
      return "We couldn't load your account. Check your connection and retry.";
  }
}
