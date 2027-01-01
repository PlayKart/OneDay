// src/components/coach/CoachHeader.tsx

import React, { useState, useRef, useEffect } from "react";
import {
  List,
  Plus,
  DotsThreeVertical,
  ArrowCounterClockwise,
  Trash,
  SidebarSimple,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { AICoachAvatar } from "../AICoachIcon";
import { cleanCoachTitle } from "../../utils/coachUtils";

interface CoachHeaderProps {
  activeTitle?: string;
  isDesktopSidebarOpen: boolean;
  onToggleMobileDrawer: () => void;
  onToggleDesktopSidebar: () => void;
  onNewChat: () => void;
  onClearChat: () => void;
  onDeleteChat: () => void;
  hasActiveSession: boolean;
  chatLoading: boolean;
}

export const CoachHeader: React.FC<CoachHeaderProps> = ({
  activeTitle,
  isDesktopSidebarOpen,
  onToggleMobileDrawer,
  onToggleDesktopSidebar,
  onNewChat,
  onClearChat,
  onDeleteChat,
  hasActiveSession,
  chatLoading,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const displayTitle = cleanCoachTitle(activeTitle);

  return (
    <header className="px-3 sm:px-4 py-2.5 border-b border-line/[0.08] bg-surface/95 backdrop-blur-xl flex items-center justify-between gap-2 shrink-0 z-20 h-14 w-full select-none">
      {/* Left: Controls & Brand */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        {/* Mobile Hamburger Toggle */}
        <button
          onClick={onToggleMobileDrawer}
          className="md:hidden w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-text hover:text-text bg-text/[0.04] hover:bg-text/[0.08] border border-line/[0.08] flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line"
          aria-label="Open chat history"
          title="Chat History"
        >
          <List size={16} />
        </button>

        {/* Desktop Sidebar Toggle Button */}
        <button
          onClick={onToggleDesktopSidebar}
          className="hidden md:flex w-11 h-11 rounded-xl text-text hover:text-text bg-text/[0.03] hover:bg-text/[0.08] border border-line/[0.07] items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line"
          aria-label={isDesktopSidebarOpen ? "Hide sidebar" : "Show sidebar"}
          title={isDesktopSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        >
          {isDesktopSidebarOpen ? <SidebarSimple size={15} /> : <SidebarSimple size={15} />}
        </button>

        {/* Coach Avatar Badge */}
        <div className="hidden sm:flex shrink-0">
          <AICoachAvatar size="md" active animate={chatLoading} />
        </div>

        {/* Title and Status */}
        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-heavy   text-text font-mono leading-none truncate">
              ONE DAY COACH
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-surface " />
              <span className="text-[9px] font-semibold text-secondary   hidden xs:inline">
                Online
              </span>
            </div>
          </div>
          <p className="text-xs font-semibold text-text truncate mt-0.5 leading-snug">
            {displayTitle}
          </p>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Prominent New Chat Button */}
        <motion.button
          onClick={onNewChat}
          whileTap={{ scale: 0.95 }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-text hover:bg-text text-bg border border-line text-xs font-bold transition-all cursor-pointer  active:scale-95 shrink-0"
          title="Start new conversation"
        >
          <Plus size={13} strokeWidth={3} />
          <span className="font-bold  text-[11px] sm:text-xs whitespace-nowrap">
            New Chat
          </span>
        </motion.button>

        {/* Dropdown Menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="w-8.5 h-8.5 rounded-xl border border-line/[0.08] bg-text/[0.03] hover:bg-text/[0.08] text-text hover:text-text transition-all cursor-pointer active:scale-95 flex items-center justify-center"
            aria-label="More options"
          >
            <DotsThreeVertical size={14} />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 mt-2 w-48 bg-surface border border-line/[0.12] rounded-2xl  py-1.5 z-50 backdrop-blur-2xl divide-y divide-line/[0.06]"
              >
                <div className="py-1">
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      onClearChat();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-text hover:bg-text/[0.08] hover:text-text transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <ArrowCounterClockwise size={13} className="text-text" />
                    <span>Clear Messages</span>
                  </button>
                </div>

                {hasActiveSession && (
                  <div className="py-1">
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        onDeleteChat();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-semibold text-error hover:bg-error/15 transition-colors flex items-center gap-2.5 cursor-pointer"
                    >
                      <Trash size={13} />
                      <span>Delete Chat</span>
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
};
