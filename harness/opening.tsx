// harness/opening.tsx
//
// Runs the app-opening animation without auth, a backend or a router, and
// reports the timings so a slow and a fast network can be compared.
//
//   harness/opening.html?net=fast      data and Today ready at once
//   harness/opening.html?net=mid       about a second of loading
//   harness/opening.html?net=slow      data after 14s, so the 8s notice shows
//   harness/opening.html?net=blocked   the app is ready, Today never mounts
//
// window.__opening records the measured timings for the browser check.

import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import "../src/components/index.css";
import { AppOpeningLoader } from "../src/components/AppOpeningLoader";
import { OpeningRevealBlock } from "../src/components/OpeningRevealBlock";
import { MonolithLogo } from "../src/components/MonolithLogo";
import { markTodayMounted } from "../src/utils/openingReveal";

type Net = "fast" | "mid" | "slow" | "blocked";

const TIMING: Record<Net, { ready: number; mount: number }> = {
  fast: { ready: 130, mount: 60 },
  mid: { ready: 960, mount: 700 },
  slow: { ready: 14060, mount: 14000 },
  blocked: { ready: 300, mount: -1 },
};

declare global {
  interface Window {
    __opening?: {
      net: string;
      startedAt?: number;
      readyAt?: number;
      finishedAt?: number;
      todayMountedAt?: number;
    };
  }
}

function MockToday() {
  return (
    <div className="min-h-[100dvh] bg-bg px-[22px] pt-4 text-text">
      <header className="flex items-center justify-between gap-3">
        <MonolithLogo size={28} aria-hidden="true" />
        <span className="rounded-full bg-surface px-3 py-1.5 text-14 font-heavy text-text">
          Newcomer
        </span>
      </header>

      <div className="mt-[18px]">
        <OpeningRevealBlock stage={1}>
          <section aria-label="Greeting" className="min-w-0">
            <p className="mb-2 text-14 text-secondary">Monday, December 28</p>
            <h1 className="today-display min-w-0 text-text">
              <span className="today-greeting-line block whitespace-nowrap font-heavy">
                Good morning,
              </span>
              <span className="today-greeting-line block font-heavy">Alex.</span>
            </h1>
            <p className="mt-3 text-15 text-secondary">2 of 4 done. Keep going.</p>
          </section>
        </OpeningRevealBlock>
      </div>

      <div className="mt-[18px]">
        <OpeningRevealBlock stage={2}>
          <section
            aria-label="Today's mindset"
            className="rounded-today bg-text px-5 py-5 text-left text-surface"
          >
            <div className="text-13 font-semibold text-surface/65">Today's mindset</div>
            <p className="today-heading mt-3 text-[21px] font-heavy leading-[1.25] text-bg">
              Start small. Finish today.
            </p>
          </section>
        </OpeningRevealBlock>
      </div>

      <div className="mt-[18px]">
        <OpeningRevealBlock stage={3}>
          <section data-tour="today-mission" aria-label="Habits for today">
            <ul>
              {[
                ["Walk after lunch", "5 minutes"],
                ["Read 2 pages", "About 3 minutes"],
                ["Workout", "Push day"],
              ].map(([name, detail]) => (
                <li
                  key={name}
                  className="flex min-h-[64px] items-center justify-between gap-3 border-b border-line py-2"
                >
                  <div className="min-w-0">
                    <p className="break-anywhere text-18 font-heavy leading-tight text-text">
                      {name}
                    </p>
                    <p className="mt-1 text-13 text-secondary">{detail}</p>
                  </div>
                  <span className="h-7 w-7 shrink-0 rounded-full bg-surface" />
                </li>
              ))}
            </ul>
          </section>
        </OpeningRevealBlock>
      </div>
    </div>
  );
}

function Harness() {
  const params = new URLSearchParams(window.location.search);
  const net = (params.get("net") as Net) in TIMING ? (params.get("net") as Net) : "fast";
  // ?zoomMs=1600 slows the zoom for a review frame. Without it the real timing runs.
  const zoomMs = Number(params.get("zoomMs")) || undefined;
  const [ready, setReady] = useState(false);
  const [todayMounted, setTodayMounted] = useState(false);
  const [graceOver, setGraceOver] = useState(false);

  useEffect(() => {
    window.__opening = { net, startedAt: performance.now() };
    const timing = TIMING[net];
    const timers: number[] = [];

    timers.push(
      window.setTimeout(() => {
        setReady(true);
        window.__opening = { ...(window.__opening || { net }), readyAt: performance.now() };
      }, timing.ready)
    );

    if (timing.mount >= 0) {
      timers.push(
        window.setTimeout(() => {
          markTodayMounted();
          setTodayMounted(true);
          window.__opening = { ...(window.__opening || { net }), todayMountedAt: performance.now() };
        }, timing.mount)
      );
    } else {
      // The gate never lets Today mount: the opening screen must not hold it.
      timers.push(
        window.setTimeout(() => {
          setReady(true);
          setGraceOver(true);
        }, timing.ready + 1500)
      );
    }

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [net]);

  const revealToday = todayMounted;

  return (
    <>
      {todayMounted ? <MockToday /> : graceOver ? <MockBlocked /> : null}
      <AppOpeningLoader
        ready={ready}
        revealToday={revealToday}
        leaving={false}
        zoomMs={zoomMs}
        onFinished={() => {
          window.__opening = { ...(window.__opening || { net }), finishedAt: performance.now() };
        }}
      />
    </>
  );
}

function MockBlocked() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-start justify-center gap-4 bg-bg px-6 text-text">
      <h1 className="text-28 font-semibold">Your account is waiting for approval</h1>
      <p className="text-15 text-secondary">A parent or guardian still has to approve this account.</p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <Harness />
    </MotionConfig>
  </StrictMode>
);
