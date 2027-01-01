// src/components/coach/CoachComposer.tsx

import React, { useState, useRef, useEffect } from "react";
import {
  ArrowUp,
  CircleNotch,
  Star,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { FloatingField } from "../ui/FloatingField";
import { Habit } from "../../types";
import { getFollowUpChips } from "../../utils/coachUtils";

interface CoachComposerProps {
  onSendMessage: (text: string) => Promise<void>;
  loading: boolean;
  habits: Habit[];
  hasMessages: boolean;
  suggestions?: any[];
}

export const CoachComposer: React.FC<CoachComposerProps> = ({
  onSendMessage,
  loading,
  habits,
  hasMessages,
  suggestions,
}) => {
  const [inputText, setInputText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isSubmittingRef = useRef(false);

  const chips = React.useMemo(() => {
    if (Array.isArray(suggestions) && suggestions.length > 0) {
      return suggestions.map((s: any) => {
        if (typeof s === "string") {
          return { label: s, text: s };
        }
        const label = s.label || s.title || s.text || s.prompt || "Option";
        const text = s.text || s.prompt || s.label || s.title || label;
        return { label, text };
      });
    }
    return getFollowUpChips(habits);
  }, [suggestions, habits]);

  // Auto-resize textarea based on scrollHeight
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      const scrollHeight = textareaRef.current.scrollHeight;
      // Cap at ~150px
      textareaRef.current.style.height = `${Math.min(scrollHeight, 150)}px`;
    }
  }, [inputText]);

  const handleSubmit = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || loading || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    // Clear input optimistically
    setInputText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    try {
      await onSendMessage(trimmed);
    } catch (e) {
      // Restore input text on unexpected failure
      setInputText(trimmed);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleChipClick = async (promptText: string) => {
    if (loading || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      await onSendMessage(promptText);
    } catch (e) {
      console.warn("Follow-up chip send failed:", e);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const canSend = inputText.trim().length > 0 && !loading;

  return (
    <div className="w-full shrink-0 border-t border-line/[0.08] bg-surface/95 backdrop-blur-xl pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 select-none">
      <div className="max-w-3xl mx-auto px-3 sm:px-4">
        {/* Context-aware follow-up chips (shown when active conversation has messages) */}
        <AnimatePresence>
          {hasMessages && !loading && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-hide py-0.5"
            >
              <div className="flex items-center gap-1 text-[10px] text-secondary font-mono  shrink-0 pl-0.5">
                <Star size={11} aria-hidden="true" className="text-text" />
                <span>Next:</span>
              </div>
              {chips.map((chip, i) => (
                <button
                  key={i}
                  onClick={() => handleChipClick(chip.text)}
                  className="px-2.5 py-1 rounded-full bg-text/[0.04] hover:bg-text/[0.09] border border-line/[0.08] hover:border-line text-[11px] font-medium text-text hover:text-text transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer "
                >
                  {chip.label}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input Bar Card */}
        <div className="relative flex items-end gap-2 bg-surface border border-line/[0.12] focus-within:border-line rounded-2xl p-1.5 sm:p-2 transition-all ">
          <FloatingField
            label="Message your OneDay Coach"
            multiline
            rows={1}
            value={inputText}
            onChange={setInputText}
            onKeyDown={handleKeyDown}
            disabled={loading}
            placeholder="Message your OneDay Coach..."
            textareaRef={textareaRef}
            className="min-w-0 flex-1"
            textareaClassName="min-h-[40px] py-2 text-13 leading-relaxed max-h-36"
          />

          {/* Send Button */}
          <motion.button
            onClick={handleSubmit}
            disabled={!canSend}
            whileTap={{ scale: 0.92 }}
            className={`w-8.5 h-8.5 rounded-xl flex items-center justify-center transition-all shrink-0 cursor-pointer ${
              canSend
                ? "bg-text text-bg  hover:bg-text"
                : "bg-text/[0.05] text-secondary border border-line/[0.05] cursor-not-allowed"
            }`}
            aria-label="Send message"
          >
            {loading ? (
              <CircleNotch size={15} aria-hidden="true" className="animate-spin text-text" />
            ) : (
              <ArrowUp size={16} strokeWidth={2.5} aria-hidden="true" />
            )}
          </motion.button>
        </div>

        {/* Footer Disclaimer */}
        <div className="flex items-center justify-between px-1.5 pt-1.5 text-[9px] sm:text-[10px] text-secondary font-medium">
          <span>Enter to send, Shift+Enter for new line</span>
          <span className="font-mono text-text">OneDay Coach v2.5</span>
        </div>
      </div>
    </div>
  );
};
