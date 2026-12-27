import React from "react";
import { useStore } from "../store/useStore";
import { ChatCircle, CheckSquare, GearSix, House } from "@phosphor-icons/react";
import { SyncStatusBadge } from "./SyncStatusBadge";

interface MainLayoutProps {
  children: React.ReactNode;
}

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

  const tabs = [
    { id: "dashboard", icon: House, label: "Today" },
    { id: "habits", icon: CheckSquare, label: "Habits" },
    { id: "coach", icon: ChatCircle, label: "Coach" },
    { id: "settings", icon: GearSix, label: "Settings" },
  ] as const;

  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden bg-bg text-text">
      {/* Non-blocking sync status: background refreshes never block the mounted app. */}
      <div className="pointer-events-none fixed right-4 top-3 z-40">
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
          aria-label="Bottom Navigation"
          className="fixed bottom-0 z-50 w-full border-t border-line bg-bg px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        >
          <div role="tablist" aria-label="Main navigation tabs" className="mx-auto flex max-w-md items-center justify-between">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`${tab.label} tab`}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex min-h-11 min-w-[64px] select-none flex-col items-center gap-1 rounded-control px-2 py-1 text-13 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isActive ? "font-medium text-text" : "text-secondary hover:text-text"
                  }`}
                >
                  <span className="relative flex h-6 items-center justify-center">
                    <Icon size={22} weight="regular" aria-hidden="true" />
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
