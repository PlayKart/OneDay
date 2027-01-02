// src/utils/tourEvents.ts
// Small event bridge between the product tour and the real screens.
// The tour never writes to the server. "Example" content lives only while the
// tour is active and is removed when the tour ends.

export const TOUR_STATE_EVENT = "oneday:tour-state";
export const TOUR_REPLAY_EVENT = "oneday:replay-tour";

export type TourStepId =
  | "today"
  | "habits"
  | "add-habit"
  | "notes"
  | "analytics"
  | "coach"
  | "settings";

export interface TourStateDetail {
  active: boolean;
  stepId: TourStepId | null;
  example: boolean;
}

let lastTourState: TourStateDetail | null = null;

export function dispatchTourState(detail: TourStateDetail): void {
  lastTourState = detail;
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<TourStateDetail>(TOUR_STATE_EVENT, { detail }));
}

export function subscribeTourState(handler: (detail: TourStateDetail) => void): () => void {
  if (typeof window === "undefined") return () => {};
  // Screens mount after the tour changes tab, so replay the latest state.
  if (lastTourState) handler(lastTourState);
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<TourStateDetail>).detail;
    if (detail) handler(detail);
  };
  window.addEventListener(TOUR_STATE_EVENT, listener);
  return () => window.removeEventListener(TOUR_STATE_EVENT, listener);
}

export function dispatchReplayTour(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(TOUR_REPLAY_EVENT));
}

export function subscribeReplayTour(handler: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(TOUR_REPLAY_EVENT, handler);
  return () => window.removeEventListener(TOUR_REPLAY_EVENT, handler);
}
