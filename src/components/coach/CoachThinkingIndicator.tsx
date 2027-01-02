// src/components/coach/CoachThinkingIndicator.tsx

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { LogoBar } from "../MonolithLogo";
import {
  pickNextThinkingWord,
  THINKING_WORD_INTERVAL_MS,
  THINKING_STILL_WORKING_MS,
} from "../../utils/coachThinking";

interface CoachThinkingIndicatorProps {
  statusText?: string;
}

export const CoachThinkingIndicator: React.FC<CoachThinkingIndicatorProps> = ({
  statusText,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [word, setWord] = useState<string>(() => pickNextThinkingWord(null));
  const [stillWorking, setStillWorking] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setWord((previous) => pickNextThinkingWord(previous));
    }, THINKING_WORD_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStillWorking(true);
    }, THINKING_STILL_WORKING_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const displayWord = statusText || word;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? undefined : { opacity: 0, y: -2 }}
      transition={{ duration: 0.2 }}
      className="flex items-center gap-2.5 w-full max-w-3xl mx-auto px-3 sm:px-4 py-2 select-none"
    >
      <span className="sr-only">Coach is thinking</span>

      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center shrink-0 w-5"
      >
        <motion.span
          className="inline-flex text-accent"
          animate={
            shouldReduceMotion
              ? undefined
              : { opacity: [0.45, 1, 0.45], scaleY: [0.92, 1.08, 0.92] }
          }
          transition={
            shouldReduceMotion
              ? undefined
              : { repeat: Infinity, duration: 1.4, ease: "easeInOut" }
          }
        >
          <LogoBar size={16} />
        </motion.span>
      </span>

      <span aria-hidden="true" className="flex items-baseline gap-2 min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={displayWord}
            initial={shouldReduceMotion ? false : { opacity: 0.4 }}
            animate={
              shouldReduceMotion
                ? undefined
                : { opacity: [0.65, 1, 0.65] }
            }
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={
              shouldReduceMotion
                ? undefined
                : { opacity: { duration: 2, repeat: Infinity, ease: "easeInOut" } }
            }
            className="text-13 font-medium text-text"
          >
            {displayWord}
          </motion.span>
        </AnimatePresence>

        {stillWorking && (
          <motion.span
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="text-13 text-secondary shrink-0"
          >
            Still working
          </motion.span>
        )}
      </span>
    </motion.div>
  );
};
