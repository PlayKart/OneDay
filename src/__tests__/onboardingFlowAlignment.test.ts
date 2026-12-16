// Flow alignment against the backend onboarding report.
//
// The backend decides the age branch after the name + DOB step. The frontend
// only reads that answer. These tests use a mock HTTP adapter; they never call
// a live backend.

import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { apiClient } from "../api/client";
import { useStore } from "../store/useStore";
import { userService } from "../services/userService";
import { PARENTAL_FLOW_COPY } from "../constants/parental";
import { accessFromParentalCode, getParentalAccessFailure } from "../utils/parentalAccess";

const originalAdapter = (apiClient.defaults as any).adapter;

let calls: Array<{ url: string; method: string; body: any }> = [];

function mockResponse({
  status = 200,
  data,
}: {
  status?: number;
  data: any;
}) {
  (apiClient.defaults as any).adapter = async (config: any) => {
    calls.push({
      url: String(config.url || ""),
      method: String(config.method || "get").toUpperCase(),
      body: typeof config.data === "string" ? JSON.parse(config.data) : config.data,
    });
    const response = {
      data,
      status,
      statusText: String(status),
      headers: {},
      config,
    };
    if (status >= 200 && status < 300) return response;
    const error: any = new Error(`Request failed with status code ${status}`);
    error.isAxiosError = true;
    error.config = config;
    error.response = response;
    error.toJSON = () => ({});
    throw error;
  };
}

beforeEach(() => {
  calls = [];
  (useStore as any).setState?.({
    firebaseUser: { uid: "new-child" } as any,
    user: null,
  });
});

afterEach(() => {
  (apiClient.defaults as any).adapter = originalAdapter;
});

describe("New-user onboarding · backend branch decisions", () => {
  it("lets an adult continue after the name + DOB step", async () => {
    mockResponse({
      data: {
        status: "success",
        onboardingComplete: false,
        onboarded: false,
        needsOnboarding: true,
        nextRoute: "/onboarding",
        classification: "adult_exempt",
        ageBand: "adult",
      },
    });

    const decision = await userService.checkOnboardingEligibility({
      fullName: "  Alex Example ",
      dob: "2000-01-01",
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/onboarding");
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, { fullName: "Alex Example", dob: "2000-01-01" });
    assert.equal(decision.guardianConsentRequired, false);
    assert.equal(decision.ineligible, false);
    assert.equal(decision.nextRoute, "/onboarding");
  });

  it("opens parental verification for a 10–17 account", async () => {
    mockResponse({
      data: {
        status: "parental_consent_required",
        parentalConsentRequired: true,
        onboardingPaused: true,
        remainingOnboardingStepsLocked: true,
        nextRoute: "/parental-consent",
        parentalConsent: {
          ageBand: "minor",
          classification: "pending_guardian",
          accessStatus: "pending_guardian",
          nextAction: "submit_guardian_email",
          requiredFields: ["guardian_email"],
        },
      },
    });

    const decision = await userService.checkOnboardingEligibility({
      fullName: "Sam Example",
      dob: "2012-04-03",
    });

    assert.equal(decision.guardianConsentRequired, true);
    assert.equal(decision.ineligible, false);
    assert.equal(decision.nextRoute, "/parental-consent");
  });

  it("blocks an under-10 account on the backend's ACCOUNT_INELIGIBLE answer", async () => {
    mockResponse({
      status: 403,
      data: { success: false, code: "ACCOUNT_INELIGIBLE" },
    });

    const decision = await userService.checkOnboardingEligibility({
      fullName: "Kid Example",
      dob: "2018-01-01",
    });

    assert.equal(decision.ineligible, true);
    assert.equal(decision.guardianConsentRequired, false);
    assert.equal(decision.accessCode, "ACCOUNT_INELIGIBLE");
  });

  it("sends a pending minor back to the guardian gate", async () => {
    mockResponse({
      status: 403,
      data: { success: false, code: "PARENTAL_CONSENT_PENDING" },
    });

    const decision = await userService.checkOnboardingEligibility({
      fullName: "Sam Example",
      dob: "2012-04-03",
    });

    assert.equal(decision.guardianConsentRequired, true);
    assert.equal(decision.nextRoute, "/parental-consent");
    assert.equal(decision.accessCode, "PARENTAL_CONSENT_PENDING");
  });

  it("never treats a failed or unknown answer as a pass", async () => {
    mockResponse({
      status: 500,
      data: { success: false, message: "Server error" },
    });

    await assert.rejects(
      userService.checkOnboardingEligibility({
        fullName: "Sam Example",
        dob: "2012-04-03",
      }),
      /Server error|Server encountered an error/
    );
  });
});

describe("Parental flow copy and guard codes", () => {
  it("uses the exact required messages for new and existing users", () => {
    assert.equal(PARENTAL_FLOW_COPY.newMinorVerificationTitle, "We need parental verification.");
    assert.equal(
      PARENTAL_FLOW_COPY.existingMinorNoticeTitle,
      "We need parent verification for you to use OneDay."
    );
    assert.equal(
      PARENTAL_FLOW_COPY.newMinorDeclinedTitle,
      "Sorry, your parent didn't accept, so you can't use OneDay."
    );
    assert.equal(
      PARENTAL_FLOW_COPY.existingMinorDeclinedTitle,
      "Your request was rejected, you can't use OneDay."
    );
  });

  it("maps every guard block to a locked screen", () => {
    const locked = [
      "PARENTAL_ACCESS_GUEST_RESTRICTED",
      "PARENTAL_ACCESS_NOT_CLASSIFIED",
      "PARENTAL_ACCESS_DOB_REQUIRED",
      "PARENTAL_ACCESS_CONSENT_PENDING",
      "PARENTAL_ACCESS_INELIGIBLE",
      "PARENTAL_ACCESS_CONSENT_WITHDRAWN",
      "PARENTAL_ACCESS_ACCOUNT_RESTRICTED",
      "PARENTAL_ACCESS_DELETION_PENDING",
      "PARENTAL_ACCESS_MINOR_FEATURES_DISABLED",
      "PARENTAL_ACCESS_FEATURE_NOT_ALLOWLISTED",
      "PARENTAL_ACCESS_CHECK_FAILED",
    ];
    for (const code of locked) {
      assert.notEqual(accessFromParentalCode(code), "allow", code);
      const failure = getParentalAccessFailure({ code, status: 403 });
      assert.ok(failure, `${code} must be read as a refusal`);
      assert.notEqual(failure!.access, "allow", code);
    }
  });
});
