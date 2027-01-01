import { colors } from "./ui/tokens";
import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  Star,
  Trophy,
} from "@phosphor-icons/react";
import { MonolithLogo } from "./MonolithLogo";
import { useStore } from "../store/useStore";

interface LevelUpAnimationProps {
  level: number;
  xp: number;
  progress: number;
  previousLevel?: number;
  onClose: () => void;
}

// Sophisticated, confident OneDay level subtitles
const LEVEL_SUBTITLES: Record<number, string> = {
  2: "Discipline is compounding.",
  3: "Consistency creates certainty.",
  4: "Standards define identity.",
  5: "Mastery through repetition.",
  6: "Unwavering commitment.",
  7: "The habit becomes second nature.",
  8: "Relentless execution.",
  9: "Quietly undeniable.",
  10: "Apex standard achieved.",
};

// 20 subtle deterministic micro particles
const PARTICLES = Array.from({ length: 20 }, (_, i) => {
  const angle = (i / 20) * 2 * Math.PI + (i % 3) * 0.2;
  const distance = 80 + (i % 5) * 24;
  const size = (i % 3 === 0) ? 3 : 2;
  const duration = 1.6 + (i % 4) * 0.3;
  const delay = 0.4 + (i % 5) * 0.1;
  return {
    id: i,
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    size,
    duration,
    delay,
    opacity: 0.4 + (i % 3) * 0.25,
  };
});

export function LevelUpAnimation({
  level,
  xp,
  progress,
  previousLevel = level - 1,
  onClose,
}: LevelUpAnimationProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [stage, setStage] = useState<"initial" | "revealed" | "complete">("initial");

  const levelJump = Math.max(1, level - (previousLevel || level - 1));
  const subtitle = LEVEL_SUBTITLES[level] || "You are building momentum.";

  // Safe XP progress bounded between 0 and 100
  const safeProgress = typeof progress === "number" && !isNaN(progress) 
    ? Math.min(100, Math.max(0, progress)) 
    : 0;

  // Reduced motion detection
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      setPrefersReducedMotion(mediaQuery.matches);
      const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
      mediaQuery.addEventListener("change", listener);
      return () => mediaQuery.removeEventListener("change", listener);
    }
  }, []);

  // Single subtle haptic feedback when level is revealed
  useEffect(() => {
    const timer = setTimeout(() => {
      setStage("revealed");
      if (typeof window !== "undefined" && "navigator" in window && "vibrate" in navigator) {
        try {
          navigator.vibrate(35);
        } catch {
          // Ignore unsupported devices
        }
      }
    }, 750);

    return () => clearTimeout(timer);
  }, []);

  // Subtle intensity progression based on level tier
  const isHighLevel = level >= 7;
  const isMidLevel = level >= 4 && level < 7;

  if (prefersReducedMotion) {
    return (
      <div 
        id="level-up-modal" 
        className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-bg backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-label={`Level ${level} Unlocked`}
      >
        <div className="w-full max-w-sm bg-surface border border-line rounded-3xl p-8 text-center flex flex-col items-center">
          <MonolithLogo size={64} className="mb-6" />
          <span className="text-[10px] font-heavy   text-accent mb-2">
            LEVEL UP
          </span>
          <h2 className="text-4xl font-heavy text-text  mb-2">
            LEVEL {level}
          </h2>
          {levelJump > 1 && (
            <span className="text-[9px] font-bold   text-accent bg-accent border border-accent px-2 py-0.5 rounded-full mb-3">
              +{levelJump} Levels
            </span>
          )}
          <p className="text-xs text-text font-medium mb-6">
            {subtitle}
          </p>

          <div className="w-full bg-surface border border-line rounded-2xl p-4 mb-6 text-left">
            <div className="flex justify-between items-center text-xs font-bold mb-2">
              <span className="text-text   text-[9px]">Authoritative XP</span>
              <span className="text-text">{xp} XP</span>
            </div>
            <div className="w-full bg-surface h-2 rounded-full overflow-hidden">
              <div 
                className="bg-accent h-full rounded-full" 
                style={{ width: `${safeProgress}%` }}
              />
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-full bg-text text-bg font-heavy py-3.5 rounded-xl flex items-center justify-center gap-2 hover:bg-text active:scale-95 transition-all text-xs   cursor-pointer"
          >
            Continue
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        id="level-up-modal"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-bg backdrop-blur-xl overflow-hidden select-none"
        role="dialog"
        aria-modal="true"
        aria-label={`Level ${level} Unlocked`}
      >
        {/* Subtle background glow tuned to level intensity */}
        <motion.div
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: isHighLevel ? 0.35 : isMidLevel ? 0.25 : 0.18, scale: 1 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
          className="absolute w-96 h-96 rounded-full blur-3xl pointer-events-none bg-accent"
        />

        {/* Modal Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.88, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 8 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          className="relative w-full max-w-sm bg-surface/95 border border-line rounded-3xl p-7 text-center flex flex-col items-center  overflow-hidden"
        >
          {/* Top highlight shine */}
          <div className="absolute inset-x-0 top-0 h-px     pointer-events-none" />

          {/* Micro floating particles */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {PARTICLES.map((p) => (
              <motion.div
                key={p.id}
                initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
                animate={{
                  x: p.x,
                  y: p.y,
                  opacity: [0, p.opacity, 0],
                  scale: [0, 1, 0.4],
                }}
                transition={{
                  duration: p.duration,
                  delay: p.delay,
                  ease: "easeOut",
                }}
                className="absolute left-1/2 top-28 rounded-full bg-accent"
                style={{
                  width: p.size,
                  height: p.size,
                  boxShadow: `0 0 6px ${colors.accent}`,
                }}
              />
            ))}
          </div>

          {/* Monolith & Expanding Energy Ring */}
          <div className="relative mb-6 mt-2 flex items-center justify-center">
            {/* Expanding energy ring 1 */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: [0.8, 1.9], opacity: [0.8, 0] }}
              transition={{ duration: 1.3, delay: 0.45, ease: "easeOut" }}
              className="absolute w-20 h-20 rounded-2xl border border-accent pointer-events-none"
            />
            {/* Expanding energy ring 2 (subtle secondary echo) */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: [0.8, 2.4], opacity: [0.5, 0] }}
              transition={{ duration: 1.5, delay: 0.65, ease: "easeOut" }}
              className="absolute w-20 h-20 rounded-2xl border border-line pointer-events-none"
            />

            {/* Central Monolith Logo with scale and glow */}
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                type: "spring",
                damping: 20,
                stiffness: 260,
                delay: 0.2,
              }}
              className="relative z-10"
            >
              <div className="relative">
                <MonolithLogo size={68} />
                {/* Soft monolith pulse glow */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.6, 0.2] }}
                  transition={{ duration: 1.4, delay: 0.3 }}
                  className="absolute inset-0 rounded-[16px] bg-accent blur-lg -z-10"
                />
              </div>
            </motion.div>
          </div>

          {/* Eyebrow Label */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.65 }}
            className="flex items-center gap-1.5 mb-1.5"
          >
            <Star size={12} className="text-accent" />
            <span className="text-[10px] font-heavy   text-accent">
              LEVEL UP
            </span>
          </motion.div>

          {/* Big Bold Level Reveal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{
              type: "spring",
              damping: 18,
              stiffness: 280,
              delay: 0.85,
            }}
            className="flex flex-col items-center mb-2"
          >
            <h2 className="text-4xl sm:text-5xl font-heavy text-text ">
              LEVEL {level}
            </h2>
          </motion.div>

          {/* Multi-level jump badge if jumped >1 level */}
          {levelJump > 1 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 1.0, type: "spring", stiffness: 300, damping: 20 }}
              className="mb-2"
            >
              <span className="text-[9px] font-bold   text-accent bg-accent border border-accent px-2.5 py-0.5 rounded-full">
                +{levelJump} Levels Unlocked
              </span>
            </motion.div>
          )}

          {/* Supporting Copy */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 1.1 }}
            className="text-xs text-text font-medium mb-6 max-w-[260px] leading-relaxed"
          >
            {subtitle}
          </motion.p>

          {/* XP & Level Progress Card */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 1.25 }}
            className="w-full bg-text/[0.04] border border-line rounded-2xl p-4 mb-6 text-left"
          >
            <div className="flex justify-between items-center text-xs font-bold mb-2">
              <span className="text-text   text-[9px]">
                Total XP
              </span>
              <span className="text-text font-mono text-xs">
                {xp} <span className="text-secondary text-[10px]">XP</span>
              </span>
            </div>

            {/* Dynamic Level Progress Bar */}
            <div className="w-full bg-surface h-2 rounded-full overflow-hidden mb-2">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${safeProgress}%` }}
                transition={{ duration: 0.9, delay: 1.45, ease: "easeOut" }}
                className="   h-full rounded-full"
              />
            </div>

            <div className="flex justify-between items-center text-[8px] font-bold   text-secondary">
              {level >= 1000 ? (
                <span>MAX LEVEL REACHED</span>
              ) : (
                <span>{Math.round(safeProgress)}% to Level {level + 1}</span>
              )}
              <span>{level >= 1000 ? "LEVEL CAP" : "Backend progression"}</span>
            </div>
          </motion.div>

          {/* Continue / Dismiss Button */}
          <motion.button
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 1.55 }}
            onClick={onClose}
            className="w-full bg-accent hover:bg-accent text-bg font-heavy py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all  active:scale-95 cursor-pointer text-xs  "
          >
            Keep Going
            <ArrowRight size={14} />
          </motion.button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export function LevelUpModal() {
  const { 
    activeTab, 
    activeLevelUpEvent, 
    isAcknowledgingLevelUp, 
    levelUpError, 
    acknowledgeActiveLevelUpEvent 
  } = useStore();

  // On the dashboard tab, DashboardScreen already renders the authoritative modal.
  // On other tabs, render it here so genuine events are never missed.
  if (activeTab === "dashboard" || !activeLevelUpEvent) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-bg backdrop-blur-md" />
      <div className="relative bg-surface border border-accent rounded-3xl p-8 max-w-sm w-full  space-y-6 z-10 text-center overflow-hidden">
        <div className="w-16 h-16 bg-accent border border-accent rounded-2xl flex items-center justify-center mx-auto text-accent ">
          <Trophy size={32} strokeWidth={2.5} />
        </div>
        <div className="space-y-2">
          <div className="text-[10px] font-heavy  text-accent ">PROTOCOL UPGRADE</div>
          <h3 className="text-2xl font-heavy  text-text ">Level {activeLevelUpEvent.level} Unlocked</h3>
          <p className="text-text text-xs leading-relaxed max-w-[240px] mx-auto">
            {activeLevelUpEvent.message || "Your commitment is registering at elite level. Keep backing up your claims with daily execution."}
          </p>
        </div>
        <div className="bg-text/[0.02] border border-line rounded-2xl p-4 flex items-center justify-between">
          <span className="text-[10px] font-bold   text-secondary">Upgrade Bonus</span>
          <span className="text-xs font-heavy text-accent">
            {activeLevelUpEvent.bonus || activeLevelUpEvent.upgradeBonus || activeLevelUpEvent.reward || "+100 Max Capacity"}
          </span>
        </div>
        {levelUpError && (
          <div className="text-error text-xs font-semibold bg-error/15 border border-error rounded-xl p-2.5">
            {levelUpError}
          </div>
        )}
        <button
          onClick={() => acknowledgeActiveLevelUpEvent()}
          disabled={isAcknowledgingLevelUp}
          className="w-full bg-text hover:bg-text text-bg font-heavy   text-xs py-4 rounded-xl h-12 transition-all cursor-pointer  disabled:opacity-50 disabled:cursor-wait"
        >
          {isAcknowledgingLevelUp ? "Syncing..." : "Accept Progression"}
        </button>
      </div>
    </div>
  );
}

