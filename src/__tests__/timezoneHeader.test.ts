import { describe, it } from "node:test";
import assert from "node:assert/strict";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}
if (typeof (globalThis as any).localStorage === "undefined") {
  (globalThis as any).localStorage = new MemoryStorage();
}

describe("apiClient timezone header", () => {
  it("sends x-timezone with the resolved timezone next to x-local-date", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    let captured: any;
    (auth as any).currentUser = { getIdToken: async () => "" };
    apiClient.defaults.adapter = async (config) => {
      captured = config;
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    };
    try {
      await apiClient.get("/api/timezone-test");
      assert.ok(captured.headers.get("x-local-date"), "x-local-date header must be set");
      assert.equal(
        captured.headers.get("x-timezone"),
        Intl.DateTimeFormat().resolvedOptions().timeZone
      );
    } finally {
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });

  it("omits x-timezone when the timezone cannot be resolved", async () => {
    const { apiClient } = await import("../api/client");
    const { auth } = await import("../lib/firebase");
    const originalAdapter = apiClient.defaults.adapter;
    const originalUser = auth.currentUser;
    const OriginalDateTimeFormat = Intl.DateTimeFormat;
    let captured: any;
    (auth as any).currentUser = { getIdToken: async () => "" };
    apiClient.defaults.adapter = async (config) => {
      captured = config;
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    };
    (Intl as any).DateTimeFormat = function () {
      throw new Error("timezone unavailable");
    };
    try {
      await apiClient.get("/api/timezone-missing-test");
      assert.ok(captured.headers.get("x-local-date"), "x-local-date header must still be set");
      assert.equal(captured.headers.get("x-timezone"), undefined);
    } finally {
      (Intl as any).DateTimeFormat = OriginalDateTimeFormat;
      apiClient.defaults.adapter = originalAdapter;
      (auth as any).currentUser = originalUser;
    }
  });
});
