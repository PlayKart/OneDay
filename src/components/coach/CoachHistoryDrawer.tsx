// src/components/coach/CoachHistoryDrawer.tsx

import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  MagnifyingGlass,
  X,
  ChatCircle,
  PushPin,
  PencilSimple,
  Trash,
  DotsThree,
  Fire,
  User as UserIcon,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { ChatSession, User } from "../../types";
import { LogoBar } from "../MonolithLogo";
import { FloatingField } from "../ui/FloatingField";
import {
  cleanCoachTitle,
  groupSessionsByDate,
  formatRelativeTime,
} from "../../utils/coachUtils";

interface CoachHistoryDrawerProps {
  sessions: ChatSession[];
  activeChatId: string | null;
  sessionsLoading: boolean;
  isOpenMobile: boolean;
  isOpenDesktop: boolean;
  user: User | null;
  onCloseMobile: () => void;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onRenameSession: (id: string, newTitle: string) => Promise<void>;
  onPinSession: (id: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
}

export const CoachHistoryDrawer: React.FC<CoachHistoryDrawerProps> = ({
  sessions,
  activeChatId,
  sessionsLoading,
  isOpenMobile,
  isOpenDesktop,
  user,
  onCloseMobile,
  onSelectSession,
  onNewChat,
  onRenameSession,
  onPinSession,
  onDeleteSession,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [activeMenuSessionId, setActiveMenuSessionId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  // Close context menus on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setActiveMenuSessionId(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Filter sessions by search query
  const filteredSessions = useMemo(() => {
    if (!searchQuery.trim()) return sessions;
    const q = searchQuery.toLowerCase();
    return sessions.filter((s) =>
      cleanCoachTitle(s.title).toLowerCase().includes(q)
    );
  }, [sessions, searchQuery]);

  // Group filtered sessions chronologically
  const grouped = useMemo(
    () => groupSessionsByDate(filteredSessions),
    [filteredSessions]
  );

  const handleSaveRename = async (sessionId: string) => {
    if (renameText.trim()) {
      await onRenameSession(sessionId, renameText.trim());
    }
    setEditingSessionId(null);
  };

  // Keyboard access: Escape closes the mobile history drawer.
  useEffect(() => {
    if (!isOpenMobile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseMobile();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpenMobile, onCloseMobile]);

  const renderSessionItem = (session: ChatSession) => {
    const isActive = activeChatId === session.id;
    const isEditing = editingSessionId === session.id;
    const isMenuOpen = activeMenuSessionId === session.id;
    const isPinned = Boolean(session.isPinned || session.is_pinned);
  
  const displayTitle = cleanCoachTitle(session.title);
    const timeLabel = formatRelativeTime(
      session.updatedAt || session.updated_at || session.createdAt || session.created_at
    );

    return (
      <div
        key={session.id}
        onClick={() => {
          if (!isEditing) {
            onSelectSession(session.id);
            onCloseMobile();
          }
        }}
        className={`group relative flex items-center justify-between p-2.5 pl-3 rounded-xl transition-all cursor-pointer border min-h-[46px] select-none ${
          isActive
            ? "bg-surface border-line/[0.16] text-text "
            : "bg-transparent border-transparent hover:bg-surface hover:border-line/[0.06] text-text hover:text-text"
        }`}
      >
        {/* Active Monolith Pillar Accent Bar */}
        {isActive && (
          <div className="absolute left-1 top-2.5 bottom-2.5 w-[3px] rounded-full bg-text " />
        )}

        <div className="flex items-center gap-2.5 min-w-0 flex-1 pl-1">
          <div
            className={`w-6.5 h-6.5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
              isActive
                ? "bg-surface text-text border border-line "
                : "bg-text/[0.03] text-text group-hover:text-text border border-line/[0.05]"
            }`}
          >
            <LogoBar size={12} className={isActive ? "text-white" : "text-secondary"} />
          </div>

          {isEditing ? (
            <FloatingField
              label="Chat name"
              value={renameText}
              onChange={setRenameText}
              onKeyDown={async (e) => {
                if (e.key === "Enter") {
                  await handleSaveRename(session.id);
                } else if (e.key === "Escape") {
                  setEditingSessionId(null);
                }
              }}
              onBlur={() => handleSaveRename(session.id)}
              onClick={(e) => e.stopPropagation()}
              autoFocus
              className="min-w-0 flex-1"
              inputClassName="min-h-[44px] pb-1 pt-4 text-13"
            />
          ) : (
            <div className="min-w-0 flex-1">
              <p
                className={`text-xs truncate leading-snug  ${
                  isActive
                    ? "font-semibold text-text"
                    : "font-medium text-text group-hover:text-text"
                }`}
              >
                {displayTitle}
              </p>
              <div className="flex items-center gap-1.5 text-[10px] text-text group-hover:text-text mt-0.5 font-medium leading-none">
                {isPinned && (
                  <span className="inline-flex items-center gap-0.5 text-accent text-[9px] font-semibold">
                    <PushPin size={8} className="fill-accent text-accent" />
                  </span>
                )}
                <span>{timeLabel}</span>
              </div>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1 shrink-0 ml-2">
          <div className={`relative ${isMenuOpen ? "block" : "group-hover:block md:hidden"}`}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setActiveMenuSessionId(isMenuOpen ? null : session.id);
              }}
              className="w-6.5 h-6.5 rounded-lg hover:bg-surface text-text hover:text-text flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Conversation options"
            >
              <DotsThree size={13} />
            </button>

            {isMenuOpen && (
              <div
                className="absolute right-0 mt-1 w-38 bg-surface border border-line/[0.14] rounded-xl  py-1 z-50 backdrop-blur-2xl divide-y divide-line/[0.06]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="py-0.5">
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      setActiveMenuSessionId(null);
                      await onPinSession(session.id);
                    }}
                    className="w-full text-left px-3 py-1.5 text-[11px] text-text hover:text-text hover:bg-text/[0.08] flex items-center gap-2 font-medium transition-colors cursor-pointer"
                  >
                    <PushPin
                      size={11}
                      className={isPinned ? "text-accent fill-accent" : "text-text"}
                    />
                    {isPinned ? "Unpin Chat" : "Pin to Top"}
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveMenuSessionId(null);
                      setEditingSessionId(session.id);
                      setRenameText(session.title || "");
                    }}
                    className="w-full text-left px-3 py-1.5 text-[11px] text-text hover:text-text hover:bg-text/[0.08] flex items-center gap-2 font-medium transition-colors cursor-pointer"
                  >
                    <PencilSimple size={11} className="text-text" />
                    Rename
                  </button>
                </div>

                <div className="py-0.5">
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      setActiveMenuSessionId(null);
                      if (window.confirm("Delete this conversation?")) {
                        await onDeleteSession(session.id);
                      }
                    }}
                    className="w-full text-left px-3 py-1.5 text-[11px] text-error hover:bg-error/15 flex items-center gap-2 font-semibold transition-colors cursor-pointer"
                  >
                    <Trash size={11} />
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderSection = (title: string, items: ChatSession[]) => {
    if (items.length === 0) return null;
    return (
      <div key={title} className="space-y-0.5 pt-2 first:pt-0">
        <div className="px-2.5 py-1 flex items-center justify-between">
          <span className="text-[10px] font-bold   text-text font-mono">
            {title}
          </span>
          <span className="text-[9px] text-secondary font-semibold">{items.length}</span>
        </div>
        <div className="space-y-0.5">{items.map((s) => renderSessionItem(s))}</div>
      </div>
    );
  };

  const drawerContent = (
    <div
      ref={menuContainerRef}
      className="h-full flex flex-col justify-between bg-surface border-r border-line/[0.08] select-none w-full max-w-full overflow-x-hidden"
    >
      {/* Top Header */}
      <div className="px-3.5 py-3 flex items-center justify-between border-b border-line/[0.07] shrink-0 h-14 bg-surface/95 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-text " />
          <span className="text-[11px] font-heavy   text-text font-mono">
            Chat History
          </span>
          <span className="px-1.5 py-0.5 rounded-md bg-text/[0.06] border border-line/[0.08] text-[10px] font-bold text-text font-mono leading-none">
            {sessions.length}
          </span>
        </div>

        {/* Mobile Close Button */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="md:hidden w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-text hover:text-text bg-text/[0.03] hover:bg-text/[0.08] border border-line/[0.06] flex items-center justify-center transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line"
          aria-label="Close chat history"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {/* Search Input */}
      <div className="px-3 pt-2.5 pb-1.5 shrink-0">
        <div className="relative">
          <FloatingField
            label="Search conversations"
            value={searchQuery}
            onChange={setSearchQuery}
            inputClassName="pr-10 text-13"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-text hover:text-text hover:bg-surface transition-colors cursor-pointer"
              aria-label="Clear search"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* + NEW CHAT Button */}
      <div className="px-3 py-1.5 shrink-0">
        <motion.button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          whileTap={{ scale: 0.97 }}
          className="w-full py-2.5 px-4 rounded-xl bg-text hover:bg-text text-bg text-xs font-bold   transition-all  cursor-pointer flex items-center justify-center text-center font-mono"
        >
          + NEW CHAT
        </motion.button>
      </div>

      {/* Session History List */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-1.5 space-y-1 scrollbar-thin scrollbar-thumb-white/10 min-h-0">
        {sessionsLoading ? (
          <div className="space-y-2 px-1 py-2">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="p-3 rounded-xl bg-surface border border-line/[0.05] animate-pulse space-y-2"
              >
                <div className="h-3 w-3/4 bg-surface rounded" />
                <div className="h-2 w-1/3 bg-surface rounded" />
              </div>
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 px-4 text-center select-none">
            <div className="w-10 h-10 rounded-2xl bg-text/[0.04] border border-line/[0.07] flex items-center justify-center text-text mb-3 ">
              <ChatCircle size={17} />
            </div>
            <p className="text-xs font-semibold text-text">
              {searchQuery ? "No matching chats" : "No chat history"}
            </p>
            <p className="text-[11px] text-text mt-1 max-w-[190px] leading-relaxed">
              {searchQuery
                ? "Try a different search query."
                : "Start a new conversation with your OneDay Coach."}
            </p>
          </div>
        ) : (
          <>
            {renderSection("Pinned", grouped.pinned)}
            {renderSection("Today", grouped.today)}
            {renderSection("Yesterday", grouped.yesterday)}
            {renderSection("Previous 7 Days", grouped.thisWeek)}
            {renderSection("Earlier", grouped.earlier)}
          </>
        )}
      </div>

      {/* Bottom Profile / Stat Badge */}
      <div className="p-3 border-t border-line/[0.08] shrink-0 bg-surface/95 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-text/[0.06] border border-line flex items-center justify-center shrink-0  text-text">
            <UserIcon size={14} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-text truncate">
              {user?.name || "OneDay User"}
            </p>
            <div className="flex items-center gap-1.5 text-[10px] text-text font-medium">
              <span>Level {user?.level || 1}</span>
              <span className="text-secondary">•</span>
              <span className="text-text flex items-center gap-0.5 font-semibold">
                <Fire size={10} className="fill-current text-text" />
                {user?.currentStreak ?? user?.streak ?? 0}d streak
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* DESKTOP SIDEBAR (Visible on md: when isOpenDesktop is true) */}
      <div
        className={`hidden md:block shrink-0 transition-all duration-300 ease-out h-full overflow-hidden ${
          isOpenDesktop ? "w-72 lg:w-80 border-r border-line/[0.08]" : "w-0 border-r-0"
        }`}
      >
        <div className="w-72 lg:w-80 h-full">{drawerContent}</div>
      </div>

      {/* MOBILE SLIDE-OUT DRAWER */}
      <AnimatePresence>
        {isOpenMobile && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-bg backdrop-blur-sm z-40"
            />

            {/* Slide-out Drawer Panel */}
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Chat history"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 35 }}
              className="relative z-50 w-[84vw] max-w-[300px] sm:max-w-[320px] h-full  overflow-hidden"
            >
              {drawerContent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
