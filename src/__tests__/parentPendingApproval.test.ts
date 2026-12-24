import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  PARENT_CHILD_QUERY_PARAM,
  consentReviewHref,
  getPendingApprovalCards,
  normalizeChildList,
  normalizeChildSummary,
  readDecisionPending,
} from "../utils/parentConsent";
import type { ParentChildSummary } from "../types/parental";

function child(overrides: Partial<ParentChildSummary> = {}): ParentChildSummary {
  return {
    childId: "c_1",
    displayName: "Sam",
    accountStatus: "active",
    consentStatus: "pending",
    createdAt: null,
    decisionPending: false,
    progress: null,
    deletion: null,
    consent: null,
    ...overrides,
  };
}

describe("Parent dashboard · decisionPending field", () => {
  it("keeps decisionPending from a normalized child summary", () => {
    const pending = normalizeChildSummary({
      childId: "c_1",
      displayName: "Sam",
      decisionPending: true,
    });
    assert.equal(pending?.decisionPending, true);

    const snake = normalizeChildSummary({
      child_id: "c_2",
      display_name: "Alex",
      decision_pending: true,
    });
    assert.equal(snake?.decisionPending, true);
  });

  it("defaults decisionPending to false when the backend omits it", () => {
    const missing = normalizeChildSummary({ childId: "c_1", displayName: "Sam" });
    assert.equal(missing?.decisionPending, false);
    assert.equal(readDecisionPending({ decisionPending: "yes" }), false);
    assert.equal(readDecisionPending({ decisionPending: "true" }), false);
    assert.equal(readDecisionPending(null), false);
  });

  it("keeps the flag per child in the children list", () => {
    const list = normalizeChildList({
      success: true,
      data: {
        children: [
          { childId: "c_1", displayName: "Sam", decisionPending: true },
          { childId: "c_2", displayName: "Alex", decisionPending: false },
        ],
      },
    });

    assert.equal(list.length, 2);
    assert.equal(list[0].decisionPending, true);
    assert.equal(list[1].decisionPending, false);
  });
});

describe("Parent dashboard · pending approval cards", () => {
  it("uses the query parameter name the consent screen reads", () => {
    assert.equal(PARENT_CHILD_QUERY_PARAM, "child");
    assert.equal(consentReviewHref("c_1"), "/parent/consent?child=c_1");
    assert.equal(consentReviewHref("c 1"), "/parent/consent?child=c%201");

    const portal = readFileSync("src/components/parent/ParentPortal.tsx", "utf8");
    assert.equal(portal.includes('get("child")'), true, "consent screen reads ?child=");
  });

  it("builds one card per pending child and skips the others", () => {
    const cards = getPendingApprovalCards([
      child({ childId: "c_1", displayName: "Sam", decisionPending: true }),
      child({ childId: "c_2", displayName: "Alex", decisionPending: false }),
      child({ childId: "c_3", displayName: "Riya", decisionPending: true }),
    ]);

    assert.equal(cards.length, 2);
    assert.deepEqual(cards[0], {
      childId: "c_1",
      displayName: "Sam",
      message: "Sam is waiting for your approval",
      href: "/parent/consent?child=c_1",
    });
    assert.deepEqual(cards[1], {
      childId: "c_3",
      displayName: "Riya",
      message: "Riya is waiting for your approval",
      href: "/parent/consent?child=c_3",
    });
  });

  it("shows no card when no child is pending", () => {
    assert.deepEqual(
      getPendingApprovalCards([child({ decisionPending: false })]),
      []
    );
    assert.deepEqual(getPendingApprovalCards(null), []);
  });
});

describe("Parent dashboard · pending child rendering", () => {
  const source = readFileSync("src/components/parent/ParentDashboard.tsx", "utf8");

  it("shows the review button that opens the consent screen", () => {
    assert.equal(source.includes("Review and approve"), true);
    assert.equal(source.includes("consentReviewHref(childId)"), true);
    assert.equal(source.includes("openConsentReview(card.childId)"), true);
  });

  it("replaces the account and consent badges with a waiting label", () => {
    assert.match(source, /selected\.decisionPending \?[\s\S]*label="Waiting for approval"/);
  });

  it("hides the consent version and approval date rows for a pending child", () => {
    assert.match(
      source,
      /\{!selected\.decisionPending && \([\s\S]*Current consent version[\s\S]*Approval date/
    );
  });
});
