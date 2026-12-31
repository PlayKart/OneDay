import React from "react";
import { useStore } from "../store/useStore";
import { SyncStatusBadge } from "./SyncStatusBadge";

interface MainLayoutProps {
  children: React.ReactNode;
}

const TABS = [
  { id: "dashboard", label: "Today" },
  { id: "habits", label: "Habits" },
  { id: "coach", label: "Coach" },
  { id: "settings", label: "Settings" },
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

              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex min-h-11 select-none items-center justify-center rounded-control px-2 text-15 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isActive
                      ? "bg-surface font-medium text-text"
                      : "text-secondary hover:text-text"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
