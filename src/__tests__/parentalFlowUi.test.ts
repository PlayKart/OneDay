import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  guardianEmailDiffers,
  isGmailAddress,
  normalizeParentalSnapshot,
  resolveParentalAccess,
} from "../utils/parentConsent";
import { accessFromParentalCode } from "../utils/parentalAccess";
import { CHILD_PARENTAL_PATHS } from "../api/parentalEndpoints";
import { CONSENT_ERROR_COPY } from "../constants/parental";
import type { ParentalConsentSnapshot } from "../types/parental";

/** The child status payload the backend report defines. */
function statusPayload(consent: Record<string, unknown>): any {
  return {
    success: true,
    status: "success",
    consent: {
      childUserId: "child-1",
      classification: "MINOR",
      ageBand: "minor",
      accessStatus: "restricted",
      consentRequired: true,
      consentStatus: "not_requested",
      consentVersion: null,
      consentNoticeHash: null,
      guardian: null,
      requestedAt: null,
      approvedAt: null,
      declinedAt: null,
      withdrawnAt: null,
      invitationExpiresAt: null,
      nextStep: "request_consent",
      canRequestDeletion: true,
      ...consent,
    },
    capability: {
      emailDeliveryConfigured: true,
      minorFeaturesEnabled: true,
      progressSummaryEnabled: false,
    },
    featureFlags: {
      MINOR_FEATURE_ACCESS_ENABLED: true,
      PARENT_PROGRESS_SUMMARY_ENABLED: false,
    },
  };
}

function resolve(payload: any): string {
  const snapshot = normalizeParentalSnapshot(payload);
  assert.ok(snapshot, "snapshot must normalize");
  return resolveParentalAccess(snapshot);
}

describe("Parental flow UI · backend status values", () => {
  it("opens the verification notice when no request has been sent", () => {
    assert.equal(resolve(statusPayload({})), "consent_required");
  });

  it("opens onboarding for a new Google or guest account before any DOB is saved", () => {
    assert.equal(
      resolve(
        statusPayload({
          classification: "DOB_REQUIRED",
          ageBand: "unknown",
          consentStatus: "missing_dob",
          accessStatus: "restricted",
          nextStep: "onboarding",
          canRequestDeletion: false,
        })
      ),
      "allow"
    );
    assert.equal(
      resolve(
        statusPayload({
          classification: "GUEST",
          ageBand: "unknown",
          consentStatus: "unknown",
          accessStatus: "restricted",
          nextStep: "onboarding",
          canRequestDeletion: false,
        })
      ),
      "allow"
    );
  });

  it("sends a not-onboarded adult with a saved DOB to the remaining onboarding steps", () => {
    assert.equal(
      resolve(
        statusPayload({
          classification: "ADULT",
          ageBand: "adult",
          consentStatus: "not_required",
          accessStatus: "allowed",
          nextStep: "onboarding",
          canRequestDeletion: false,
        })
      ),
      "allow"
    );
  });

  it("lets an approved minor with onboarded=false finish onboarding", () => {
    assert.equal(
      resolve(
        statusPayload({
          consentStatus: "approved",
          accessStatus: "allowed",
          nextStep: "onboarding",
        })
      ),
      "allow"
    );
  });

  it("sends an approved minor with onboarded=true to the normal experience", () => {
    assert.equal(
      resolve(
        statusPayload({
          consentStatus: "approved",
          accessStatus: "allowed",
          nextStep: "experience",
        })
      ),
      "allow"
    );
  });

  it("reads canRequestDeletion from the status payload", () => {
    const snapshot = normalizeParentalSnapshot(statusPayload({})) as ParentalConsentSnapshot;
    assert.equal(snapshot.canRequestDeletion, true);
    assert.equal(snapshot.classification, "MINOR");
    assert.equal(snapshot.ageBand, "minor");
    assert.equal(snapshot.accessStatus, "restricted");
    assert.equal(snapshot.status, "not_requested");
  });

  it("shows the waiting screen while the guardian decides", () => {
    assert.equal(
      resolve(
        statusPayload({
          consentStatus: "pending",
          accessStatus: "pending",
          nextStep: "wait_for_guardian",
        })
      ),
      "pending"
    );
  });

  it("lets an approved minor continue onboarding", () => {
    assert.equal(
      resolve(
        statusPayload({
          consentStatus: "approved",
          accessStatus: "allowed",
          nextStep: "onboarding",
        })
      ),
      "allow"
    );
  });

  it("lets an adult account through", () => {
    assert.equal(
      resolve(
        statusPayload({
          classification: "ADULT",
          ageBand: "adult",
          accessStatus: "allowed",
          consentStatus: "not_required",
          nextStep: "experience",
          canRequestDeletion: false,
        })
      ),
      "allow"
    );
  });

  it("shows the declined screen for a declined or withdrawn account", () => {
    for (const consentStatus of ["declined", "withdrawn"]) {
      assert.equal(
        resolve(
          statusPayload({
            consentStatus,
            accessStatus: "declined",
            nextStep: "restricted",
          })
        ),
        "declined"
      );
    }
  });

  it("keeps a deletion-pending account locked", () => {
    assert.equal(
      resolve(
        statusPayload({
          classification: "DELETION_PENDING",
          accessStatus: "deletion_pending",
          consentStatus: "withdrawn",
          nextStep: "restricted",
        })
      ),
      "deletion_pending"
    );
  });

  it("asks for a date of birth when the backend needs it", () => {
    assert.equal(
      resolve(statusPayload({ classification: "DOB_REQUIRED", nextStep: "dob" })),
      "missing_dob"
    );
  });

  it("keeps the under-10 block", () => {
    assert.equal(
      resolve(statusPayload({ classification: "INELIGIBLE", ageBand: "under_10" })),
      "ineligible"
    );
  });

  it("restricts a guest session", () => {
    assert.equal(
      resolve(statusPayload({ classification: "GUEST", ageBand: "unknown" })),
      "guest_restricted"
    );
  });

  it("maps every remaining nextStep value", () => {
    assert.equal(resolve(statusPayload({ nextStep: "intro" })), "allow");
    assert.equal(resolve(statusPayload({ nextStep: "experience" })), "allow");
    assert.equal(resolve(statusPayload({ nextStep: "restricted" })), "declined");
    assert.equal(resolve(statusPayload({ nextStep: "request_consent" })), "consent_required");
  });

  it("blocks an approved minor while minor features are switched off", () => {
    const approved = statusPayload({
      consentStatus: "approved",
      accessStatus: "allowed",
      nextStep: "experience",
    });
    approved.capability.minorFeaturesEnabled = false;
    assert.equal(resolve(approved), "minor_features_disabled");

    // The same flag does not block an adult account.
    const adult = statusPayload({
      classification: "ADULT",
      ageBand: "adult",
      consentStatus: "not_required",
      accessStatus: "allowed",
      nextStep: "experience",
    });
    adult.capability.minorFeaturesEnabled = false;
    assert.equal(resolve(adult), "allow");
  });

  it("maps the minor-features refusal code to its own blocked screen", () => {
    assert.equal(
      accessFromParentalCode("PARENTAL_ACCESS_MINOR_FEATURES_DISABLED"),
      "minor_features_disabled"
    );
    assert.notEqual(
      accessFromParentalCode("PARENTAL_ACCESS_MINOR_FEATURES_DISABLED"),
      "allow"
    );
  });

  it("never grants access to an unknown or failed status", () => {
    assert.equal(resolveParentalAccess(null), "unavailable");
    assert.equal(resolve(statusPayload({ classification: null, consentStatus: "mystery" })), "consent_required");
    assert.equal(resolve({ status: "totally_new" }), "unavailable");
  });

  it("ignores the outer response status", () => {
    const snapshot = normalizeParentalSnapshot({
      success: true,
      status: "success",
      consent: { consentStatus: "declined", accessStatus: "declined" },
    });
    assert.equal(snapshot?.status, "declined");
    assert.equal(snapshot?.responseStatus, "success");
    assert.equal(resolveParentalAccess(snapshot), "declined");
  });
});

describe("Parental flow UI · guardian email", () => {
  it("ignores case and spaces when comparing emails", () => {
    assert.equal(guardianEmailDiffers(" Parent @ Gmail.com ", "parent@gmail.com"), false);
    assert.equal(guardianEmailDiffers("other@gmail.com", "parent@gmail.com"), true);
    // A guest with no email on the account has nothing to compare.
    assert.equal(guardianEmailDiffers("child@gmail.com", null), true);
  });

  it("accepts only a Gmail address for the guardian", () => {
    assert.equal(isGmailAddress(" parent@gmail.com "), true);
    assert.equal(isGmailAddress("parent@GMAIL.com"), true);
    assert.equal(isGmailAddress("parent@yahoo.com"), false);
    assert.equal(isGmailAddress("parent@gmail.com.evil.test"), false);
    assert.equal(isGmailAddress("gmail.com"), false);
    assert.equal(isGmailAddress(null), false);
  });

  it("has friendly copy for every new backend code", () => {
    for (const code of [
      "GUARDIAN_EMAIL_MUST_DIFFER",
      "GUARDIAN_EMAIL_REQUIRED",
      "INVALID_GUARDIAN_EMAIL",
      "INVALID_GUARDIAN_NAME",
      "INVALID_GUARDIAN_RELATIONSHIP",
      "ACCOUNT_INELIGIBLE",
      "CONSENT_NOT_REQUIRED",
      "DOB_REQUIRED",
      "PARENTAL_CONSENT_PENDING",
    ]) {
      assert.equal(typeof CONSENT_ERROR_COPY[code], "string", `${code} needs copy`);
      assert.ok(CONSENT_ERROR_COPY[code].length > 10);
    }
    assert.match(CONSENT_ERROR_COPY.GUARDIAN_EMAIL_MUST_DIFFER, /different email/i);
  });

  it("calls the deletion-request path the backend defines", () => {
    assert.equal(
      CHILD_PARENTAL_PATHS.deletionRequest,
      "/api/parental-consent/deletion-request"
    );
  });
});
