# OneDay design system

This file records the design brief for the `design/system` work. It is the
source of truth for colors, type, shape, motion, icons, layout, and copy.
Later phases must follow these rules and shrink
`design-migration-allowlist.json` as screens move to the system.

Dark only for the product. There is one light theme, and it is confined to the
first-run screens. See "First-run light theme" below.

## First-run light theme

This section overrides the palette, shape, motion and layout rules below for
these screens only:

- the login (sign-in) dialog on the landing screen
- the onboarding steps
- the transition screen
- the finish moment
- the child-side parental screens (consent request, invitation status, waiting,
ineligible, restricted, manual review, under-18 confirmation)

Every other screen keeps the dark system.

### Palette

| Role | Value |
| --- | --- |
| Page | `#F5F5F7` |
| Surface | `#FFFFFF` |
| Text | `#1D1D1F` |
| Secondary text | `#6E6E73` |
| Placeholders, lines | `#AAAAAA` |
| Accent | `#007AFF` |

- `#AAAAAA` is only for placeholders and lines. Never for body text.
- Primary button: full-width `#007AFF` pill, white 19px bold label.
- Fields and choices: white, 16px radius, a very soft shadow and no hard
  border. Selected choices get a 2px `#007AFF` ring instead of a border.
- The browser `theme-color` is set to `#F5F5F7` while a light screen is shown
  and restored when it closes.

### Logo and progress

- The logo is the app icon as SVG: a black rounded square, a white rim, a soft
  shadow, and a centred white vertical bar with the small clipped top-right
  corner.
- It sits centred in a fixed, compact header above the scrolling content, at
  the same height on every step (about 96px). The header is small enough to
  stay usable while the on-screen keyboard is open.
- The bar inside the tile is the progress bar. It starts as a faint outline and
  fills from the bottom in white, one seventh per step.
- At finish the tile scales up gently, then "Day 1" appears.

### Layout

- Logo, then title and helper, then the answer: one centred group, vertically
  balanced, with no large empty gap.
- The primary button stays visible above the on-screen keyboard. The dialog
  follows the visual viewport height, and the content scrolls under a fixed
  footer.
- Each step scrolls as one area, below the fixed logo header and above the
  fixed footer. There are no nested scroll boxes, so a selected chip's ring is
  never clipped.
- The sign-in sheet dims the page behind it with a dark scrim. The page
  scrollbar is hidden while the sheet is open, so no dark strip shows at the
  right edge.
- At 320, 360 and 412px wide nothing scrolls sideways. The date fields shrink:
  `min-width: 0` and a `1fr 1fr 1.6fr` grid.
- The long-answer box is about four lines and shows no scrollbar.

### Scope and implementation

- The theme is scoped by the wrapper class `ol-light`. It overrides the color
  CSS variables for its subtree only, so the dark app is unchanged.
- Light color values live in `src/components/ui/tokens.ts` (`lightColors`,
  `iconColors`) and in the `.ol-light` block of `src/components/index.css`.
- Logo: `src/components/onboarding-light/LogoProgressTile.tsx`. Theme, theme
  color and viewport height: `src/components/onboarding-light/OnboardingLight.tsx`.
- Behaviour, validation, API calls, minor and consent logic, and legal and
  consent text are unchanged by this theme.
- `src/__tests__/onboardingLight.test.ts` guards the scoping and the overflow
  constraints. `harness/onboarding-light.html` reports the measured
  `scrollWidth === clientWidth` result and serves screenshots.
- Screenshots at 360px live in `docs/design-review/`
  (`onboarding-light-*-360.png`).

## Palette

| Role | Value |
| --- | --- |
| Background | `#000000` |
| Surface | `#1D1D1F` |
| Text | `#F5F5F7` |
| Secondary text | `#AAAAAA` (never below 14px) |
| Accent | `#007AFF` |
| Lines | `rgba(245,245,247,.10)` |
| Hover / pressed fill | `rgba(245,245,247,.06)` |
| Error red | `#FF453A` (errors and destructive actions only) |

No other hues.

- Accent is only for: completed or selected state, focus ring, links, and
  progress fill. Never for decoration. Never as a gradient.
- `#007AFF` is used as text only on `#000000`. On `#1D1D1F` it fails contrast
  for small text, so links there use `#F5F5F7` with an underline.
- XP, streaks, levels, and achievements use white and accent only. Never gold,
  green, cyan, or rose.
- Primary button: fill `#F5F5F7`, text `#1D1D1F`.
- Secondary button: fill `#1D1D1F` plus a 1px line.

## Type

- One family: Geist from Google Fonts (verified to exist on Google Fonts;
  fallback was Instrument Sans). Weights: 400, 500, 600 only. No
  `font-black` and no `font-extrabold`.
- Scale: 13 / 15 / 17 / 22 / 28 / 40 px.
- Numbers use tabular figures (`tabular-nums`).
- Sentence case everywhere. No uppercase or letter-spaced labels.
- No monospace except real code or IDs.
- Eyebrows only when they carry information, for example "Step 2 of 6".

## Shape

- Radius 10px for inputs and buttons, 16px for cards, 24px for sheets and
  modals. Full radius only for chips and avatars.
- No drop shadows or glows. Separate layers with 1px lines and surface color.
- `backdrop-blur` only on the sticky tab bar and the modal scrim.

## Motion

- One orchestrated moment: completing a habit (blue fill plus number change).
- Everything else only answers a user action, about 200ms, ease-out.
- No entrance fade-slide per section, no hover scale, no looping or animated
  arrows.
- Respect reduced motion.
- Exception: the first-run onboarding flow is a crafted setup moment. It may
  use one shared spring for screen transitions (forward and back feel different
  directions), a staggered title-then-content entrance of about 300ms, a
  filling progress bar, light `navigator.vibrate` on selection and completion
  where supported, and a short finish moment (bar fills, turns white, settles
  into the logo, then "Day 1" in 40px with the user's name). Reduced motion
  falls back to simple fades with no vibration. These moments are confined to
  onboarding and do not spread to other screens.

## Icons

- One set: Phosphor, regular weight, via `@phosphor-icons/react`.
- Icons only where an icon beats a word. No Sparkles. No arrows in button
  labels. Chevrons only for list-row navigation.

## Layout

- Left-aligned. One column on mobile. Maximum 65 characters per line. 8px
  grid.
- Exception: onboarding may centre its content vertically on tall phones to
  avoid large dead space, while keeping the primary button above the keyboard.
- A list is a list with dividers, not a card per item.
- No 3-up feature cards, bento grids, checkmark bullet lists, dot grids,
  radial orbs, or glowing cards.
- Product demos must use real app components.
- Signature element: the Today screen leads with the date and "n of m done"
  in large type; each habit's dot turns blue when done. Keep everything around
  it quiet.

## Copy

- Plain, sentence case, the user's words.
- A call to action says what happens, for example "Save changes".
- Errors say what happened and how to fix it. No apology and no "oops".
- No emoji in UI chrome.
- Banned words: journey, fuel, champion, unbreakable, unlock, elevate.
- Also banned: em dashes in UI copy, "it's not X, it's Y" phrasing, coloured
  side borders on cards, fake testimonials or made-up numbers, terminal-window
  mockups, pricing tiers, neon and pastel colours.
- Never change legal or consent text (Terms, Privacy, parental consent
  notice). The backend hashes the parental consent notice.

## Implementation

- Tokens live in `src/components/index.css` (`@theme` and CSS variables) and
  `src/components/ui/tokens.ts`. These are the only files allowed to hold raw
  hex values.
- Primitives live in `src/components/ui`: Button, Input, Surface, Chip,
  ProgressBar, Sheet, Toast, Skeleton.
- `src/__tests__/designRules.test.ts` scans `src` and fails on uppercase,
  `tracking-*`, gradients, `shadow-*`, `hover:scale`, Sparkles, `font-black`
  and `font-extrabold`, colored Tailwind classes, and raw hex outside the
  token files.
- Files that still violate the rules are listed in
  `design-migration-allowlist.json`. The list must shrink in later phases.
  The test fails if an allowlisted file no longer has violations, so the
  entry must be removed.
- This phase does not rewrite screens. It only adds the system, tokens,
  primitives, the rule test, and the migration allowlist.
