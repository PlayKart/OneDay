import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { MonolithLogo } from "../MonolithLogo";
import { Button } from "../ui/Button";
import { iconColors } from "../ui/tokens";
import { ONEDAY_CONTACT } from "../../constants";
import { chooseMode } from "./support";
import { CHAPTERS, HOLD, type Chapter } from "./timeline";
import type { Stage } from "./stage";
import "./landing.css";

const loadSignIn = () => import("./SignInSheet");
const SignInSheet = lazy(loadSignIn);

const BAR_PATH = "M 433.5 217.3 L 542.7 217.3 L 576.4 256.0 L 576.4 795.6 L 433.5 795.6 Z";

const PICTURES: Partial<Record<Chapter, string>> = {
  alone: "One thin upright plate, seen from an angle, falling backward.",
  side: "From the side, the plate turns out to be the front of a long row of 365 plates.",
  missed: "Close up, one plate is missing from the row. The plates on both sides still stand.",
  push: "The front plate, in gold, held upright by the long row behind it.",
};

const FACTS = [
  {
    title: "You choose the days",
    text: "Every day, weekdays, weekends or your own mix. A rest day you planned never counts as a miss.",
  },
  {
    title: "You mark today done",
    text: "One tap. OneDay keeps the history and shows you how steady you have been.",
  },
  {
    title: "Life gets in the way",
    text: "A streak freeze protects your streak when you are ill or travelling. Your completion record stays honest.",
  },
  {
    title: "You feel like skipping",
    text: "Ask the AI Coach. It looks at your own habits and helps you find a smaller version you can still do today.",
  },
];

function LogoBarStill({ className }: { className: string }) {
  return (
    <svg viewBox="433.5 217.3 142.9 578.3" className={className} aria-hidden="true">
      <path d={BAR_PATH} fill={iconColors.bar} />
    </svg>
  );
}

export function DepthLanding() {
  const [{ mode, forced }, setChoice] = useState(chooseMode);
  const [ready, setReady] = useState(false);
  const [signInRequested, setSignInRequested] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const stageBox = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLParagraphElement>(null);
  const sections = useRef<Partial<Record<Chapter, HTMLElement | null>>>({});
  const texts = useRef<Partial<Record<Chapter, HTMLDivElement | null>>>({});
  const stage = useRef<Stage | null>(null);
  const resumeAt = useRef<Chapter | null>(null);
  const depth = mode === "depth";

  const fallBackToStill = useCallback(() => {
    const middle = window.innerHeight / 2;
    resumeAt.current =
      CHAPTERS.find((id) => {
        const box = sections.current[id]?.getBoundingClientRect();
        return box && box.top <= middle && box.bottom > middle;
      }) ?? null;
    setReady(false);
    setChoice({ mode: "still", forced: false });
  }, []);

  useLayoutEffect(() => {
    if (depth || !resumeAt.current) return;
    sections.current[resumeAt.current]?.scrollIntoView({ behavior: "instant" });
    resumeAt.current = null;
  }, [depth]);

  // The global sideways-scroll guard sits on both html and body, which turns
  // body into its own scroll box and disables sticky. The one on html is enough.
  useLayoutEffect(() => {
    document.title = "OneDay — AI Habit Tracker";
    document.body.style.overflowX = "visible";
    return () => {
      document.body.style.removeProperty("overflow-x");
    };
  }, []);

  useEffect(() => {
    if (!depth) return;
    let cancelled = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => reduced.matches && fallBackToStill();

    // Two frames: the words and the button paint before the 3D is requested.
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        import("./stage")
          .then(({ createStage }) => {
            const bar = stageBox.current?.querySelector("svg");
            if (cancelled || !canvas.current || !counter.current || !bar) return;
            stage.current = createStage({
              canvas: canvas.current,
              bar,
              counter: counter.current,
              sections: CHAPTERS.map((id) => sections.current[id]!),
              texts: CHAPTERS.map((id) => texts.current[id]!),
              keepWhenSlow: forced,
              onReady: () => setReady(true),
              onTooWeak: fallBackToStill,
            });
            if (!stage.current) fallBackToStill();
          })
          .catch(() => !cancelled && fallBackToStill());
      }),
    );
    if (!forced) reduced.addEventListener("change", onMotionChange);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", onMotionChange);
      stage.current?.dispose();
      stage.current = null;
    };
  }, [depth, forced, fallBackToStill]);

  const start = () => {
    setSignInRequested(true);
    setSignInOpen(true);
  };

  const showWhy = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    sections.current.alone?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  };

  const tapScene = (event: MouseEvent) => {
    if ((event.target as Element).closest("button, a")) return;
    stage.current?.press();
    stage.current?.release();
  };

  const startButton = (
    <Button
      size="lg"
      className="h-14 w-full font-semibold sm:w-60"
      onPointerEnter={() => void loadSignIn()}
      onClick={start}
    >
      Start day 1
    </Button>
  );

  const pushButton = depth && (
    <Button
      size="lg"
      variant="secondary"
      className={`dl-hold h-14 w-full sm:w-60 ${ready ? "" : "invisible"}`}
      onPointerDown={() => stage.current?.press()}
      onPointerUp={() => stage.current?.release()}
      onPointerCancel={() => stage.current?.release()}
      onPointerLeave={() => stage.current?.release()}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.detail !== 0) return;
        stage.current?.press();
        stage.current?.release();
      }}
    >
      Push it
    </Button>
  );

  const chapter = (id: Chapter, words: ReactNode, action?: ReactNode) => {
    const picture = PICTURES[id];
    return (
      <section
        key={id}
        ref={(node) => {
          sections.current[id] = node;
        }}
        className={depth || id === "start" ? "relative" : "relative border-t border-line"}
        style={depth ? { height: `${100 + HOLD[id]}svh` } : undefined}
      >
        {!depth && picture && (
          <div className="dl-gutter pt-12">
            <img
              src={`/assets/landing/${id}.webp`}
              alt={picture}
              width={900}
              height={600}
              loading="lazy"
              decoding="async"
              className="h-auto w-full max-w-2xl"
            />
          </div>
        )}
        <div
          ref={(node) => {
            texts.current[id] = node;
          }}
          className={`dl-gutter flex flex-col justify-between gap-6 ${
            depth || id === "start" ? "dl-pin" : "py-12"
          }`}
        >
          <div className="flex max-w-[34rem] flex-col gap-3">{words}</div>
          {action}
        </div>
      </section>
    );
  };

  return (
    <div className="dl bg-bg font-sans text-text">
      <header className="dl-gutter fixed inset-x-0 top-0 z-20 flex h-[var(--dl-header)] items-center justify-between bg-bg">
        <div className="flex items-center gap-2.5">
          <MonolithLogo size={28} aria-hidden="true" />
          <span className="text-17 font-semibold">OneDay</span>
        </div>
        <Button variant="ghost" className="-mr-4 text-text" onClick={start}>
          Log in
        </Button>
      </header>

      <main>
        <div onClick={depth ? tapScene : undefined} className="relative">
          <div ref={stageBox} className={depth ? "dl-stage" : "absolute inset-x-0 top-0"} aria-hidden="true">
            {depth && <canvas ref={canvas} className="absolute inset-0 h-full w-full" />}
            <LogoBarStill className={`dl-bar ${ready ? "invisible" : ""}`} />
          </div>

          {chapter(
            "start",
            <>
              <h1 className="dl-display font-heavy">One day.</h1>
              <p className="text-17 text-secondary">
                <span className="text-text">Small steps. Big change.</span> OneDay is an AI habit tracker for
                people who want to keep a promise to themselves.
              </p>
            </>,
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
              {startButton}
              <Button variant="ghost" className="h-12 text-text" onClick={showWhy}>
                See what a day becomes
              </Button>
            </div>,
          )}

          {chapter(
            "alone",
            <>
              <h2 className="dl-heading text-balance font-heavy">One day on its own falls over.</h2>
              <p className="text-17 text-secondary">There is nothing behind it yet.</p>
            </>,
            pushButton,
          )}

          {chapter(
            "again",
            <>
              <p
                ref={counter}
                aria-hidden="true"
                className={depth ? "dl-display font-heavy tabular-nums" : "hidden"}
              >
                Day 1
              </p>
              <h2 className={depth ? "text-22 font-semibold" : "dl-heading text-balance font-heavy"}>
                So you do it again.
              </h2>
              <p className="text-17 text-secondary">
                Same size, same effort. From here, nothing looks different.
              </p>
            </>,
          )}

          {chapter(
            "side",
            <>
              <h2 className="dl-heading text-balance font-heavy">Now look from the side.</h2>
              <p className="text-17 text-secondary">
                A year. Every day you came back is still standing there.
              </p>
            </>,
          )}

          {chapter(
            "missed",
            <>
              <h2 className="dl-heading text-balance font-heavy">You will miss some.</h2>
              <p className="text-17 text-secondary">
                Come back the next day, and the gap stays one day wide. The early ones are crooked. They hold
                too.
              </p>
            </>,
          )}

          {chapter(
            "push",
            <>
              <h2 className="dl-heading text-balance font-heavy">
                {depth ? "Push today now." : "Today leans on all of them."}
              </h2>
              <p className="text-17 text-secondary">
                On a hard day, all the days behind it hold it up.
              </p>
            </>,
            pushButton,
          )}

          {chapter(
            "end",
            <>
              <h2 className="dl-heading text-balance font-heavy">Day 365 looks just like day 1.</h2>
              <p className="text-17 text-secondary">You know what is behind it now. Yours starts today.</p>
            </>,
            startButton,
          )}
        </div>

        <section aria-labelledby="dl-facts" className="dl-gutter border-t border-line py-20 md:py-28">
          <h2 id="dl-facts" className="dl-heading font-heavy">
            What OneDay does
          </h2>
          <dl className="mt-10 max-w-3xl divide-y divide-line">
            {FACTS.map((fact) => (
              <div key={fact.title} className="grid gap-1 py-6 md:grid-cols-[15rem_1fr] md:gap-8">
                <dt className="text-17 font-semibold">{fact.title}</dt>
                <dd className="max-w-[60ch] text-17 text-secondary">{fact.text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-10 max-w-[60ch] text-17 text-secondary">
            Built by students of Kendriya Vidyalaya Gachibowli.
          </p>
        </section>
      </main>

      <footer className="dl-gutter border-t border-line py-8">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 text-15 text-secondary">
          {[
            { label: "Privacy", href: "/privacy" },
            { label: "Terms", href: "/terms" },
            { label: ONEDAY_CONTACT.email, href: ONEDAY_CONTACT.emailMailto },
            { label: ONEDAY_CONTACT.instagramHandle, href: ONEDAY_CONTACT.instagramUrl },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="sweep-link focus-ring inline-flex min-h-[44px] items-center hover:text-text"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <p className="mt-2 text-14 text-secondary">
          © {new Date().getFullYear()} OneDay. All rights reserved.
        </p>
      </footer>

      {signInRequested && (
        <Suspense fallback={null}>
          <SignInSheet
            open={signInOpen}
            onClose={() => setSignInOpen(false)}
            onSignedIn={() => window.location.assign("/")}
          />
        </Suspense>
      )}
    </div>
  );
}
