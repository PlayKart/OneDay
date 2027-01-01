import { motion, useReducedMotion } from "motion/react";

/** A check mark whose stroke draws in. Show it only after a real save succeeds. */
export function DrawnCheck({
  size = 64,
  className = "",
  label = "Saved",
}: {
  size?: number;
  className?: string;
  label?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <span
      role="img"
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-full border border-accent ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 32 32"
        width={size * 0.55}
        height={size * 0.55}
        fill="none"
        aria-hidden="true"
      >
        <motion.path
          d="M7 17 L13.5 23.5 L25 10"
          stroke="var(--color-accent)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: reduceMotion ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.45, ease: "easeOut" }}
        />
      </svg>
    </span>
  );
}
