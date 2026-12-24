// Edit Profile date-of-birth change -> parental consent flow.
//
// These tests cover the pure helpers and the API contract the flow depends on.
// They use a mock HTTP adapter and never call a live backend.

import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { apiClient } from "../api/client";
import { parentalApi } from "../api/parental";
import { CHILD_PARENTAL_PATHS } from "../api/parentalEndpoints";
import { useStore } from "../store/useStore";
import {
  areMinorFeaturesDisabled,
  dobChangedToMinor,
  isManualReviewSnapshot,
  isUnder18Dob,
  normalizeParentalSnapshot,
  resolveParentalAccess,
  wasConsentEmailSent,
} from "../utils/parentConsent";
import { UNDER_18_CONFIRM_MESSAGE } from "../constants/parental";

const originalAdapter = (apiClient.defaults as any).adapter;
const originalFirebaseUser = useStore.getState().firebaseUser;

function readBody(config: any): any {
  const body = config?.data;
  return typeof body === "string" ? JSON.parse(body) : body;
}

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

beforeEach(() => {
  useStore.setState({
    firebaseUser: { uid: "uid-edit-dob", email: "child@gmail.com", getIdToken: async () => "" } as any,
  });
});

afterEach(() => {
  (apiClient.defaults as any).adapter = originalAdapter;
  useStore.setState({ firebaseUser: originalFirebaseUser });
});

describe("Edit Profile under-18 confirmation", () => {
  it("uses the exact confirmation copy", () => {
    assert.equal(
      UNDER_18_CONFIRM_MESSAGE,
      "You're under 18, so a parent or guardian must approve your account. Your features will be locked until then. Changing the date back later needs a manual review."
    );
  });

  it("offers Continue and Cancel buttons", () => {
    const dialog = source("../components/parental/Under18ConfirmDialog.tsx");
    assert.match(dialog, />\s*Continue\s*</);
    assert.match(dialog, />\s*Cancel\s*</);
    assert.match(dialog, /UNDER_18_CONFIRM_MESSAGE/);
  });

  it("treats an adult to minor change as an under-18 change", () => {
    const now = new Date(2026, 11, 24);
    assert.equal(dobChangedToMinor("2012-05-04", "2000-01-01", now), true);
    assert.equal(isUnder18Dob("2012-05-04", now), true);
  });

  it("does not confirm when the date is unchanged or still adult", () => {
    const now = new Date(2026, 11, 24);
    assert.equal(dobChangedToMinor("2012-05-04", "2012-05-04", now), false);
    assert.equal(dobChangedToMinor("2000-01-01", "2001-01-01", now), false);
    assert.equal(isUnder18Dob("2008-12-24", now), false); // exact 18th birthday
    assert.equal(isUnder18Dob("2008-12-25", now), true);
  });

  it("applies the same confirmation in onboarding and Edit Profile", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /setUnder18Confirm\("onboarding"\)/);
    assert.match(modal, /setUnder18Confirm\("edit"\)/);
    assert.match(modal, /Under18ConfirmDialog/);
    assert.match(modal, /dobChangedToMinor\(dob, editOriginalDob\)/);
    // Cancel only clears the dialog state; it saves nothing.
    assert.match(modal, /onCancel=\{\(\) => \{[\s\S]*setUnder18Confirm\(null\);/);
  });

  it("saves DOB only after Continue, then opens the parent email flow", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /await userService\.correctDateOfBirth\(dob\.trim\(\)\)/);
    assert.match(modal, /setConsentFlowOpen\(true\)/);
    assert.match(modal, /MinorDobConsentFlow/);
  });
});

describe("Edit Profile parental consent flow", () => {
  it("reuses ParentalConsentForm and labels the field Parent or guardian's email", () => {
    const flow = source("../components/parental/MinorDobConsentFlow.tsx");
    assert.match(flow, /ParentalConsentForm/);
    assert.match(flow, /emailLabel="Parent or guardian's email"/);
    assert.match(flow, /parentalApi\.requestConsent/);
  });

  it("shows Invitation sent only after a confirmed delivery", () => {
    const flow = source("../components/parental/MinorDobConsentFlow.tsx");
    assert.match(flow, /delivered === true \? "sent" : "failed"/);
    assert.match(flow, /sentConfirmed/);
    assert.match(flow, /"Invitation sent"/);
    assert.match(flow, /deliveryError=\{invitationOutcome === "failed"\}/);
  });

  it("shows the email form again for pending_guardian with no request", () => {
    const flow = source("../components/parental/MinorDobConsentFlow.tsx");
    assert.match(flow, /hasConsentRequest\(snapshot\)/);
    assert.match(flow, /if \(!hasRequest && !approved\)/);

    const snapshot = normalizeParentalSnapshot({
      status: "success",
      consent: {
        classification: "pending_guardian",
        accessStatus: "pending_guardian",
        consentStatus: "pending",
        ageBand: "minor",
        guardian: null,
        requestedAt: null,
        nextStep: "wait_for_guardian",
      },
    });
    assert.ok(snapshot);
    assert.equal(resolveParentalAccess(snapshot), "pending");
  });

  it("POSTs the guardian email to the existing request endpoint", async () => {
    const calls: Array<{ url: string; method: string; body: any }> = [];
    (apiClient.defaults as any).adapter = async (config: any) => {
      calls.push({
        url: String(config.url || ""),
        method: String(config.method || "").toUpperCase(),
        body: readBody(config),
      });
      return {
        data: {
          success: true,
          status: "success",
          consent: {
            classification: "MINOR",
            ageBand: "minor",
            consentStatus: "pending",
            accessStatus: "pending",
            nextStep: "await_guardian",
          },
          emailDelivery: { sent: true },
        },
        status: 200,
        statusText: "200",
        headers: {},
        config,
      };
    };

    const next = await parentalApi.requestConsent({ guardianEmail: " Parent@Gmail.com " });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, CHILD_PARENTAL_PATHS.request);
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, { guardian_email: "parent@gmail.com" });
    assert.equal(wasConsentEmailSent(next), true);
  });

  it("does not count a response without delivery success as sent", () => {
    const noDelivery = normalizeParentalSnapshot({ status: "success", consent: { consentStatus: "pending" } });
    assert.equal(wasConsentEmailSent(noDelivery), null);

    const failed = normalizeParentalSnapshot({
      status: "partial",
      consent: { consentStatus: "pending" },
      emailDelivery: { sent: false },
    });
    assert.equal(wasConsentEmailSent(failed), false);

    const conflict = normalizeParentalSnapshot({ status: "success", consent: { consentStatus: "pending" } });
    conflict!.statusCode = 202;
    assert.equal(wasConsentEmailSent(conflict), false);
  });
});

describe("Manual review state", () => {
  it("reads manual_review from status, consentStatus, accessStatus and nextStep", () => {
    for (const payload of [
      { consent: { consentStatus: "manual_review", ageBand: "minor", classification: "MINOR" } },
      { consent: { classification: "MANUAL_REVIEW", ageBand: "minor" } },
      { consent: { accessStatus: "manual_review", ageBand: "minor" } },
      { consent: { nextStep: "manual_review", ageBand: "minor" } },
    ]) {
      const snapshot = normalizeParentalSnapshot(payload);
      assert.ok(snapshot);
      assert.equal(isManualReviewSnapshot(snapshot), true);
      assert.equal(resolveParentalAccess(snapshot), "manual_review");
      assert.notEqual(resolveParentalAccess(snapshot), "allow");
    }
  });

  it("shows the manual review screen with support email, account ID, Sign out and Delete account", () => {
    const screens = source("../components/parental/ParentalAccessScreens.tsx");
    assert.match(screens, /title="We need to check this change\."/);
    assert.match(screens, /description="Contact support\."/);
    assert.match(screens, /ONEDAY_CONTACT\.email/);
    assert.match(screens, /Account ID:/);
    assert.match(screens, />\s*Delete account\s*</);
    assert.match(screens, />\s*Sign out\s*</);
    assert.match(screens, /parentalApi\.requestDeletion\(\)/);
  });

  it("routes manual_review in the app gate, onboarding gate and edit flow", () => {
    assert.match(source("../components/parental/ParentalAccessGate.tsx"), /case "manual_review":/);
    assert.match(source("../components/parental/ParentalConsentGate.tsx"), /access === "manual_review"/);
    assert.match(source("../components/parental/MinorDobConsentFlow.tsx"), /access === "manual_review"/);
  });
});

describe("Approved minor with features still off", () => {
  it("reports minor features disabled after approval", () => {
    const approvedOff = normalizeParentalSnapshot({
      success: true,
      status: "success",
      consent: {
        classification: "MINOR",
        ageBand: "minor",
        consentStatus: "approved",
        accessStatus: "allowed",
        nextStep: "experience",
      },
      capability: {
        emailDeliveryConfigured: true,
        minorFeaturesEnabled: false,
        progressSummaryEnabled: false,
      },
    });
    assert.ok(approvedOff);
    assert.equal(resolveParentalAccess(approvedOff), "minor_features_disabled");
    assert.equal(areMinorFeaturesDisabled(approvedOff), true);
  });

  it("shows the disabled screen and never promises access", () => {
    const flow = source("../components/parental/MinorDobConsentFlow.tsx");
    assert.match(flow, /areMinorFeaturesDisabled\(snapshot\)/);
    assert.match(flow, /ParentalMinorFeaturesDisabledScreen/);

    const status = source("../components/parental/ParentalInvitationStatus.tsx");
    assert.doesNotMatch(status, /Your account is cleared to continue/);
    assert.match(status, /under-18 features are still turned off/i);
  });
});
