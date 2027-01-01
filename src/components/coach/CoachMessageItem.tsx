// src/components/coach/CoachMessageItem.tsx

import React, { useState, useMemo, Component, ErrorInfo, ReactNode } from "react";
import Markdown from "react-markdown";
import {
  Warning,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { ChatMessage } from "../../types";
import { LogoBar } from "../MonolithLogo";
import { FloatingField } from "../ui/FloatingField";
import { CoachMessageActions } from "./CoachMessageActions";
import { parseCoachActionFromMessage } from "./actions/actionParser";
import { CoachActionCard } from "./actions/CoachActionCard";
import { useStore } from "../../store/useStore";
import { sanitizeExternalUrl } from "../../utils/urlSafety";

interface ItemErrorBoundaryProps {
  children: ReactNode;
  fallbackText?: string;
}

interface ItemErrorBoundaryState {
  hasError: boolean;
}

class MessageItemErrorBoundary extends Component<ItemErrorBoundaryProps, ItemErrorBoundaryState> {
  public override state: ItemErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ItemErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn("[CoachMessageItem] Render warning caught:", error, errorInfo);
  }

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="p-3 rounded-xl bg-surface border border-line text-text text-xs">
          {this.props.fallbackText || "Message content rendered."}
        </div>
      );
    }
    return this.props.children;
  }
}

interface CoachMessageItemProps {
  message: ChatMessage;
  isLast: boolean;
  onRegenerate?: (messageId: string) => void;
  onEditAndResend?: (messageId: string, newContent: string) => void;
  onActionComplete?: (resultMessage: string) => void;
}

export const CoachMessageItem: React.FC<CoachMessageItemProps> = ({
  message,
  onRegenerate,
  onEditAndResend,
  onActionComplete,
}) => {
  const { habits, pendingActions } = useStore();
  const rawContent = typeof message?.content === "string" ? message.content : String(message?.content || "");
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(rawContent);

  const isUser = message?.role === "user";
  const isError = !isUser && (rawContent.startsWith("\u26A0\uFE0F") || (rawContent.toLowerCase().includes("error") && rawContent.length < 140) || Boolean(message?.error));

  // Parse any action embedded in assistant message
  const parsedAction = useMemo(() => {
    if (isUser || isError || !message) return null;
    try {
      const rawStatus = String(message.status || message.data?.status || "").toUpperCase().trim();
      if (rawStatus === "COMPLETED" || rawStatus === "CREATED" || rawStatus === "CANCELLED" || rawStatus === "DUPLICATE") {
        return null;
      }
      const actionId = message.actionId || message.data?.actionId || message.preview?.actionId;
      if (actionId && pendingActions && pendingActions[actionId]) {
        const state = pendingActions[actionId].state;
        if (state === "CREATED" || state === "CANCELLED") {
          return null;
        }
      }
      return parseCoachActionFromMessage(message, habits || []);
    } catch (err) {
      console.warn("[CoachMessageItem] parseCoachAction error:", err);
      return null;
    }
  }, [message, isUser, isError, habits, pendingActions]);

  const displayContent = parsedAction && typeof parsedAction.cleanedText === "string" ? parsedAction.cleanedText : rawContent;

  const handleSaveEdit = () => {
    if (editText.trim() && onEditAndResend && message?.id) {
      onEditAndResend(message.id, editText.trim());
      setIsEditing(false);
    }
  };

  // ── USER MESSAGE (No timestamps, clean bubble, no Copy/Regenerate actions) ──
  if (isUser) {
    return (
      <div className="flex flex-col items-end w-full max-w-3xl mx-auto px-2 sm:px-4 py-2 group select-text">
        <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] text-secondary font-mono">
          <span>You</span>
        </div>

        {isEditing ? (
          <div className="w-full max-w-lg bg-surface border border-line rounded-2xl p-3 ">
            <FloatingField
              label="Edit message"
              multiline
              rows={3}
              value={editText}
              onChange={setEditText}
              autoFocus
            />
            <div className="flex items-center justify-end gap-2 mt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-text hover:text-text hover:bg-surface transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="px-3 py-1 rounded-lg text-xs font-bold text-bg bg-text hover:bg-text transition-colors  cursor-pointer"
              >
                Save & Resend
              </button>
            </div>
          </div>
        ) : (
          <div className="relative max-w-[88%] sm:max-w-[78%]">
            <div className="p-3 sm:p-3.5 rounded-2xl rounded-tr-xs bg-surface border border-line/[0.12] text-text text-xs sm:text-[13px] leading-relaxed  break-words [overflow-wrap:anywhere]">
              {rawContent}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── ASSISTANT MESSAGE (No timestamps, Markdown content, Action Row directly underneath) ──
  return (
    <MessageItemErrorBoundary fallbackText={rawContent}>
      <div className="flex items-start gap-2.5 sm:gap-3.5 w-full max-w-3xl mx-auto px-2 sm:px-4 py-2.5 group select-text">
        {/* Logo bar */}
        <div className="shrink-0 mt-1">
          <LogoBar size={18} className={isError ? "text-secondary" : "text-white"} />
        </div>

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Header line - Clean, no visible timestamp */}
          <div className="flex items-center gap-2 mb-1.5 px-0.5">
            <span className="text-13 font-medium text-text">
              OneDay Coach
            </span>
          </div>

          {/* Message Body or Error State */}
          {isError ? (
            <div className="p-4 rounded-2xl bg-error/15 border border-error text-error text-xs  flex flex-col gap-3">
              <div className="flex items-start gap-2.5">
                <Warning size={16} className="text-error shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-error mb-0.5">
                    Request Interrupted
                  </p>
                  <p className="text-[11px] text-error leading-relaxed">
                    {rawContent.replace(/^\u26A0\uFE0F\s*/, "")}
                  </p>
                </div>
              </div>

              {onRegenerate && message?.id && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => onRegenerate(message.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-error/15 hover:bg-error/15 border border-error text-error text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <ArrowClockwise size={12} />
                    <span>Retry Request</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="p-3.5 sm:p-4 rounded-2xl rounded-tl-xs bg-surface border border-line/[0.08] text-text text-xs sm:text-[13px] leading-relaxed  break-words [overflow-wrap:anywhere]">
                <div className="markdown-content space-y-3">
                  <Markdown
                    urlTransform={(url) => sanitizeExternalUrl(url) ?? ""}
                    components={{
                      a: ({ href, children }) => {
                        const safeHref = sanitizeExternalUrl(href);
                        if (!safeHref) {
                          return (
                            <span className="text-text underline decoration-dotted">
                              {children}
                            </span>
                          );
                        }
                        return (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-text underline underline-offset-2 hover:text-text transition-colors"
                          >
                            {children}
                          </a>
                        );
                      },
                      img: ({ src, alt }) => {
                        const safeSrc = sanitizeExternalUrl(src);
                        if (!safeSrc) {
                          return alt ? <span className="text-xs text-text">{alt}</span> : null;
                        }
                        return (
                          <img
                            src={safeSrc}
                            alt={alt || ""}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="max-w-full rounded-xl border border-line my-2"
                          />
                        );
                      },
                      h1: ({ children }) => (
                        <h1 className="text-sm font-heavy   text-text pt-2 pb-1 border-b border-line font-mono">
                          {children}
                        </h1>
                      ),
                      h2: ({ children }) => (
                        <h2 className="text-xs font-heavy   text-text pt-2 pb-0.5 font-mono">
                          {children}
                        </h2>
                      ),
                      h3: ({ children }) => (
                        <h3 className="text-xs font-bold   text-text pt-1">
                          {children}
                        </h3>
                      ),
                      p: ({ children }) => (
                        <p className="leading-relaxed text-text my-1.5">{children}</p>
                      ),
                      strong: ({ children }) => (
                        <strong className="font-bold text-text ">{children}</strong>
                      ),
                      ul: ({ children }) => (
                        <ul className="space-y-1.5 my-2 pl-4 list-disc marker:text-text">
                          {children}
                        </ul>
                      ),
                      ol: ({ children }) => (
                        <ol className="space-y-1.5 my-2 pl-4 list-decimal marker:text-text marker:font-mono">
                          {children}
                        </ol>
                      ),
                      li: ({ children }) => (
                        <li className="leading-relaxed pl-1">{children}</li>
                      ),
                      blockquote: ({ children }) => (
                        <blockquote className="border-l-2 border-line pl-3 my-2 italic text-text bg-text/[0.02] py-1 rounded-r-lg">
                          {children}
                        </blockquote>
                      ),
                      code: ({ children }) => (
                        <code className="bg-bg text-text px-1.5 py-0.5 rounded-md border border-line font-mono text-[11px]">
                          {children}
                        </code>
                      ),
                    }}
                  >
                    {displayContent}
                  </Markdown>
                </div>
              </div>

              {/* ACTION CENTER CARD IF AN ACTION WAS GENERATED */}
              {parsedAction && (
                <CoachActionCard
                  action={parsedAction}
                  onActionComplete={onActionComplete}
                />
              )}

              {/* MESSAGE ACTION ROW DIRECTLY UNDERNEATH COACH RESPONSE */}
              <CoachMessageActions
                message={message}
                onRegenerate={onRegenerate}
              />
            </>
          )}
        </div>
      </div>
    </MessageItemErrorBoundary>
  );
};
export default CoachMessageItem;
