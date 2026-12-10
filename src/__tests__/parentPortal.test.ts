import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import {
  CSRF_ERROR_COPY,
  CSRF_HEADER_NAME,
  clearParentCsrfToken,
  csrfHeaders,
  extractCsrfToken,
  getParentCsrfToken,
  isCsrfFailure,
  parseCookieValue,
  readCsrfCookieToken,
  setParentCsrfToken,
} from "../api/parentCsrf";
import {
  PARENT_CSRF_FAILED_EVENT,
  PARENT_SESSION_EXPIRED_EVENT,
  decisionBody,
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

beforeEach(() => {
  clearParentCsrfToken();
});

afterEach(() => {
  (parentClient.defaults as any).adapter = originalAdapter;
  clearParentCsrfToken();
  delete (globalThis as any).window;
});

describe("Parent portal · CSRF handling", () => {
  it("uses one exact header name and never sends it on safe methods", () => {
    assert.equal(CSRF_HEADER_NAME, "X-CSRF-Token");
    setParentCsrfToken("tok_123");

    assert.deepEqual(csrfHeaders("post"), { "X-CSRF-Token": "tok_123" });
    assert.deepEqual(csrfHeaders("DELETE"), { "X-CSRF-Token": "tok_123" });
    assert.deepEqual(csrfHeaders("get"), {});
    assert.deepEqual(csrfHeaders("head"), {});
  });

  it("reads a double-submit token from the cookie and decodes it", () => {
    const cookie = "theme=dark; csrf_token=abc%2Bdef; __Host-csrf=host-token";
    assert.equal(parseCookieValue(cookie, "theme"), "dark");
    assert.equal(readCsrfCookieToken(cookie), "abc+def");
    assert.equal(readCsrfCookieToken("theme=dark"), null);
    assert.equal(parseCookieValue('x="quoted"', "x"), "quoted");
  });

  it("prefers the token the backend rotated back over the cookie", () => {
    const payload = { success: true, data: { csrf_token: "rotated" } };
    assert.equal(extractCsrfToken(payload), "rotated");
    assert.equal(extractCsrfToken({ data: { csrf: { token: "nested" } } }), "nested");
    assert.equal(extractCsrfToken({ csrfToken: "top" }), "top");
    assert.equal(extractCsrfToken({}, { "x-csrf-token": "header" }), "header");
    assert.equal(extractCsrfToken({ happy: true }), null);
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

  it("sends no CSRF header when no token is known, and never an Authorization header", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: [] } }));
    await parentApi.getChildren();

    assert.equal(calls[0].headers[CSRF_HEADER_NAME], undefined);
    assert.equal(calls[0].headers.Authorization, undefined);
    assert.equal((parentClient.defaults as any).withCredentials, true);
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

  it("treats 403 CSRF codes and 419 as CSRF failures, not as permission errors", () => {
    assert.equal(isCsrfFailure(403, "CSRF_TOKEN_INVALID"), true);
    assert.equal(isCsrfFailure(403, undefined, "invalid csrf token"), true);
    assert.equal(isCsrfFailure(419), true);
    assert.equal(isCsrfFailure(403, "FORBIDDEN"), false);
    assert.equal(isCsrfFailure(401, "UNAUTHORIZED"), false);
  });

  it("surfaces a clear message and clears the stale token on a CSRF rejection", async () => {
    const target = new EventTarget();
    (globalThis as any).window = target;
    let fired = 0;
    target.addEventListener(PARENT_CSRF_FAILED_EVENT, () => fired++);

    setParentCsrfToken("stale");
    mockAdapter(() => ({
      status: 403,
      data: { success: false, error: { code: "CSRF_TOKEN_INVALID", message: "invalid csrf token" } },
    }));

    await assert.rejects(
      () => parentApi.approveConsent({ childId: "c1", progressAccess: true }),
      (error: any) => {
        assert.equal(error.isCsrfFailure, true);
        assert.equal(error.message, CSRF_ERROR_COPY);
        return true;
      }
    );
    assert.equal(fired, 1);
    assert.equal(getParentCsrfToken(), null);
  });
});

describe("Parent portal · invitation exchange and session", () => {
  it("exchanges an invitation token with the invitation endpoint only", async () => {
    const calls = mockAdapter(() => ({
      data: {
        success: true,
        data: { guardian: { id: "g_1", email: "guardian@example.com", expires_at: "2026-12-11T00:00:00.000Z" } },
      },
    }));

    const session = await parentApi.exchangeInvitationToken("invite_token_1234567890");

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.invitationExchange);
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, { token: "invite_token_1234567890" });
    assert.equal(session?.parentId, "g_1");
    assert.equal(session?.email, "guardian@example.com");
    assert.equal(session?.expiresAt, "2026-12-11T00:00:00.000Z");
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

  it("returns null for an absent session and fires expiry only for a real 401", async () => {
    const target = new EventTarget();
    (globalThis as any).window = target;
    let expiredEvents = 0;
    target.addEventListener(PARENT_SESSION_EXPIRED_EVENT, () => expiredEvents++);

    mockAdapter(() => ({ status: 401, data: { error: { code: "UNAUTHORIZED_NO_TOKEN" } } }));
    assert.equal(await parentApi.getSession(), null);
    assert.equal(expiredEvents, 0, "/me must not log the guardian out");

    await assert.rejects(() => parentApi.getChildren());
    assert.equal(expiredEvents, 1);
  });

  it("restores the session from the cookie, not from a child token", async () => {
    const calls = mockAdapter(() => ({
      data: { success: true, data: { guardian: { id: "g_2", email: "p@example.com" } } },
    }));

    const session = await parentApi.getSession();
    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.me);
    assert.equal(session?.parentId, "g_2");
    assert.equal(calls[0].headers.Authorization, undefined);
  });
});

describe("Parent portal · consent decisions", () => {
  it("sends every required field on approval", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));

    await parentApi.approveConsent({
      childId: "c_1",
      invitationId: "inv_1",
      consentVersion: "2026-05",
      noticeHash: "hash_abc",
      progressAccess: true,
    });

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.approve);
    assert.equal(calls[0].method, "POST");
    assert.deepEqual(calls[0].body, {
      childId: "c_1",
      invitationId: "inv_1",
      consentVersion: "2026-05",
      noticeHash: "hash_abc",
      decision: "approve",
      reviewed: true,
      explicitApproval: true,
      progressAccess: true,
    });
  });

  it("never marks a decline as an explicit approval", async () => {
    const calls = mockAdapter(() => ({ data: { success: true, data: {} } }));

    await parentApi.declineConsent({ childId: "c_1", progressAccess: false });

    assert.equal(calls[0].url, PARENT_PORTAL_PATHS.decline);
    assert.equal(calls[0].body.decision, "decline");
    assert.equal(calls[0].body.reviewed, true);
    assert.equal(calls[0].body.explicitApproval, false);
    assert.equal(calls[0].body.progressAccess, false);
  });

  it("omits values the backend did not send instead of inventing them", () => {
    const body = decisionBody({ childId: "c_1", decision: "approve", progressAccess: false });
    assert.equal("invitationId" in body, false);
    assert.equal("consentVersion" in body, false);
    assert.equal("noticeHash" in body, false);
  });

  it("does not report success when the backend rejects the decision", async () => {
    mockAdapter(() => ({
      status: 409,
      data: { success: false, error: { code: "INVITATION_ALREADY_DECIDED", message: "Already decided" } },
    }));

    await assert.rejects(
      () => parentApi.approveConsent({ childId: "c_1", progressAccess: false }),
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
