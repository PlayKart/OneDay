import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";

import { ensureParentCsrfToken } from "../api/parentClient";
import {
  CSRF_ENDPOINT,
  clearParentCsrfToken,
  getParentCsrfToken,
  setParentCsrfToken,
} from "../api/parentCsrf";

const originalAxiosAdapter = (axios.defaults as any).adapter;

beforeEach(() => {
  clearParentCsrfToken();
});

afterEach(() => {
  (axios.defaults as any).adapter = originalAxiosAdapter;
  clearParentCsrfToken();
});

describe("Parent portal · CSRF bootstrap after reload", () => {
  it("fetches a token for a restored cookie session", async () => {
    const calls: string[] = [];
    (axios.defaults as any).adapter = async (config: any) => {
      calls.push(String(config.url || ""));
      return {
        data: { success: true, data: { csrfToken: "boot_token" } },
        status: 200,
        statusText: "200",
        headers: {},
        config,
      };
    };

    assert.equal(getParentCsrfToken(), null);
    assert.equal(await ensureParentCsrfToken(), true);
    assert.equal(getParentCsrfToken(), "boot_token");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].endsWith(CSRF_ENDPOINT), true);
  });

  it("does not refetch when a token is already in memory", async () => {
    let calls = 0;
    (axios.defaults as any).adapter = async (config: any) => {
      calls += 1;
      return { data: { csrfToken: "second" }, status: 200, statusText: "200", headers: {}, config };
    };

    setParentCsrfToken("existing");
    assert.equal(await ensureParentCsrfToken(), true);
    assert.equal(calls, 0);
    assert.equal(getParentCsrfToken(), "existing");
  });

  it("reports failure without inventing a token", async () => {
    (axios.defaults as any).adapter = async () => {
      throw new Error("network down");
    };

    assert.equal(await ensureParentCsrfToken(), false);
    assert.equal(getParentCsrfToken(), null);
  });
});
