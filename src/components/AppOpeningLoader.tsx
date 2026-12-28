import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  advanceOpeningReveal,
  finishOpeningReveal,
  startOpeningReveal,
} from "../utils/openingReveal";

const TILE_SIZE = 96;

// Rounded square, drawn from the top centre and turning clockwise.
const RIM_PATH =
  "M 50 4 H 74 A 22 22 0 0 1 96 26 V 74 A 22 22 0 0 1 74 96 H 26 A 22 22 0 0 1 4 74 V 26 A 22 22 0 0 1 26 4 Z";
// The white monolith bar, at the same proportions as the brand mark.
const BAR_PATH = "M 43.4 21.7 L 54.3 21.7 L 57.6 25.6 L 57.6 79.6 L 43.4 79.6 Z";

export type OpeningPhase = "waiting" | "closing" | "zooming" | "revealing" | "done";

export interface AppOpeningLoaderProps {
  /** The app is ready to show the next screen. */
  ready: boolean;
  /** Today itself is mounted, so the tile can zoom into it. */
  revealToday: boolean;
  /** The app resolved to a screen that is not Today: fade out, no zoom. */
  leaving: boolean;
  /** Called once, when the sequence ends. */
  onFinished: () => void;
  /**
   * Slower zoom, for the harness and design review only. The app leaves this
   * unset, so it always uses the real timing.
   */
  zoomMs?: number;
}

/**
 * App-opening animation.
 *
 * 1. Black screen, the monolith tile centred and still.
 * 2. A white line draws clockwise around the tile and eases toward 90%.
 * 3. It closes only when Today's data is ready, the tile comes toward the
 *    viewer and Today enters: greeting, mindset, then habits.
 *
 * Only transform, opacity and the SVG stroke animate. There is no glow, no
 * shaded fill, no spinner and no dependency.
 */
export function AppOpeningLoader({
  ready,
  revealToday,
  leaving,
  onFinished,
  zoomMs: zoomMsOverride,
}: AppOpeningLoaderProps) {
  const reduced = useReducedMotion() === true;

  const [phase, setPhase] = useState<OpeningPhase>("waiting");
  const [progress, setProgress] = useState(reduced ? 90 : 0);
  const [strokeMs, setStrokeMs] = useState(0);
  const [scale, setScale] = useState(1);
  const [zoomMs, setZoomMs] = useState(0);
  const [covered, setCovered] = useState(true);
  const [tileHidden, setTileHidden] = useState(false);
  const [slow, setSlow] = useState(false);

  const instant = useRef<boolean | null>(null);
  if (instant.current === null) instant.current = ready;
  const finished = useRef(false);
  const started = useRef(false);
  // Read through a ref: the zoom choice must not restart the timers when Today
  // mounts a frame after the data is ready.
  const revealTodayRef = useRef(revealToday);
  revealTodayRef.current = revealToday;

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    finishOpeningReveal();
    setPhase("done");
    onFinished();
  };

  // Register the sequence and start the long-wait notice.
  useEffect(() => {
    startOpeningReveal();
    const slowTimer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(slowTimer);
  }, []);

  // Ease the line toward 90% while the data loads.
  useEffect(() => {
    if (reduced || ready || leaving) return;
    setStrokeMs(700);
    setProgress(55);
    const timer = window.setTimeout(() => {
      setStrokeMs(1100);
      setProgress(90);
    }, 760);
    return () => window.clearTimeout(timer);
  }, [reduced, ready, leaving]);

  // Close the rim, then zoom, then reveal Today in order.
  useEffect(() => {
    if (leaving || !ready || started.current) return;
    started.current = true;

    const timers: number[] = [];
    const zooms = revealTodayRef.current && !reduced;
    const fast = instant.current === true;
    const closeMs = reduced ? 0 : fast ? 100 : 170;
    const zoomDuration = zooms ? (zoomMsOverride ?? (fast ? 300 : 360)) : 0;
    const swapDelay = zooms ? zoomDuration : reduced ? 200 : 120;

    setPhase("closing");
    setStrokeMs(closeMs);
    setProgress(100);

    timers.push(
      window.setTimeout(() => {
        if (!zooms) return;
        setPhase("zooming");
        const target =
          Math.ceil(Math.hypot(window.innerWidth, window.innerHeight) / TILE_SIZE) + 1;
        setZoomMs(zoomDuration);
        setScale(target);
      }, closeMs)
    );

    const swapAt = closeMs + swapDelay;
    timers.push(
      window.setTimeout(() => {
        setPhase("revealing");
        setCovered(false);
        setTileHidden(true);
        advanceOpeningReveal(1);
        timers.push(window.setTimeout(() => advanceOpeningReveal(2), 120));
        timers.push(window.setTimeout(() => advanceOpeningReveal(3), 240));
        timers.push(window.setTimeout(finish, 360));
      }, swapAt)
    );

    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [leaving, ready, reduced, zoomMsOverride]);

  // The app resolved to a screen that is not Today: plain fade, no zoom.
  useEffect(() => {
    if (!leaving || finished.current) return;
    setPhase("closing");
    setStrokeMs(reduced ? 0 : 140);
    setProgress(100);
    setCovered(false);
    setTileHidden(true);
    const timer = window.setTimeout(finish, reduced ? 160 : 220);
    return () => window.clearTimeout(timer);
  }, [leaving, reduced]);

  const showNotice = slow && phase === "waiting";

  return (
    <div
      data-opening-state={phase}
      role="status"
      aria-live="polite"
      aria-label="Opening OneDay"
      className={`fixed inset-0 z-[400] flex items-center justify-center ${
        covered ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-bg"
        initial={false}
        animate={{ opacity: covered ? 1 : 0 }}
        transition={{ duration: reduced ? 0.18 : 0.16, ease: "easeOut" }}
      />

      <motion.div
        aria-hidden="true"
        className="relative"
        style={{ width: TILE_SIZE, height: TILE_SIZE }}
        initial={false}
        animate={{ scale, opacity: tileHidden ? 0 : 1 }}
        transition={{
          scale: zoomMs > 0 ? { duration: zoomMs / 1000, ease: [0.4, 0, 0.55, 1] } : { duration: 0 },
          opacity: { duration: reduced ? 0.18 : 0.16, ease: "easeOut" },
        }}
      >
        <svg viewBox="0 0 100 100" className="block h-full w-full" aria-hidden="true">
          <rect x="4" y="4" width="92" height="92" rx="22" fill="currentColor" className="text-bg" />
          <path d={BAR_PATH} fill="currentColor" className="text-text" />
          <path
            d={RIM_PATH}
            pathLength={100}
            fill="none"
            stroke="currentColor"
            className="text-text"
            strokeWidth={2}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={{
              strokeDasharray: 100,
              strokeDashoffset: 100 - progress,
              transition: `stroke-dashoffset ${strokeMs}ms cubic-bezier(0.22, 0.61, 0.36, 1)`,
            }}
          />
        </svg>
      </motion.div>

      <p
        className={`absolute bottom-24 left-0 right-0 px-8 text-center text-15 text-secondary ${
          showNotice ? "opacity-100" : "opacity-0"
        }`}
        style={{ transition: "opacity 300ms ease-out" }}
      >
        {slow ? "Waking up OneDay. This can take a minute." : ""}
      </p>
    </div>
  );
}

export default AppOpeningLoader;
