import React from "react";
import { motion } from "motion/react";
import { useOpeningRevealSnapshot } from "../hooks/useOpeningReveal";

export interface OpeningRevealBlockProps {
  /** 1 greeting, 2 mindset, 3 habits. */
  stage: 1 | 2 | 3;
  children: React.ReactNode;
}

/**
 * One block of Today that enters while the opening animation ends.
 *
 * Only opacity and transform change. `MotionConfig reducedMotion="user"` in App
 * drops the small rise, so a reduced-motion device gets a plain fade.
 */
export function OpeningRevealBlock({ stage, children }: OpeningRevealBlockProps) {
  const { active, stage: current } = useOpeningRevealSnapshot();
  const shown = !active || current >= stage;

  return (
    <motion.div
      className="min-w-0"
      initial={false}
      animate={{ opacity: shown ? 1 : 0, y: shown ? 0 : 10 }}
      transition={{ duration: 0.26, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
