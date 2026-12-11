// src/utils/parentalAccess.ts
//
// Reads the backend's parental-access refusal codes.
//
// The backend answers a blocked request with one of the PARENTAL_ACCESS_*
// codes. The code can arrive as a top-level field, inside `error`, or in the
// nested consent object of a status payload, so the reader accepts all of those
// shapes. It never guesses: only a known code is returned, and the backend
// stays authoritative for whether access is allowed.

import type { ParentalAccessCode, ParentalAccess } from "../types/parental";

export const PARENTAL_ACCESS_CODES: ParentalAccessCode[] = [
  "PARENTAL_ACCESS_GUEST_RESTRICTED",
  "PARENTAL_ACCESS_NOT_CLASSIFIED",
  "PARENTAL_ACCESS_DOB_REQUIRED",
  "PARENTAL_ACCESS_CONSENT_PENDING",
  "PARENTAL_ACCESS_INELIGIBLE",
  "PARENTAL_ACCESS_CONSENT_WITHDRAWN",
  "PARENTAL_ACCESS_DELETION_PENDING",
  "PARENTAL_ACCESS_CHECK_FAILED",
];

const CODE_SET = new Set<string>(PARENTAL_ACCESS_CODES);

/** True when a value is one of the known parental-access codes. */
export function isParentalAccessCode(value: unknown): value is ParentalAccessCode {
  return typeof value === "string" && CODE_SET.has(value.trim().toUpperCase());
}

/** Uppercase and validate a code. Unknown values return null. */
export function normalizeParentalAccessCode(value: unknown): ParentalAccessCode | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return CODE_SET.has(normalized) ? (normalized as ParentalAccessCode) : null;
}

/**
 * Find a parental-access code in an API error, an API payload, or a stored
 * error string. Returns null when no known code is present.
 */
export function readParentalAccessCode(source: any, depth = 0): ParentalAccessCode | null {
  if (source === null || source === undefined || depth > 4) return null;

  if (typeof source === "string") return normalizeParentalAccessCode(source);
  if (typeof source !== "object") return null;

  const directKeys = [
    "code",
    "errorCode",
    "error_code",
    "accessCode",
    "access_code",
    "reason",
  ];
  for (const key of directKeys) {
    const found = normalizeParentalAccessCode(source[key]);
    if (found) return found;
  }

  // `error` is often a code string and sometimes an object with its own code.
  const fromError = readParentalAccessCode(source.error, depth + 1);
  if (fromError) return fromError;
  const fromMessage = normalizeParentalAccessCode(source.message);
  if (fromMessage) return fromMessage;

  // The code can also be the value of a status field in a payload.
  const statusKeys = [
    "accessStatus",
    "access_status",
    "nextStep",
    "next_step",
    "consentStatus",
    "consent_status",
    "status",
  ];
  for (const key of statusKeys) {
    const found = normalizeParentalAccessCode(source[key]);
    if (found) return found;
  }

  const nestedSources = [
    source.response?.data,
    source.response?.data?.error,
    source.data,
    source.data?.error,
    source.consent,
    source.body,
  ];
  for (const nested of nestedSources) {
    const found = readParentalAccessCode(nested, depth + 1);
    if (found) return found;
  }

  return null;
}

/** Map a backend code onto the screen state the UI understands. */
export function accessFromParentalCode(code: ParentalAccessCode): ParentalAccess {
  switch (code) {
    case "PARENTAL_ACCESS_GUEST_RESTRICTED":
      return "guest_restricted";
    case "PARENTAL_ACCESS_NOT_CLASSIFIED":
      return "not_classified";
    case "PARENTAL_ACCESS_DOB_REQUIRED":
      return "missing_dob";
    case "PARENTAL_ACCESS_CONSENT_PENDING":
      return "pending";
    case "PARENTAL_ACCESS_INELIGIBLE":
      return "ineligible";
    case "PARENTAL_ACCESS_CONSENT_WITHDRAWN":
      return "declined";
    case "PARENTAL_ACCESS_DELETION_PENDING":
      return "deletion_pending";
    case "PARENTAL_ACCESS_CHECK_FAILED":
    default:
      return "check_failed";
  }
}

export interface ParentalAccessFailure {
  code: ParentalAccessCode;
  access: ParentalAccess;
}

/** Read an API failure into a code and screen state, or null when unrelated. */
export function getParentalAccessFailure(error: any): ParentalAccessFailure | null {
  const code = readParentalAccessCode(error);
  if (!code) return null;
  return { code, access: accessFromParentalCode(code) };
}
