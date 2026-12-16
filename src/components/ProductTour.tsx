// src/components/ProductTour.tsx

import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ChevronRight,
  ChevronLeft,
  X,
  ArrowRight,
} from "lucide-react";
import { useStore } from "../store/useStore";
import { MonolithLogo } from "./MonolithLogo";
import { computeTourPlacement, isSmallPhone } from "../utils/tourPlacement";

const TOUR_VERSION = "v2";
export const getTourStorageKey = (userId: string) => `oneday_tour_completed_${TOUR_VERSION}_${userId}`;
export const getLegacyIntroKey = (userId: string) => `oneday_intro_seen_${userId}`;
export const getNewlyOnboardedKey = (userId: string) => `oneday_newly_onboarded_${userId}`;

export interface TourStep {
  id: string;
  stageNumber: number;
  stageTotal: number;
  tab?: "dashboard" | "habits" | "coach" | "settings";
  targetSelector?: string;
  title: string;
  description: string;
  isWelcome?: boolean;
  isOutro?: boolean;
  primaryActionLabel?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    stageNumber: 1,
    stageTotal: 6,
    isWelcome: true,
    title: "Welcome to OneDay.",
    description: "OneDay helps you build consistent habits, track progress, and improve one day at a time.",
    primaryActionLabel: "Start Walkthrough",
  },
  {
    id: "dashboard-mindset",
    stageNumber: 2,
    stageTotal: 6,
    tab: "dashboard",
    targetSelector: '[data-tour="dashboard-quote"]',
    title: "Your Daily Mindset",
    description: "A daily mindset message helps you stay focused and approach your day with the right attitude.",
  },
  {
    id: "dashboard-mission",
    stageNumber: 2,
    stageTotal: 6,
    tab: "dashboard",
    targetSelector: '[data-tour="today-mission"]',
    title: "Today's Mission",
    description: "See the habits scheduled for today, track completions, and understand what remains.",
  },
  {
    id: "dashboard-stats",
    stageNumber: 2,
    stageTotal: 6,
    tab: "dashboard",
    targetSelector: '[data-tour="streak-xp"]',
    title: "Track Your Progress",
    description: "Your streak measures consistency, while XP and levels reflect your progression.",
  },
  {
    id: "habits-add",
    stageNumber: 3,
    stageTotal: 6,
    tab: "habits",
    targetSelector: '[data-tour="add-habit-btn"]',
    title: "Build Your System",
    description: "Create habits that match your goals and choose a schedule, difficulty, icon, and colour.",
  },
  {
    id: "habits-cards",
    stageNumber: 3,
    stageTotal: 6,
    tab: "habits",
    targetSelector: '[data-tour="habit-cards"]',
    title: "Your Daily Habits",
    description: "Your scheduled habits appear here; complete them to record progress and earn XP.",
  },
  {
    id: "habits-trends",
    stageNumber: 3,
    stageTotal: 6,
    tab: "habits",
    targetSelector: '[data-tour="trends-tab"]',
    title: "Understand Your Consistency",
    description: "View habit performance and patterns over 7, 14, and 30 days.",
  },
  {
    id: "coach",
    stageNumber: 4,
    stageTotal: 6,
    tab: "coach",
    targetSelector: '[data-tour="coach-input-area"]',
    title: "Meet Your AI Coach",
    description: "Your AI Coach helps you plan your next action and stay focused on your goals.",
  },
  {
    id: "settings",
    stageNumber: 5,
    stageTotal: 6,
    tab: "settings",
    targetSelector: '[data-tour="settings-menu"]',
    title: "Your Control Panel",
    description: "Manage your account, profile, preferences, and progress.",
  },
  {
    id: "outro",
    stageNumber: 6,
    stageTotal: 6,
    isOutro: true,
    title: "You're Ready.",
    description: "Start with one habit, complete today's mission, and build consistency one day at a time.",
    primaryActionLabel: "START BUILDING",
  },
];

interface ProductTourProps {
  onComplete?: () => void;
}

export function ProductTour({ onComplete }: ProductTourProps) {
  const { user, firebaseUser, activeTab, setActiveTab, habits } = useStore();
  const userId = firebaseUser?.uid || user?.id || "";

  const [isEligible, setIsEligible] = useState<boolean>(() => {
    if (!userId) return false;
    if (localStorage.getItem(getTourStorageKey(userId)) === "true") return false;
    const hasSeenOldIntro = localStorage.getItem(getLegacyIntroKey(userId)) === "true" || user?.hasSeenAppIntroduction === true;
    const isExplicitlyNewlyOnboarded = sessionStorage.getItem(getNewlyOnboardedKey(userId)) === "true" || localStorage.getItem(getNewlyOnboardedKey(userId)) === "true";
    if (hasSeenOldIntro && !isExplicitlyNewlyOnboarded) {
      localStorage.setItem(getTourStorageKey(userId), "true");
      return false;
    }
    const hasHistory = (habits && habits.length > 0) || (user?.streak ?? 0) > 0 || (user?.xp ?? 0) > 100;
    if (hasHistory && !isExplicitlyNewlyOnboarded) {
      localStorage.setItem(getTourStorageKey(userId), "true");
      return false;
    }
    return isExplicitlyNewlyOnboarded || !hasSeenOldIntro;
  });

  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);
  const [isMeasuring, setIsMeasuring] = useState(false);
  const [placement, setPlacement] = useState<ReturnType<typeof computeTourPlacement> | null>(null);

  const step = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];

  const handleFinishTour = useCallback(() => {
    if (userId) {
      localStorage.setItem(getTourStorageKey(userId), "true");
      localStorage.setItem(getLegacyIntroKey(userId), "true");
      sessionStorage.removeItem(getNewlyOnboardedKey(userId));
      localStorage.removeItem(getNewlyOnboardedKey(userId));
    }
    setIsEligible(false);
    setActiveTab("dashboard");
    if (onComplete) onComplete();
  }, [userId, setActiveTab, onComplete]);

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

  // Navigate to target tab and measure target DOM element
  useEffect(() => {
    if (!isEligible) return;

    let isCancelled = false;

    if (step.tab && activeTab !== step.tab) {
      setActiveTab(step.tab);
    }

    if (step.isWelcome || step.isOutro || !step.targetSelector) {
      setHighlightRect(null);
      setPlacement(null);
      return;
    }

    setIsMeasuring(true);
    setHighlightRect(null);

    const pollTarget = async () => {
      const maxAttempts = 24;
      for (let i = 0; i < maxAttempts; i++) {
        if (isCancelled) return;
        const el = document.querySelector(step.targetSelector!) as HTMLElement | null;
        if (el && el.offsetParent !== null) {
          try {
            el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
          } catch (_) {}
          await new Promise((r) => setTimeout(r, 260));
          if (isCancelled) return;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            setHighlightRect(rect);
            // compute placement
            const tooltipWidth = Math.min(window.innerWidth - 32, 320);
            const tooltipHeight = 110; // compact
            const p = computeTourPlacement(
              {
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
                bottom: rect.bottom,
                right: rect.right,
              },
              { width: window.innerWidth, height: window.innerHeight },
              tooltipWidth,
              tooltipHeight
            );
            setPlacement(p);
            // On small phones, ensure target is not behind bottom sheet
            if (isSmallPhone(window.innerWidth)) {
              const sheetHeight = p.height || Math.floor(window.innerHeight * 0.25);
              if (rect.bottom > window.innerHeight - sheetHeight - 12) {
                const delta = rect.bottom - (window.innerHeight - sheetHeight - 12);
                window.scrollBy({ top: delta, behavior: "smooth" });
              }
            }
            setIsMeasuring(false);
            return;
          }
        }
        await new Promise((r) => setTimeout(r, 120));
      }
      // target missing: skip this step
      if (!isCancelled) {
        setHighlightRect(null);
        setPlacement(null);
        setIsMeasuring(false);
        // skip step
        setTimeout(() => {
          if (!isCancelled) handleNext();
        }, 0);
      }
    };

    pollTarget();

    return () => {
      isCancelled = true;
    };
  }, [isEligible, currentStepIndex, step.tab, step.targetSelector, step.isWelcome, step.isOutro, activeTab, setActiveTab, handleNext]);

  // Recompute placement on resize/scroll
  useEffect(() => {
    if (!isEligible || !step.targetSelector || step.isWelcome || step.isOutro) return;
    const handleUpdate = () => {
      const el = document.querySelector(step.targetSelector!) as HTMLElement | null;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setHighlightRect(rect);
      const tooltipWidth = Math.min(window.innerWidth - 32, 320);
      const tooltipHeight = 110;
      const p = computeTourPlacement(
        {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          bottom: rect.bottom,
          right: rect.right,
        },
        { width: window.innerWidth, height: window.innerHeight },
        tooltipWidth,
        tooltipHeight
      );
      setPlacement(p);
    };
    window.addEventListener("resize", handleUpdate, { passive: true });
    window.addEventListener("scroll", handleUpdate, { passive: true });
    return () => {
      window.removeEventListener("resize", handleUpdate);
      window.removeEventListener("scroll", handleUpdate);
    };
  }, [isEligible, step.targetSelector, step.isWelcome, step.isOutro]);

  if (!isEligible) return null;

  const isModalView = step.isWelcome || step.isOutro || !highlightRect;

  const tooltipWidth = placement?.width ?? Math.min((typeof window !== "undefined" ? window.innerWidth : 360) - 32, 320);

  return (
    <div
      id="oneday-product-tour"
      className="fixed inset-0 z-[190] overflow-hidden select-none"
      role="dialog"
      aria-label="OneDay Interactive Walkthrough"
    >
      {/* Spotlight with dimmed rest (cutout via box-shadow) */}
      {highlightRect && !step.isWelcome && !step.isOutro ? (
        <div
          className="fixed rounded-2xl pointer-events-none z-[191]"
          style={{
            top: highlightRect.top - 6,
            left: highlightRect.left - 6,
            width: highlightRect.width + 12,
            height: highlightRect.height + 12,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/60 z-[191] pointer-events-none" />
      )}

      {/* Welcome / Outro modal */}
      {isModalView && (
        <div className="absolute inset-0 flex items-center justify-center p-4 z-[200]">
          <motion.div
            key={step.id}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.3 }}
            className="w-full max-w-sm bg-[#0c0c0e] border border-white/15 rounded-2xl p-5 shadow-2xl text-left space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MonolithLogo size={24} />
                <span className="font-display font-black text-sm tracking-wider text-white uppercase">ONEDAY</span>
              </div>
              <button type="button" onClick={handleFinishTour} className="text-neutral-400 hover:text-white" aria-label="Skip tour">
                <X size={14} />
              </button>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-mono font-black uppercase tracking-[0.2em] text-[#FBBC05]">
                {step.isWelcome ? "PRODUCT OVERVIEW" : "SYSTEM READY"}
              </span>
              <h2 className="text-xl font-display font-black tracking-tight text-white">{step.title}</h2>
              <p className="text-xs text-neutral-300 leading-relaxed">{step.description}</p>
            </div>
            <div className="flex items-center justify-between pt-2">
              {currentStepIndex > 0 ? (
                <button type="button" onClick={handleBack} className="text-xs font-mono font-bold uppercase text-neutral-400 hover:text-white flex items-center gap-1">
                  <ChevronLeft size={13} /> Back
                </button>
              ) : (
                <span className="text-[10px] font-mono text-neutral-500 font-bold">STEP 1 OF {TOUR_STEPS.length}</span>
              )}
              <button type="button" onClick={handleNext} className="bg-white text-black font-extrabold text-xs font-mono uppercase tracking-wider px-4 py-2 rounded-xl flex items-center gap-1 active:scale-95">
                <span>{step.primaryActionLabel || "Next"}</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Compact tooltip / bottom sheet */}
      {!isModalView && highlightRect && placement && (
        <motion.div
          key={step.id}
          style={
            placement.placement === "sheet"
              ? { position: "fixed", left: 0, top: placement.top, width: placement.width, height: placement.height }
              : { position: "fixed", top: placement.top, left: placement.left, width: placement.width }
          }
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25 }}
          className={
            placement.placement === "sheet"
              ? "z-[200] bg-[#0c0c0e] border-t border-white/15 p-3 flex flex-col justify-center"
              : "z-[200] bg-[#0c0c0e] border border-[#FBBC05]/40 rounded-xl p-3 shadow-xl"
          }
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-mono font-extrabold uppercase tracking-widest text-[#FBBC05]">
              Step {currentStepIndex + 1} of {TOUR_STEPS.length}
            </span>
            <button type="button" onClick={handleFinishTour} className="text-[10px] font-mono font-bold uppercase text-neutral-400 hover:text-white flex items-center gap-1">
              Skip <X size={11} />
            </button>
          </div>
          <h3 className="text-sm font-bold text-white leading-tight">{step.title}</h3>
          <p className="text-[11px] text-neutral-300 leading-snug mt-0.5 line-clamp-2">{step.description}</p>
          <div className="flex items-center justify-between mt-2">
            <button
              type="button"
              onClick={handleBack}
              disabled={currentStepIndex === 0}
              className="text-[10px] font-mono font-bold uppercase text-neutral-400 hover:text-white disabled:opacity-30 flex items-center gap-1"
            >
              <ChevronLeft size={12} /> Back
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="bg-white text-black font-extrabold text-[10px] font-mono uppercase tracking-wider px-3 py-1.5 rounded-lg active:scale-95"
            >
              {currentStepIndex === TOUR_STEPS.length - 1 ? "Finish" : "Next"}
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}

export default ProductTour;
