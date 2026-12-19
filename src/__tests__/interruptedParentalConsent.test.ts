import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  hasConsentRequest,
  normalizeParentalSnapshot,
  resolveParentalAccess,
  resolvePendingConsentView,
} from "../utils/parentConsent";

/** Status payload the backend sends after DOB is saved for a minor. */
function minorStatus(consent: Record<string, unknown>): any {
  return {
    success: true,
    status: "success",
    consent: {
      childUserId: "child-1",
      classification: "pending_guardian",
      ageBand: "minor",
      accessStatus: "pending_guardian",
      consentRequired: true,
      consentStatus: "pending",
      consentVersion: null,
      consentNoticeHash: null,
      guardian: null,
      requestedAt: null,
      approvedAt: null,
      declinedAt: null,
      withdrawnAt: null,
      invitationExpiresAt: null,
      nextStep: "wait_for_guardian",
      canRequestDeletion: true,
      ...consent,
    },
  };
}

describe("Interrupted onboarding · parental consent", () => {
  it("shows the guardian form when pending_guardian has no request and no guardian", () => {
    const snapshot = normalizeParentalSnapshot(minorStatus({}));
    assert.ok(snapshot);
    assert.equal(snapshot!.classification, "PENDING_GUARDIAN");
    assert.equal(snapshot!.guardian, null);
    assert.equal(snapshot!.requestedAt, null);
    assert.equal(hasConsentRequest(snapshot), false);
    assert.equal(resolvePendingConsentView(snapshot), "request_form");
    // Fail closed: nothing unlocks.
    assert.notEqual(resolveParentalAccess(snapshot), "allow");
  });

  it("shows the form even when accessStatus or nextStep says pending without a request", () => {
    const snapshot = normalizeParentalSnapshot(
      minorStatus({
        accessStatus: "pending",
        nextStep: "await_guardian",
      })
    );
    assert.equal(hasConsentRequest(snapshot), false);
    assert.equal(resolvePendingConsentView(snapshot), "request_form");
    assert.notEqual(resolveParentalAccess(snapshot), "allow");
  });

  it("shows the waiting screen when a consent request exists", () => {
    const snapshot = normalizeParentalSnapshot(
      minorStatus({
        guardian: {
          id: "guardian-1",
          emailMasked: "p***t@gmail.com",
          emailVerified: false,
          status: "pending",
        },
        requestedAt: "2026-12-19T10:00:00.000Z",
        invitationExpiresAt: "2026-12-20T10:00:00.000Z",
      })
    );
    assert.ok(snapshot);
    assert.equal(hasConsentRequest(snapshot), true);
    assert.equal(resolvePendingConsentView(snapshot), "waiting");
    assert.equal(resolveParentalAccess(snapshot), "pending");
  });

  it("shows the waiting screen when the status includes an invitation object", () => {
    const snapshot = normalizeParentalSnapshot(
      minorStatus({
        invitation: {
          id: "inv_1",
          parentEmailMasked: "p***t@gmail.com",
          status: "pending",
          expiresAt: "2026-12-20T10:00:00.000Z",
          lastSentAt: "2026-12-19T10:00:00.000Z",
        },
      })
    );
    assert.equal(hasConsentRequest(snapshot), true);
    assert.equal(resolvePendingConsentView(snapshot), "waiting");
    assert.notEqual(resolveParentalAccess(snapshot), "allow");
  });

  it("keeps fail-closed behaviour for approved and unknown states", () => {
    const approved = normalizeParentalSnapshot(
      minorStatus({
        consentStatus: "approved",
        accessStatus: "allowed",
        nextStep: "onboarding",
        requestedAt: "2026-12-19T10:00:00.000Z",
        guardian: { id: "guardian-1", status: "approved" },
      })
    );
    assert.equal(resolveParentalAccess(approved), "allow");

    const unknown = normalizeParentalSnapshot({ consent: { consentStatus: "mystery" } });
    assert.notEqual(resolveParentalAccess(unknown), "allow");
  });
});
