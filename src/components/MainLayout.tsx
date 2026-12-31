import React from "react";
import { motion } from "motion/react";
import { ChatCircleDots, GearSix, House, ListChecks } from "@phosphor-icons/react";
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

export function MainLayout({ children }: MainLayoutProps) {
  const { activeTab, setActiveTab } = useStore();
  const [isKeyboardOpen, setIsKeyboardOpen] = React.useState(false);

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
          <div className="mx-auto grid max-w-md grid-cols-4 items-center gap-1">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.Icon;

              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(tab.id as any)}
                  onPointerEnter={() => preloadScreen(tab.id)}
                  onPointerDown={() => preloadScreen(tab.id)}
                  onTouchStart={() => preloadScreen(tab.id)}
                  onFocus={() => preloadScreen(tab.id)}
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
                  <Icon
                    size={22}
                    weight="regular"
                    aria-hidden="true"
                    className="relative z-10 shrink-0"
                  />
                  <span className="relative z-10 leading-none">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
