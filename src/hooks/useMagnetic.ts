import { useRef } from "react";
import { useMotionValue, useSpring, useReducedMotion } from "motion/react";

/**
 * Magnetic pull toward the pointer. Only active on pointer devices that
 * report a fine hover pointer, and never under reduced motion.
 */
export function useMagnetic<T extends HTMLElement = HTMLDivElement>(strength = 0.25) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<T | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 300, damping: 22, mass: 0.4 });
  const y = useSpring(rawY, { stiffness: 300, damping: 22, mass: 0.4 });

  const isPointerDevice = () => {
    if (reduceMotion) return false;
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!isPointerDevice() || !ref.current) return;
    if (e.pointerType && e.pointerType !== "mouse") return;
    const rect = ref.current.getBoundingClientRect();
    rawX.set((e.clientX - (rect.left + rect.width / 2)) * strength);
    rawY.set((e.clientY - (rect.top + rect.height / 2)) * strength);
  };

  const onPointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return { ref, x, y, handlers: { onPointerMove, onPointerLeave } };
}
