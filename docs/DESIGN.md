# OneDay design system

This file records the design brief for the `design/system` work. It is the
source of truth for colors, type, shape, motion, icons, layout, and copy.
Later phases must follow these rules and shrink
`design-migration-allowlist.json` as screens move to the system.

Dark only. There is no light theme.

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
