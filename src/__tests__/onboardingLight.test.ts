// Layout guards for the light first-run screens.
//
// A node test cannot measure layout, so this file checks the exact
// constraints that stop sideways scrolling (header, date grid, min-width 0,
// overflow guards, long-answer box) and the scoped light theme. The browser
// harness in harness/onboarding-light.html reports the measured
// scrollWidth === clientWidth result at 320, 360 and 412px.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const modal = source("../components/OnboardingModal.tsx");
const css = source("../components/index.css");
const tokens = source("../components/ui/tokens.ts");
const landing = source("../components/screens/LandingScreen.tsx");
const transition = source("../components/OnboardingTransition.tsx");
const consentShell = source("../components/parental/ConsentShell.tsx");
const under18 = source("../components/parental/Under18ConfirmDialog.tsx");
const logo = source("../components/onboarding-light/LogoProgressTile.tsx");

describe("Light first-run theme is scoped", () => {
  it("wraps each first-run screen with the ol-light class", () => {
    assert.match(modal, /className="ol-light fixed inset-0 z-\[250\]/);
    assert.match(transition, /className="ol-light fixed inset-0 z-\[300\]/);
    assert.match(landing, /className="ol-light fixed inset-0 z-\[100\]/);
    assert.match(consentShell, /className="ol-light min-h-\[100dvh\]/);
    assert.match(under18, /className="ol-light fixed inset-0 z-\[300\]/);
  });

  it("does not change the dark app palette globally", () => {
    assert.match(css, /--color-bg: #000000;/);
    // The light values only appear inside the .ol-light block.
    const lightBlock = css.slice(css.indexOf(".ol-light {"));
    assert.match(lightBlock, /--color-bg: #F5F5F7;/);
    assert.match(lightBlock, /--color-surface: #FFFFFF;/);
    assert.match(lightBlock, /--color-text: #1D1D1F;/);
    assert.match(lightBlock, /--color-secondary: #6E6E73;/);
    assert.match(lightBlock, /--color-placeholder: #AAAAAA;/);
    assert.match(lightBlock, /--color-accent: #007AFF;/);
  });

  it("keeps #AAAAAA for placeholders and lines only", () => {
    assert.match(css, /\.ol-light ::placeholder \{\n  color: var\(--color-placeholder\);/);
    assert.doesNotMatch(css, /--color-secondary: #AAAAAA;\n\s*--color-placeholder/);
  });

  it("makes the primary button a full-width #007AFF pill with white 19px bold text", () => {
    const rule = css.slice(css.indexOf('.ol-light button[data-variant="primary"]'));
    assert.match(rule, /width: 100%;/);
    assert.match(rule, /background: var\(--color-accent\);/);
    assert.match(rule, /color: #FFFFFF;/);
    assert.match(rule, /font-size: 19px;/);
    assert.match(rule, /font-weight: 700;/);
    assert.match(rule, /border-radius: 9999px;/);
  });

  it("gives fields and choices white surfaces, 16px radius and no hard border", () => {
    assert.match(css, /\.ol-light \.ol-field \{[^}]*border: 0;[^}]*border-radius: 16px;/s);
    assert.match(css, /\.ol-light \.ol-choice \{[^}]*border: 0;[^}]*border-radius: 16px;/s);
  });

  it("exposes the light tokens for the theme-color meta tag", () => {
    assert.match(tokens, /export const lightColors = \{/);
    assert.match(tokens, /bg: "#F5F5F7"/);
  });
});

describe("No horizontal overflow at 320, 360 and 412px", () => {
  it("guards the page against sideways scrolling", () => {
    assert.match(css, /html,\nbody \{[^}]*overflow-x-hidden;/s);
    assert.match(css, /max-width: 100%;/);
  });

  it("puts the three date fields in a shrinking 1fr 1fr 1.6fr grid", () => {
    assert.match(modal, /className="grid grid-cols-\[1fr_1fr_1\.6fr\] gap-2"/);
    assert.equal((modal.match(/ol-field w-full min-w-0 px-2 py-3 text-22/g) || []).length, 3);
    assert.doesNotMatch(modal, /className="w-20 bg-surface/);
    assert.doesNotMatch(modal, /className="w-24 bg-surface/);
  });

  it("keeps the long-answer box at about four lines with no scrollbar", () => {
    assert.match(modal, /rows=\{4\}/);
    assert.match(modal, /ol-field scrollbar-hide w-full px-4 py-3 text-15/);
    assert.match(css, /\.ol-light textarea\.scrollbar-hide::-webkit-scrollbar \{\n  display: none;/);
  });

  it("keeps the primary button above the keyboard", () => {
    assert.match(modal, /ol-viewport/);
    assert.match(css, /\.ol-light \.ol-viewport \{\n  height: var\(--ol-vv, 100dvh\);/);
    assert.match(modal, /useVisualViewportHeight\(\)/);
  });
});

describe("First-run polish", () => {
  it("keeps the logo in a fixed header on every step", () => {
    assert.match(
      modal,
      /shrink-0 flex flex-col items-center[^"]*">\s*<LogoProgressTile size=\{96\} progress=\{step \/ totalSteps\} \/>/
    );
    // The logo header comes before the one scroll area.
    assert.ok(modal.indexOf("progress={step / totalSteps}") < modal.indexOf("scrollbar-hide px-5"));
  });

  it("scrolls the whole step as one area, with no nested scroll boxes", () => {
    assert.equal((modal.match(/overflow-y-auto/g) || []).length, 1);
    assert.doesNotMatch(modal, /max-h-52/);
    assert.doesNotMatch(modal, /max-h-60/);
  });

  it("dims the page behind the sign-in sheet", () => {
    assert.match(landing, /className="ol-scrim absolute inset-0 backdrop-blur-md"/);
    assert.match(css, /\.ol-light \.ol-scrim \{\n  background: rgba\(0, 0, 0, 0\.36\);/);
  });

  it("hides the page scrollbar while the sign-in sheet is open", () => {
    assert.match(css, /html\.ol-modal-open \{\n  overflow-y: hidden;/);
    assert.match(landing, /root\.classList\.add\("ol-modal-open"\)/);
    assert.match(landing, /root\.classList\.remove\("ol-modal-open"\)/);
  });
});

describe("Logo and progress", () => {
  it("draws the app icon as SVG: black tile, white rim, clipped white bar", () => {
    assert.match(logo, /<svg/);
    assert.match(logo, /rx="23"\s+fill=\{iconColors\.rim\}/);
    assert.match(logo, /rx="20"\s+fill=\{iconColors\.tile\}/);
    assert.match(logo, /L \$\{BAR_X \+ BAR_WIDTH\} \$\{BAR_Y \+ BAR_CUT\}/);
    assert.match(logo, /drop-shadow/);
  });

  it("shows the logo centred at 96px and fills the bar with each step", () => {
    assert.match(modal, /<LogoProgressTile size=\{96\} progress=\{step \/ totalSteps\} \/>/);
    assert.match(modal, /<LogoProgressTile size=\{96\} progress=\{1\} \/>/);
  });

  it("scales the tile at finish, then shows Day 1", () => {
    assert.match(modal, /animate=\{\{ scale: phase >= 1 \? 1\.1 : 1 \}\}/);
    assert.match(modal, /Day 1/);
  });
});
