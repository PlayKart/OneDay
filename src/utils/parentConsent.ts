// src/utils/parentConsent.ts
//
// Pure helpers for the parental consent system.
//
// Everything here is deterministic and free of React, network or browser
// imports so it can be unit-tested directly with `tsx --test`. The rules mirror
// the product requirement, but the backend always remains authoritative: the
// frontend never grants access from its own age maths or its own consent state.

import type {
  AgeBand,
  ConsentInvitation,
  ConsentRecord,
  ConsentStatus,
  DeletionRequest,
  ParentAccountOverview,
  ParentChildSummary,
  ParentConsentNotice,
  ParentProgressSummary,
  ParentSession,
  ParentalAccess,
  ParentalConsentSnapshot,
} from "../types/parental";
import {
  ADULT_AGE,
  MAX_SUPPORTED_AGE,
  MINIMUM_AGE,
  RESEND_WINDOW_HOURS,
  RESEND_LIMIT_PER_WINDOW,
} from "../constants/parental";
import {
  accessFromParentalCode,
  normalizeParentalAccessCode,
  readParentalAccessCode,
} from "./parentalAccess";

export interface ParsedDob {
  year: number;
  month: number; // 1-12
  day: number;
}

/** Parse `YYYY-MM-DD`, `YYYY/MM/DD`, `MM/DD/YYYY` or an ISO string. */
export function parseDob(dob: string | null | undefined): ParsedDob | null {
  if (!dob || typeof dob !== "string") return null;
  const trimmed = dob.trim();
  if (!trimmed) return null;

  const fromParts = (y: string, m: string, d: string): ParsedDob | null => {
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    if (year < 1900 || year > 3000) return null;
    // Reject impossible calendar dates such as 2015-02-30.
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() !== month - 1 ||
      probe.getUTCDate() !== day
    ) {
      return null;
    }
    return { year, month, day };
  };

  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(trimmed)) {
    const [y, m, d] = trimmed.slice(0, 10).split("-");
    return fromParts(y, m, d);
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
    const [m, d, y] = trimmed.split("/");
    return fromParts(y, m, d);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return { year: parsed.getUTCFullYear(), month: parsed.getUTCMonth() + 1, day: parsed.getUTCDate() };
}

/** Calendar-accurate age, counting a birthday only once it has occurred. */
export function calculateAge(dob: string | null | undefined, now: Date = new Date()): number | null {
  const parsed = parseDob(dob);
  if (!parsed) return null;

  let age = now.getFullYear() - parsed.year;
  const monthDelta = now.getMonth() + 1 - parsed.month;
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < parsed.day)) {
    age -= 1;
  }
  if (age < 0 || age > 130) return null;
  return age;
}

/** Map a numeric age onto the product's age bands. Exactly 10 is allowed. */
export function getAgeBand(age: number | null | undefined): AgeBand {
  if (typeof age !== "number" || !Number.isFinite(age)) return "unknown";
  if (age < MINIMUM_AGE) return "under_10";
  if (age < ADULT_AGE) return "minor";
  return "adult";
}

/**
 * Local validation for the DOB field. Returns a user-facing message or null.
 * This is input validation only — it never decides account permissions.
 */
export function getDobValidationError(
  dob: string | null | undefined,
  now: Date = new Date()
): string | null {
  if (!dob) return null;
  const age = calculateAge(dob, now);
  if (age === null) return "That date doesn't exist. Check the day and month.";
  if (age < MINIMUM_AGE) {
    return `OneDay is for ages ${MINIMUM_AGE} and older. Ask a parent or guardian for help if this looks wrong.`;
  }
  if (age > MAX_SUPPORTED_AGE) {
    return `Enter a date of birth for someone younger than ${MAX_SUPPORTED_AGE} years.`;
  }
  return null;
}

/** True when the DOB is complete and inside the supported range. */
export function isDobAccepted(dob: string | null | undefined, now: Date = new Date()): boolean {
  if (!dob) return false;
  return getDobValidationError(dob, now) === null;
}

/** Compare two emails the way the backend does: ignore case and spaces. */
export function normalizeEmailForCompare(email: string | null | undefined): string {
  // The backend ignores case and every space, including spaces inside the
  // address, so " Child @Gmail.com " and "child@gmail.com" are the same.
  return typeof email === "string" ? email.replace(/\s+/g, "").toLowerCase() : "";
}

/**
 * True for a Gmail address. The consent flow sends the guardian link through
 * Gmail, so the form accepts only `@gmail.com` addresses.
 */
export function isGmailAddress(email: string | null | undefined): boolean {
  if (typeof email !== "string") return false;
  return /^[^\s@]+@gmail\.com$/i.test(email.trim());
}

/**
 * True when the guardian email differs from the child's own email.
 * The backend enforces this too; the form uses it for an early message.
 */
export function guardianEmailDiffers(
  guardianEmail: string | null | undefined,
  childEmail: string | null | undefined
): boolean {
  const child = normalizeEmailForCompare(childEmail);
  if (!child) return true;
  return normalizeEmailForCompare(guardianEmail) !== child;
}

/**
 * Mask an email for display. Fully masked values coming back from the backend
 * are kept as-is; a raw address is never rendered in full.
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email || typeof email !== "string") return "";
  const trimmed = email.trim();
  if (!trimmed) return "";
  if (trimmed.includes("*")) return trimmed;

  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return "•••";

  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const domainName = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot + 1) : "";

  const maskedLocal =
    local.length <= 2 ? `${local[0] ?? ""}***` : `${local[0]}${"*".repeat(3)}${local[local.length - 1]}`;
  const maskedDomain = domainName ? `${domainName[0]}${"*".repeat(3)}` : "***";

  return tld ? `${maskedLocal}@${maskedDomain}.${tld}` : `${maskedLocal}@${maskedDomain}`;
}

const CONSENT_STATUSES: ConsentStatus[] = [
  "not_requested",
  "not_required",
  "pending",
  "approved",
  "declined",
  "withdrawn",
  "expired",
  "missing_dob",
  "ineligible",
  "manual_review",
  "unknown",
];

function pick<T>(source: any, keys: string[]): T | undefined {
  if (!source || typeof source !== "object") return undefined;
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null) return value as T;
  }
  return undefined;
}

function normalizeConsentStatus(raw: unknown): ConsentStatus {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (value === "not_required" || value === "notrequired" || value === "adult") return "not_required";
  if (value === "not_requested" || value === "notrequested") return "not_requested";
  if (value === "pending_consent" || value === "awaiting_guardian") return "pending";
  if (value === "manualreview") return "manual_review";
  if ((CONSENT_STATUSES as string[]).includes(value)) return value as ConsentStatus;
  return "unknown";
}

export function normalizeInvitation(raw: any): ConsentInvitation | null {
  if (!raw || typeof raw !== "object") return null;
  const id = pick<string>(raw, ["id", "invitationId", "invitation_id"]);
  if (!id) return null;

  const email = pick<string>(raw, [
    "parentEmailMasked",
    "parent_email_masked",
    "parentEmail",
    "parent_email",
    "email",
  ]);
  const statusRaw = pick<string>(raw, ["status", "invitationStatus", "invitation_status"]);
  const allowedStatuses = ["pending", "approved", "declined", "expired", "revoked"];
  const status = allowedStatuses.includes(String(statusRaw || "").toLowerCase())
    ? (String(statusRaw).toLowerCase() as ConsentInvitation["status"])
    : "pending";

  const asNumber = (value: unknown, fallback = 0) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;

  const sendCount = asNumber(pick<number>(raw, ["sendCount", "send_count", "sentCount"]), 1);
  const resendCount = asNumber(pick<number>(raw, ["resendCount", "resend_count"]), Math.max(0, sendCount - 1));
  const explicitRemaining = pick<number>(raw, ["resendRemaining", "resend_remaining"]);
  const resendRemaining = asNumber(
    explicitRemaining,
    Math.max(0, RESEND_LIMIT_PER_WINDOW - resendCount)
  );

  return {
    id,
    parentEmailMasked: maskEmail(email || ""),
    status,
    expiresAt: pick<string>(raw, ["expiresAt", "expires_at"]) || null,
    lastSentAt: pick<string>(raw, ["lastSentAt", "last_sent_at", "sentAt", "sent_at"]) || null,
    sendCount,
    resendCount,
    resendRemaining: Math.max(0, Math.min(RESEND_LIMIT_PER_WINDOW, resendRemaining)),
    nextResendAt: pick<string>(raw, ["nextResendAt", "next_resend_at"]) || null,
  };
}

export function normalizeConsentRecord(raw: any): ConsentRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const version = pick<string>(raw, ["version", "consentVersion", "consent_version"]) || null;
  const noticeHash =
    pick<string>(raw, ["noticeHash", "notice_hash", "consentNoticeHash", "noticeVersionHash"]) ||
    null;
  const anyValue = Boolean(
    version ||
      noticeHash ||
      pick(raw, ["approvedAt", "approved_at"]) ||
      pick(raw, ["declinedAt", "declined_at"]) ||
      pick(raw, ["withdrawnAt", "withdrawn_at"])
  );
  if (!anyValue) return null;

  return {
    version,
    noticeHash,
    approvedAt: pick<string>(raw, ["approvedAt", "approved_at"]) || null,
    declinedAt: pick<string>(raw, ["declinedAt", "declined_at"]) || null,
    withdrawnAt: pick<string>(raw, ["withdrawnAt", "withdrawn_at"]) || null,
  };
}

/**
 * Read the progress summary of one payload, including the account-wide switch.
 *
 * The switch may arrive as `progressSummaryEnabled`, `progressEnabled`, inside
 * `features`, or as `progress.enabled: false`. All four mean the same thing:
 * the summary is off, and no number may be shown.
 */
export function readProgressSummary(raw: any): ParentProgressSummary | null {
  if (!raw || typeof raw !== "object") return null;

  const policyRaw = pick<boolean>(raw, [
    "progressSummaryEnabled",
    "progress_summary_enabled",
    "progressEnabled",
    "progress_enabled",
    "parentProgressSummaryEnabled",
  ]);
  const features = pick<Record<string, unknown>>(raw, ["features", "permissions"]);
  const featureOff = Boolean(
    features &&
      (features.progressSummary === false ||
        features.progress_summary === false ||
        features.parent_progress_summary === false)
  );

  const policyEnabled = policyRaw === false || featureOff ? false : policyRaw === true ? true : null;

  return normalizeProgress(
    pick(raw, ["progress", "progressSummary", "progress_summary"]),
    policyEnabled
  );
}

/** How the portal should present the progress summary. */
export type ProgressState = "ready" | "empty" | "disabled" | "unavailable";

export function describeProgressState(
  progress: ParentProgressSummary | null | undefined
): ProgressState {
  if (!progress) return "unavailable";
  if (!progress.enabled) return "disabled";
  return getProgressRows(progress).length > 0 ? "ready" : "empty";
}

/**
 * Normalize the progress summary.
 *
 * `policyEnabled` is the backend's account-wide switch
 * (`PARENT_PROGRESS_SUMMARY_ENABLED`). A false switch wins over anything in the
 * payload: the summary is reported as disabled and no numbers are read, so a
 * parent can never be shown a streak the backend did not agree to share.
 */
export function normalizeProgress(
  raw: any,
  policyEnabled?: boolean | null
): ParentProgressSummary | null {
  const disabledFeature =
    pick<string>(raw, ["disabledFeature", "disabled_feature", "disabledReason", "disabled_reason"]) || null;
  if (policyEnabled === false) return emptyProgress(false, disabledFeature);
  if (raw === undefined || raw === null) return null;
  if (raw === false) return emptyProgress(false, disabledFeature);
  if (raw === true) return emptyProgress(true, disabledFeature);
  if (typeof raw !== "object") return null;

  const enabledRaw = pick<boolean>(raw, [
    "enabled",
    "isEnabled",
    "is_enabled",
    "visible",
    "shared",
    "isShared",
  ]);
  const disabledRaw = pick<boolean>(raw, ["available", "isAvailable", "is_available"]);
  const enabled = enabledRaw !== false && disabledRaw !== false;
  if (!enabled) return emptyProgress(false, disabledFeature);

  const num = (keys: string[]): number | null => {
    const value = pick<number>(raw, keys);
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };

  return {
    enabled: true,
    disabledFeature: disabledFeature || null,
    totalHabits: num(["totalHabits", "total_habits"]),
    currentStreak: num(["currentStreak", "current_streak", "streak"]),
    longestStreak: num(["longestStreak", "longest_streak"]),
    completionsLast7Days: num(["completionsLast7Days", "completions_last_7_days"]),
    activeDaysLast30Days: num(["activeDaysLast30Days", "active_days_last_30_days"]),
    lastActiveDate: pick<string>(raw, ["lastActiveDate", "last_active_date"]) || null,
  };
}

function emptyProgress(enabled: boolean, disabledFeature: string | null = null): ParentProgressSummary {
  return {
    enabled,
    disabledFeature,
    totalHabits: null,
    currentStreak: null,
    longestStreak: null,
    completionsLast7Days: null,
    activeDaysLast30Days: null,
    lastActiveDate: null,
  };
}

export function normalizeAccount(raw: any): ParentAccountOverview | null {
  if (!raw || typeof raw !== "object") return null;
  const childId = pick<string>(raw, ["childId", "child_id", "id", "userId", "user_id"]);
  if (!childId) return null;
  const statusRaw = String(
    pick<string>(raw, ["accountStatus", "account_status", "status"]) || "unknown"
  ).toLowerCase();
  const allowed = ["active", "restricted", "deletion_pending", "deleted"];

  // `status` on a child payload is usually the account status, so it is only
  // read as a consent status when it is one of the known consent values.
  const explicitConsent = pick<string>(raw, ["consentStatus", "consent_status"]);
  const fallbackStatus = pick<string>(raw, ["status"]);
  const consentSource =
    explicitConsent ??
    (typeof fallbackStatus === "string" && isConsentStatusValue(fallbackStatus)
      ? fallbackStatus
      : undefined);

  return {
    childId: String(childId),
    displayName: pick<string>(raw, ["displayName", "display_name", "name", "firstName"]) || "Your child",
    accountStatus: (allowed.includes(statusRaw) ? statusRaw : "unknown") as ParentAccountOverview["accountStatus"],
    consentStatus: normalizeConsentStatus(consentSource),
    createdAt: pick<string>(raw, ["createdAt", "created_at"]) || null,
  };
}

/**
 * Backend-reported `decisionPending` flag for one child. Only an explicit
 * `true` counts; a missing or malformed value is false.
 */
export function readDecisionPending(raw: any): boolean {
  return pick<boolean>(raw, ["decisionPending", "decision_pending"]) === true;
}

/** One child from GET /api/parent-portal/children or a child summary. */
export function normalizeChildSummary(raw: any): ParentChildSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const account = normalizeAccount(raw);
  if (!account) return null;

  return {
    ...account,
    decisionPending: readDecisionPending(raw),
    consent: normalizeConsentRecord(pick(raw, ["consent", "consentRecord"])),
    progress: readProgressSummary(raw),
    deletion: normalizeDeletionRequest(pick(raw, ["deletion", "deletionRequest"])),
    invitationId: pick<string>(raw, ["invitationId", "invitation_id"]) || null,
    noticeHash:
      pick<string>(raw, ["noticeHash", "notice_hash", "consentNoticeHash"]) ||
      normalizeConsentRecord(pick(raw, ["consent", "consentRecord"]))?.noticeHash ||
      null,
  };
}

/** Query parameter that selects the child on the consent screen. */
export const PARENT_CHILD_QUERY_PARAM = "child";

/**
 * Consent screen URL for one child. The parameter name is the one
 * `readChildIdFromQuery` in ParentPortal reads.
 */
export function consentReviewHref(childId: string): string {
  return `/parent/consent?${PARENT_CHILD_QUERY_PARAM}=${encodeURIComponent(String(childId))}`;
}

export interface PendingApprovalCard {
  childId: string;
  displayName: string;
  message: string;
  href: string;
}

/** One approval card per child the backend reports as decision-pending. */
export function getPendingApprovalCards(
  children: ParentChildSummary[] | null | undefined
): PendingApprovalCard[] {
  if (!Array.isArray(children)) return [];
  return children
    .filter((child) => child && child.decisionPending === true)
    .map((child) => ({
      childId: child.childId,
      displayName: child.displayName,
      message: `${child.displayName} is waiting for your approval`,
      href: consentReviewHref(child.childId),
    }));
}

/** List payload from GET /api/parent-portal/children. */
export function normalizeChildList(raw: any): ParentChildSummary[] {
  const source = raw?.children ?? raw?.data?.children ?? raw?.data ?? raw;
  const list = Array.isArray(source) ? source : Array.isArray(raw) ? raw : [];
  return list
    .map(normalizeChildSummary)
    .filter((child): child is ParentChildSummary => child !== null);
}

/** Session payload from /me, /login/exchange or /invitation/exchange. */
export function normalizeParentSession(raw: any): ParentSession | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw.guardian || raw.parent || raw.session || raw.data || raw;
  if (!source || typeof source !== "object") return null;

  const email =
    pick<string>(source, ["email", "guardianEmail", "parentEmail", "emailAddress"]) ||
    pick<string>(raw, ["email"]) ||
    "";
  const parentId =
    pick<string>(source, ["parentId", "parent_id", "guardianId", "guardian_id", "id"]) || email;
  if (!parentId && !email) return null;

  return {
    parentId: String(parentId),
    email: String(email),
    expiresAt:
      pick<string>(source, ["expiresAt", "expires_at", "sessionExpiresAt", "session_expires_at"]) ||
      null,
    verifiedAt:
      pick<string>(source, ["verifiedAt", "verified_at", "lastVerifiedAt", "last_verified_at"]) ||
      null,
  };
}

function isConsentStatusValue(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    (CONSENT_STATUSES as string[]).includes(normalized) ||
    normalized === "notrequired" ||
    normalized === "notrequested" ||
    normalized === "awaiting_guardian"
  );
}

export function normalizeDeletionRequest(raw: any): DeletionRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const statusRaw = String(pick<string>(raw, ["status"]) || "").toLowerCase();
  if (!["requested", "processing", "completed", "failed"].includes(statusRaw)) return null;
  return {
    id: String(pick<string>(raw, ["id", "requestId", "request_id"]) || "deletion"),
    status: statusRaw as DeletionRequest["status"],
    requestedAt: pick<string>(raw, ["requestedAt", "requested_at"]) || null,
    completedAt: pick<string>(raw, ["completedAt", "completed_at"]) || null,
    errorMessage: pick<string>(raw, ["errorMessage", "error_message"]) || null,
  };
}

/**
 * True when an object looks like the child consent container the backend now
 * returns under the `consent` property, rather than a consent record.
 */
function isConsentContainer(value: any): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = [
    "nextStep",
    "next_step",
    "consentStatus",
    "consent_status",
    "accessStatus",
    "access_status",
    "ageBand",
    "age_band",
    "ageClassification",
    "age_classification",
    "guardian",
    "guardianDetails",
    "guardian_details",
    "features",
    "invitation",
    "parentInvitation",
    "parent_invitation",
  ];
  return keys.some((key) => value[key] !== undefined && value[key] !== null);
}

function normalizeGuardian(raw: any): Record<string, unknown> | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const result: Record<string, unknown> = { ...raw };
  const fullName = pick<string>(raw, [
    "fullName",
    "full_name",
    "guardianFullName",
    "guardian_full_name",
    "name",
    "guardianName",
    "guardian_name",
  ]);
  if (fullName !== undefined) result.fullName = fullName;
  const email = pick<string>(raw, ["email", "guardianEmail", "guardian_email"]);
  if (email !== undefined) result.email = email;
  const relationship = pick<string>(raw, [
    "relationship",
    "guardianRelationship",
    "guardian_relationship",
  ]);
  if (relationship !== undefined) result.relationship = relationship;
  return result;
}

/**
 * Normalize the backend status payload. Accepts both camelCase (the API client
 * already converts keys) and snake_case, plus a `{ data: ... }` envelope.
 *
 * The backend now returns the child consent information inside a nested
 * `consent` object. The outer object keeps response metadata such as
 * `success`, `status` ("success" or "partial") and `emailDelivery`. Those are
 * never read as consent state.
 */
export function normalizeParentalSnapshot(raw: any): ParentalConsentSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const outer = raw.data?.data ?? raw.data ?? raw;
  if (!outer || typeof outer !== "object") return null;

  const nestedConsent =
    outer.consent && typeof outer.consent === "object" && !Array.isArray(outer.consent)
      ? outer.consent
      : null;
  const consentContainer = isConsentContainer(nestedConsent) ? nestedConsent : null;
  const source = consentContainer || outer;

  const classificationRaw =
    pick<string>(source, ["classification"]) ?? pick<string>(outer, ["classification"]);
  const classification =
    typeof classificationRaw === "string" ? classificationRaw.trim().toUpperCase() : "";

  const ageBandRaw = String(
    pick<string>(source, ["ageBand", "age_band", "ageClassification", "age_classification"]) || "unknown"
  ).toLowerCase();
  let ageBand: AgeBand =
    ageBandRaw === "under_10" || ageBandRaw === "ineligible"
      ? "under_10"
      : ageBandRaw === "minor" || ageBandRaw === "child" || ageBandRaw === "teen"
      ? "minor"
      : ageBandRaw === "adult"
      ? "adult"
      : "unknown";
  // The backend also reports a classification. It fills in the age band when
  // the band itself is missing, so both spellings agree.
  if (ageBand === "unknown") {
    if (classification === "ADULT") ageBand = "adult";
    else if (classification === "MINOR") ageBand = "minor";
    else if (classification === "INELIGIBLE") ageBand = "under_10";
  }
  const canRequestDeletionRaw =
    pick<boolean>(source, ["canRequestDeletion", "can_request_deletion"]) ??
    pick<boolean>(outer, ["canRequestDeletion", "can_request_deletion"]);

  const isMinorRaw = pick<boolean>(source, ["isMinor", "is_minor"]);
  const consentStatus = normalizeConsentStatus(
    pick(source, ["consentStatus", "consent_status", "status", "consent"])
  );
  const status = consentStatus;
  const nextStepRaw = pick<string>(source, ["nextStep", "next_step"]);
  const nextStep = typeof nextStepRaw === "string" && nextStepRaw.trim() ? nextStepRaw.trim() : null;
  const accessStatusRaw = pick<string>(source, ["accessStatus", "access_status"]);
  const accessStatus = typeof accessStatusRaw === "string" && accessStatusRaw.trim() ? accessStatusRaw.trim() : null;
  // Outer response metadata wins for email delivery; the nested consent object
  // may not repeat it.
  const emailDeliveryRaw =
    pick<any>(outer, ["emailDelivery", "email_delivery"]) ??
    pick<any>(source, ["emailDelivery", "email_delivery"]);

  // The outer response outcome ("success"/"partial") is separate from the
  // consent lifecycle status, which lives in the nested consent object.
  const explicitResponseStatus = pick<string>(outer, ["responseStatus", "response_status"]);
  let responseStatus: string | undefined;
  if (explicitResponseStatus) {
    responseStatus = String(explicitResponseStatus).trim();
  } else if (consentContainer) {
    const s = pick<string>(outer, ["status"]);
    if (typeof s === "string" && s.trim()) responseStatus = s.trim();
  } else {
    const s = pick<string>(outer, ["status"]);
    if (typeof s === "string") {
      const lowered = s.trim().toLowerCase();
      if (lowered === "success" || lowered === "partial") responseStatus = s.trim();
    }
  }
  const emailDelivery =
    emailDeliveryRaw && typeof emailDeliveryRaw === "object"
      ? { sent: emailDeliveryRaw.sent === true, ...emailDeliveryRaw }
      : null;
  const consentRequiredRaw = pick<boolean>(source, ["consentRequired", "consent_required"]);
  // A refusal code can replace the status fields. It is kept on its own so it is
  // never mistaken for a consent lifecycle value.
  const accessCode = readParentalAccessCode(source) ?? readParentalAccessCode(outer) ?? null;

  const featuresRaw = pick<Record<string, boolean>>(source, ["features", "permissions", "allowedFeatures"]);
  const features: Record<string, boolean> = {};
  if (featuresRaw && typeof featuresRaw === "object") {
    for (const [key, value] of Object.entries(featuresRaw)) {
      if (typeof value === "boolean") features[key] = value;
    }
  }

  // Capability and feature flags live on the outer status response.
  const capabilityRaw = pick<any>(outer, ["capability"]);
  const capability =
    capabilityRaw && typeof capabilityRaw === "object"
      ? {
          emailDeliveryConfigured: capabilityRaw.emailDeliveryConfigured === true,
          minorFeaturesEnabled: capabilityRaw.minorFeaturesEnabled === true,
          progressSummaryEnabled: capabilityRaw.progressSummaryEnabled === true,
        }
      : null;
  const featureFlagsRaw = pick<any>(outer, ["featureFlags", "feature_flags"]);
  const featureFlags =
    featureFlagsRaw && typeof featureFlagsRaw === "object"
      ? {
          MINOR_FEATURE_ACCESS_ENABLED: featureFlagsRaw.MINOR_FEATURE_ACCESS_ENABLED === true,
          PARENT_PROGRESS_SUMMARY_ENABLED: featureFlagsRaw.PARENT_PROGRESS_SUMMARY_ENABLED === true,
        }
      : null;
  const successRaw = pick<boolean>(outer, ["success"]);
  const outerStatusRaw = pick<string>(outer, ["status"]);
  const childUserIdRaw =
    pick<string>(source, ["childUserId", "child_user_id"]) ??
    pick<string>(outer, ["childUserId", "child_user_id"]);
  const requestedAtRaw =
    pick<string>(source, ["requestedAt", "requested_at"]) ??
    pick<string>(outer, ["requestedAt", "requested_at"]);
  const invitationExpiresAtRaw =
    pick<string>(source, ["invitationExpiresAt", "invitation_expires_at"]) ??
    pick<string>(outer, ["invitationExpiresAt", "invitation_expires_at"]) ??
    (source === consentContainer ? null : null);

  return {
    success: typeof successRaw === "boolean" ? successRaw : undefined,
    responseStatus: responseStatus,
    outerStatus:
      typeof outerStatusRaw === "string" &&
      (outerStatusRaw === "success" || outerStatusRaw === "partial")
        ? outerStatusRaw
        : responseStatus,
    capability,
    featureFlags,
    childUserId: childUserIdRaw ? String(childUserIdRaw) : null,
    classification: classification || null,
    canRequestDeletion:
      typeof canRequestDeletionRaw === "boolean" ? canRequestDeletionRaw : undefined,
    requestedAt: requestedAtRaw || null,
    invitationExpiresAt: invitationExpiresAtRaw || null,
    status,
    consentStatus: status,
    ageBand,
    isMinor: typeof isMinorRaw === "boolean" ? isMinorRaw : ageBand === "minor",
    consentRequired:
      typeof consentRequiredRaw === "boolean"
        ? consentRequiredRaw
        : status === "pending" || status === "declined" || status === "withdrawn" || status === "expired",
    features,
    invitation: normalizeInvitation(
      pick(source, ["invitation", "parentInvitation", "parent_invitation"]) ??
        pick(outer, ["invitation", "parentInvitation", "parent_invitation"])
    ),
    consent: normalizeConsentRecord(
      pick(source, ["consent", "consentRecord", "consent_record"]) ??
        (consentContainer
          ? null
          : pick(outer, ["consent", "consentRecord", "consent_record"]))
    ),
    account: normalizeAccount(
      pick(source, ["account", "child", "accountOverview"]) ??
        pick(outer, ["account", "child", "accountOverview"])
    ),
    guardian: normalizeGuardian(
      (() => {
        const direct =
          pick<any>(source, ["guardian", "guardianDetails", "guardian_details"]) ??
          pick<any>(outer, ["guardian", "guardianDetails", "guardian_details"]);
        if (direct && typeof direct === "object" && !Array.isArray(direct)) return direct;
        const flatSource = direct ? null : source;
        const flat: Record<string, unknown> = {};
        const fn = pick<string>(flatSource, [
          "guardianFullName",
          "guardian_full_name",
          "guardianName",
          "guardian_name",
          "fullName",
          "full_name",
          "name",
        ]);
        if (fn !== undefined) flat.fullName = fn;
        const em = pick<string>(flatSource, ["guardianEmail", "guardian_email", "email"]);
        if (em !== undefined) flat.email = em;
        const rel = pick<string>(flatSource, [
          "guardianRelationship",
          "guardian_relationship",
          "relationship",
        ]);
        if (rel !== undefined) flat.relationship = rel;
        return Object.keys(flat).length ? flat : null;
      })()
    ),
    progress: readProgressSummary(source) ?? readProgressSummary(outer),
    deletion: normalizeDeletionRequest(
      pick(source, ["deletion", "deletionRequest", "deletion_request"]) ??
        pick(outer, ["deletion", "deletionRequest", "deletion_request"])
    ),
    nextStep,
    accessStatus,
    accessCode,
    emailDelivery,
  };
}

/**
 * Decide what a signed-in child session is allowed to see.
 *
 * The decision is a lookup over the backend-reported status only. If no snapshot
 * is available the answer is "unavailable", never "allow".
 */
export function resolveParentalAccess(
  snapshot: ParentalConsentSnapshot | null | undefined
): ParentalAccess {
  if (!snapshot) return "unavailable";

  // An explicit refusal code is the backend's final answer for this request.
  const accessCode = normalizeParentalAccessCode(snapshot.accessCode);
  if (accessCode) return accessFromParentalCode(accessCode);

  const manualReview = isManualReviewSnapshot(snapshot);
  if (manualReview) return "manual_review";

  // A classification that names a fixed account state wins over the next step:
  // a guest, a below-minimum-age account and a deleting account all stay on
  // their own screen even when the next step says something else.
  const classification =
    typeof snapshot.classification === "string"
      ? snapshot.classification.trim().toUpperCase()
      : "";
  const nextStep =
    typeof snapshot.nextStep === "string" ? snapshot.nextStep.trim().toLowerCase() : "";
  // A new guest starts with onboarding (the backend reports nextStep
  // "onboarding"). Every other guest state stays on the account-creation screen.
  if (classification === "GUEST" && nextStep !== "onboarding") return "guest_restricted";
  if (classification === "INELIGIBLE") return "ineligible";
  if (classification === "DELETION_PENDING") return "deletion_pending";

  const accessStatus =
    typeof snapshot.accessStatus === "string"
      ? snapshot.accessStatus.trim().toLowerCase()
      : "";

  // An approved minor still cannot use the features while the backend keeps
  // under-18 feature access switched off. The account screen stays reachable.
  if (
    classification === "MINOR" &&
    snapshot.capability?.minorFeaturesEnabled === false &&
    (accessStatus === "allowed" || snapshot.status === "approved")
  ) {
    return "minor_features_disabled";
  }

  // The backend's nextStep is authoritative when present.
  if (nextStep) {
    switch (nextStep) {
      case "active":
      case "none":
      case "onboarding":
      case "intro":
      case "experience":
        return "allow";
      case "await_guardian":
      case "guardian_details":
      case "wait_for_guardian":
        return "pending";
      case "request_consent":
        return "consent_required";
      case "blocked":
      case "restricted":
        return "declined";
      case "dob":
        return "missing_dob";
      default:
        break;
    }
  }

  if (classification === "DOB_REQUIRED") return "missing_dob";

  switch (accessStatus) {
    case "allowed":
      return "allow";
    case "pending":
      return "pending";
    case "declined":
      return "declined";
    case "deletion_pending":
      return "deletion_pending";
    default:
      // "restricted" and unknown values fall through: consent and
      // classification still have to describe a settled, allowed account.
      break;
  }

  switch (snapshot.status) {
    case "not_required":
    case "approved":
      return "allow";
    case "pending":
    case "expired":
      return "pending";
    case "declined":
    case "withdrawn":
      return "declined";
    case "not_requested":
      return "consent_required";
    case "missing_dob":
      return "missing_dob";
    case "ineligible":
      return "ineligible";
    default:
      break;
  }

  // A minor with no settled consent status stays blocked. Only an explicit
  // adult classification may pass this point.
  if (classification === "ADULT") return "allow";
  if (classification === "MINOR") return "consent_required";
  return snapshot.ageBand === "under_10" ? "ineligible" : "unavailable";
}

/**
 * True when the backend reports that this account change needs manual review.
 * Any of the status fields may carry the state; all of them fail closed.
 */
export function isManualReviewSnapshot(
  snapshot: ParentalConsentSnapshot | null | undefined
): boolean {
  if (!snapshot) return false;
  const values = [
    snapshot.status,
    snapshot.classification,
    snapshot.accessStatus,
    snapshot.nextStep,
  ];
  return values.some(
    (value) =>
      typeof value === "string" &&
      value.trim().toLowerCase().replace(/\s+/g, "_") === "manual_review"
  );
}

/** True when the saved date of birth makes the user under 18 today. */
export function isUnder18Dob(dob: string | null | undefined, now: Date = new Date()): boolean {
  const age = calculateAge(dob, now);
  return age !== null && age < ADULT_AGE;
}

/**
 * True when an edit changes the date of birth to one that makes the user
 * under 18. The backend still decides the age band and access; this only
 * decides whether the edit needs the under-18 confirmation first.
 */
export function dobChangedToMinor(
  nextDob: string | null | undefined,
  previousDob: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!isUnder18Dob(nextDob, now)) return false;
  const next = parseDob(nextDob);
  const prev = parseDob(previousDob);
  if (!prev) return true;
  if (!next) return false;
  return next.year !== prev.year || next.month !== prev.month || next.day !== prev.day;
}

/** True when the backend reports that under-18 features are switched off. */
export function areMinorFeaturesDisabled(
  snapshot: ParentalConsentSnapshot | null | undefined
): boolean {
  if (!snapshot) return false;
  if (resolveParentalAccess(snapshot) === "minor_features_disabled") return true;
  if (snapshot.capability?.minorFeaturesEnabled !== false) return false;
  return (
    snapshot.status === "approved" ||
    snapshot.isMinor === true ||
    snapshot.ageBand === "minor"
  );
}

/**
 * True when the backend status shows that a consent request or guardian
 * invitation already exists. The status contract reports this through the
 * guardian object and the request timestamp, plus the invitation fields when
 * the backend includes them. A minor classified as pending_guardian with no
 * request and no guardian has none of these, so no invitation was sent.
 */
export function hasConsentRequest(
  snapshot: ParentalConsentSnapshot | null | undefined
): boolean {
  if (!snapshot) return false;
  if (snapshot.invitation) return true;
  if (snapshot.consent) return true;
  if (
    snapshot.guardian &&
    typeof snapshot.guardian === "object" &&
    Object.keys(snapshot.guardian).length > 0
  ) {
    return true;
  }
  if (typeof snapshot.requestedAt === "string" && snapshot.requestedAt.trim()) return true;
  if (
    typeof snapshot.invitationExpiresAt === "string" &&
    snapshot.invitationExpiresAt.trim()
  ) {
    return true;
  }
  return false;
}

/**
 * Decide what a blocked minor sees: the guardian-email form when no request
 * exists, or the waiting screen when an invitation was already sent.
 */
export function resolvePendingConsentView(
  snapshot: ParentalConsentSnapshot | null | undefined
): "request_form" | "waiting" {
  return hasConsentRequest(snapshot) ? "waiting" : "request_form";
}

/**
 * Whether a request/resend actually delivered its email.
 *
 * A 202 or a "partial" outer response is a delivery failure even when the
 * payload omits `emailDelivery`. Returns null when the response says nothing.
 */
export function wasConsentEmailSent(
  snapshot: ParentalConsentSnapshot | null | undefined
): boolean | null {
  if (!snapshot) return null;
  if (snapshot.emailDelivery) return snapshot.emailDelivery.sent === true;
  if (snapshot.statusCode === 202) return false;
  if (String(snapshot.responseStatus || "").trim().toLowerCase() === "partial") return false;
  return null;
}

/** True when the backend permits a named feature for this account. */
export function isFeatureAllowed(
  snapshot: ParentalConsentSnapshot | null | undefined,
  feature: string
): boolean {
  if (!snapshot) return true; // no parental gate in play
  if (resolveParentalAccess(snapshot) !== "allow") return false;
  if (Object.keys(snapshot.features).length === 0) return true;
  return snapshot.features[feature] !== false;
}

/** True when the invitation is past its expiry timestamp. */
export function isInvitationExpired(
  invitation: Pick<ConsentInvitation, "expiresAt" | "status"> | null | undefined,
  now: Date = new Date()
): boolean {
  if (!invitation) return false;
  if (invitation.status === "expired") return true;
  if (!invitation.expiresAt) return false;
  const expiry = new Date(invitation.expiresAt).getTime();
  if (Number.isNaN(expiry)) return false;
  return expiry <= now.getTime();
}

export interface ResendAvailability {
  allowed: boolean;
  remaining: number;
  nextAvailableAt: string | null;
  reason: string | null;
}

/**
 * Resend availability, using only backend-reported counters.
 *
 * The frontend enforces the rolling 24h limit for display and to avoid pointless
 * requests, but the backend is the real limiter: if it rejects a resend the UI
 * shows its message and re-reads the counters.
 */
export function getResendAvailability(
  invitation: ConsentInvitation | null | undefined,
  now: Date = new Date()
): ResendAvailability {
  if (!invitation) {
    return { allowed: false, remaining: 0, nextAvailableAt: null, reason: "No invitation has been sent yet." };
  }

  const remaining = Math.max(0, Math.min(RESEND_LIMIT_PER_WINDOW, invitation.resendRemaining));

  if (invitation.status === "approved") {
    return { allowed: false, remaining, nextAvailableAt: null, reason: "Consent is already approved." };
  }
  if (invitation.status === "declined") {
    return { allowed: false, remaining, nextAvailableAt: null, reason: "Consent was declined." };
  }
  if (invitation.status === "revoked") {
    return { allowed: false, remaining, nextAvailableAt: null, reason: "This invitation was revoked." };
  }

  const nextAt = invitation.nextResendAt ? new Date(invitation.nextResendAt) : null;
  if (nextAt && !Number.isNaN(nextAt.getTime()) && nextAt.getTime() > now.getTime()) {
    return {
      allowed: false,
      remaining,
      nextAvailableAt: invitation.nextResendAt,
      reason: "A resend is available again shortly.",
    };
  }

  if (remaining <= 0) {
    return {
      allowed: false,
      remaining: 0,
      nextAvailableAt: invitation.nextResendAt,
      reason: `You have used all ${RESEND_LIMIT_PER_WINDOW} invitations in the last ${RESEND_WINDOW_HOURS} hours.`,
    };
  }

  return { allowed: true, remaining, nextAvailableAt: null, reason: null };
}

/** The progress rows the dashboard may render. Null values are simply omitted. */
export function getProgressRows(progress: ParentProgressSummary | null | undefined): Array<{
  key: string;
  label: string;
  value: string;
}> {
  if (!progress || !progress.enabled) return [];

  const rows: Array<{ key: string; label: string; value: string }> = [];
  const add = (key: string, label: string, value: number | null, suffix = "") => {
    if (typeof value === "number" && Number.isFinite(value)) {
      rows.push({ key, label, value: `${value}${suffix}` });
    }
  };

  add("totalHabits", "Active habits", progress.totalHabits);
  add("currentStreak", "Current streak", progress.currentStreak, " days");
  add("longestStreak", "Longest streak", progress.longestStreak, " days");
  add("completionsLast7Days", "Check-ins, last 7 days", progress.completionsLast7Days);
  add("activeDaysLast30Days", "Active days, last 30", progress.activeDaysLast30Days);

  return rows;
}

/** Human-readable timestamp, or a dash when the backend sent nothing. */
export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Short "3 hours left" style copy for an invitation expiry. */
export function describeExpiry(expiresAt: string | null | undefined, now: Date = new Date()): string {
  if (!expiresAt) return "Expiry not reported";
  const target = new Date(expiresAt).getTime();
  if (Number.isNaN(target)) return "Expiry not reported";
  const diff = target - now.getTime();
  if (diff <= 0) return "Expired";
  const hours = Math.floor(diff / 3_600_000);
  if (hours >= 1) return `${hours} hour${hours === 1 ? "" : "s"} left`;
  const minutes = Math.max(1, Math.floor(diff / 60_000));
  return `${minutes} minute${minutes === 1 ? "" : "s"} left`;
}

/** True when a resend would be allowed right now. */
export function canResend(
  invitation: ConsentInvitation | null | undefined,
  now: Date = new Date()
): boolean {
  return getResendAvailability(invitation, now).allowed;
}

/** Normalize the consent notice returned by the backend. */
export function normalizeConsentNotice(raw: any): ParentConsentNotice | null {
  if (!raw || typeof raw !== "object") return null;

  const source = raw?.notice && typeof raw.notice === "object" ? raw.notice : raw;
  const nestedNotice =
    raw?.notice && typeof raw.notice === "object"
      ? raw.notice
      : raw?.consentNotice && typeof raw.consentNotice === "object"
      ? raw.consentNotice
      : null;

  const title =
    (typeof nestedNotice?.title === "string" && nestedNotice.title.trim()
      ? nestedNotice.title.trim()
      : null) ||
    (typeof nestedNotice?.heading === "string" && nestedNotice.heading.trim()
      ? nestedNotice.heading.trim()
      : null) ||
    (typeof raw?.title === "string" && raw.title.trim() ? raw.title.trim() : null) ||
    (typeof raw?.heading === "string" && raw.heading.trim() ? raw.heading.trim() : null);

  const body =
    (typeof nestedNotice?.body === "string" && nestedNotice.body.trim()
      ? nestedNotice.body.trim()
      : null) ||
    (typeof nestedNotice?.text === "string" && nestedNotice.text.trim()
      ? nestedNotice.text.trim()
      : null) ||
    (typeof nestedNotice?.content === "string" && nestedNotice.content.trim()
      ? nestedNotice.content.trim()
      : null) ||
    (typeof raw?.body === "string" && raw.body.trim() ? raw.body.trim() : null) ||
    (typeof raw?.text === "string" && raw.text.trim() ? raw.text.trim() : null) ||
    (typeof raw?.content === "string" && raw.content.trim() ? raw.content.trim() : null);

  const topLevelVersion =
    (typeof raw?.consentVersion === "string" && raw.consentVersion.trim()
      ? raw.consentVersion.trim()
      : null) ||
    (typeof raw?.consent_version === "string" && raw.consent_version.trim()
      ? raw.consent_version.trim()
      : null);

  const topLevelHash =
    (typeof raw?.noticeHash === "string" && raw.noticeHash.trim()
      ? raw.noticeHash.trim()
      : null) ||
    (typeof raw?.notice_hash === "string" && raw.notice_hash.trim()
      ? raw.notice_hash.trim()
      : null);

  const nestedVersion =
    (typeof nestedNotice?.version === "string" && nestedNotice.version.trim()
      ? nestedNotice.version.trim()
      : null) ||
    (typeof nestedNotice?.consentVersion === "string" && nestedNotice.consentVersion.trim()
      ? nestedNotice.consentVersion.trim()
      : null) ||
    topLevelVersion;

  const nestedHash =
    (typeof nestedNotice?.bodyHash === "string" && nestedNotice.bodyHash.trim()
      ? nestedNotice.bodyHash.trim()
      : null) ||
    (typeof nestedNotice?.body_hash === "string" && nestedNotice.body_hash.trim()
      ? nestedNotice.body_hash.trim()
      : null) ||
    (typeof nestedNotice?.noticeHash === "string" && nestedNotice.noticeHash.trim()
      ? nestedNotice.noticeHash.trim()
      : null) ||
    topLevelHash;

  const childIdRaw = pick<string>(raw, ["childId", "child_id"]);
  const approvableRaw = pick<boolean>(raw, ["approvable", "canApprove", "isApprovable"]);
  const approvable = approvableRaw === false ? false : true;
  const approvalBlockedReason =
    (typeof raw?.approvalBlockedReason === "string" && raw.approvalBlockedReason.trim()
      ? raw.approvalBlockedReason.trim()
      : null) ||
    (typeof raw?.approval_blocked_reason === "string" && raw.approval_blocked_reason.trim()
      ? raw.approval_blocked_reason.trim()
      : null) ||
    (typeof raw?.blockedReason === "string" && raw.blockedReason.trim()
      ? raw.blockedReason.trim()
      : null);

  const noticeObj =
    title || body || nestedVersion || nestedHash
      ? {
          title,
          body,
          version: nestedVersion,
          bodyHash: nestedHash,
        }
      : null;

  return {
    childId: childIdRaw ? String(childIdRaw) : null,
    consentVersion: topLevelVersion ?? nestedVersion ?? null,
    noticeHash: topLevelHash ?? nestedHash ?? null,
    notice: noticeObj,
    title,
    body,
    approvable,
    approvalBlockedReason,
  };
}

/** True when the top-level and nested version/hash values agree. */
export function consentNoticeValuesMatch(notice: any): boolean {
  if (!notice || typeof notice !== "object") return false;
  const topLevelVersion =
    typeof notice.consentVersion === "string" ? notice.consentVersion.trim() : "";
  const topLevelHash =
    typeof notice.noticeHash === "string" ? notice.noticeHash.trim() : "";
  const nested = notice.notice && typeof notice.notice === "object" ? notice.notice : notice;
  const nestedVersion =
    typeof nested.version === "string" ? nested.version.trim() : "";
  const nestedHash =
    typeof nested.bodyHash === "string"
      ? nested.bodyHash.trim()
      : typeof nested.noticeHash === "string"
      ? nested.noticeHash.trim()
      : "";
  return Boolean(
    topLevelVersion &&
      topLevelHash &&
      nestedVersion &&
      nestedHash &&
      topLevelVersion === nestedVersion &&
      topLevelHash === nestedHash
  );
}

export const hasMatchingConsentNoticeValues = consentNoticeValuesMatch;
export const noticeValuesMatch = consentNoticeValuesMatch;
export const consentNoticeMatches = consentNoticeValuesMatch;

/** Returns the values that must be sent on approval, or null when they are missing or mismatched. */
export function getConsentNoticeApprovalValues(notice: any): { consentVersion: string; noticeHash: string } | null {
  if (!consentNoticeValuesMatch(notice)) return null;
  const nested = notice.notice && typeof notice.notice === "object" ? notice.notice : notice;
  const consentVersion = String(
    (typeof nested.version === "string" && nested.version.trim()) ||
      (typeof notice.consentVersion === "string" && notice.consentVersion.trim()) ||
      ""
  ).trim();
  const noticeHash = String(
    (typeof nested.bodyHash === "string" && nested.bodyHash.trim()) ||
      (typeof nested.noticeHash === "string" && nested.noticeHash.trim()) ||
      (typeof notice.noticeHash === "string" && notice.noticeHash.trim()) ||
      ""
  ).trim();
  if (!consentVersion || !noticeHash) return null;
  return { consentVersion, noticeHash };
}

export function canApproveConsentNotice(notice: any): boolean {
  if (!notice || typeof notice !== "object") return false;
  if (notice.approvable === false) return false;
  if (notice.approvalBlockedReason) return false;
  return consentNoticeValuesMatch(notice);
}

export * from "./dobValidation";
