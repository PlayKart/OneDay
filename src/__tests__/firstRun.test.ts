// Layout and theme guards for the first-run screens.
//
// A node test cannot measure layout, so this file checks the exact
// constraints that stop sideways scrolling (header, date field, min-width 0,
// overflow guards, long-answer box) and that the first-run screens use the
// app's dark system, with no light palette and no theme-color switching. The
// browser harness in harness/first-run.html reports the measured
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
const parental = source("../components/parental/ParentalAccessScreens.tsx");
const under18 = source("../components/parental/Under18ConfirmDialog.tsx");
const logo = source("../components/onboarding-firstrun/LogoProgressTile.tsx");
const firstRun = source("../components/onboarding-firstrun/FirstRun.tsx");
const button = source("../components/ui/Button.tsx");

const firstRunScreens: Array<[string, string]> = [
  ["OnboardingModal", modal],
  ["OnboardingTransition", transition],
  ["LandingScreen", landing],
  ["ConsentShell", consentShell],
  ["ParentalAccessScreens", parental],
  ["Under18ConfirmDialog", under18],
];

describe("First-run screens use the dark system", () => {
  it("wraps each first-run screen with the ol-firstrun class", () => {
    assert.match(modal, /className="ol-firstrun fixed inset-0 z-\[250\]/);
    assert.match(transition, /className="ol-firstrun fixed inset-0 z-\[300\]/);
    assert.match(landing, /className="ol-firstrun fixed inset-0 z-\[100\]/);
    assert.match(consentShell, /className="ol-firstrun min-h-\[100dvh\]/);
    assert.match(parental, /className="ol-firstrun min-h-\[100dvh\]/);
    assert.match(under18, /className="ol-firstrun fixed inset-0 z-\[300\]/);
  });

  it("keeps the dark palette in @theme", () => {
    assert.match(css, /--color-bg: #08090B;/);
    assert.match(css, /--color-surface: rgba\(245, 243, 239, 0\.06\);/);
    assert.match(css, /--color-text: #F5F3EF;/);
    assert.match(css, /--color-secondary: rgba\(245, 243, 239, 0\.64\);/);
    assert.match(css, /--color-accent: #FFC900;/);
  });

  it("has no light color overrides left", () => {
    assert.doesNotMatch(css, /\.ol-light/);
    assert.doesNotMatch(css, /6E6E73/);
    assert.doesNotMatch(css, /color-scheme: light/);
    assert.doesNotMatch(tokens, /lightColors/);
    for (const [name, file] of firstRunScreens) {
      assert.doesNotMatch(file, /ol-light/, name);
      assert.doesNotMatch(file, /lightColors/, name);
    }
  });

  it("does not switch the browser theme-color", () => {
    for (const [name, file] of firstRunScreens) {
      assert.doesNotMatch(file, /theme-color/, name);
      assert.doesNotMatch(file, /useLightThemeColor/, name);
    }
    assert.doesNotMatch(firstRun, /theme-color/);
  });

  it("uses the shared Button style, not a light pill", () => {
    assert.match(button, /primary: "bg-accent text-bg hover:bg-accent\/90 active:bg-accent\/80"/);
    assert.match(button, /secondary: "bg-surface text-text border border-line hover:bg-hover active:bg-hover"/);
    for (const [name, file] of firstRunScreens) {
      assert.doesNotMatch(file, /ol-primary/, name);
      assert.doesNotMatch(file, /ol-secondary/, name);
    }
  });

  it("gives fields and choices a dark surface with a 1px line", () => {
    assert.match(modal, /rounded-card w-full min-w-0 border border-line bg-surface px-4 py-3 text-28/);
    assert.match(modal, /dob-input h-12 min-w-0 w-full text-17 tabular-nums \[color-scheme:dark\]/);
    assert.match(modal, /isSelected \? "border-accent bg-surface text-text"/);
    assert.doesNotMatch(modal, /ol-field/);
    assert.doesNotMatch(modal, /ol-choice/);
  });
});

describe("No horizontal overflow at 320, 360 and 412px", () => {
  it("guards the page against sideways scrolling", () => {
    assert.match(css, /html,\nbody \{[^}]*overflow-x-hidden;/s);
    assert.match(css, /max-width: 100%;/);
  });

  it("keeps the native date field full width and able to shrink", () => {
    assert.match(modal, /<div className="min-w-0">\s*\{\/\* Native date field/);
    assert.match(modal, /type="date"/);
    assert.match(css, /\.ol-firstrun \.dob-input\[type="date"\] \{\n  width: 100%;\n  min-width: 0;\n  max-width: 100%;\n\}/);
    assert.doesNotMatch(modal, /grid-cols-\[1fr_1fr_1\.6fr\]/);
  });

  it("keeps the long-answer box at about four lines with no scrollbar", () => {
    assert.match(modal, /rows=\{4\}/);
    assert.match(modal, /rounded-card scrollbar-hide w-full border border-line bg-surface px-4 py-3 text-15/);
    assert.match(css, /\.scrollbar-hide::-webkit-scrollbar \{\n  display: none;/);
  });

  it("keeps the primary button above the keyboard", () => {
    assert.match(modal, /ol-viewport/);
    assert.match(css, /\.ol-firstrun \.ol-viewport \{\n  height: var\(--ol-vv, 100dvh\);/);
    assert.match(modal, /useVisualViewportHeight\(\)/);
    assert.match(firstRun, /export function useVisualViewportHeight/);
  });
});

describe("First-run layout", () => {
  it("keeps the logo in a fixed header on every step", () => {
    assert.match(
      modal,
      /shrink-0 flex flex-col items-center[^"]*">\s*<LogoProgressTile size=\{96\} progress=\{step \/ totalSteps\} \/>/
    );
    // The logo header comes before the one scroll area.
    assert.ok(modal.indexOf("progress={step / totalSteps}") < modal.indexOf("scrollbar-hide px-5"));
  });

  it("keeps the footer fixed below the scroll area", () => {
    assert.match(modal, /shrink-0 border-t border-line px-5 pb-\[calc\(1\.5rem\+env\(safe-area-inset-bottom\)\)\]/);
  });

  it("scrolls the whole step as one area, with no nested scroll boxes", () => {
    assert.equal((modal.match(/overflow-y-auto/g) || []).length, 1);
    assert.doesNotMatch(modal, /max-h-52/);
    assert.doesNotMatch(modal, /max-h-60/);
  });

  it("dims the page behind the sign-in sheet", () => {
    assert.match(landing, /className="ol-scrim absolute inset-0 backdrop-blur-md"/);
    assert.match(css, /\.ol-firstrun \.ol-scrim \{\n  background: rgba\(8, 9, 11, 0\.72\);/);
  });

  it("hides the page scrollbar while the sign-in sheet is open", () => {
    assert.match(css, /html\.ol-modal-open \{\n  overflow-y: hidden;/);
    assert.match(landing, /root\.classList\.add\("ol-modal-open"\)/);
    assert.match(landing, /root\.classList\.remove\("ol-modal-open"\)/);
  });
});

describe("Logo and progress", () => {
  it("keeps a black tile with a white rim, so it reads on the dark page", () => {
    assert.match(tokens, /tile: "#08090B"/);
    assert.match(tokens, /rim: "#F5F3EF"/);
    assert.match(logo, /rx="23" fill=\{iconColors\.rim\}/);
    assert.match(logo, /rx="20"\s+fill=\{iconColors\.tile\}/);
    // No dark drop shadow: on a black page only the rim separates the tile.
    assert.doesNotMatch(logo, /drop-shadow/);
  });

  it("draws the clipped white bar as the progress bar", () => {
    assert.match(logo, /L \$\{BAR_X \+ BAR_WIDTH\} \$\{BAR_Y \+ BAR_CUT\}/);
    assert.match(logo, /fill=\{iconColors\.bar\}/);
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
