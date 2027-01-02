// src/components/AICoach.tsx

import React, { useState, useRef, useEffect, useCallback } from "react";
import { toast } from "react-hot-toast";
import { useStore } from "../store/useStore";
import { chatService } from "../services/chatService";
import { CoachHeader } from "./coach/CoachHeader";
import { CoachHistoryDrawer } from "./coach/CoachHistoryDrawer";
import { CoachEmptyState } from "./coach/CoachEmptyState";
import { CoachMessageItem } from "./coach/CoachMessageItem";
import { CoachComposer } from "./coach/CoachComposer";
import { CoachThinkingIndicator } from "./coach/CoachThinkingIndicator";

export const AICoach: React.FC = () => {
  const {
    chatSessions,
    activeChatId,
    chatMessages,
    chatLoading,
    sessionsLoading,
    coachError,
    clearCoachError,
    fetchSessions,
    createSession,
    selectSession,
    deleteSession,
    renameSession,
    pinSession,
    sendChatMessage,
    regenerateMessage,
    editPreviousMessage,
    user,
    habits,
    initialized,
  } = useStore();

  // Layout State
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);

  // Scroll & Viewport refs
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevLoadingRef = useRef(chatLoading);
  const prevMsgCountRef = useRef(chatMessages?.length || 0);
  const userJustSentRef = useRef(false);
  const isSendingRef = useRef(false);
  const hasFetchedInitialSessions = useRef(false);

  // Fetch initial chat sessions safely ONCE when store is initialized
  useEffect(() => {
    if (initialized && !hasFetchedInitialSessions.current) {
      hasFetchedInitialSessions.current = true;
      fetchSessions(false);
    }
  }, [initialized, fetchSessions]);

  const activeSession = chatSessions.find((s) => s.id === activeChatId);

  // Auto-scroll management
  const isNearBottom = useCallback(() => {
    if (!scrollContainerRef.current) return true;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    return scrollHeight - scrollTop - clientHeight < 160;
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    }
  }, []);

  // Respond to message updates or loading state transitions
  useEffect(() => {
    const prevLoading = prevLoadingRef.current;
    const prevCount = prevMsgCountRef.current;
    const currentCount = chatMessages?.length || 0;

    const isNewMessage = currentCount > prevCount;
    const finishedGenerating = prevLoading && !chatLoading;
    const userJustSent = userJustSentRef.current;

    if (userJustSent || finishedGenerating) {
      scrollToBottom(true);
      userJustSentRef.current = false;
    } else if (isNewMessage || chatLoading) {
      if (isNearBottom()) {
        scrollToBottom(true);
      }
    }

    prevLoadingRef.current = chatLoading;
    prevMsgCountRef.current = currentCount;
  }, [chatMessages, chatLoading, isNearBottom, scrollToBottom]);

  // Scroll to bottom when changing active session
  useEffect(() => {
    scrollToBottom(false);
  }, [activeChatId, scrollToBottom]);

  // Handlers
  const handleSendMessage = async (text: string) => {
    if (!text.trim() || chatLoading || isSendingRef.current) return;
    isSendingRef.current = true;
    userJustSentRef.current = true;
    scrollToBottom(true);
    try {
      await sendChatMessage(text.trim());
    } catch (err: any) {
      console.error("[AICoach] Delivery non-fatal error:", err);
    } finally {
      isSendingRef.current = false;
    }
  };

  const handleActionComplete = useCallback((resultMessage: string) => {
    if (!resultMessage) return;
    const newMsg = {
      id: `action-res-${Date.now()}`,
      role: "assistant" as const,
      content: resultMessage,
      createdAt: new Date().toISOString(),
    };

    useStore.setState((state) => ({
      chatMessages: [...(state.chatMessages || []), newMsg],
    }));

    if (activeChatId) {
      chatService.saveMessage(activeChatId, newMsg).catch((e) => {
        console.warn("[AICoach] Background chatService saveMessage failed:", e);
      });
    }

    scrollToBottom(true);
  }, [activeChatId, scrollToBottom]);

  const handleStartNewChat = async () => {
    try {
      await createSession();
      useStore.getState().clearAllPendingActions();
      setIsMobileDrawerOpen(false);
      toast.success("New chat started");
    } catch (e) {
      console.error("Failed to start new chat:", e);
      toast.error("Could not start new chat");
    }
  };

  const handleClearChat = () => {
    useStore.getState().clearAllPendingActions();
    useStore.setState({
      chatMessages: [],
      pendingHabitAction: null,
      pendingActions: {},
      isPreparingHabit: false,
      isConfirmingHabit: false,
      coachError: null,
    });
    toast.success("Session messages cleared");
  };

  const handleDeleteActiveChat = async () => {
    if (!activeChatId) return;
    if (window.confirm("Delete this entire conversation?")) {
      try {
        await deleteSession(activeChatId);
        toast.success("Chat deleted");
      } catch (e) {
        console.error("Delete chat failed:", e);
        toast.error("Failed to delete chat");
      }
    }
  };

  const safeMessages = Array.isArray(chatMessages) ? chatMessages : [];
  const hasMessages = safeMessages.length > 0;

  // Extract suggestions from the most recent assistant message if available
  const lastAssistantMessage = [...safeMessages].reverse().find((m) => m.role === "assistant" && !m.isStreaming);
  const activeSuggestions = (lastAssistantMessage?.suggestions as any[]) || undefined;

  // The thinking row shows for send, regenerate and quick actions. It goes away
  // as soon as streamed text arrives, the full reply lands, or an error shows.
  const firstStreamedText = safeMessages.some(
    (m) =>
      m.role === "assistant" &&
      m.isStreaming &&
      typeof m.content === "string" &&
      m.content.trim() !== "" &&
      m.content.trim() !== "..."
  );
  const isRegenerating = safeMessages.some((m) => m.isRegenerating);
  const hasPendingPlaceholder = safeMessages.some(
    (m) => m.role === "assistant" && m.isStreaming && m.content === "..."
  );
  const showThinking =
    !firstStreamedText && (chatLoading || isRegenerating || hasPendingPlaceholder);

  return (
    <div className="flex h-full w-full bg-surface text-text overflow-hidden relative">
      {/* HISTORY DRAWER (Sidebar on Desktop, Slide-out on Mobile) */}
      <CoachHistoryDrawer
        sessions={chatSessions}
        activeChatId={activeChatId}
        sessionsLoading={sessionsLoading}
        isOpenMobile={isMobileDrawerOpen}
        isOpenDesktop={isDesktopSidebarOpen}
        user={user}
        onCloseMobile={() => setIsMobileDrawerOpen(false)}
        onSelectSession={(id) => selectSession(id)}
        onNewChat={handleStartNewChat}
        onRenameSession={(id, title) => renameSession(id, title)}
        onPinSession={(id) => pinSession(id)}
        onDeleteSession={(id) => deleteSession(id)}
      />

      {/* ACTIVE CONVERSATION PANE */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-surface relative">
        {/* Header */}
        <CoachHeader
          activeTitle={activeSession?.title}
          isDesktopSidebarOpen={isDesktopSidebarOpen}
          onToggleMobileDrawer={() => setIsMobileDrawerOpen(!isMobileDrawerOpen)}
          onToggleDesktopSidebar={() => setIsDesktopSidebarOpen(!isDesktopSidebarOpen)}
          onNewChat={handleStartNewChat}
          onClearChat={handleClearChat}
          onDeleteChat={handleDeleteActiveChat}
          hasActiveSession={Boolean(activeChatId)}
          chatLoading={chatLoading}
        />

        {/* Subtle Reconnect Banner if Coach Sync Failed */}
        {coachError && (
          <div className="mx-4 my-2 px-3 py-2 rounded-xl bg-accent border border-accent text-accent text-xs flex items-center justify-between gap-2 shrink-0 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 truncate">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse shrink-0" />
              <span className="truncate">{coachError}. You can still review cached discussions.</span>
            </div>
            <button
              onClick={() => {
                clearCoachError();
                fetchSessions();
              }}
              className="px-2.5 py-1 rounded-lg bg-accent hover:bg-accent text-accent font-bold text-[11px]   transition-colors shrink-0 cursor-pointer active:scale-95"
            >
              Retry
            </button>
          </div>
        )}

        {/* Message Thread or Empty State */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 py-3 sm:py-4 space-y-1 scrollbar-thin scrollbar-thumb-white/10 select-text"
        >
          {!hasMessages ? (
            <CoachEmptyState
              user={user}
              habits={habits}
              onSelectPrompt={handleSendMessage}
              disabled={chatLoading}
            />
          ) : (
            <>
              {safeMessages.map((msg, idx) => {
                // If message is the placeholder assistant during loading, don't double render if we show thinking indicator
                if (msg.role === "assistant" && msg.isStreaming && msg.content === "...") {
                  return null;
                }

                return (
                  <CoachMessageItem
                    key={msg.id || idx}
                    message={msg}
                    isLast={idx === safeMessages.length - 1}
                    onRegenerate={(id) => regenerateMessage(id)}
                    onEditAndResend={(id, newContent) => editPreviousMessage(id, newContent)}
                    onActionComplete={handleActionComplete}
                  />
                );
              })}

              {/* Thinking row while a reply is generated */}
              {showThinking && <CoachThinkingIndicator />}

              <div ref={messagesEndRef} className="h-2 shrink-0" />
            </>
          )}
        </div>

        {/* Message Composer */}
        <div data-tour="coach-input-area" className="w-full">
          <CoachComposer
            onSendMessage={handleSendMessage}
            loading={chatLoading}
            habits={habits}
            hasMessages={hasMessages}
            suggestions={activeSuggestions}
          />
        </div>
      </div>
    </div>
  );
};
export default AICoach;
