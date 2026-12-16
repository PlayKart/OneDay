import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { apiClient } from "../api/client";
import { getConsentErrorMessage, parentalApi } from "../api/parental";
import { userService } from "../services/userService";
import { useStore } from "../store/useStore";
import {
  normalizeParentalSnapshot,
  resolveParentalAccess,
} from "../utils/parentConsent";

const originalAdapter = (apiClient.defaults as any).adapter;
const originalFirebaseUser = useStore.getState().firebaseUser;

function captureBody(config: any): any {
  const body = config?.data;
  if (typeof body === "string") return JSON.parse(body);
  return body;
}

beforeEach(() => {
  useStore.setState({
    firebaseUser: { uid: "uid-dob-test", getIdToken: async () => "" } as any,
  });
});

afterEach(() => {
  (apiClient.defaults as any).adapter = originalAdapter;
  useStore.setState({ firebaseUser: originalFirebaseUser });
});

describe("DOB correction · backend contract", () => {
  it("posts exactly { dob } to POST /api/onboarding", async () => {
    const calls: any[] = [];
    (apiClient.defaults as any).adapter = async (config: any) => {
      calls.push(config);
      return {
        data: { success: true },
        status: 200,
        statusText: "200",
        headers: {},
        config,
      };
    };

    await userService.correctDateOfBirth("2009-05-04");

    assert.equal(calls.length, 1);
    assert.equal(String(calls[0].url), "/api/onboarding");
    assert.equal(String(calls[0].method).toLowerCase(), "post");
    assert.deepEqual(captureBody(calls[0]), { dob: "2009-05-04" });
  });

  it("never sends a client age, age band, adult flag or consent flag", async () => {
    let body: any = null;
    (apiClient.defaults as any).adapter = async (config: any) => {
      body = captureBody(config);
      return { data: { success: true }, status: 200, statusText: "200", headers: {}, config };
    };

    await userService.correctDateOfBirth("2009-05-04");

    assert.deepEqual(Object.keys(body || {}), ["dob"]);
    for (const forbidden of [
      "age",
      "ageBand",
      "age_band",
      "isAdult",
      "is_adult",
      "consentStatus",
      "consent_status",
      "date_of_birth",
    ]) {
      assert.equal(forbidden in body, false);
    }
  });

  it("does not treat a 202 as a confirmed change", async () => {
    (apiClient.defaults as any).adapter = async (config: any) => ({
      data: { success: true, status: "partial" },
      status: 202,
      statusText: "202",
      headers: {},
      config,
    });

    await assert.rejects(
      () => userService.correctDateOfBirth("2009-05-04"),
      /did not confirm/i
    );
  });

  it("surfaces a backend validation message", async () => {
    (apiClient.defaults as any).adapter = async (config: any) => {
      throw Object.assign(new Error("Request failed"), {
        isAxiosError: true,
        config,
        response: {
          status: 422,
          data: { message: "Date of birth is not valid", code: "INVALID_DOB" },
          headers: {},
          config,
        },
      });
    };

    await assert.rejects(
      () => userService.correctDateOfBirth("2015-02-30"),
      /Date of birth is not valid/
    );
  });

  it("refuses to save without an authenticated session", async () => {
    useStore.setState({ firebaseUser: null });
    await assert.rejects(() => userService.correctDateOfBirth("2009-05-04"), /Not authenticated/);
  });
});

describe("DOB correction · reclassification", () => {
  it("moves an adult to the consent gate when the backend reclassifies them as a minor", () => {
    const before = normalizeParentalSnapshot({ status: "not_required", ageBand: "adult" });
    const after = normalizeParentalSnapshot({
      status: "success",
      consent: {
        nextStep: "guardian_details",
        consentStatus: "pending",
        ageBand: "minor",
      },
    });

    assert.equal(resolveParentalAccess(before), "allow");
    assert.equal(resolveParentalAccess(after), "pending");
    assert.notEqual(resolveParentalAccess(after), "allow");
  });

  it("keeps an under-10 account blocked after correction", () => {
    const underTen = normalizeParentalSnapshot({
      consent: { consentStatus: "ineligible", ageBand: "under_10" },
    });
    assert.equal(resolveParentalAccess(underTen), "ineligible");
  });

  it("re-reads the authoritative status after a successful correction", async () => {
    let statusCalls = 0;
    (apiClient.defaults as any).adapter = async (config: any) => {
      const url = String(config.url || "");
      if (url === "/api/onboarding") {
        return { data: { success: true }, status: 200, statusText: "200", headers: {}, config };
      }
      statusCalls += 1;
      return {
        data: {
          success: true,
          consent: { nextStep: "await_guardian", consentStatus: "pending", ageBand: "minor" },
        },
        status: 200,
        statusText: "200",
        headers: {},
        config,
      };
    };

    await userService.correctDateOfBirth("2009-05-04");
    const snapshot = await parentalApi.getStatus();

    assert.equal(statusCalls, 1);
    assert.equal(snapshot.consentStatus, "pending");
    assert.equal(resolveParentalAccess(snapshot), "pending");
  });
});

describe("Child parental consent · HTTP status handling", () => {
  it("maps 401, 403 and 429 to safe messages", () => {
    assert.match(getConsentErrorMessage({ status: 401 }), /session ended/i);
    assert.match(getConsentErrorMessage({ status: 403 }), /not allowed/i);
    assert.match(getConsentErrorMessage({ status: 429 }), /Too many attempts/i);
  });

  it("keeps 500 and 503 retryable without unlocking anything", () => {
    assert.match(getConsentErrorMessage({ status: 500 }), /try again/i);
    assert.match(getConsentErrorMessage({ status: 503 }), /try again/i);
  });

  it("uses the documented code copy for 409 states", () => {
    assert.match(
      getConsentErrorMessage({ status: 409, code: "PARENTAL_ACCESS_DOB_REQUIRED" }),
      /date of birth/i
    );
    assert.match(
      getConsentErrorMessage({ status: 409, code: "PARENTAL_ACCESS_NOT_CLASSIFIED" }),
      /account type/i
    );
  });
});
