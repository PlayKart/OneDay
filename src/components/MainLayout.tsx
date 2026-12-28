import React from "react";
import { useStore } from "../store/useStore";
import { SyncStatusBadge } from "./SyncStatusBadge";
import { isFeatureAllowed } from "../utils/parentConsent";
import { useParentalSnapshot } from "./parental/ParentalAccessContext";

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const { activeTab, setActiveTab } = useStore();
  const parentalSnapshot = useParentalSnapshot();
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

  const allTabs = [
    { id: "dashboard", label: "Today" },
    { id: "habits", label: "Habits" },
    { id: "coach", label: "Coach" },
    { id: "settings", label: "Settings" },
  ] as const;

  const tabs = allTabs.filter((tab) => {
    if (tab.id === "coach") return isFeatureAllowed(parentalSnapshot, "ai_coach");
    if (tab.id === "habits") return isFeatureAllowed(parentalSnapshot, "habits");
    return true;
  });

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-bg text-text">
      {/* Non-blocking sync status: background refreshes never block the mounted app. */}
      <div className="pointer-events-none fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-[22px] z-40">
        <SyncStatusBadge className="pointer-events-auto" />
      </div>
      <main className={`min-h-0 flex-1 ${
        activeTab === 'coach'
          ? `flex flex-col overflow-hidden ${isKeyboardOpen ? 'pb-0' : 'pb-[calc(5.2rem+env(safe-area-inset-bottom))]'}`
          : `overflow-y-auto ${isKeyboardOpen ? 'pb-4' : 'pb-[calc(6.5rem+env(safe-area-inset-bottom))]'}`
      } scrollbar-hide`}>
        {children}
      </main>

      {!isKeyboardOpen && (
        <nav
          aria-label="Main navigation"
          className="fixed bottom-0 z-50 w-full border-t border-line bg-bg pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2"
        >
          <div className="mx-auto flex max-w-[560px] items-center justify-between px-[22px]">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex min-h-11 min-w-11 select-none items-center justify-center rounded-control px-3 py-2 text-13 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isActive ? "font-semibold text-text" : "text-secondary hover:text-text"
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
