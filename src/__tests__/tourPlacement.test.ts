import { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("Tour placement", async () => {
  const { computeTourPlacement, isSmallPhone, rectsOverlap } = await import("../utils/tourPlacement");

  it("places tooltip below when space below is enough", () => {
    const rect = { top: 100, left: 50, width: 200, height: 60, bottom: 160, right: 250 };
    const vp = { width: 1080, height: 800 };
    const p = computeTourPlacement(rect, vp, 300, 100);
    assert.equal(p.placement, "bottom");
    assert.ok(p.top >= rect.bottom);
  });

  it("places tooltip above when space below is insufficient", () => {
    const rect = { top: 600, left: 50, width: 200, height: 60, bottom: 660, right: 250 };
    const vp = { width: 1080, height: 700 };
    const p = computeTourPlacement(rect, vp, 300, 100);
    assert.equal(p.placement, "top");
    assert.ok(p.top + 100 <= rect.top);
  });

  it("never overlaps spotlighted element (top/bottom)", () => {
    const rect = { top: 200, left: 100, width: 200, height: 80, bottom: 280, right: 300 };
    const vp = { width: 1080, height: 800 };
    const p = computeTourPlacement(rect, vp, 280, 90);
    const tooltip = { top: p.top, left: p.left, width: p.width, height: 90 };
    const spot = { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
    assert.equal(rectsOverlap(tooltip, spot), false);
  });

  it("uses bottom sheet on small phones under 25% height", () => {
    const rect = { top: 100, left: 10, width: 200, height: 60, bottom: 160, right: 210 };
    const vp = { width: 390, height: 844 };
    const p = computeTourPlacement(rect, vp, 300, 100);
    assert.equal(p.placement, "sheet");
    assert.ok((p.height || 0) <= Math.floor(vp.height * 0.25));
    assert.ok(isSmallPhone(vp.width));
  });

  it("clamps tooltip horizontally within viewport", () => {
    const rect = { top: 100, left: 5, width: 50, height: 40, bottom: 140, right: 55 };
    const vp = { width: 1080, height: 800 };
    const p = computeTourPlacement(rect, vp, 320, 90);
    assert.ok(p.left >= 12);
    assert.ok(p.left + p.width <= vp.width - 12);
  });
});
