// src/components/ProductTour.tsx
//
// Interactive walkthrough over the real screens. It shows each screen loaded,
// dims the rest, spotlights one element and places a short card that never
// covers the spotlight. New accounts see clearly marked "Example" content that
// is held in local state only and removed when the tour ends.

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useLayoutEffect,
} from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "motion/react";
import { CaretLeft, CaretRight, X } from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import {
  dispatchTourState,
  subscribeReplayTour,
  type TourStepId,
} from "../utils/tourEvents";

const TOUR_VERSION = "v3";
export const getTourStorageKey = (userId: string) => `oneday_tour_completed_${TOUR_VERSION}_${userId}`;
export const getLegacyIntroKey = (userId: string) => `oneday_intro_seen_${userId}`;
export const getNewlyOnboardedKey = (userId: string) => `oneday_newly_onboarded_${userId}`;

type TourTab = "dashboard" | "habits" | "coach" | "settings";

export interface TourStep {
  id: TourStepId;
  tab: TourTab;
  targetSelector: string;
  title: string;
  description: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "today",
    tab: "dashboard",
    targetSelector: '[data-tour="today-greeting"]',
    title: "Today",
    description: "See what is planned for today.",
  },
  {
    id: "habits",
    tab: "habits",
    targetSelector: '[data-tour="habits-header"]',
    title: "Habits",
    description: "All your habits live here.",
  },
  {
    id: "add-habit",
    tab: "habits",
    targetSelector: '[data-tour="create-habit-name-field"]',
    title: "Add a habit",
    description: "Name it, choose its days and save.",
  },
  {
    id: "notes",
    tab: "habits",
    targetSelector: '[data-tour="note-panel-title"]',
    title: "Notes",
    description: "Keep a private note for a habit.",
  },
  {
    id: "analytics",
    tab: "habits",
    targetSelector: '[data-tour="analytics-summary"]',
    title: "Analytics",
    description: "See your consistency over time.",
  },
  {
    id: "coach",
    tab: "coach",
    targetSelector: '[data-tour="coach-input-area"]',
    title: "Coach",
    description: "Ask your coach for a plan.",
  },
  {
    id: "settings",
    tab: "settings",
    targetSelector: '[data-tour="settings-profile-card"]',
    title: "Settings",
    description: "Your profile and data live here. Replay this tour any time.",
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

function toRect(r: DOMRect): Rect {
  return {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
    bottom: r.bottom,
    right: r.right,
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface ProductTourProps {
  onComplete?: () => void;
}

export function ProductTour({ onComplete }: ProductTourProps) {
  const { user, firebaseUser, activeTab, setActiveTab, habits } = useStore();
  const userId = firebaseUser?.uid || user?.id || "";
  const reduceMotion = useReducedMotion();

  const hasData = Array.isArray(habits) && habits.length > 0;
  const example = !hasData;

  const [isEligible, setIsEligible] = useState<boolean>(() => {
    if (!userId) return false;
    try {
      if (localStorage.getItem(getTourStorageKey(userId)) === "true") return false;
      const hasSeenOldIntro =
        localStorage.getItem(getLegacyIntroKey(userId)) === "true" ||
        user?.hasSeenAppIntroduction === true;
      const isExplicitlyNewlyOnboarded =
        sessionStorage.getItem(getNewlyOnboardedKey(userId)) === "true" ||
        localStorage.getItem(getNewlyOnboardedKey(userId)) === "true";
      if (hasSeenOldIntro && !isExplicitlyNewlyOnboarded) {
        localStorage.setItem(getTourStorageKey(userId), "true");
        return false;
      }
      const hasHistory =
        hasData || (user?.streak ?? 0) > 0 || (user?.xp ?? 0) > 100;
      if (hasHistory && !isExplicitlyNewlyOnboarded) {
        localStorage.setItem(getTourStorageKey(userId), "true");
        return false;
      }
      return isExplicitlyNewlyOnboarded || !hasSeenOldIntro;
    } catch (_) {
      return false;
    }
  });

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  const cardRef = useRef<HTMLDivElement>(null);
  const stepIndexRef = useRef(0);
  stepIndexRef.current = currentStepIndex;
  const eligibleRef = useRef(false);
  eligibleRef.current = isEligible;
  const ignoringPopRef = useRef(false);
  const markerPushedRef = useRef(false);

  const step = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];
  const stepRef = useRef(step);
  stepRef.current = step;

  const clearMarkerOnHistory = useCallback(() => {
    try {
      if (typeof window !== "undefined" && (window.history.state as any)?.__onedayTour) {
        ignoringPopRef.current = true;
        window.history.back();
        window.setTimeout(() => {
          ignoringPopRef.current = false;
        }, 60);
      }
    } catch (_) {}
    markerPushedRef.current = false;
  }, []);

  const handleFinishTour = useCallback(
    (markerAlreadyConsumed = false) => {
      if (userId) {
        try {
          localStorage.setItem(getTourStorageKey(userId), "true");
          localStorage.setItem(getLegacyIntroKey(userId), "true");
          sessionStorage.removeItem(getNewlyOnboardedKey(userId));
          localStorage.removeItem(getNewlyOnboardedKey(userId));
        } catch (_) {}
      }
      setIsEligible(false);
      setReady(false);
      setRect(null);
      dispatchTourState({ active: false, stepId: null, example: false });
      if (!markerAlreadyConsumed) clearMarkerOnHistory();
      setActiveTab("dashboard");
      if (onComplete) onComplete();
    },
    [userId, setActiveTab, onComplete, clearMarkerOnHistory]
  );

  const handleNext = useCallback(() => {
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    } else {
      handleFinishTour();
    }
  }, [currentStepIndex, handleFinishTour]);

  const handleBack = useCallback(() => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  }, [currentStepIndex]);

  // Replay from Settings.
  useEffect(() => {
    return subscribeReplayTour(() => {
      setCurrentStepIndex(0);
      setReady(false);
      setRect(null);
      setIsEligible(true);
    });
  }, []);

  // Let screens know which real state to show (add habit, notes, analytics).
  useEffect(() => {
    if (!isEligible) return;
    dispatchTourState({ active: true, stepId: step.id, example });
  }, [isEligible, step.id, example]);

  // Remove example content and close tour-opened panels when the tour unmounts.
  useEffect(() => {
    return () => {
      dispatchTourState({ active: false, stepId: null, example: false });
    };
  }, []);

  // Escape skips the tour.
  useEffect(() => {
    if (!isEligible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        handleFinishTour();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isEligible, handleFinishTour]);

  // Android Back goes to the previous step.
  useEffect(() => {
    if (!isEligible) return;
    try {
      if (!(window.history.state as any)?.__onedayTour) {
        window.history.pushState({ ...(window.history.state || {}), __onedayTour: true }, "");
        markerPushedRef.current = true;
      }
    } catch (_) {}

    const handlePopState = () => {
      if (ignoringPopRef.current) return;
      if (!eligibleRef.current) return;
      if (stepIndexRef.current > 0) {
        setCurrentStepIndex(stepIndexRef.current - 1);
        try {
          window.history.pushState({ ...(window.history.state || {}), __onedayTour: true }, "");
          markerPushedRef.current = true;
        } catch (_) {}
      } else {
        handleFinishTour(true);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isEligible, handleFinishTour]);

  // Navigate to the real screen and wait until it has loaded before measuring.
  useEffect(() => {
    if (!isEligible) return;
    let cancelled = false;
    setReady(false);
    setRect(null);
    setPosition(null);

    if (step.tab && activeTab !== step.tab) {
      setActiveTab(step.tab);
      return;
    }

    const run = async () => {
      for (let attempt = 0; attempt < 100; attempt++) {
        if (cancelled) return;
        const state = useStore.getState();
        const opening = document.querySelector("[data-opening-state]");
        if (state.loading || !state.profileSynced || opening) {
          await wait(80);
          continue;
        }
        const el = document.querySelector(step.targetSelector) as HTMLElement | null;
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            try {
              el.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
                block: "start",
                inline: "nearest",
              });
            } catch (_) {}
            await wait(reduceMotion ? 60 : 300);
            if (cancelled) return;
            const r2 = el.getBoundingClientRect();
            if (r2.width > 0 && r2.height > 0) {
              setRect(toRect(r2));
              setReady(true);
              return;
            }
          }
        }
        await wait(80);
      }
      if (!cancelled) setReady(true);
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [isEligible, currentStepIndex, activeTab, setActiveTab, reduceMotion, step.tab, step.targetSelector]);

  // Keep the spotlight on the target when the page or viewport changes.
  useEffect(() => {
    if (!isEligible || !ready) return;
    const update = () => {
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setRect(toRect(r));
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [isEligible, ready, step.targetSelector]);

  // Measure the card so placement never covers the spotlight or clips text.
  useLayoutEffect(() => {
    if (!isEligible || !ready) return;
    const el = cardRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) setCardHeight(h);
    };
    measure();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(el);
    }
    return () => {
      if (observer) observer.disconnect();
    };
  }, [isEligible, ready, currentStepIndex, rect]);

  useLayoutEffect(() => {
    if (!isEligible || !ready) return;
    const update = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cardW = Math.min(vw - 24, 340);
      const h = cardHeight || 190;
      const margin = 12;
      if (!rect) {
        setPosition({
          top: Math.max(margin, Math.round((vh - h) / 2)),
          left: Math.round((vw - cardW) / 2),
          width: cardW,
        });
        return;
      }
      const candidates = [
        { top: rect.bottom + margin },
        { top: rect.top - margin - h },
        { top: vh - h - margin },
        { top: margin },
      ];
      const fits = (top: number) =>
        top >= margin &&
        top + h <= vh - margin &&
        (top + h <= rect.top || top >= rect.bottom);
      let chosen = candidates.find((c) => fits(c.top));
      if (!chosen) {
        const spaceAbove = rect.top - margin;
        const spaceBelow = vh - rect.bottom - margin;
        const preferred = spaceBelow >= spaceAbove ? rect.bottom + margin : rect.top - margin - h;
        chosen = { top: Math.max(margin, Math.min(preferred, vh - h - margin)) };
      }
      let left = rect.left + rect.width / 2 - cardW / 2;
      left = Math.max(margin, Math.min(left, vw - cardW - margin));
      setPosition({ top: Math.round(chosen.top), left: Math.round(left), width: cardW });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [isEligible, ready, rect, cardHeight]);

  if (!isEligible || !ready) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 360;
  const vh = typeof window !== "undefined" ? window.innerHeight : 640;
  const pad = 6;
  const spot = rect
    ? {
        top: Math.max(0, rect.top - pad),
        left: Math.max(0, rect.left - pad),
        right: Math.min(vw, rect.right + pad),
        bottom: Math.min(vh, rect.bottom + pad),
      }
    : null;

  const motionProps = reduceMotion
    ? { initial: false as const, animate: { opacity: 1 }, transition: { duration: 0 } }
    : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.18 } };

  const tour = (
    <div
      id="oneday-product-tour"
      className="fixed inset-0 z-[190]"
      role="dialog"
      aria-modal="true"
      aria-label="OneDay walkthrough"
    >
      {/* Blocks taps on the screen behind the tour without hiding it. */}
      <div className="fixed inset-0 z-[190]" aria-hidden="true" />

      {spot ? (
        <>
          <div
            className="fixed z-[191] bg-black/50"
            style={{ top: 0, left: 0, right: 0, height: spot.top }}
            aria-hidden="true"
          />
          <div
            className="fixed z-[191] bg-black/50"
            style={{ top: spot.bottom, left: 0, right: 0, bottom: 0 }}
            aria-hidden="true"
          />
          <div
            className="fixed z-[191] bg-black/50"
            style={{ top: spot.top, left: 0, width: spot.left, height: spot.bottom - spot.top }}
            aria-hidden="true"
          />
          <div
            className="fixed z-[191] bg-black/50"
            style={{ top: spot.top, left: spot.right, right: 0, height: spot.bottom - spot.top }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none fixed z-[192] rounded-2xl border-[3px] border-accent ring-2 ring-bg"
            style={{
              top: spot.top,
              left: spot.left,
              width: spot.right - spot.left,
              height: spot.bottom - spot.top,
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div className="fixed inset-0 z-[191] bg-black/50" aria-hidden="true" />
      )}

      <motion.div
        ref={cardRef}
        key={step.id}
        {...motionProps}
        style={
          position
            ? { position: "fixed", top: position.top, left: position.left, width: position.width }
            : { position: "fixed", left: 12, right: 12, bottom: 12 }
        }
        className="z-[200] rounded-card border border-line bg-bg p-4 text-left"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-13 text-secondary">
            {currentStepIndex + 1} of {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={() => handleFinishTour()}
            className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-13 font-medium text-secondary transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Skip
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <h2 className="mt-1 break-anywhere text-17 font-heavy leading-snug text-text">
          {step.title}
        </h2>
        <p className="mt-1 break-anywhere text-15 leading-relaxed text-secondary">
          {step.description}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBack}
            disabled={currentStepIndex === 0}
            className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-15 font-medium text-text transition-colors hover:text-accent disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <CaretLeft size={15} aria-hidden="true" />
            Back
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex min-h-11 items-center gap-1 rounded-control bg-accent px-4 text-15 font-medium text-bg transition-colors hover:bg-accent/90 active:bg-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {currentStepIndex === TOUR_STEPS.length - 1 ? "Done" : "Next"}
          </button>
        </div>
      </motion.div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(tour, document.body);
}

export default ProductTour;
