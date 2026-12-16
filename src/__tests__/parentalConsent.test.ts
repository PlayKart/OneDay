import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  calculateAge,
  canResend,
  describeExpiry,
  formatTimestamp,
  getAgeBand,
  getDobValidationError,
  getProgressRows,
  getResendAvailability,
  isDobAccepted,
  isFeatureAllowed,
  isInvitationExpired,
  maskEmail,
  normalizeDeletionRequest,
  normalizeParentalSnapshot,
  normalizeProgress,
  resolveParentalAccess,
} from "../utils/parentConsent";
import { apiClient } from "../api/client";
import { parentalApi } from "../api/parental";

import {
  clearUsedParentTokens,
  isParentLoginLinkFresh,
  isValidParentTokenFormat,
  markParentTokenUsed,
  readParentTokenFromHash,
  resolveParentSessionState,
  wasParentTokenUsed,
} from "../utils/parentToken";

const NOW = new Date(2026, 5, 15, 12, 0, 0); // 15 June 2026, local time

function snapshot(overrides: Record<string, any> = {}) {
  return normalizeParentalSnapshot({
    status: "pending",
    ageBand: "minor",
    ...overrides,
  });
}

describe("Parental consent · age rules", () => {
  it("blocks age 9 and allows exactly 10", () => {
    const nine = calculateAge("2016-06-16", NOW);
    const ten = calculateAge("2016-06-15", NOW);

    assert.equal(nine, 9);
    assert.equal(ten, 10);
    assert.equal(getAgeBand(nine), "under_10");
    assert.equal(getAgeBand(ten), "minor");

    assert.notEqual(getDobValidationError("2016-06-16", NOW), null);
    assert.equal(getDobValidationError("2016-06-15", NOW), null);
    assert.equal(isDobAccepted("2016-06-15", NOW), true);
  });

  it("treats 17 as a minor and 18 as an adult", () => {
    assert.equal(calculateAge("2009-06-16", NOW), 16);
    assert.equal(calculateAge("2008-06-15", NOW), 18);
    assert.equal(getAgeBand(17), "minor");
    assert.equal(getAgeBand(18), "adult");
  });

  it("accepts the full backend age range instead of the old 70 cap", () => {
    assert.equal(calculateAge("1970-01-01", NOW), 56);
    assert.equal(getDobValidationError("1930-01-01", NOW), null);
    assert.equal(getDobValidationError("1900-01-01", NOW) !== null, true);
    assert.equal(getAgeBand(calculateAge("1920-01-01", NOW)), "adult");
  });

  it("reports unknown age when DOB is missing or invalid", () => {
    assert.equal(calculateAge("", NOW), null);
    assert.equal(calculateAge(null, NOW), null);
    assert.equal(calculateAge("not-a-date", NOW), null);
    assert.equal(calculateAge("2015-02-30", NOW), null);
    assert.equal(getAgeBand(null), "unknown");
  });
});

describe("Parental consent · account access decisions", () => {
  it("lets an existing adult account straight through", () => {
    const adult = snapshot({ status: "not_required", ageBand: "adult" });
    assert.equal(resolveParentalAccess(adult), "allow");
  });

  it("lets an approved minor through", () => {
    const approved = snapshot({ status: "approved", ageBand: "minor" });
    assert.equal(resolveParentalAccess(approved), "allow");
  });

  it("holds a pending minor at the waiting screen", () => {
    assert.equal(resolveParentalAccess(snapshot({ status: "pending" })), "pending");
    assert.equal(resolveParentalAccess(snapshot({ status: "expired" })), "pending");
  });

  it("restricts declined and withdrawn accounts", () => {
    assert.equal(resolveParentalAccess(snapshot({ status: "declined" })), "declined");
    assert.equal(resolveParentalAccess(snapshot({ status: "withdrawn" })), "declined");
  });

  it("asks for a DOB or blocks an under-10 account", () => {
    assert.equal(resolveParentalAccess(snapshot({ status: "missing_dob", ageBand: "unknown" })), "missing_dob");
    assert.equal(resolveParentalAccess(snapshot({ status: "ineligible", ageBand: "under_10" })), "ineligible");
  });

  it("never allows access without a backend snapshot", () => {
    assert.equal(resolveParentalAccess(null), "unavailable");
    assert.equal(resolveParentalAccess(undefined), "unavailable");
    assert.equal(resolveParentalAccess(snapshot({ status: "unknown", ageBand: "unknown" })), "unavailable");
  });

  it("honours the backend feature allowlist only when access is allowed", () => {
    const allowed = snapshot({ status: "approved", features: { ai_coach: false, habits: true } });
    assert.equal(isFeatureAllowed(allowed, "habits"), true);
    assert.equal(isFeatureAllowed(allowed, "ai_coach"), false);

    const pending = snapshot({ status: "pending", features: { habits: true } });
    assert.equal(isFeatureAllowed(pending, "habits"), false);
  });
});

describe("Parental consent · invitation lifecycle", () => {
  it("masks guardian emails and leaves already-masked values alone", () => {
    assert.equal(maskEmail("jordan.ellis@example.com"), "j***s@e***.com");
    assert.equal(maskEmail("ab@test.io"), "a***@t***.io");
    assert.equal(maskEmail("j***n@e***.com"), "j***n@e***.com");
    assert.equal(maskEmail(""), "");
    assert.equal(maskEmail(null), "");
  });

  it("detects an expired invitation", () => {
    const past = { status: "pending" as const, expiresAt: new Date(NOW.getTime() - 1000).toISOString() };
    const future = { status: "pending" as const, expiresAt: new Date(NOW.getTime() + 3_600_000).toISOString() };
    assert.equal(isInvitationExpired(past, NOW), true);
    assert.equal(isInvitationExpired(future, NOW), false);
    assert.equal(isInvitationExpired({ status: "expired", expiresAt: null }, NOW), true);
    assert.equal(isInvitationExpired(null, NOW), false);
  });

  it("enforces the 5 resends per rolling 24 hours from backend counters", () => {
    const base = {
      id: "inv_1",
      parentEmailMasked: "j***n@e***.com",
      status: "pending" as const,
      expiresAt: new Date(NOW.getTime() + 3_600_000).toISOString(),
      lastSentAt: NOW.toISOString(),
      sendCount: 1,
      resendCount: 0,
      resendRemaining: 5,
      nextResendAt: null,
    };

    assert.equal(canResend(base, NOW), true);
    assert.equal(getResendAvailability(base, NOW).remaining, 5);

    const exhausted = { ...base, resendCount: 5, resendRemaining: 0 };
    assert.equal(canResend(exhausted, NOW), false);
    assert.match(getResendAvailability(exhausted, NOW).reason || "", /all 5 invitations/);

    const cooling = {
      ...base,
      resendRemaining: 2,
      nextResendAt: new Date(NOW.getTime() + 60_000).toISOString(),
    };
    assert.equal(canResend(cooling, NOW), false);

    const windowPassed = {
      ...base,
      resendRemaining: 2,
      nextResendAt: new Date(NOW.getTime() - 60_000).toISOString(),
    };
    assert.equal(canResend(windowPassed, NOW), true);

    assert.equal(canResend({ ...base, status: "approved" }, NOW), false);
    assert.equal(canResend(null, NOW), false);
  });

  it("describes expiry without inventing a duration", () => {
    assert.equal(describeExpiry(null, NOW), "Expiry not reported");
    assert.equal(describeExpiry(new Date(NOW.getTime() + 2 * 3_600_000).toISOString(), NOW), "2 hours left");
    assert.equal(describeExpiry(new Date(NOW.getTime() - 1000).toISOString(), NOW), "Expired");
    assert.equal(formatTimestamp(null), "—");
  });

  it("normalizes snake_case and camelCase payloads into one contract", () => {
    const snake = normalizeParentalSnapshot({
      status: "pending",
      age_band: "minor",
      invitation: {
        id: "inv_9",
        parent_email_masked: "g***n@e***.org",
        status: "pending",
        expires_at: NOW.toISOString(),
        last_sent_at: NOW.toISOString(),
        send_count: 3,
        resend_count: 2,
      },
    });

    assert.ok(snake);
    assert.equal(snake!.ageBand, "minor");
    assert.equal(snake!.isMinor, true);
    assert.equal(snake!.invitation?.parentEmailMasked, "g***n@e***.org");
    // sendCount 3 => 2 resends used, so 3 remain out of 5
    assert.equal(snake!.invitation?.resendRemaining, 3);

    const camel = normalizeParentalSnapshot({
      status: "approved",
      ageBand: "minor",
      consent: { version: "2026-05", approvedAt: NOW.toISOString() },
    });
    assert.equal(camel?.consent?.version, "2026-05");
    assert.equal(camel?.consent?.approvedAt, NOW.toISOString());

    assert.equal(normalizeParentalSnapshot(null), null);
    assert.equal(normalizeParentalSnapshot({ status: "pending" })?.isMinor, false);
  });

  it("treats an unrecognised status as unknown instead of approved", () => {
    const weird = normalizeParentalSnapshot({ status: "totally_new_status" });
    assert.equal(weird?.status, "unknown");
    assert.equal(resolveParentalAccess(weird), "unavailable");
  });
});

describe("Parental consent · privacy boundaries", () => {
  it("renders no progress rows when the backend disables the summary", () => {
    const progress = normalizeProgress({ enabled: false, totalHabits: 4, currentStreak: 9 });
    assert.equal(progress?.enabled, false);
    assert.deepEqual(getProgressRows(progress), []);
  });

  it("renders only the allowlisted aggregate fields", () => {
    const progress = normalizeProgress({
      enabled: true,
      totalHabits: 4,
      currentStreak: 9,
      longest_streak: 21,
      completionsLast7Days: 12,
      // Private content a backend must never send, and which must never render:
      notes: ["private habit note"],
      aiConversations: [{ content: "private coach message" }],
      email: "child@example.com",
    });

    const rows = getProgressRows(progress);
    assert.deepEqual(
      rows.map((row) => row.key),
      ["totalHabits", "currentStreak", "longestStreak", "completionsLast7Days"]
    );
    const serialized = JSON.stringify(rows).toLowerCase();
    assert.equal(serialized.includes("private"), false);
    assert.equal(serialized.includes("conversation"), false);
    assert.equal(serialized.includes("@example.com"), false);
  });

  it("never fabricates progress values the backend did not send", () => {
    const rows = getProgressRows(normalizeProgress({ enabled: true }));
    assert.deepEqual(rows, []);
  });

  it("only accepts documented deletion statuses", () => {
    assert.equal(normalizeDeletionRequest({ status: "completed" })?.status, "completed");
    assert.equal(normalizeDeletionRequest({ status: "processing" })?.status, "processing");
    assert.equal(normalizeDeletionRequest({ status: "imaginary" }), null);
    assert.equal(normalizeDeletionRequest(null), null);
  });
});

describe("Parent portal · login tokens and sessions", () => {
  it("extracts a token from the URL fragment", () => {
    const token = "A".repeat(32);
    assert.equal(readParentTokenFromHash(`#token=${token}`), token);
    assert.equal(readParentTokenFromHash(`#/consent?token=${token}`), token);
    assert.equal(readParentTokenFromHash("#token=short"), "short");
    assert.equal(readParentTokenFromHash("#other=1"), null);
    assert.equal(readParentTokenFromHash(""), null);
    assert.equal(readParentTokenFromHash(null), null);
  });

  it("rejects malformed tokens before spending a request", () => {
    assert.equal(isValidParentTokenFormat("A".repeat(32)), true);
    assert.equal(isValidParentTokenFormat("short"), false);
    assert.equal(isValidParentTokenFormat("has spaces and is long enough to pass length"), false);
    assert.equal(isValidParentTokenFormat(null), false);
  });

  it("refuses to exchange the same token twice in a tab", () => {
    clearUsedParentTokens();
    const token = "B".repeat(32);
    assert.equal(wasParentTokenUsed(token), false);
    markParentTokenUsed(token);
    assert.equal(wasParentTokenUsed(token), true);
    clearUsedParentTokens();
    assert.equal(wasParentTokenUsed(token), false);
  });

  it("treats an expired or missing session correctly", () => {
    assert.equal(resolveParentSessionState(null), "anonymous");
    assert.equal(resolveParentSessionState({ expiresAt: new Date(NOW.getTime() - 1000).toISOString() }, NOW), "expired");
    assert.equal(resolveParentSessionState({ expiresAt: new Date(NOW.getTime() + 60_000).toISOString() }, NOW), "authenticated");
    assert.equal(resolveParentSessionState({ expiresAt: null }, NOW), "authenticated");
  });

  it("keeps login links inside their 24 hour window", () => {
    const issued = new Date(NOW.getTime() - 23 * 3_600_000).toISOString();
    const stale = new Date(NOW.getTime() - 25 * 3_600_000).toISOString();
    assert.equal(isParentLoginLinkFresh(issued, 24, NOW), true);
    assert.equal(isParentLoginLinkFresh(stale, 24, NOW), false);
  });
});

describe("Child parental consent · audited backend contract", () => {
  it("reads nextStep, consentStatus, accessStatus and emailDelivery from the status payload", () => {
    const snapshot = normalizeParentalSnapshot({
      nextStep: "await_guardian",
      consentStatus: "pending",
      accessStatus: "restricted",
      emailDelivery: { sent: false },
      ageBand: "minor",
    });
    assert.ok(snapshot);
    assert.equal(snapshot!.nextStep, "await_guardian");
    assert.equal(snapshot!.consentStatus, "pending");
    assert.equal(snapshot!.status, "pending");
    assert.equal(snapshot!.accessStatus, "restricted");
    assert.equal(snapshot!.emailDelivery?.sent, false);
  });

  it("uses the backend nextStep instead of guessing consent state", () => {
    const active = normalizeParentalSnapshot({ nextStep: "active", consentStatus: "pending", ageBand: "minor" });
    assert.equal(resolveParentalAccess(active), "allow");
    const blocked = normalizeParentalSnapshot({ nextStep: "blocked", consentStatus: "declined", ageBand: "minor" });
    assert.equal(resolveParentalAccess(blocked), "declined");
    const dob = normalizeParentalSnapshot({ nextStep: "dob", consentStatus: "missing_dob", ageBand: "unknown" });
    assert.equal(resolveParentalAccess(dob), "missing_dob");
  });

  it("treats a partial email delivery as not sent", () => {
    const snapshot = normalizeParentalSnapshot({
      nextStep: "await_guardian",
      consentStatus: "pending",
      emailDelivery: { sent: false, reason: "smtp_error" },
      ageBand: "minor",
    });
    assert.equal(snapshot!.emailDelivery?.sent, false);
  });
});

describe("Child parental consent · nested consent unwrap", () => {
  it("unwraps the nested consent object and keeps outer metadata", () => {
    const snapshot = normalizeParentalSnapshot({
      success: true,
      status: "success",
      consent: {
        nextStep: "await_guardian",
        consentStatus: "pending",
        accessStatus: "restricted",
        ageBand: "minor",
        guardian: { fullName: "Pat Parent", email: "pat@example.com", relationship: "parent" },
      },
      emailDelivery: { sent: true, provider: "smtp" },
    });

    assert.ok(snapshot);
    assert.equal(snapshot!.nextStep, "await_guardian");
    assert.equal(snapshot!.consentStatus, "pending");
    assert.equal(snapshot!.status, "pending");
    assert.equal(snapshot!.accessStatus, "restricted");
    assert.equal(snapshot!.ageBand, "minor");
    assert.equal(snapshot!.emailDelivery?.sent, true);
    assert.equal(snapshot!.responseStatus, "success");
    assert.equal((snapshot!.guardian as any)?.fullName, "Pat Parent");
    assert.equal((snapshot!.guardian as any)?.email, "pat@example.com");
  });

  it("does not confuse a partial outer status with the consent status", () => {
    const snapshot = normalizeParentalSnapshot({
      success: true,
      status: "partial",
      consent: {
        nextStep: "await_guardian",
        consentStatus: "pending",
        accessStatus: "restricted",
        ageBand: "minor",
      },
      emailDelivery: { sent: false, reason: "smtp_error" },
    });

    assert.ok(snapshot);
    assert.equal(snapshot!.status, "pending");
    assert.equal(snapshot!.consentStatus, "pending");
    assert.equal(snapshot!.emailDelivery?.sent, false);
    assert.equal(snapshot!.responseStatus, "partial");
  });

  it("still handles the legacy flat shape", () => {
    const snapshot = normalizeParentalSnapshot({
      nextStep: "active",
      consentStatus: "approved",
      accessStatus: "active",
      ageBand: "minor",
    });
    assert.ok(snapshot);
    assert.equal(snapshot!.nextStep, "active");
    assert.equal(snapshot!.consentStatus, "approved");
  });

  it("reads guardian fields in snake_case", () => {
    const snapshot = normalizeParentalSnapshot({
      success: true,
      status: "success",
      consent: {
        nextStep: "await_guardian",
        consentStatus: "pending",
        ageBand: "minor",
        guardian_full_name: "Pat Parent",
        guardian_email: "pat@example.com",
        guardian_relationship: "legal_guardian",
      },
    });
    assert.ok(snapshot);
    assert.equal((snapshot!.guardian as any)?.fullName, "Pat Parent");
    assert.equal((snapshot!.guardian as any)?.email, "pat@example.com");
    assert.equal((snapshot!.guardian as any)?.relationship, "legal_guardian");
  });
});

describe("Child parental consent · endpoint responses", () => {
  const originalAdapter = (apiClient.defaults as any).adapter;

  afterEach(() => {
    (apiClient.defaults as any).adapter = originalAdapter;
  });

  it("getStatus unwraps a 200 nested consent response", async () => {
    (apiClient.defaults as any).adapter = async () => ({
      data: {
        success: true,
        status: "success",
        consent: {
          nextStep: "guardian_details",
          consentStatus: "missing_dob",
          accessStatus: "restricted",
          ageBand: "unknown",
        },
      },
      status: 200,
      statusText: "200",
      headers: {},
      config: {},
    });

    const snapshot = await parentalApi.getStatus();
    assert.equal(snapshot.nextStep, "guardian_details");
    assert.equal(snapshot.consentStatus, "missing_dob");
    assert.equal(snapshot.accessStatus, "restricted");
    assert.equal(snapshot.ageBand, "unknown");
  });

  it("requestConsent handles a 201 success with email sent", async () => {
    (apiClient.defaults as any).adapter = async () => ({
      data: {
        success: true,
        status: "success",
        consent: {
          nextStep: "await_guardian",
          consentStatus: "pending",
          accessStatus: "restricted",
          ageBand: "minor",
        },
        emailDelivery: { sent: true },
      },
      status: 201,
      statusText: "201",
      headers: {},
      config: {},
    });

    const snapshot = await parentalApi.requestConsent({
      guardianName: "Pat",
      guardianEmail: "pat@example.com",
      relationship: "parent",
    });
    assert.equal(snapshot.statusCode, 201);
    assert.equal(snapshot.emailDelivery?.sent, true);
    assert.equal(snapshot.responseStatus, "success");
    assert.equal(snapshot.nextStep, "await_guardian");
  });

  it("requestConsent handles a 202 partial email delivery", async () => {
    (apiClient.defaults as any).adapter = async () => ({
      data: {
        success: true,
        status: "partial",
        consent: {
          nextStep: "await_guardian",
          consentStatus: "pending",
          accessStatus: "restricted",
          ageBand: "minor",
        },
        emailDelivery: { sent: false, reason: "smtp_error" },
      },
      status: 202,
      statusText: "202",
      headers: {},
      config: {},
    });

    const snapshot = await parentalApi.requestConsent({
      guardianName: "Pat",
      guardianEmail: "pat@example.com",
      relationship: "parent",
    });
    assert.equal(snapshot.statusCode, 202);
    assert.equal(snapshot.emailDelivery?.sent, false);
    assert.equal(snapshot.status, "pending");
    assert.equal(snapshot.consentStatus, "pending");
    assert.equal(snapshot.responseStatus, "partial");
  });

  it("resendInvitation handles a 200 success", async () => {
    (apiClient.defaults as any).adapter = async () => ({
      data: {
        success: true,
        status: "success",
        consent: {
          nextStep: "await_guardian",
          consentStatus: "pending",
          accessStatus: "restricted",
          ageBand: "minor",
        },
        emailDelivery: { sent: true },
      },
      status: 200,
      statusText: "200",
      headers: {},
      config: {},
    });

    const snapshot = await parentalApi.resendInvitation();
    assert.equal(snapshot.statusCode, 200);
    assert.equal(snapshot.emailDelivery?.sent, true);
  });

  it("resendInvitation handles a 202 partial email delivery", async () => {
    (apiClient.defaults as any).adapter = async () => ({
      data: {
        success: true,
        status: "partial",
        consent: {
          nextStep: "await_guardian",
          consentStatus: "pending",
          accessStatus: "restricted",
          ageBand: "minor",
        },
        emailDelivery: { sent: false },
      },
      status: 202,
      statusText: "202",
      headers: {},
      config: {},
    });

    const snapshot = await parentalApi.resendInvitation();
    assert.equal(snapshot.statusCode, 202);
    assert.equal(snapshot.emailDelivery?.sent, false);
    assert.equal(snapshot.status, "pending");
    assert.equal(snapshot.consentStatus, "pending");
    assert.equal(snapshot.responseStatus, "partial");
  });
});
