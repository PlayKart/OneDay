// src/utils/openingReveal.ts
//
// Small external store that coordinates the app-opening animation with the
// Today screen. The opening overlay advances the stage; Today's blocks listen
// and enter in order: greeting, then mindset, then habits.
//
// The sequence runs at most once per page load. A tab switch never re-runs it,
// because the overlay lives above the tabs and the stage is reset to its
// finished value when the sequence ends.

export type OpeningRevealStage = 0 | 1 | 2 | 3;

export interface OpeningRevealSnapshot {
  /** True only while the opening sequence is still emerging. */
  active: boolean;
  /** 0 nothing shown yet, 1 greeting, 2 mindset, 3 habits. */
  stage: OpeningRevealStage;
}

let snapshot: OpeningRevealSnapshot = { active: false, stage: 0 };
let todayMounted = false;
let sequenceRan = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeOpeningReveal(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOpeningRevealSnapshot(): OpeningRevealSnapshot {
  return snapshot;
}

export function isTodayMounted(): boolean {
  return todayMounted;
}

/** True when the opening sequence already played in this page load. */
export function openingSequenceRan(): boolean {
  return sequenceRan;
}

/**
 * Marks the start of the sequence. Safe to call twice (React Strict Mode runs
 * mount effects twice): the second call does nothing.
 */
export function startOpeningReveal(): void {
  if (sequenceRan) return;
  sequenceRan = true;
  todayMounted = false;
  snapshot = { active: true, stage: 0 };
  emit();
}

export function advanceOpeningReveal(stage: OpeningRevealStage): void {
  if (!snapshot.active || stage <= snapshot.stage) return;
  snapshot = { active: true, stage };
  emit();
}

/** Ends the sequence: every block is visible and no later mount animates. */
export function finishOpeningReveal(): void {
  todayMounted = true;
  if (!snapshot.active && snapshot.stage === 3) return;
  snapshot = { active: false, stage: 3 };
  emit();
}

/** Called by the protected app when Today really mounts (gate allowed). */
export function markTodayMounted(): void {
  if (todayMounted) return;
  todayMounted = true;
  emit();
}
