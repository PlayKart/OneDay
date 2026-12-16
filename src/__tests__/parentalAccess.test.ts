import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  PARENTAL_ACCESS_CODES,
  accessFromParentalCode,
  getParentalAccessFailure,
  isParentalAccessCode,
  normalizeParentalAccessCode,
  readParentalAccessCode,
} from "../utils/parentalAccess";
import {
  getDobValidationError,
  isFeatureAllowed,
  normalizeParentalSnapshot,
  resolveParentalAccess,
  wasConsentEmailSent,
} from "../utils/parentConsent";
import { getAuthErrorMessage, getBackendErrorCode } from "../utils/backendErrors";
import { resolveSyncFailureState } from "../utils/syncFailure";
import { PARENTAL_ACCESS_COPY, REGISTRATION_PATH } from "../constants/parental";
import { isKnownPath, isParentRoutePath } from "../utils/routes";
import { parentalApi } from "../api/parental";
import { apiClient } from "../api/client";
import type { ParentalAccessCode } from "../types/parental";

const EXPECTED_ACCESS: Record<ParentalAccessCode, string> = {
  PARENTAL_ACCESS_GUEST_RESTRICTED: "guest_restricted",
  PARENTAL_ACCESS_NOT_CLASSIFIED: "not_classified",
  PARENTAL_ACCESS_DOB_REQUIRED: "missing_dob",
  PARENTAL_ACCESS_CONSENT_PENDING: "pending",
  PARENTAL_ACCESS_INELIGIBLE: "ineligible",
  PARENTAL_ACCESS_CONSENT_WITHDRAWN: "declined",
  PARENTAL_ACCESS_ACCOUNT_RESTRICTED: "declined",
  PARENTAL_ACCESS_DELETION_PENDING: "deletion_pending",
  PARENTAL_ACCESS_MINOR_FEATURES_DISABLED: "minor_features_disabled",
  PARENTAL_ACCESS_FEATURE_NOT_ALLOWLISTED: "check_failed",
  PARENTAL_ACCESS_CHECK_FAILED: "check_failed",
};

describe("Parental access · backend refusal codes", () => {
  it("knows every documented guard and check code", () => {
    assert.equal(PARENTAL_ACCESS_CODES.length, 11);
    for (const code of PARENTAL_ACCESS_CODES) {
      assert.equal(isParentalAccessCode(code), true);
      assert.equal(isParentalAccessCode(code.toLowerCase()), true);
      assert.equal(accessFromParentalCode(code), EXPECTED_ACCESS[code]);
    }
    assert.equal(isParentalAccessCode("SOMETHING_ELSE"), false);
    assert.equal(normalizeParentalAccessCode("  parental_access_guest_restricted  "), "PARENTAL_ACCESS_GUEST_RESTRICTED");
    assert.equal(normalizeParentalAccessCode(42), null);
  });

  it("reads the code from every shape the API client can produce", () => {
    assert.equal(readParentalAccessCode("PARENTAL_ACCESS_GUEST_RESTRICTED"), "PARENTAL_ACCESS_GUEST_RESTRICTED");
    assert.equal(readParentalAccessCode({ code: "PARENTAL_ACCESS_NOT_CLASSIFIED" }), "PARENTAL_ACCESS_NOT_CLASSIFIED");
    assert.equal(readParentalAccessCode({ error_code: "PARENTAL_ACCESS_DOB_REQUIRED" }), "PARENTAL_ACCESS_DOB_REQUIRED");
    assert.equal(
      readParentalAccessCode({ response: { data: { error: { code: "PARENTAL_ACCESS_CONSENT_PENDING" } } } }),
      "PARENTAL_ACCESS_CONSENT_PENDING"
    );
    assert.equal(
      readParentalAccessCode({ response: { data: { error: "PARENTAL_ACCESS_INELIGIBLE" } } }),
      "PARENTAL_ACCESS_INELIGIBLE"
    );
    assert.equal(
      readParentalAccessCode({ success: false, status: "PARENTAL_ACCESS_CONSENT_WITHDRAWN" }),
      "PARENTAL_ACCESS_CONSENT_WITHDRAWN"
    );
    assert.equal(readParentalAccessCode({ message: "PARENTAL_ACCESS_DELETION_PENDING" }), "PARENTAL_ACCESS_DELETION_PENDING");
    assert.equal(readParentalAccessCode({ code: "CHECK_FAILED" }), null);
    assert.equal(readParentalAccessCode(null), null);
  });

  it("maps an API failure to a screen state", () => {
    const failure = getParentalAccessFailure({
      status: 403,
      code: "PARENTAL_ACCESS_GUEST_RESTRICTED",
      response: { status: 403, data: { code: "PARENTAL_ACCESS_GUEST_RESTRICTED" } },
    });
    assert.deepEqual(failure, {
      code: "PARENTAL_ACCESS_GUEST_RESTRICTED",
      access: "guest_restricted",
    });
    assert.equal(getParentalAccessFailure({ status: 500, code: "OTHER" }), null);
  });

  it("keeps refusal codes inside a nested status payload", () => {
    const snapshot = normalizeParentalSnapshot({
      status: "success",
      consent: {
        accessStatus: "PARENTAL_ACCESS_GUEST_RESTRICTED",
        ageBand: "unknown",
      },
    });
    assert.ok(snapshot);
    assert.equal(snapshot!.accessCode, "PARENTAL_ACCESS_GUEST_RESTRICTED");
    assert.equal(resolveParentalAccess(snapshot), "guest_restricted");
    assert.equal(isFeatureAllowed(snapshot, "habits"), false);
  });

  it("never grants access from a tricky status field", () => {
    const snapshot = normalizeParentalSnapshot({
      consent: { accessStatus: "PARENTAL_ACCESS_CHECK_FAILED" },
    });
    assert.equal(resolveParentalAccess(snapshot), "check_failed");
  });
});

describe("Parental access · guest restriction", () => {
  it("offers account creation and a real route to it", () => {
    const copy = PARENTAL_ACCESS_COPY.PARENTAL_ACCESS_GUEST_RESTRICTED;
    assert.match(copy.title, /create an account/i);
    assert.match(copy.description, /date of birth/i);
    assert.match(copy.description, /parent or guardian/i);
    assert.equal(REGISTRATION_PATH, "/landing");
    assert.equal(isKnownPath(REGISTRATION_PATH), true);
    // The prompt must not tell a guest they are an adult.
    assert.doesNotMatch(copy.description, /you are an adult/i);
  });

  it("reads a guest refusal from any sync error envelope", () => {
    assert.equal(
      getBackendErrorCode({ response: { data: { error: "PARENTAL_ACCESS_GUEST_RESTRICTED" } } }),
      "PARENTAL_ACCESS_GUEST_RESTRICTED"
    );
    assert.equal(
      getBackendErrorCode({ response: { data: { code: "PARENTAL_ACCESS_DOB_REQUIRED" } } }),
      "PARENTAL_ACCESS_DOB_REQUIRED"
    );
  });

  it("turns a guest sync failure into a full blocking screen, not a loader", () => {
    assert.deepEqual(
      resolveSyncFailureState({
        alreadySynced: false,
        code: "PARENTAL_ACCESS_GUEST_RESTRICTED",
      }),
      { profileSynced: false, backendError: "PARENTAL_ACCESS_GUEST_RESTRICTED" }
    );
    assert.match(
      getAuthErrorMessage("PARENTAL_ACCESS_GUEST_RESTRICTED"),
      /create a free account/i
    );
  });

  it("does not let guest state unlock the child app or use parent routes", () => {
    const guest = normalizeParentalSnapshot({
      accessStatus: "PARENTAL_ACCESS_GUEST_RESTRICTED",
      consentStatus: "unknown",
    });
    assert.notEqual(resolveParentalAccess(guest), "allow");
    assert.equal(isFeatureAllowed(guest, "ai_coach"), false);
    // Parent screens are a separate URL space, never a child shortcut.
    assert.equal(isParentRoutePath("/parent/dashboard"), true);
    assert.equal(isKnownPath("/parent/dashboard/extra"), false);
  });
});

describe("Parental access · onboarding states", () => {
  it("lets an adult proceed normally", () => {
    assert.equal(
      resolveParentalAccess(normalizeParentalSnapshot({ status: "not_required", ageBand: "adult" })),
      "allow"
    );
  });

  it("holds a minor at pending consent", () => {
    assert.equal(
      resolveParentalAccess(
        normalizeParentalSnapshot({
          consent: { nextStep: "await_guardian", consentStatus: "pending", ageBand: "minor" },
        })
      ),
      "pending"
    );
  });

  it("blocks declined, withdrawn and deletion-pending accounts", () => {
    assert.equal(
      resolveParentalAccess(normalizeParentalSnapshot({ consent: { consentStatus: "declined" } })),
      "declined"
    );
    assert.equal(
      resolveParentalAccess(
        normalizeParentalSnapshot({ consent: { consentStatus: "withdrawn" } })
      ),
      "declined"
    );
    assert.equal(
      resolveParentalAccess(
        normalizeParentalSnapshot({ consent: { accessStatus: "PARENTAL_ACCESS_DELETION_PENDING" } })
      ),
      "deletion_pending"
    );
  });

  it("requires a valid DOB and explains missing or invalid values", () => {
    assert.equal(
      resolveParentalAccess(
        normalizeParentalSnapshot({ consent: { nextStep: "dob", consentStatus: "missing_dob" } })
      ),
      "missing_dob"
    );
    assert.notEqual(getDobValidationError("2015-02-30"), null);
    assert.notEqual(getDobValidationError("not-a-date"), null);
    assert.equal(getDobValidationError("2009-01-01", new Date(2026, 5, 15)), null);
  });

  it("blocks an under-10 account", () => {
    assert.equal(
      resolveParentalAccess(
        normalizeParentalSnapshot({ consent: { consentStatus: "ineligible", ageBand: "under_10" } })
      ),
      "ineligible"
    );
    assert.equal(getDobValidationError("2018-01-01", new Date(2026, 5, 15)) !== null, true);
  });
});

describe("Parental access · response metadata", () => {
  const originalAdapter = (apiClient.defaults as any).adapter;

  afterEach(() => {
    (apiClient.defaults as any).adapter = originalAdapter;
  });

  it("keeps statusCode, responseStatus and emailDelivery on a 200 status read", async () => {
    (apiClient.defaults as any).adapter = async () => ({
      data: {
        success: true,
        status: "success",
        consent: { nextStep: "await_guardian", consentStatus: "pending", ageBand: "minor" },
        emailDelivery: { sent: true },
      },
      status: 200,
      statusText: "200",
      headers: {},
      config: {},
    });

    const snapshot = await parentalApi.getStatus();
    assert.equal(snapshot.statusCode, 200);
    assert.equal(snapshot.responseStatus, "success");
    assert.equal(snapshot.consentStatus, "pending");
    assert.equal(snapshot.emailDelivery?.sent, true);
  });

  it("never reads a 202 partial delivery as a success or an approval", async () => {
    (apiClient.defaults as any).adapter = async () => ({
      data: {
        success: true,
        status: "partial",
        consent: { nextStep: "await_guardian", consentStatus: "pending", ageBand: "minor" },
        emailDelivery: { sent: false, reason: "smtp_error" },
      },
      status: 202,
      statusText: "202",
      headers: {},
      config: {},
    });

    const snapshot = await parentalApi.resendInvitation();
    assert.equal(snapshot.statusCode, 202);
    assert.equal(snapshot.responseStatus, "partial");
    assert.equal(snapshot.consentStatus, "pending");
    assert.equal(snapshot.status, "pending");
    assert.equal(snapshot.emailDelivery?.sent, false);
    assert.equal(wasConsentEmailSent(snapshot), false);
    assert.notEqual(resolveParentalAccess(snapshot), "allow");
  });

  it("treats a 202 without emailDelivery as a delivery failure", () => {
    const snapshot = normalizeParentalSnapshot({
      status: "partial",
      consent: { nextStep: "await_guardian", consentStatus: "pending" },
    });
    assert.ok(snapshot);
    snapshot!.statusCode = 202;
    snapshot!.responseStatus = "partial";
    assert.equal(wasConsentEmailSent(snapshot), false);
  });
});
