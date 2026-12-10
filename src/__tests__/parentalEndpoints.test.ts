import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import {
  CHILD_PARENTAL_PATHS,
  IMPLEMENTED_BACKEND_PATHS,
  PARENT_PORTAL_PATHS,
  childSummaryPath,
  correctionRequestPath,
  deleteChildPath,
  toPathShape,
  withdrawPath,
} from "../api/parentalEndpoints";
import {
  normalizeChildList,
  normalizeChildSummary,
  normalizeParentSession,
} from "../utils/parentConsent";

describe("Parental API contract · backend paths", () => {
  it("uses the child consent paths the backend mounts", () => {
    assert.equal(CHILD_PARENTAL_PATHS.status, "/api/parental-consent/status");
    assert.equal(CHILD_PARENTAL_PATHS.request, "/api/parental-consent/request");
    assert.equal(CHILD_PARENTAL_PATHS.resend, "/api/parental-consent/resend");
  });

  it("uses the parent portal paths the backend mounts", () => {
    assert.equal(PARENT_PORTAL_PATHS.invitationExchange, "/api/parent-portal/invitation/exchange");
    assert.equal(PARENT_PORTAL_PATHS.loginRequest, "/api/parent-portal/login/request");
    assert.equal(PARENT_PORTAL_PATHS.loginExchange, "/api/parent-portal/login/exchange");
    assert.equal(PARENT_PORTAL_PATHS.me, "/api/parent-portal/me");
    assert.equal(PARENT_PORTAL_PATHS.children, "/api/parent-portal/children");
    assert.equal(PARENT_PORTAL_PATHS.approve, "/api/parent-portal/consent/approve");
    assert.equal(PARENT_PORTAL_PATHS.decline, "/api/parent-portal/consent/decline");
    assert.equal(PARENT_PORTAL_PATHS.verificationStart, "/api/parent-portal/verification/start");
    assert.equal(PARENT_PORTAL_PATHS.logout, "/api/parent-portal/logout");
  });

  it("builds child-scoped paths that map onto the implemented routes", () => {
    const built = [
      childSummaryPath("child 1"),
      withdrawPath("child 1"),
      deleteChildPath("child 1"),
      correctionRequestPath("child 1"),
    ];
    for (const url of built) {
      assert.equal(url.includes("child%201"), true);
      assert.equal(IMPLEMENTED_BACKEND_PATHS.includes(toPathShape(url)), true, url);
    }
  });

  it("has no duplicate route shapes", () => {
    assert.equal(new Set(IMPLEMENTED_BACKEND_PATHS).size, IMPLEMENTED_BACKEND_PATHS.length);
  });
});

describe("Parental API contract · legacy paths removed", () => {
  it("no source file calls a retired parental path", () => {
    const retired = [
      "/api/parental/status",
      "/api/parental/consent/",
      "/api/parental/dob",
      "/api/parent/auth/",
      "/api/parent/session",
      "/api/parent/children",
      "/api/parent/invitation",
      "/api/parent/portal",
    ];

    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          if (entry === "__tests__") continue;
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(entry)) continue;
        const text = readFileSync(full, "utf8");
        for (const path of retired) {
          if (text.includes(path)) offenders.push(`${full}: ${path}`);
        }
      }
    };
    walk("src");

    assert.deepEqual(offenders, []);
  });
});

describe("Parental API contract · parent payload normalization", () => {
  it("reads a guardian session from an envelope or a bare object", () => {
    // The client unwraps `{ success, data }` before normalizing.
    const wrapped = normalizeParentSession({
      guardian: { id: "g_1", email: "guardian@example.com", expires_at: "2026-06-16T00:00:00.000Z" },
    });
    assert.equal(wrapped?.parentId, "g_1");
    assert.equal(wrapped?.email, "guardian@example.com");
    assert.equal(wrapped?.expiresAt, "2026-06-16T00:00:00.000Z");

    const bare = normalizeParentSession({ parentId: "p_2", email: "p@example.com" });
    assert.equal(bare?.parentId, "p_2");
    assert.equal(normalizeParentSession(null), null);
    assert.equal(normalizeParentSession({}), null);
  });

  it("normalizes the children list without inventing consent state", () => {
    const list = normalizeChildList({
      success: true,
      data: {
        children: [
          {
            childId: "c_1",
            displayName: "Sam",
            accountStatus: "active",
            consentStatus: "pending",
            createdAt: "2026-01-02T00:00:00.000Z",
            progress: { enabled: false, currentStreak: 12 },
          },
          { child_id: "c_2", display_name: "Alex", status: "restricted" },
          { displayName: "no id" },
        ],
      },
    });

    assert.equal(list.length, 2);
    assert.equal(list[0].childId, "c_1");
    assert.equal(list[0].consentStatus, "pending");
    assert.equal(list[0].progress?.enabled, false);
    assert.equal(list[0].verificationStatus, undefined);
    assert.equal(list[1].accountStatus, "restricted");
    // A bare "restricted" account status is not read as a consent decision.
    assert.equal(list[1].consentStatus, "unknown");
  });

  it("merges a summary payload over the list entry", () => {
    const summary = normalizeChildSummary({
      childId: "c_1",
      child: { displayName: "Sam", accountStatus: "active" },
      consent: { version: "2026-05", approved_at: "2026-05-02T00:00:00.000Z", verificationStatus: "verified" },
      progress: { enabled: true, totalHabits: 3, currentStreak: 7 },
      deletion: { status: "requested", requestedAt: "2026-05-03T00:00:00.000Z" },
    });

    assert.equal(summary?.childId, "c_1");
    assert.equal(summary?.consent?.version, "2026-05");
    assert.equal(summary?.verificationStatus, "verified");
    assert.equal(summary?.progress?.currentStreak, 7);
    assert.equal(summary?.deletion?.status, "requested");
  });
});
