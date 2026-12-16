import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { readFileSync } from "node:fs";

import { ParentSessionController, CSRF_RECOVERY_COPY } from "../api/parentSession";
import { parentApi, parentClient } from "../api/parentClient";
import { clearParentCsrfToken, getParentCsrfToken, setParentCsrfToken } from "../api/parentCsrf";
import { clearUsedParentTokens } from "../utils/parentToken";

interface Recorded {
  url: string;
  method: string;
  body: any;
}

const originalParentAdapter = (parentClient.defaults as any).adapter;
const originalAxiosAdapter = (axios.defaults as any).adapter;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: any) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function response(config: any, status: number, data: any, headers: any = {}) {
  const payload = { data, status, statusText: String(status), headers, config };
  if (status >= 200 && status < 300) return payload;
  const error: any = new Error(`Request failed with status code ${status}`);
  error.isAxiosError = true;
  error.config = config;
  error.response = payload;
  error.toJSON = () => ({});
  throw error;
}

/** Parent-client adapter: records calls and answers from `respond`. */
function mockParentAdapter(respond: (config: any) => any) {
  const calls: Recorded[] = [];
  (parentClient.defaults as any).adapter = async (config: any) => {
    let body = config.data;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        /* keep raw */
      }
    }
    calls.push({
      url: String(config.url || ""),
      method: String(config.method || "get").toUpperCase(),
      body,
    });
    const answer = respond(config);
    return answer === undefined ? response(config, 200, { success: true, data: {} }) : answer;
  };
  return calls;
}

/** CSRF adapter: the bare axios GET that refreshes the token. */
function mockCsrfAdapter(handler: (config: any) => Promise<any> | any) {
  const calls: string[] = [];
  (axios.defaults as any).adapter = async (config: any) => {
    calls.push(String(config.url || ""));
    return handler(config);
  };
  return calls;
}

async function waitFor(predicate: () => boolean, label: string, ms = 2000) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > ms) throw new Error(`timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

beforeEach(() => {
  clearParentCsrfToken();
  clearUsedParentTokens();
});

afterEach(() => {
  (parentClient.defaults as any).adapter = originalParentAdapter;
  (axios.defaults as any).adapter = originalAxiosAdapter;
  clearParentCsrfToken();
  clearUsedParentTokens();
  delete (globalThis as any).window;
});

const GUARDIAN = {
  success: true,
  data: { guardian: { id: "g_1", email: "guardian@example.com" } },
};

describe("Parent portal · CSRF bootstrap race", () => {
  it("keeps a restored session non-actionable until the CSRF token arrives", async () => {
    mockParentAdapter((config) => {
      if (String(config.url).endsWith("/me")) return response(config, 200, GUARDIAN);
      return response(config, 200, { success: true, data: {} });
    });

    const gate = deferred<any>();
    const csrfCalls = mockCsrfAdapter(() => gate.promise);

    const controller = new ParentSessionController();
    controller.start();

    await waitFor(
      () => controller.getSnapshot().status === "authenticated_initializing_csrf",
      "the initializing state"
    );

    const during = controller.getSnapshot();
    assert.equal(during.status, "authenticated_initializing_csrf");
    assert.ok(during.session, "the cookie session is restored");
    assert.equal(during.actionsReady, false, "actions must stay disabled");
    assert.equal(getParentCsrfToken(), null);
    assert.equal(csrfCalls.length, 1, "one CSRF request, in flight");

    // No write may leave the browser while the token is missing.
    const writes = mockParentAdapter(() => undefined);
    await assert.rejects(() =>
      parentApi.approveConsent({ childId: "c_1", consentVersion: "v1", noticeHash: "h1" })
    );
    assert.equal(writes.length, 0, "no approval was sent before the token existed");

    gate.resolve(response({}, 200, { success: true, data: { csrfToken: "boot_token" } }));
    await waitFor(() => controller.getSnapshot().status === "authenticated", "the ready state");

    assert.equal(controller.getSnapshot().actionsReady, true);
    assert.equal(getParentCsrfToken(), "boot_token");
    assert.equal(controller.getSnapshot().error, null);
  });

  it("keeps every action disabled when the CSRF request fails", async () => {
    mockParentAdapter((config) => {
      if (String(config.url).endsWith("/me")) return response(config, 200, GUARDIAN);
      return response(config, 200, { success: true, data: {} });
    });
    mockCsrfAdapter(() => {
      throw new Error("network down");
    });

    const controller = new ParentSessionController();
    controller.start();

    await waitFor(() => controller.getSnapshot().status === "csrf_unavailable", "the failure state");
    const state = controller.getSnapshot();
    assert.equal(state.actionsReady, false);
    assert.equal(state.error, CSRF_RECOVERY_COPY);
    assert.equal(getParentCsrfToken(), null);

    const writes = mockParentAdapter(() => undefined);
    await assert.rejects(() => parentApi.declineConsent({ childId: "c_1" }));
    await assert.rejects(() => parentApi.withdrawConsent("c_1"));
    await assert.rejects(() => parentApi.requestDeletion("c_1"));
    await assert.rejects(() => parentApi.requestDataCorrection("c_1", "fix my name"));
    assert.equal(writes.length, 0, "no state-changing request may leave the browser");
  });

  it("enables actions only after a retry receives a real token", async () => {
    mockParentAdapter((config) => {
      if (String(config.url).endsWith("/me")) return response(config, 200, GUARDIAN);
      return response(config, 200, { success: true, data: {} });
    });

    let attempt = 0;
    const csrfCalls = mockCsrfAdapter((config) => {
      attempt += 1;
      if (attempt === 1) throw new Error("offline");
      return response(config, 200, { success: true, data: { csrfToken: "retry_token" } });
    });

    const controller = new ParentSessionController();
    controller.start();
    await waitFor(() => controller.getSnapshot().status === "csrf_unavailable", "the failure state");

    const ready = await controller.retryCsrf();
    assert.equal(ready, true);
    assert.equal(controller.getSnapshot().status, "authenticated");
    assert.equal(controller.getSnapshot().actionsReady, true);
    assert.equal(getParentCsrfToken(), "retry_token");
    assert.equal(csrfCalls.length, 2, "one bootstrap attempt and one retry");
  });

  it("never loops or hangs when the CSRF request never answers", async () => {
    mockParentAdapter((config) => {
      if (String(config.url).endsWith("/me")) return response(config, 200, GUARDIAN);
      return response(config, 200, { success: true, data: {} });
    });

    let calls = 0;
    mockCsrfAdapter(() => {
      calls += 1;
      return new Promise(() => {
        /* never resolves */
      });
    });

    const controller = new ParentSessionController({ csrfTimeoutMs: 40 });
    controller.start();

    await waitFor(() => controller.getSnapshot().status === "csrf_unavailable", "the failure state");
    assert.equal(calls, 1, "a hanging request is not retried automatically");
    assert.equal(controller.getSnapshot().actionsReady, false);
  });

  it("reaches the ready state through a login exchange that carries a token", async () => {
    (globalThis as any).window = {
      location: {
        hash: "#token=login_token_1234567890",
        pathname: "/parent/dashboard",
        search: "",
        replaceState: () => {},
      },
    };

    mockParentAdapter((config) => {
      if (String(config.url).endsWith("/login/exchange")) {
        return response(config, 200, {
          success: true,
          data: {
            guardian: { id: "g_2", email: "p@example.com" },
            csrfToken: "login_csrf",
            nextStep: "dashboard",
          },
        });
      }
      return response(config, 200, { success: true, data: {} });
    });
    const csrfCalls = mockCsrfAdapter((config) =>
      response(config, 200, { success: true, data: { csrfToken: "unused" } })
    );

    const controller = new ParentSessionController();
    controller.start();

    await waitFor(() => controller.getSnapshot().status === "authenticated", "the ready state");
    assert.equal(controller.getSnapshot().actionsReady, true);
    assert.equal(getParentCsrfToken(), "login_csrf");
    assert.equal(controller.getSnapshot().next, "dashboard");
    assert.equal(csrfCalls.length, 0, "the login exchange token is enough");
  });

  it("markCsrfUnavailable locks the portal after the one client refresh", async () => {
    mockParentAdapter((config) => {
      if (String(config.url).endsWith("/me")) return response(config, 200, GUARDIAN);
      return response(config, 200, { success: true, data: {} });
    });
    mockCsrfAdapter((config) =>
      response(config, 200, { success: true, data: { csrfToken: "boot" } })
    );

    const controller = new ParentSessionController();
    controller.start();
    await waitFor(() => controller.getSnapshot().status === "authenticated", "the ready state");

    controller.markCsrfUnavailable();
    assert.equal(controller.getSnapshot().status, "csrf_unavailable");
    assert.equal(controller.getSnapshot().actionsReady, false);
  });

  it("clears the in-memory token on logout even when the server request fails", async () => {
    setParentCsrfToken("tok_live");
    mockParentAdapter((config) => {
      if (String(config.url).endsWith("/logout")) throw new Error("network down");
      return response(config, 200, { success: true, data: {} });
    });

    const controller = new ParentSessionController();
    await controller.logout();

    assert.equal(getParentCsrfToken(), null);
    assert.equal(controller.getSnapshot().status, "anonymous");
    assert.equal(controller.getSnapshot().session, null);
    assert.equal(controller.getSnapshot().actionsReady, false);
  });
});

describe("Parent portal · the portal uses the gated state", () => {
  it("does not bootstrap CSRF fire-and-forget from the hook", () => {
    const hook = readFileSync("src/hooks/useParentSession.ts", "utf8");
    assert.equal(hook.includes("void ensureParentCsrfToken"), false);
    assert.equal(hook.includes("ensureParentCsrfToken"), false);
  });

  it("renders the guard states and only unlocks the dashboard when authenticated", () => {
    const portal = readFileSync("src/components/parent/ParentPortal.tsx", "utf8");
    assert.equal(portal.includes("authenticated_initializing_csrf"), true);
    assert.equal(portal.includes("csrf_unavailable"), true);
    assert.equal(portal.includes("retryCsrf"), true);
    // The dashboard sits behind the status check, not next to it.
    assert.ok(
      portal.indexOf('status !== "authenticated" || !session') <
        portal.indexOf("<ParentDashboard"),
      "the authenticated check must come before the dashboard"
    );
  });
});
