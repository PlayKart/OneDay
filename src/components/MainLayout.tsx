import React from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import {
  ChatCircleDots,
  GearSix,
  House,
  ListChecks,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import { SyncStatusBadge } from "./SyncStatusBadge";
import { preloadScreen } from "../utils/preloadScreens";

interface MainLayoutProps {
  children: React.ReactNode;
}

const TABS = [
  { id: "dashboard", label: "Today", Icon: House },
  { id: "habits", label: "Habits", Icon: ListChecks },
  { id: "coach", label: "Coach", Icon: ChatCircleDots },
  { id: "settings", label: "Settings", Icon: GearSix },
] as const;

type TabId = (typeof TABS)[number]["id"];

interface NavTabProps {
  tab: (typeof TABS)[number];
  isActive: boolean;
  weight: MotionValue<number>;
  buttonRef: (node: HTMLButtonElement | null) => void;
  onSelect: (id: TabId, event: React.MouseEvent<HTMLButtonElement>) => void;
  onPreload: (id: TabId) => void;
}

function NavTab({ tab, isActive, weight, buttonRef, onSelect, onPreload }: NavTabProps) {
  const Icon = tab.Icon;
  const smooth = useSpring(weight, { stiffness: 480, damping: 28, mass: 0.6 });
  const scale = useTransform(smooth, (w) => 1 + 0.25 * w);
  const y = useTransform(smooth, (w) => -3 * w);

  return (
    <button
      ref={buttonRef}
      type="button"
      data-nav-tab={tab.id}
      aria-current={isActive ? "page" : undefined}
      onClick={(event) => onSelect(tab.id, event)}
      onPointerEnter={() => onPreload(tab.id)}
      onFocus={() => onPreload(tab.id)}
      className={`relative flex min-h-11 select-none flex-col items-center justify-center gap-0.5 rounded-control px-2 py-1.5 text-13 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isActive ? "font-medium text-accent" : "text-secondary hover:text-text"
      }`}
    >
      {isActive && (
        <motion.span
          layoutId="nav-pill"
          aria-hidden="true"
          className="absolute inset-0 rounded-control bg-hover"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      )}
      <motion.span
        aria-hidden="true"
        style={{ scale, y }}
        className="relative z-10 flex shrink-0 items-center justify-center"
      >
        <Icon size={22} weight="regular" aria-hidden="true" className="shrink-0" />
      </motion.span>
      <span className="relative z-10 leading-none">{tab.label}</span>
    </button>
  );
}

export function MainLayout({ children }: MainLayoutProps) {
  const { activeTab, setActiveTab } = useStore();
  const [isKeyboardOpen, setIsKeyboardOpen] = React.useState(false);
  const shouldReduceMotion = useReducedMotion();
  const rowRef = React.useRef<HTMLDivElement>(null);
  const pressedRef = React.useRef(false);
  const ignoreNextClickRef = React.useRef(false);
  const buttonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  // One weight per tab. Pointer position drives the weights; each NavTab
  // springs its icon scale and lift from its own weight.
  const w0 = useMotionValue(0);
  const w1 = useMotionValue(0);
  const w2 = useMotionValue(0);
  const w3 = useMotionValue(0);
  const weights = [w0, w1, w2, w3];

  const updateWave = React.useCallback(
    (clientX: number) => {
      const buttons = buttonRefs.current.filter(
        (node): node is HTMLButtonElement => node !== null
      );
      if (buttons.length === 0) return;
      const rects = buttons.map((button) => button.getBoundingClientRect());
      const step = rects[0].width || 1;
      rects.forEach((rect, index) => {
        const center = rect.left + rect.width / 2;
        const weight = Math.max(0, 1 - Math.abs(clientX - center) / (step * 1.6));
        weights[index]?.set(weight);
      });
    },
    // weights are stable motion values
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const clearWave = React.useCallback(() => {
    weights.forEach((weight) => weight.set(0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (shouldReduceMotion) clearWave();
  }, [shouldReduceMotion, clearWave]);

  const tabAt = (clientX: number, clientY: number): TabId | null => {
    const row = rowRef.current;
    if (!row) return null;
    const element = document.elementFromPoint(clientX, clientY);
    const tabElement = element?.closest<HTMLElement>("[data-nav-tab]");
    if (!tabElement || !row.contains(tabElement)) return null;
    return tabElement.dataset.navTab as TabId;
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    ignoreNextClickRef.current = false;
    pressedRef.current = true;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Capture is best effort; the row still gets moves while inside it.
    }
    const id = tabAt(event.clientX, event.clientY);
    if (id) preloadScreen(id);
    if (!shouldReduceMotion) updateWave(event.clientX);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (shouldReduceMotion) return;
    updateWave(event.clientX);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const wasPressed = pressedRef.current;
    pressedRef.current = false;
    clearWave();
    if (!wasPressed) return;
    const id = tabAt(event.clientX, event.clientY);
    if (!id) return;
    ignoreNextClickRef.current = true;
    window.setTimeout(() => {
      ignoreNextClickRef.current = false;
    }, 80);
    preloadScreen(id);
    setActiveTab(id as any);
  };

  const handlePointerCancel = () => {
    pressedRef.current = false;
    clearWave();
  };

  const handlePointerLeave = () => {
    if (!pressedRef.current) clearWave();
  };

  const handleSelect = (id: TabId, event: React.MouseEvent<HTMLButtonElement>) => {
    // Pointer presses activate on release (which may be on another tab).
    // Keyboard and assistive clicks arrive here without a pointer press.
    if (ignoreNextClickRef.current && event.detail > 0) {
      ignoreNextClickRef.current = false;
      return;
    }
    setActiveTab(id as any);
  };

  React.useEffect(() => {
    const detectKeyboard = () => {
      if (window.visualViewport) {
        // If the visual viewport height is significantly less than innerHeight, a keyboard is up
        setIsKeyboardOpen(window.visualViewport.height < window.innerHeight * 0.85);
      } else {
        setIsKeyboardOpen(window.innerHeight < window.screen.height * 0.7);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", detectKeyboard);
    }
    window.addEventListener("resize", detectKeyboard);

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", detectKeyboard);
      }
      window.removeEventListener("resize", detectKeyboard);
    };
  }, []);

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-bg text-text">
      {/* Non-blocking sync status: background refreshes never block the mounted app. */}
      <div className="pointer-events-none fixed right-4 top-3 z-40">
        <SyncStatusBadge className="pointer-events-auto" />
      </div>
      <main
        className={`min-h-0 flex-1 ${
          activeTab === "coach"
            ? `flex flex-col overflow-hidden ${isKeyboardOpen ? "pb-0" : "pb-[calc(4.5rem+env(safe-area-inset-bottom))]"}`
            : `overflow-y-auto ${isKeyboardOpen ? "pb-4" : "pb-[calc(4.75rem+env(safe-area-inset-bottom))]"}`
        } scrollbar-hide`}
      >
        {children}
      </main>

      {!isKeyboardOpen && (
        <nav
          aria-label="Main navigation"
          className="fixed bottom-0 left-0 right-0 z-50 w-full border-t border-line bg-bg px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
        >
          <div
            ref={rowRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onPointerLeave={handlePointerLeave}
            className="mx-auto grid max-w-md touch-none grid-cols-4 items-center gap-1"
          >
            {TABS.map((tab, index) => (
              <NavTab
                key={tab.id}
                tab={tab}
                isActive={activeTab === tab.id}
                weight={weights[index]}
                buttonRef={(node) => {
                  buttonRefs.current[index] = node;
                }}
                onSelect={handleSelect}
                onPreload={preloadScreen}
              />
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
