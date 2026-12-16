import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import axios from "axios";

import {
  CSRF_ENDPOINT,
  CSRF_ERROR_COPY,
  CSRF_HEADER_NAME,
  CSRF_MISSING_COPY,
  clearParentCsrfToken,
  csrfHeaders,
  extractCsrfToken,
  getParentCsrfToken,
  isCsrfFailure,
  setParentCsrfToken,
} from "../api/parentCsrf";
import {
  MISSING_CONSENT_DETAILS_COPY,
  PARENT_CSRF_FAILED_EVENT,
  PARENT_SESSION_EXPIRED_EVENT,
  approvalBody,
  declineBody,
  parentApi,
  parentClient,
} from "../api/parentClient";
import { CONSENT_ERROR_COPY } from "../constants/parental";
import {
  describeProgressState,
  getProgressRows,
  isInvitationExpired,
  normalizeChildSummary,
} from "../utils/parentConsent";
import { resolveParentPath } from "../utils/parentRoutes";
import { PARENT_PORTAL_PATHS } from "../api/parentalEndpoints";

interface Recorded {
  url: string;
  method: string;
  body: any;
  headers: Record<string, any>;
}

const originalAdapter = (parentClient.defaults as any).adapter;
const originalAxiosAdapter = (axios.defaults as any).adapter;

function readHeader(config: any, name: string): string | undefined {
  const headers = config?.headers;
  if (!headers) return undefined;
  if (typeof headers.get === "function") return headers.get(name) ?? undefined;
  return headers[name];
}

function mockAdapter(respond: (config: any) => { status?: number; data?: any; headers?: any }) {
  const calls: Recorded[] = [];
  (parentClient.defaults as any).adapter = async (config: any) => {
    const method = String(config.method || "get").toUpperCase();
    let body = config.data;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        /* keep the raw string */
      }
    }
    calls.push({
      url: String(config.url || ""),
      method,
      body,
      headers: {
        [CSRF_HEADER_NAME]: readHeader(config, CSRF_HEADER_NAME),
        "X-Requested-With": readHeader(config, "X-Requested-With"),
        Authorization: readHeader(config, "Authorization"),
      },
    });

    const result = respond(config);
    const status = result.status ?? 200;
    const response = {
      data: result.data,
      status,
      statusText: String(status),
      headers: result.headers ?? {},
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
  return calls;
}

/**
 * Stub the bare axios call that `refreshParentCsrfToken` makes, so the retry
 * path is exercised without real network access.
 */
function mockCsrfEndpoint(
  respond: (config: any) => { status?: number; data?: any; headers?: any } | Error
) {
  const calls: string[] = [];
  (axios.defaults as any).adapter = async (config: any) => {
    calls.push(String(config.url || ""));
    const result = respond(config);
    if (result instanceof Error) throw result;
    const status = result.status ?? 200;
    return {
      data: result.data,
      status,
      statusText: String(status),
      headers: result.headers ?? {},
      config,
    };
  };
  return calls;
}

beforeEach(() => {
  clearParentCsrfToken();
});

afterEach(() => {
  (parentClient.defaults as any).adapter = originalAdapter;
  (axios.defaults as any).adapter = originalAxiosAdapter;
  clearParentCsrfToken();
  delete (globalThis as any).window;
});

describe("Parent portal · CSRF handling", () => {
  it("uses the backend's exact header name and never sends it on safe methods", () => {
    assert.equal(CSRF_HEADER_NAME, "x-parent-csrf-token");
    setParentCsrfToken("tok_123");

    assert.deepEqual(csrfHeaders("post"), { "x-parent-csrf-token": "tok_123" });
    assert.deepEqual(csrfHeaders("DELETE"), { "x-parent-csrf-token": "tok_123" });
    assert.deepEqual(csrfHeaders("get"), {});
    assert.deepEqual(csrfHeaders("head"), {});
  });

  it("reads the token from the login exchange response and from the CSRF endpoint", async () => {
    assert.equal(extractCsrfToken({ csrfToken: "top" }), "top");
    assert.equal(extractCsrfToken({ data: { csrfToken: "wrapped" } }), "wrapped");
    assert.equal(extractCsrfToken({ data: { data: { csrf_token: "snake" } } }), "snake");
    assert.equal(extractCsrfToken({}, { "x-parent-csrf-token": "header" }), "header");
    assert.equal(extractCsrfToken({ happy: true }), null);

    const csrfCalls = mockCsrfEndpoint(() => ({
      data: { success: true, data: { csrfToken: "from_endpoint" } },
    }));
    const token = await parentApi.getCsrfToken();

    assert.equal(token, "from_endpoint");
    assert.equal(getParentCsrfToken(), "from_endpoint");
    assert.equal(csrfCalls.length, 1);
    assert.equal(csrfCalls[0].endsWith(CSRF_ENDPOINT), true);
    assert.equal(CSRF_ENDPOINT, "/api/parent-portal/csrf");
  });

  it("attaches the token to a write and omits it from a read", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));
    setParentCsrfToken("tok_write");

    await parentApi.logout();
    await parentApi.getChildren();

    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].headers[CSRF_HEADER_NAME], "tok_write");
    assert.equal(calls[1].method, "GET");
    assert.equal(calls[1].headers[CSRF_HEADER_NAME], undefined);
  });

  it("refuses to send an authenticated write with no token", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));

    await assert.rejects(
      () => parentApi.logout(),
      (error: any) => {
        assert.equal(error.isCsrfFailure, true);
        assert.equal(error.message, CSRF_MISSING_COPY);
        return true;
      }
    );
    assert.equal(calls.length, 0, "no request may leave the browser");
  });

  it("allows the pre-session exchanges without a token, since no session exists yet", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));

    await parentApi.exchangeInvitationToken("invite_token_1234567890");
    await parentApi.requestLoginLink("guardian@example.com");

    assert.equal(calls.length, 2);
    assert.equal(calls[0].headers[CSRF_HEADER_NAME], undefined);
    assert.equal(calls[1].headers[CSRF_HEADER_NAME], undefined);
  });

  it("stores a rotated token in memory only", async () => {
    mockAdapter(() => ({
      data: { success: true, data: { guardian: { id: "g1", email: "g@example.com" }, csrfToken: "fresh" } },
    }));

    await parentApi.exchangeLoginToken("tok");
    assert.equal(getParentCsrfToken(), "fresh");

    clearParentCsrfToken();
    assert.equal(getParentCsrfToken(), null);
  });

  it("treats 403 PARENT_CSRF_INVALID and 419 as CSRF failures, not as permission errors", () => {
    assert.equal(isCsrfFailure(403, "PARENT_CSRF_INVALID"), true);
    assert.equal(isCsrfFailure(403, undefined, "invalid csrf token"), true);
    assert.equal(isCsrfFailure(419), true);
    assert.equal(isCsrfFailure(403, "FORBIDDEN"), false);
    assert.equal(isCsrfFailure(401, "UNAUTHORIZED"), false);
  });

  it("refreshes the token through the CSRF endpoint and retries once", async () => {
    setParentCsrfToken("stale");
    const csrfCalls = mockCsrfEndpoint(() => ({
      data: { success: true, data: { csrfToken: "fresh" } },
    }));
    let attempt = 0;
    const calls = mockAdapter(() => {
      attempt += 1;
      if (attempt === 1) {
        return {
          status: 403,
          data: { success: false, error: { code: "PARENT_CSRF_INVALID", message: "invalid csrf" } },
        };
      }
      return { data: { success: true, data: {} } };
    });

    await parentApi.approveConsent({
      childId: "c_1",
      consentVersion: "2026-05",
      noticeHash: "hash_abc",
    });

    assert.equal(csrfCalls.length, 1);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].headers[CSRF_HEADER_NAME], "stale");
    assert.equal(calls[1].headers[CSRF_HEADER_NAME], "fresh");
  });

  it("stops after one retry and reports a clear failure", async () => {
    const target = new EventTarget();
    (globalThis as any).window = target;
    let fired = 0;
    target.addEventListener(PARENT_CSRF_FAILED_EVENT, () => fired++);

    setParentCsrfToken("stale");
    mockCsrfEndpoint(() => Object.assign(new Error("network down"), { isAxiosError: true }));
    const calls = mockAdapter(() => ({
      status: 403,
      data: { success: false, error: { code: "PARENT_CSRF_INVALID", message: "invalid csrf" } },
    }));

    await assert.rejects(
      () => parentApi.approveConsent({ childId: "c1", consentVersion: "v", noticeHash: "h" }),
      (error: any) => {
        assert.equal(error.isCsrfFailure, true);
        assert.equal(error.message, CSRF_ERROR_COPY);
        return true;
      }
    );
    assert.equal(calls.length, 1, "only one write was sent");
    assert.equal(fired, 1);
    assert.equal(getParentCsrfToken(), null);
  });

  it("never reads the HttpOnly cookie through JavaScript", () => {
    const text = readFileSync("src/api/parentCsrf.ts", "utf8");
    assert.equal(text.includes("document.cookie"), false);
    assert.equal(text.includes("parseCookieValue"), false);
  });
});

describe("Parent portal · invitation exchange and sign-in", () => {
  it("exchanges an invitation token and reports nextStep sign_in, never a session", async () => {
    const calls = mockAdapter(() => ({
      data: {
        success: true,
        data: { nextStep: "sign_in", guardianEmail: "guardian@example.com" },
      },
    }));

    const result = await parentApi.exchangeInvitationToken("invite_token_1234567890");

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.invitationExchange);
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, { token: "invite_token_1234567890" });
    assert.equal(result.nextStep, "sign_in");
    assert.equal(result.email, "guardian@example.com");
    assert.equal((result as any).session, undefined);
    assert.equal(calls[0].headers.Authorization, undefined);
  });

  it("reports an expired or invalid invitation instead of faking a session", async () => {
    mockAdapter(() => ({
      status: 410,
      data: { success: false, error: { code: "INVITATION_EXPIRED", message: "Invitation expired" } },
    }));

    await assert.rejects(
      () => parentApi.exchangeInvitationToken("expired_token_1234567890"),
      (error: any) => {
        assert.equal(error.status, 410);
        assert.equal(error.message, CONSENT_ERROR_COPY.INVITATION_EXPIRED);
        return true;
      }
    );
  });

  it("creates the parent session only on the login exchange", async () => {
    const calls = mockAdapter(() => ({
      data: {
        success: true,
        data: {
          guardian: { id: "g_2", email: "p@example.com" },
          csrfToken: "session_token",
          nextStep: "consent",
        },
      },
    }));

    const result = await parentApi.exchangeLoginToken("login_token_1234567890");

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.loginExchange);
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, { token: "login_token_1234567890" });
    assert.equal(result.session?.parentId, "g_2");
    assert.equal(result.session?.email, "p@example.com");
    assert.equal(result.nextStep, "consent");
    assert.equal(getParentCsrfToken(), "session_token");
    assert.equal(calls[0].headers.Authorization, undefined);
  });

  it("returns null for an absent session and fires expiry only for a real 401", async () => {
    const target = new EventTarget();
    (globalThis as any).window = target;
    let expiredEvents = 0;
    target.addEventListener(PARENT_SESSION_EXPIRED_EVENT, () => expiredEvents++);

    mockAdapter(() => ({ status: 401, data: { error: { code: "UNAUTHORIZED_NO_TOKEN" } } }));
    assert.equal(await parentApi.getSession(), null);
    assert.equal(expiredEvents, 0, "/me must not log the guardian out");

    setParentCsrfToken("tok");
    await assert.rejects(() => parentApi.getChildren());
    assert.equal(expiredEvents, 1);
  });
});

describe("Parent portal · consent decisions", () => {
  it("sends exactly the confirmed approval body", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));
    setParentCsrfToken("tok");

    await parentApi.approveConsent({
      childId: "c_1",
      consentVersion: "2026-05",
      noticeHash: "hash_abc",
      progressAccess: true,
    });

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.approve);
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, {
      childId: "c_1",
      consentVersion: "2026-05",
      noticeHash: "hash_abc",
      reviewed: true,
      explicitApproval: true,
      progressAccess: true,
    });
    assert.equal("decision" in calls[0].body, false);
    assert.equal("invitationId" in calls[0].body, false);
  });

  it("omits progressAccess when the guardian gave no choice", () => {
    const body = approvalBody({
      childId: "c_1",
      consentVersion: "v1",
      noticeHash: "h1",
    });
    assert.equal("progressAccess" in body, false);
  });

  it("sends a decline body with only the child and an optional reason", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));
    setParentCsrfToken("tok");

    await parentApi.declineConsent({ childId: "c_1" });
    await parentApi.declineConsent({ childId: "c_1", reason: "Not comfortable yet" });

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.decline);
    assert.deepEqual(calls[0].body, { childId: "c_1" });
    assert.deepEqual(calls[1].body, { childId: "c_1", reason: "Not comfortable yet" });
    for (const call of calls) {
      assert.equal("explicitApproval" in call.body, false);
      assert.equal("reviewed" in call.body, false);
      assert.equal("decision" in call.body, false);
    }
  });

  it("refuses an approval with a missing consent version or notice hash", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));
    setParentCsrfToken("tok");

    for (const input of [
      { childId: "c_1", consentVersion: undefined, noticeHash: "hash" },
      { childId: "c_1", consentVersion: "v1", noticeHash: null },
      { childId: "c_1", consentVersion: "  ", noticeHash: "  " },
    ]) {
      await assert.rejects(
        () => parentApi.approveConsent(input as any),
        (error: any) => {
          assert.equal(error.message, MISSING_CONSENT_DETAILS_COPY);
          assert.equal(error.code, "CONSENT_DETAILS_MISSING");
          return true;
        }
      );
    }
    assert.equal(calls.length, 0, "no request may be sent with invented values");
  });

  it("does not report success when the backend rejects the decision", async () => {
    setParentCsrfToken("tok");
    mockAdapter(() => ({
      status: 409,
      data: { success: false, error: { code: "INVITATION_ALREADY_DECIDED", message: "Already decided" } },
    }));

    await assert.rejects(
      () => parentApi.approveConsent({ childId: "c_1", consentVersion: "v", noticeHash: "h" }),
      (error: any) => {
        assert.equal(error.isConflict, true);
        assert.equal(error.message, CONSENT_ERROR_COPY.INVITATION_ALREADY_DECIDED);
        return true;
      }
    );
  });
});

describe("Parent portal · backend error responses", () => {
  it("reports a missing route as unavailable rather than as success", async () => {
    setParentCsrfToken("tok");
    mockAdapter(() => ({ status: 404, data: { error: { code: "NOT_FOUND" } } }));
    await assert.rejects(
      () => parentApi.getChildren(),
      (error: any) => {
        assert.match(error.message, /isn't available/);
        return true;
      }
    );
  });

  it("maps rate limiting and server errors to clear copy", async () => {
    setParentCsrfToken("tok");
    mockAdapter(() => ({ status: 429, data: {} }));
    await assert.rejects(
      () => parentApi.getChildren(),
      (error: any) => {
        assert.equal(error.isRateLimited, true);
        assert.equal(error.message, CONSENT_ERROR_COPY.RATE_LIMITED);
        return true;
      }
    );

    mockAdapter(() => ({ status: 503, data: {} }));
    await assert.rejects(
      () => parentApi.getChildren(),
      (error: any) => {
        assert.equal(error.isServerUnavailable, true);
        return true;
      }
    );
  });
});

describe("Parent portal · invitation expiry", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");

  it("marks an invitation expired by status or by timestamp", () => {
    assert.equal(isInvitationExpired({ status: "expired", expiresAt: null }, now), true);
    assert.equal(
      isInvitationExpired({ status: "pending", expiresAt: "2026-12-10T11:00:00.000Z" }, now),
      true
    );
    assert.equal(
      isInvitationExpired({ status: "pending", expiresAt: "2026-12-11T11:00:00.000Z" }, now),
      false
    );
    assert.equal(isInvitationExpired(null, now), false);
  });
});

describe("Parent portal · progress summary switch", () => {
  it("shows no numbers when the backend disables the summary", () => {
    const child = normalizeChildSummary({
      childId: "c_1",
      displayName: "Sam",
      progress: { enabled: false, currentStreak: 12, totalHabits: 4 },
    });

    assert.equal(child?.progress?.enabled, false);
    assert.equal(child?.progress?.currentStreak, null);
    assert.equal(describeProgressState(child?.progress), "disabled");
    assert.deepEqual(getProgressRows(child?.progress), []);
  });

  it("honours the account-wide PARENT_PROGRESS_SUMMARY_ENABLED=false switch", () => {
    const child = normalizeChildSummary({
      childId: "c_1",
      progressSummaryEnabled: false,
      progress: { currentStreak: 12, totalHabits: 4 },
    });

    assert.equal(describeProgressState(child?.progress), "disabled");
    assert.deepEqual(getProgressRows(child?.progress), []);
  });

  it("honours the same switch when it arrives inside features", () => {
    const child = normalizeChildSummary({
      childId: "c_1",
      features: { progressSummary: false },
      progress: { currentStreak: 3 },
    });
    assert.equal(describeProgressState(child?.progress), "disabled");
  });

  it("reports a missing summary as unavailable, never as a zero streak", () => {
    const child = normalizeChildSummary({ childId: "c_1", displayName: "Sam" });
    assert.equal(child?.progress, null);
    assert.equal(describeProgressState(child?.progress), "unavailable");
    assert.deepEqual(getProgressRows(child?.progress), []);
  });

  it("renders real numbers only when the backend permits them", () => {
    const child = normalizeChildSummary({
      childId: "c_1",
      progressSummaryEnabled: true,
      progress: { enabled: true, currentStreak: 7, totalHabits: 2 },
    });

    assert.equal(describeProgressState(child?.progress), "ready");
    const rows = getProgressRows(child?.progress);
    assert.deepEqual(
      rows.map((row) => [row.key, row.value]),
      [
        ["totalHabits", "2"],
        ["currentStreak", "7 days"],
      ]
    );
  });
});

describe("Parent portal · routes", () => {
  it("keeps the three real screens", () => {
    for (const [path, route] of [
      ["/parent/login", "login"],
      ["/parent/consent", "consent"],
      ["/parent/dashboard", "dashboard"],
      ["/parent/consent/", "consent"],
    ] as const) {
      const resolved = resolveParentPath(path);
      assert.equal(resolved.route, route, path);
      assert.equal(resolved.redirectTo, null, path);
    }
  });

  it("sends the bare /parent entry point to sign-in", () => {
    const resolved = resolveParentPath("/parent");
    assert.equal(resolved.route, "login");
    assert.equal(resolved.redirectTo, "/parent/login");
  });

  it("shows not-found for unknown parent URLs instead of the dashboard", () => {
    for (const path of [
      "/parent/unknown",
      "/parent/dashboard/extra",
      "/parent/consent/../secret",
      "/parent/Dashboard",
    ]) {
      assert.equal(resolveParentPath(path).route, "not_found", path);
    }
  });

  it("trims one trailing slash from a known parent URL", () => {
    assert.equal(resolveParentPath("/parent/login/").route, "login");
  });
});

describe("Parent portal · privacy", () => {
  it("keeps private child content out of the parent payload, even when sent", () => {
    const child = normalizeChildSummary({
      childId: "c_1",
      displayName: "Sam",
      consentStatus: "approved",
      progress: { enabled: true, currentStreak: 7 },
      habits: [{ id: "h1", name: "Read 20 pages" }],
      tasks: [{ id: "t1", title: "Morning run" }],
      chatMessages: [{ role: "user", content: "I feel bad today" }],
      notes: "private note",
      activity: [{ date: "2026-12-01" }],
    });

    const serialized = JSON.stringify(child);
    assert.equal(serialized.includes("Read 20 pages"), false);
    assert.equal(serialized.includes("Morning run"), false);
    assert.equal(serialized.includes("I feel bad today"), false);
    assert.equal(serialized.includes("private note"), false);
    assert.equal(child?.progress?.currentStreak, 7);
  });

  it("never calls a private child endpoint from the parent portal", () => {
    const banned = ["/api/habits", "/api/chat", "/api/conversations", "/api/coach", "/api/complete"];
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          walk(full);
          continue;
        }
        if (/\.(ts|tsx)$/.test(entry)) files.push(full);
      }
    };
    walk("src/components/parent");
    files.push("src/api/parentClient.ts", "src/api/parental.ts", "src/api/parentalEndpoints.ts");

    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const path of banned) {
        if (text.includes(`"${path}`) || text.includes(`'${path}`)) offenders.push(`${file}: ${path}`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("keeps the guardian token and CSRF token out of browser storage", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          walk(full);
          continue;
        }
        if (/\.(ts|tsx)$/.test(entry)) files.push(full);
      }
    };
    walk("src/components/parent");
    files.push("src/api/parentClient.ts", "src/api/parentCsrf.ts", "src/hooks/useParentSession.ts");

    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (/localStorage\s*\.\s*(set|get|remove)Item|sessionStorage\s*\.\s*(set|get|remove)Item/.test(text)) {
        offenders.push(file);
      }
    }
    assert.deepEqual(offenders, []);
  });
});
