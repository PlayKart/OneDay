import { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("Legal page routes", () => {
  it("resolves public and settings legal paths for everyone", async () => {
    const { resolveLegalRoute } = await import("../utils/legalRoutes");

    assert.deepEqual(resolveLegalRoute("/privacy"), {
      kind: "privacy",
      canonicalPath: "/privacy",
      isSettingsPath: false,
    });
    assert.deepEqual(resolveLegalRoute("/terms"), {
      kind: "terms",
      canonicalPath: "/terms",
      isSettingsPath: false,
    });
    assert.deepEqual(resolveLegalRoute("/settings/privacy"), {
      kind: "privacy",
      canonicalPath: "/settings/privacy",
      isSettingsPath: true,
    });
    assert.deepEqual(resolveLegalRoute("/settings/terms"), {
      kind: "terms",
      canonicalPath: "/settings/terms",
      isSettingsPath: true,
    });
  });

  it("normalises trailing slashes, query strings and hashes", async () => {
    const { resolveLegalRoute } = await import("../utils/legalRoutes");

    assert.equal(resolveLegalRoute("/privacy/")?.kind, "privacy");
    assert.equal(resolveLegalRoute("/terms/?utm=x#top")?.kind, "terms");
    assert.equal(resolveLegalRoute("/settings/privacy/")?.kind, "privacy");
    assert.equal(resolveLegalRoute("/settings/terms?tab=1")?.kind, "terms");
  });

  it("returns null for non-legal paths and missing input", async () => {
    const { resolveLegalRoute, isLegalRoutePath } = await import("../utils/legalRoutes");

    for (const path of ["/", "/landing", "/dashboard", "/settings", "/privacy-extra", "/terms/extra", ""]) {
      assert.equal(resolveLegalRoute(path), null, `${path} must not be a legal route`);
      assert.equal(isLegalRoutePath(path), false, `${path} must not be a legal route`);
    }
    assert.equal(resolveLegalRoute(null), null);
    assert.equal(resolveLegalRoute(undefined), null);
  });

  it("keeps public legal pages indexable and settings legal pages noindex in every app state", async () => {
    const { resolvePageMeta } = await import("../utils/pageMeta");

    for (const appState of ["UNAUTHENTICATED", "READY", "OTHER"] as const) {
      assert.equal(resolvePageMeta("/privacy", appState, "dashboard").indexable, true);
      assert.equal(resolvePageMeta("/terms", appState, "dashboard").indexable, true);
      assert.match(resolvePageMeta("/privacy", appState, "dashboard").title, /Privacy Policy — OneDay/);
      assert.match(resolvePageMeta("/terms", appState, "dashboard").title, /Terms & Conditions — OneDay/);
      assert.equal(resolvePageMeta("/settings/privacy", appState, "settings").indexable, false);
      assert.equal(resolvePageMeta("/settings/terms", appState, "settings").indexable, false);
    }
  });
});
