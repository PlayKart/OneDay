# OneDay design system

This file records the design brief for the `design/system` work. It is the
source of truth for colors, type, shape, motion, icons, layout, and copy.
Later phases must follow these rules and shrink
`design-migration-allowlist.json` as screens move to the system.

Dark only for the product, including the first-run screens. See "First-run
screens" below.

## First-run screens

The first-run screens use the dark palette, shape, motion and buttons below,
like every other screen. This section records only their layout. It covers:

- the login (sign-in) dialog on the landing screen
- the onboarding steps
- the transition screen
- the finish moment
- the child-side parental screens (consent request, invitation status, waiting,
ineligible, restricted, manual review, under-18 confirmation)

### Color and buttons

- No light palette. Colors come from the palette below and the dark tokens in
  `src/components/ui/tokens.ts`.
- Buttons come from the `Button` primitive: primary is a `#FFC900` fill with
  `#08090B` text, secondary is a low-opacity `#F5F3EF` surface fill with a 1px
  line.
- Fields and choices use `bg-surface` with a 1px line. A selected choice gets
  an accent border and the accent check mark. Chips keep the full radius.
- The date of birth is one native date field (`type="date"`), so the phone's
  own calendar opens. It keeps `color-scheme: dark`, so the calendar and the
  picker icon match the dark screen.
- The browser `theme-color` is `#08090B`. No screen changes it.

### Logo and progress

- The logo is the app icon as SVG: a black rounded square, a white rim, and a
  centred white vertical bar with the small clipped top-right corner. The page
  behind it is black, so the white rim is what keeps the tile clearly visible.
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
- At 320, 360 and 412px wide nothing scrolls sideways. The date field takes
  the full row width and can shrink: `min-width: 0` and `max-width: 100%`
  (`.dob-input` in `src/components/index.css`).
- The long-answer box is about four lines and shows no scrollbar.

### Scope and implementation

- The wrapper class `ol-firstrun` marks the first-run subtree. It adds no
  colors: only the dialog height, the scrim and the scrollbar rules.
- Brand mark colors live in `src/components/ui/tokens.ts` (`iconColors`). The
  layout rules live in the `.ol-firstrun` block of `src/components/index.css`.
- Logo: `src/components/onboarding-firstrun/LogoProgressTile.tsx`. Viewport
  height: `src/components/onboarding-firstrun/FirstRun.tsx`.
- The date of birth value, the age rules, the under-18 confirmation and the
  legal text are the same as before. Only the input changed, from three text
  fields back to one native date field.
- Behaviour, validation, API calls, minor and consent logic, and legal and
  consent text are unchanged by this theme.
- `src/__tests__/firstRun.test.ts` guards the dark palette, the layout and the
  overflow constraints. `harness/first-run.html` reports the measured
  `scrollWidth === clientWidth` result and serves screenshots.
- Screenshots at 360px live in `docs/design-review/`
  (`onboarding-dark-*-360.png`).

## Today screen

The Today screen (`src/components/screens/DashboardScreen.tsx`) and the habit
list (`src/components/HabitList.tsx`) use the dark tokens and Inter Tight.
The same habit rows appear on the Habits screen.

- One 22px side margin; every block aligns to it. Sections sit about 18px
  apart on an 8px internal spacing grid. Cards use a 24px radius and every tap
  target is at least 44px.
- Order: header (logo and title pill), date line and greeting, progress bar
  (with habits), mindset card, habits or starter suggestions, coach button,
  level and XP (with habits), then the tab bar.
- The header shows the logo on the left and the user's equipped title on the
  right in a small `#F5F3EF` tint pill with `#F5F3EF` text at 14px weight
  800. The title comes from `getEquippedTitle` and is shown in sentence case
  (`formatTitleDisplay`), for example "Newcomer". The pill is not shown when
  the user has no title. Long titles truncate with an ellipsis and never push
  the logo.
- The date (`#F5F3EF` at 64%, 14px) sits on its own line directly above the greeting
  on the same 22px side margin.
- The headline is the time-of-day greeting plus the first name, weight 800
  with tight spacing: greeting on line one, name on line two. The type scales
  from 32px to 52px so the greeting line fits on narrow phones. Long names
  step down to 28-36px and truncate with an ellipsis, never mid-word. The
  personalized message from `getPersonalizedGreeting` sits in the smaller line
  below, with a short progress line; when the message already states progress,
  it replaces the progress line.
- The mindset card is solid `#F5F3EF` with `#08090B` weight-800 text and comes from
  `/api/mindset`. It shows "OneDay AI" only when the response carries an
  explicit AI flag or AI source/provider. A plain string, a fallback or a cache
  without provenance stays unlabelled.
- Habit names are 18px weight 800. The 28px dot turns `#FFC900` with a `#08090B`
  check when done, and progress uses the same gold.
- Starter suggestions (Read 2 pages, Walk for 5 minutes) call the existing
  `addHabit` action. "Write your own" opens the create-habit sheet. The coach
  button opens the Coach tab.
- The parental allowlist hides the coach button, Coach tab, habits section or
  level row when the backend snapshot refuses that feature.
- Each habit row keeps menu, notes, edit, delete, undo, share, saving and error
  retry. Completion still plays one quiet scale pop on the dot (220ms) and
  respects reduced motion.
- States: loading (skeleton rows), error (sync failure with Try again), first
  day (starter suggestions), rest day, all done (check plus "All done for
today" and a full bar), frozen (freeze panel), and saving (spinner in the row
dot).
- The screen scrolls; content is never squeezed to fit. The bottom tab bar is
  solid `#08090B` with a 1px top line, Phosphor icons and visible labels
  (no blur).
- `harness/today.html?state=default|all-done|empty|rest|loading|error|frozen|saving`
renders the real screen and reports overflow. Add `&mock=1` for mocked mindset,
completion, undo and starter-habit calls. Optional: `&habits=0|1|4|10`,
`&longname=1`, `&longquote=1`, `&mindset=ai`, `&longtitle=1`, `&notitle=1`,
`&lock=coach|habits`. Screenshots
at 360px live in `docs/design-review/` (`today-*-360.png`).

## Habits screen

The Habits screen (`src/components/screens/HabitsScreen.tsx`) and the new
habit screen (`src/components/CreateHabitModal.tsx`) use the dark tokens and
Inter Tight. The bottom navigation is shared by every screen
(`src/components/MainLayout.tsx`): Today, Habits, Coach, Settings, text-only,
solid `#08090B`, 1px top line, Phosphor icon plus label on every tab, a pill
that glides to the active tab, safe-area aware,
with content padding so it never covers a screen.

- Header: "Your habits." in 40px weight 800 and a round 48px add button with
the product tour target `data-tour="add-habit-btn"`. Below it is the
Habits | Analytics switch.
- One card per habit: name, schedule and difficulty, a Notes button, the
current run number, and a Monday to Sunday strip from real completion history.
Done is an accent fill, today not done is an accent ring, past scheduled and
not done is grey, and not scheduled or upcoming is an outline.
- Tapping a card opens the edit modal with delete. Today's circle completes or
undoes the habit with the existing undo confirmation, saving spinner, error
line and frozen lock. Notes opens the note panel.
- Frozen: no freeze controls on this screen. Only one quiet line says habits
are paused, with a Settings link. The lock on completion stays.
- Analytics: done this week with a 7-day chart, longest run from the backend
longest streak, strongest weekday, and 30-day consistency per habit counting
only scheduled days and days since the habit was created. New users with no
completions see a plain "No analytics yet" state. The existing detailed trends
view stays under "Detailed trends".
- Note panel (`src/components/NotePanel.tsx`): grows out of the Notes button
into the middle half of the screen (25% to 75%), dims the rest, about 400ms
soft spring, fades only under reduced motion. Shows habit name, note, Edit (or
Add note when empty) and Close. Closes on backdrop tap, Escape and Android
Back. Focus is trapped and returned to the trigger; long notes scroll inside.
- New habit screen: Cancel, "What will you do?" name field with accent line,
How often (Every day, Weekdays, Weekends, My days), How hard (Easy, Medium,
Hard, Elite with XP), Why this matters, and "Start this habit". Icon, category
and colour stay under "Icon and category". Validation and the addHabit API
call are unchanged.
- `harness/habits.html?state=default|empty|frozen|analytics` renders the real
screen and reports overflow. Add `&panel=note|note-empty|new|analytics` to open
a panel or tab, and `&mock=1` for mocked API calls. Screenshots at 360px live
in `docs/design-review/` (`habits-*-360.png`).

## App opening

The app-opening animation (`src/components/AppOpeningLoader.tsx`) plays once
per page load. A tab switch never replays it, because the overlay sits above
the tabs and the page does not remount them.

- Black screen, the monolith tile centred and still: a black rounded square
  with the white bar.
- A 2px white line draws clockwise from the top centre around the tile and
  eases to 90%. It closes only when Today's data is ready. While loading it
  holds at 90%, which is the white rim of the tile.
- When the line closes, the tile comes toward the viewer: it scales until its
  black inside fills the screen, then Today enters in order: greeting, then
  mindset, then habits. The zoom and the entrance take about 700ms; a load
  that is ready at once ends in under a second.
- The overlay never waits for the mindset. The mindset card fills in on its own.
- After 8 seconds the line still holds and this line appears: "Waking up
  OneDay. This can take a minute." A backend failure does not stay here: the
  app shows the existing error screen with Retry.
- The app can open another screen instead of Today (landing, onboarding,
  intro, error). The overlay then fades out and never zooms.
- If the parental gate has not let Today mount within 1.5s of the data being
  ready, the overlay fades out, so a blocked account never waits on it and
  never sees Today. The gate keeps its own decision; the overlay only observes
  that Today mounted.
- Only `transform`, `opacity` and the SVG stroke animate. There is no glow, no
  shaded fill, no spinner and no new dependency.
- Reduced motion: the rim is already drawn and the tile simply fades, with no
  zoom. The Today blocks fade without the small rise.
- The line under the greeting never repeats the first name, because the name
  belongs to the headline (`stripNameFromMessage` in
  `src/utils/greetingUtils.ts`).
- `harness/opening.html?net=fast|mid|slow|blocked` runs the sequence without
  auth or a backend and reports its timings on `window.__opening`. Add
  `&zoomMs=1600` for a slower zoom when a review screenshot needs one. Frames
  at 390px live in `docs/design-review/` (`opening-*-390.png`).

## Palette

The palette replaces the old black/white/blue system. It is a 60/30/10 split:
60% background, 30% structure, 10% action.

| Role | Value |
| --- | --- |
| Background (60%) | `#08090B` |
| Structure (30%): text, lines, feature cards | `#F5F3EF` |
| Surface (low-opacity tint) | `rgba(245,243,239,.06)` |
| Lines | `rgba(245,243,239,.12)` |
| Hover / pressed fill | `rgba(245,243,239,.08)` |
| Secondary text | `rgba(245,243,239,.64)` (never below 14px) |
| Action accent (10%) | `#FFC900` |
| Text on gold | `#08090B` |
| Error red | `#FF453A` (errors and destructive actions only) |

No other hues.

- Gold `#FFC900` is only for what the user should tap, plus selected and done
  states: primary buttons, focus ring, links, progress fill, the completion
  dot. Never for decoration, never as a gradient, never for large areas.
- Text on gold is always `#08090B`. Never put `#F5F3EF` text on gold.
- Red `#FF453A` is only for errors and destructive actions.
- Contrast on `#08090B`: text `#F5F3EF` 18.0:1, secondary 64% 7.5:1, gold
  `#FFC900` 12.9:1, red `#FF453A` 5.9:1. `#08090B` on gold 12.9:1.
- XP, streaks, levels, and achievements use structure and gold only. Never
  green, cyan, rose, or other hues.
- Primary button: fill `#FFC900`, text `#08090B`.
- Secondary button: low-opacity `#F5F3EF` fill plus a 1px line.

## Type

- One family: Inter Tight from Google Fonts. Weights: 400, 500, 600, 700,
  800. The Today screen uses the `font-heavy` weight-800 token; the design
  rule test still blocks `font-black` and `font-extrabold` classes.
- Scale: 13 / 15 / 17 / 18 / 22 / 28 / 40 / 52 px.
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
- Landing page: scroll reveals rise in with a small stagger (`Reveal`), text
  links use an underline sweep (`.sweep-link`), and the primary start button
  and hero headline pull slightly toward the pointer. The magnetic pull runs
  only on fine-pointer devices and never under reduced motion
  (`src/hooks/useMagnetic.ts`).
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
- Every icon has a visible label next to it or an accessible name. No emoji
  in UI chrome. No Sparkles. No arrows in button labels. Carets only for
  list-row navigation.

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
