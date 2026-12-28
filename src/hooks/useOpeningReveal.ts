// src/hooks/useOpeningReveal.ts

import { useSyncExternalStore } from "react";
import {
  getOpeningRevealSnapshot,
  isTodayMounted,
  subscribeOpeningReveal,
  type OpeningRevealSnapshot,
} from "../utils/openingReveal";

export function useOpeningRevealSnapshot(): OpeningRevealSnapshot {
  return useSyncExternalStore(
    subscribeOpeningReveal,
    getOpeningRevealSnapshot,
    getOpeningRevealSnapshot
  );
}

export function useTodayMounted(): boolean {
  return useSyncExternalStore(subscribeOpeningReveal, isTodayMounted, isTodayMounted);
}
