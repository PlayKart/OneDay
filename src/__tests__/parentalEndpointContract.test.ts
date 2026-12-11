// Endpoint contract tests for the parental consent frontend.
//
// These tests compare what the frontend actually sends with the paths and
// bodies the backend confirmed. They do not call a live backend: every request
// is answered by a mock adapter.
//
// Contract details are confirmed against the backend report.

import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";

import { apiClient } from "../api/client";
import { ALLOWED_CORRECTION_FIELDS, correctionBody, parentApi, parentClient } from "../api/parentClient";
import { CSRF_HEADER_NAME, clearParentCsrfToken, setParentCsrfToken } from "../api/parentCsrf";
import { parentalApi } from "../api/parental";
import { CHILD_PARENTAL_PATHS, PARENT_PORTAL_PATHS } from "../api/parentalEndpoints";
import { wasConsentEmailSent } from "../utils/parentConsent";
import { useStore } from "../store/useStore";
import { userService } from "../services/userService";

interface Recorded {
  url: string;
  method: string;
  body: any;
  withCredentials: boolean;
  headers: Record<string, any>;
}

const originalParentAdapter = (parentClient.defaults as any).adapter;
const originalApiAdapter = (apiClient.defaults as any).adapter;
const originalAxiosAdapter = (axios.defaults as any).adapter;

function readHeader(config: any, name: string): string | undefined {
  const headers = config?.headers;
  if (!headers) return undefined;
  if (typeof headers.get === "function") return headers.get(name) ?? undefined;
  return headers[name] ?? headers[name.toLowerCase()];
}

function parseBody(raw: any): any {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function mockParent(respond: (config: any) => { status?: number; data?: any } = () => ({ data: {} })) {
  const calls: Recorded[] = [];
  (parentClient.defaults as any).adapter = async (config: any) => {
    calls.push({
      url: String(config.url || ""),
      method: String(config.method || "get").toUpperCase(),
      body: parseBody(config.data),
      withCredentials: config.withCredentials === true,
      headers: {
        csrf: readHeader(config, CSRF_HEADER_NAME),
        authorization: readHeader(config, "Authorization"),
      },
    });
    const result = respond(config);
    const status = result.status ?? 200;
    const payload = {
      data: result.data ?? { success: true, data: {} },
      status,
      statusText: String(status),
      headers: {},
      config,
    };
    if (status >= 200 && status < 300) return payload;
    const error: any = new Error(`Request failed with status code ${status}`);
    error.isAxiosError = true;
    error.config = config;
    error.response = payload;
    error.toJSON = () => ({});
    throw error;
  };
  return calls;
}

function mockChild(respond: (config: any) => { status?: number; data?: any }) {
  const calls: Recorded[] = [];
  (apiClient.defaults as any).adapter = async (config: any) => {
    calls.push({
      url: String(config.url || ""),
      method: String(config.method || "get").toUpperCase(),
      body: parseBody(config.data),
      withCredentials: config.withCredentials === true,
      headers: {
        csrf: readHeader(config, CSRF_HEADER_NAME),
        authorization: readHeader(config, "Authorization"),
      },
    });
    const result = respond(config);
    const status = result.status ?? 200;
    return {
      data: result.data ?? { success: true },
      status,
      statusText: String(status),
      headers: {},
      config,
    };
  };
  return calls;
}

const APPROVAL = { childId: "c_1", consentVersion: "2026-05", noticeHash: "hash_abc" };

beforeEach(() => {
  clearParentCsrfToken();
  setParentCsrfToken("csrf_test_token");
  (useStore as any).setState?.({
    firebaseUser: { uid: "child_1" } as any,
    user: { uid: "child_1", name: "Sam", dob: "2009-05-04" } as any,
  });
});

afterEach(() => {
  (parentClient.defaults as any).adapter = originalParentAdapter;
  (apiClient.defaults as any).adapter = originalApiAdapter;
  (axios.defaults as any).adapter = originalAxiosAdapter;
  clearParentCsrfToken();
});

/** Shared assertions for one authenticated parent write. */
function assertProtectedWrite(call: Recorded, label: string) {
  assert.equal(call.method, "POST", `${label}: POST`);
  assert.equal(call.withCredentials, true, `${label}: credentials are included`);
  assert.equal(
    call.headers.csrf,
    "csrf_test_token",
    `${label}: sends x-parent-csrf-token`
  );
  assert.equal(call.headers.authorization, undefined, `${label}: no Firebase bearer token`);
}

function assertNoIdentityFields(body: Record<string, any>, label: string) {
  for (const key of ["guardian_id", "guardianId", "child_user_id", "childUserId", "userId", "firebaseUid"]) {
    assert.equal(key in body, false, `${label}: must not send ${key}`);
  }
}

describe("Endpoint contract · child consent", () => {
  it("GET /api/parental-consent/status uses the bearer client", async () => {
    const calls = mockChild(() => ({
      data: { success: true, consent: { nextStep: "active", ageBand: "adult" } },
    }));

    await parentalApi.getStatus();

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, CHILD_PARENTAL_PATHS.status);
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].withCredentials, false, "the child client uses a bearer token, not cookies");
  });

  it("POST /api/parental-consent/request sends only the guardian fields", async () => {
    const calls = mockChild(() => ({
      data: {
        success: true,
        consent: { nextStep: "await_guardian", consentStatus: "pending" },
        emailDelivery: { sent: true },
      },
    }));

    const snapshot = await parentalApi.requestConsent({
      guardianName: "  Pat Example  ",
      guardianEmail: "  PAT@Example.com ",
      relationship: "legal_guardian",
    });

    assert.equal(calls[0].url, CHILD_PARENTAL_PATHS.request);
    assert.deepEqual(Object.keys(calls[0].body).sort(), [
      "guardian_email",
      "guardian_full_name",
      "guardian_relationship",
    ]);
    assert.equal(calls[0].body.guardian_full_name, "Pat Example");
    assert.equal(calls[0].body.guardian_email, "pat@example.com");
    assert.equal(calls[0].body.guardian_relationship, "legal_guardian");
    assert.equal(wasConsentEmailSent(snapshot), true);
  });

  it("a 202 is a saved request with an unsent invitation, never a delivery", async () => {
    mockChild(() => ({
      status: 202,
      data: {
        success: true,
        status: "partial",
        consent: { nextStep: "await_guardian", consentStatus: "pending" },
        emailDelivery: { sent: false },
      },
    }));

    const snapshot = await parentalApi.requestConsent({
      guardianName: "Pat Example",
      guardianEmail: "pat@example.com",
      relationship: "parent",
    });

    assert.equal(snapshot.statusCode, 202);
    assert.equal(wasConsentEmailSent(snapshot), false);
  });

  it("POST /api/parental-consent/resend sends no body", async () => {
    const calls = mockChild(() => ({
      data: { success: true, consent: { nextStep: "await_guardian" }, emailDelivery: { sent: true } },
    }));

    await parentalApi.resendInvitation();

    assert.equal(calls[0].url, CHILD_PARENTAL_PATHS.resend);
    assert.equal(calls[0].body, undefined);
    assert.equal(calls[0].withCredentials, false);
  });

  it("POST /api/onboarding is the only DOB correction, with exactly { dob }", async () => {
    const calls = mockChild(() => ({ data: { success: true } }));

    await userService.correctDateOfBirth("2009-05-04");

    assert.equal(calls[0].url, "/api/onboarding");
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, { dob: "2009-05-04" });
  });
});

describe("Endpoint contract · parent portal public endpoints", () => {
  it("requests a login link with only the email", async () => {
    const calls = mockParent();

    await parentApi.requestLoginLink("  Pat@Example.com ");

    const call = calls[0];
    assert.equal(call.url, PARENT_PORTAL_PATHS.loginRequest);
    assert.equal(call.method, "POST");
    assert.deepEqual(call.body, { email: "pat@example.com" });
    assert.equal(call.withCredentials, true, "the cookie makes the login link reply usable");
    assert.equal(call.headers.csrf, undefined, "no session exists yet");
    assert.equal(call.headers.authorization, undefined);
  });

  it("exchanges the login token with only the token", async () => {
    const calls = mockParent(() => ({
      data: { success: true, data: { guardian: { id: "g", email: "p@example.com" }, csrfToken: "t" } },
    }));

    await parentApi.exchangeLoginToken("login_token_1234567890");

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.loginExchange);
    assert.deepEqual(calls[0].body, { token: "login_token_1234567890" });
    assert.equal(calls[0].withCredentials, true);
    assert.equal(calls[0].headers.authorization, undefined);
  });

  it("exchanges the invitation token with only the token", async () => {
    const calls = mockParent(() => ({
      data: { success: true, data: { nextStep: "sign_in", guardianEmail: "p@example.com" } },
    }));

    await parentApi.exchangeInvitationToken("invite_token_1234567890");

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.invitationExchange);
    assert.deepEqual(calls[0].body, { token: "invite_token_1234567890" });
    assert.equal(calls[0].withCredentials, true);
  });

  it("reads the CSRF token from the CSRF endpoint with credentials", async () => {
    const csrfCalls: any[] = [];
    (axios.defaults as any).adapter = async (config: any) => {
      csrfCalls.push(config);
      return {
        data: { success: true, data: { csrfToken: "fresh" } },
        status: 200,
        statusText: "200",
        headers: {},
        config,
      };
    };

    const token = await parentApi.getCsrfToken();

    assert.equal(token, "fresh");
    assert.equal(String(csrfCalls[0].url).endsWith(PARENT_PORTAL_PATHS.csrf), true);
    assert.equal(csrfCalls[0].withCredentials, true);
  });
});

describe("Endpoint contract · authenticated parent endpoints", () => {
  it("GET /me and /children carry credentials, no CSRF header and no bearer token", async () => {
    const calls = mockParent((config) => {
      if (String(config.url).endsWith("/me")) {
        return { data: { success: true, data: { guardian: { id: "g", email: "p@example.com" } } } };
      }
      return { data: { success: true, data: { children: [] } } };
    });

    await parentApi.getSession();
    await parentApi.getChildren();

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.me);
    assert.equal(calls[1].url, PARENT_PORTAL_PATHS.children);
    for (const call of calls) {
      assert.equal(call.method, "GET");
      assert.equal(call.withCredentials, true);
      assert.equal(call.headers.authorization, undefined);
    }
  });

  it("sends the exact approval body and leaves the reviewed notice values unchanged", async () => {
    const calls = mockParent();

    await parentApi.approveConsent({ ...APPROVAL, progressAccess: false });

    const call = calls[0];
    assert.equal(call.url, PARENT_PORTAL_PATHS.approve);
    assertProtectedWrite(call, "approve");
    assert.deepEqual(call.body, {
      childId: "c_1",
      consentVersion: "2026-05",
      noticeHash: "hash_abc",
      reviewed: true,
      explicitApproval: true,
      progressAccess: false,
    });
    assertNoIdentityFields(call.body, "approve");
  });

  it("sends the exact decline body", async () => {
    const calls = mockParent();

    await parentApi.declineConsent({ childId: "c_1" });
    await parentApi.declineConsent({ childId: "c_1", reason: "Not yet" });

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.decline);
    assertProtectedWrite(calls[0], "decline");
    assert.deepEqual(calls[0].body, { childId: "c_1" });
    assert.deepEqual(calls[1].body, { childId: "c_1", reason: "Not yet" });
    assertNoIdentityFields(calls[1].body, "decline");
  });

  it("sends withdrawal and deletion to the child-scoped paths with confirm:true", async () => {
    const calls = mockParent();

    await parentApi.withdrawConsent("c 1", "switch account");
    await parentApi.requestDeletion("c 1");

    assert.equal(calls[0].url, "/api/parent-portal/children/c%201/withdraw");
    assertProtectedWrite(calls[0], "withdraw");
    assert.deepEqual(calls[0].body, { confirm: true, reason: "switch account" });
    assertNoIdentityFields(calls[0].body, "withdraw");

    assert.equal(calls[1].url, "/api/parent-portal/children/c%201/delete");
    assertProtectedWrite(calls[1], "delete");
    assert.deepEqual(calls[1].body, { confirm: true });
    assertNoIdentityFields(calls[1].body, "delete");
  });

  it("sends a correction request with { fields, note }", async () => {
    const calls = mockParent();

    await parentApi.requestDataCorrection("c_1", ["full_name"], "  Please fix the spelling  ");

    assert.equal(calls[0].url, "/api/parent-portal/children/c_1/correction-request");
    assertProtectedWrite(calls[0], "correction");
    assert.deepEqual(calls[0].body, { fields: ["full_name"], note: "Please fix the spelling" });
  });

  it("reads the consent notice with credentials and no bearer token", async () => {
    const calls = mockParent(() => ({
      data: { success: true, data: { consentVersion: "2026-05", noticeHash: "h", notice: { title: "t", body: "b" } } },
    }));

    await parentApi.getConsentNotice("c_1");

    assert.equal(calls[0].url, "/api/parent-portal/children/c_1/consent-notice");
    assert.equal(calls[0].withCredentials, true);
    assert.equal(calls[0].headers.authorization, undefined);
  });

  it("logs out with a protected write", async () => {
    const calls = mockParent();

    await parentApi.logout();

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.logout);
    assertProtectedWrite(calls[0], "logout");
  });

  it("refuses every state-changing parent request when the token is missing", async () => {
    const calls = mockParent();
    clearParentCsrfToken();

    const attempts = [
      () => parentApi.approveConsent(APPROVAL),
      () => parentApi.declineConsent({ childId: "c_1" }),
      () => parentApi.withdrawConsent("c_1"),
      () => parentApi.requestDeletion("c_1"),
      () => parentApi.requestDataCorrection("c_1", "fix it"),
      () => parentApi.logout(),
    ];
    for (const attempt of attempts) await assert.rejects(attempt);

    assert.equal(calls.length, 0, "no write may leave the browser without the token");
  });
});

describe("Endpoint contract · correction request fields", () => {
  it("supports every declared correction field", async () => {
    for (const field of ALLOWED_CORRECTION_FIELDS) {
      const calls = mockParent();
      await parentApi.requestDataCorrection("c_1", [field], "Please correct this value");
      assert.deepEqual(calls[0].body, { fields: [field], note: "Please correct this value" });
    }
  });

  it("rejects an unsupported correction field", () => {
    assert.throws(
      () => correctionBody({ childId: "c_1", fields: ["display_name"], note: "Please correct this" }),
      (err: any) => err?.code === "INVALID_CORRECTION_FIELD"
    );
  });

  it("rejects an empty field list", () => {
    assert.throws(
      () => correctionBody({ childId: "c_1", fields: [], note: "Please correct this" }),
      (err: any) => err?.code === "CORRECTION_FIELDS_REQUIRED"
    );
  });

  it("rejects a missing note", () => {
    assert.throws(
      () => correctionBody({ childId: "c_1", fields: ["full_name"], note: "" }),
      (err: any) => err?.code === "CORRECTION_NOTE_REQUIRED"
    );
  });

  it("rejects a too-short note", () => {
    assert.throws(
      () => correctionBody({ childId: "c_1", fields: ["full_name"], note: "hi" }),
      (err: any) => err?.code === "CORRECTION_NOTE_REQUIRED"
    );
  });

  it("sends no identity or arbitrary client-supplied fields", async () => {
    const calls = mockParent();
    await parentApi.requestDataCorrection("c_1", ["full_name"], "Please fix the spelling");
    const body = calls[0].body;
    assert.deepEqual(Object.keys(body).sort(), ["fields", "note"]);
    for (const key of ["guardian_id", "guardianId", "child_user_id", "childUserId", "userId", "firebaseUid", "message"]) {
      assert.equal(key in body, false, `must not send ${key}`);
    }
  });

  it("deduplicates repeated fields", () => {
    const body = correctionBody({ childId: "c_1", fields: ["full_name", "full_name"], note: "Please fix this" });
    assert.deepEqual(body, { fields: ["full_name"], note: "Please fix this" });
  });
});
