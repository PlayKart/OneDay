import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  ShareNetwork,
  DownloadSimple,
  Star,
  ArrowLeft,
  Fire,
  Check,
  Copy,
  Layout,
  ArrowsOut,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import { Habit } from "../types";
import { ShareCard } from "./ShareCard";
import { getSanitizedDisplayName } from "../utils/habitWording";
import {
  SHARE_FORMAT_IDS,
  SHARE_TEMPLATES,
  buildShareText,
  getShareFormatSpec,
  type ShareFormatId,
  type ShareTemplateId,
} from "../utils/shareCard";
import {
  diagnoseExportFile,
  getExportDimensions,
  renderShareCardBlob,
} from "../utils/imageExport";
import toast from "react-hot-toast";

interface ShareStreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedHabitId?: string | null;
}

const TEMPLATE_LABELS: Record<ShareTemplateId, string> = {
  signature: "Signature",
  monochrome: "Monochrome",
  editorial: "Editorial",
};

function habitStreak(habit: Habit | null): number {
  if (!habit) return 0;
  return habit.currentStreak ?? (habit as any).streak ?? 0;
}

export function ShareStreakModal({
  isOpen,
  onClose,
  preselectedHabitId,
}: ShareStreakModalProps) {
  const { habits, user } = useStore();

  const eligibleHabits = habits.filter((h) => habitStreak(h) > 0 && !h.isArchived);

  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(() => {
    if (preselectedHabitId) {
      const found = habits.find((h) => h.id === preselectedHabitId);
      if (found && habitStreak(found) > 0) return found;
    }
    return habits.filter((h) => habitStreak(h) > 0 && !h.isArchived)[0] || null;
  });

  const [template, setTemplate] = useState<ShareTemplateId>("signature");
  const [format, setFormat] = useState<ShareFormatId>("post");
  const [isExporting, setIsExporting] = useState(false);
  const [previewScale, setPreviewScale] = useState(0.32);
  const [copiedText, setCopiedText] = useState(false);
  const [fallback, setFallback] = useState<{
    filename: string;
    shareText: string;
    dimensions: string;
    copied: boolean;
  } | null>(null);

  const cardRef = useRef<HTMLDivElement>(null);
  const exportCardRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  const spec = getShareFormatSpec(format);
  const exportSize = getExportDimensions(format);
  const streak = habitStreak(selectedHabit);
  const sanitizedUserName = getSanitizedDisplayName(user?.name, user?.email);
  const shareText = buildShareText(streak);

  // Preselected habit handling
  useEffect(() => {
    if (!isOpen) {
      setFallback(null);
      setCopiedText(false);
      return;
    }
    if (!preselectedHabitId) return;
    const found = habits.find((h) => h.id === preselectedHabitId);
    if (!found) return;
    if (habitStreak(found) > 0) {
      setSelectedHabit(found);
    } else {
      toast.error("This habit does not have an active streak yet.");
      setSelectedHabit(null);
    }
  }, [isOpen, preselectedHabitId, habits]);

  // Fit the preview to its container for the active format
  useEffect(() => {
    const updateScale = () => {
      const container = previewContainerRef.current;
      if (!container) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height <= 0) return;
      const scale = Math.min((width - 24) / spec.width, (height - 24) / spec.height);
      setPreviewScale(Math.max(scale, 0.12));
    };
    updateScale();
    const timeout = setTimeout(updateScale, 60);
    window.addEventListener("resize", updateScale);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("resize", updateScale);
    };
  }, [isOpen, selectedHabit, format, spec.width, spec.height]);

  // Modal accessibility: Escape closes, background scroll locked
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = filename;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const baseFilename = () =>
    `oneday-${streak}-day-streak-${format}-${exportSize.width}x${exportSize.height}`;

  const handleNativeShare = async () => {
    const node = exportCardRef.current || cardRef.current;
    if (!node || !selectedHabit) return;

    setIsExporting(true);
    const toastId = toast.loading("Preparing your streak card…");

    try {
      const { blob, width, height } = await renderShareCardBlob(node, format, "image/jpeg", 0.95);
      const filename = `${baseFilename()}.jpg`;
      const file = new File([blob], filename, { type: "image/jpeg", lastModified: Date.now() });

      let canShareFiles = false;
      if (typeof navigator !== "undefined" && navigator.canShare) {
        try {
          canShareFiles = navigator.canShare({ files: [file] });
        } catch {
          canShareFiles = false;
        }
      }

      if (canShareFiles && typeof navigator.share === "function") {
        toast.dismiss(toastId);
        try {
          await navigator.share({ files: [file], text: shareText, title: "OneDay" });
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === "AbortError") return;
          // Fall through to the download fallback.
        }
      }

      toast.dismiss(toastId);
      downloadBlob(blob, filename);

      let copied = false;
      try {
        await navigator.clipboard.writeText(shareText);
        copied = true;
      } catch {
        copied = false;
      }

      try {
        await diagnoseExportFile(file, width, height);
      } catch {
        // Diagnostics are best-effort only.
      }

      setFallback({
        filename,
        shareText,
        dimensions: `${width} × ${height}`,
        copied,
      });
    } catch (err) {
      toast.dismiss(toastId);
      console.error("[ShareStreakModal] Share failed:", err);
      toast.error("Could not create the card. Please try downloading it instead.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownload = async () => {
    const node = exportCardRef.current || cardRef.current;
    if (!node || !selectedHabit) return;

    setIsExporting(true);
    const toastId = toast.loading("Rendering high-resolution PNG…");

    try {
      const { blob, width, height } = await renderShareCardBlob(node, format, "image/png");
      downloadBlob(blob, `${baseFilename()}.png`);
      toast.success(`Downloaded ${width} × ${height} PNG`, { id: toastId });
    } catch (err) {
      console.error("[ShareStreakModal] Download failed:", err);
      toast.error("Could not export the card. Please try again.", { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyAgain = async () => {
    if (!fallback) return;
    try {
      await navigator.clipboard.writeText(fallback.shareText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
      toast.success("Caption copied.");
    } catch {
      toast.error("Could not copy the caption.");
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6 bg-bg backdrop-blur-xl overflow-y-auto">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Share your streak"
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        transition={{ type: "spring", damping: 30, stiffness: 350 }}
        className="relative bg-surface border border-line rounded-3xl max-w-5xl w-full max-h-[92dvh] flex flex-col  overflow-hidden"
      >
        {/* HEADER */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-line bg-surface shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {selectedHabit && !preselectedHabitId && (
              <button
                type="button"
                onClick={() => setSelectedHabit(null)}
                className="w-9 h-9 rounded-xl bg-surface border border-line flex items-center justify-center text-text hover:text-text hover:bg-surface transition-colors cursor-pointer shrink-0"
                aria-label="Back to habit selection"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <div className="w-10 h-10 rounded-2xl bg-accent border border-accent flex items-center justify-center text-accent shrink-0">
              <Star size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold  text-text truncate">Share Your Streak</h2>
              <p className="text-xs text-text font-medium truncate">
                One card. Your streak, front and centre.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-2xl bg-surface border border-line flex items-center justify-center text-text hover:text-text hover:bg-surface transition-colors cursor-pointer shrink-0 ml-2"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 min-w-0">
          {!selectedHabit ? (
            <div className="space-y-6">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-text ">Select a habit to share</h3>
                <p className="text-xs text-text">Only habits with an active streak can be shared.</p>
              </div>

              {eligibleHabits.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-16 px-4 bg-text/[0.02] border border-line rounded-3xl space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-surface border border-line flex items-center justify-center text-text">
                    <Fire size={28} />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <h4 className="text-base font-bold text-text">Your next streak starts with one day.</h4>
                    <p className="text-xs text-text leading-relaxed">
                      Complete a habit and come back to share your progress.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {eligibleHabits.map((habit) => {
                    const n = habitStreak(habit);
                    return (
                      <div
                        key={habit.id}
                        className="p-4 sm:p-5 rounded-2xl bg-text/[0.03] border border-line hover:border-line transition-all flex items-center justify-between gap-3 group"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-12 h-12 rounded-2xl bg-surface border border-line flex items-center justify-center text-accent shrink-0">
                            <Fire size={20} />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <h4 className="text-sm font-bold text-text truncate">{habit.name}</h4>
                            <p className="text-xs font-mono text-text">
                              <span className="text-accent font-bold">{n} day streak</span>
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedHabit(habit)}
                          aria-label={`Share the ${n} day streak for ${habit.name}`}
                          className="bg-text text-bg text-xs font-heavy px-4 py-2.5 min-h-[44px] rounded-xl group-hover:bg-accent transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line"
                        >
                          Share
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full min-w-0">
              {/* PREVIEW + TYPEFACE/FORMAT CONTROLS */}
              <div className="lg:col-span-7 space-y-4 w-full min-w-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between w-full">
                  {/* Format toggle */}
                  <div
                    className="flex items-center gap-1 bg-text/[0.04] border border-line rounded-2xl p-1"
                    role="group"
                    aria-label="Card format"
                  >
                    {SHARE_FORMAT_IDS.map((id) => {
                      const option = getShareFormatSpec(id);
                      const active = format === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setFormat(id)}
                          aria-pressed={active}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold   transition-colors cursor-pointer ${
                            active ? "bg-text text-bg" : "text-text hover:text-text hover:bg-surface"
                          }`}
                        >
                          {id === "post" ? <Layout size={12} /> : <ArrowsOut size={12} />}
                          <span>{option.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Theme toggle */}
                  <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center">
                    {SHARE_TEMPLATES.map((id) => {
                      const active = template === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setTemplate(id)}
                          aria-pressed={active}
                          className={`h-9 px-2 sm:px-3 rounded-xl text-[11px] font-bold   transition-colors cursor-pointer truncate ${
                            active ? "bg-text text-bg" : "bg-text/[0.03] text-text hover:text-text hover:bg-surface"
                          }`}
                        >
                          {TEMPLATE_LABELS[id]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Scaled preview of the exact export canvas */}
                <div
                  ref={previewContainerRef}
                  className="relative w-full max-w-full min-w-0 aspect-[4/5] bg-surface rounded-3xl border border-line overflow-hidden flex items-center justify-center  isolate"
                  style={{ aspectRatio: `${spec.width} / ${spec.height}` }}
                >
                  <div
                    style={{
                      transform: `scale(${previewScale})`,
                      transformOrigin: "center center",
                      width: spec.width,
                      height: spec.height,
                    }}
                    className="pointer-events-none shrink-0"
                  >
                    <ShareCard
                      cardRef={cardRef}
                      template={template}
                      format={format}
                      authoritativeStreak={streak}
                      userName={sanitizedUserName}
                      userEmail={user?.email || ""}
                      habitName={selectedHabit.name}
                      habitIcon={selectedHabit.icon}
                      habitColor={selectedHabit.color || selectedHabit.category}
                      completedDates={selectedHabit.completedDates}
                      completedToday={selectedHabit.completedToday}
                    />
                  </div>
                </div>
              </div>

              {/* ACTIONS */}
              <div className="lg:col-span-5 space-y-5 w-full min-w-0">
                <div className="p-4 sm:p-6 rounded-3xl bg-text/[0.03] border border-line space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="  text-text font-bold">Habit</span>
                    <span className="font-bold text-text truncate max-w-[60%] text-right">{selectedHabit.name}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="  text-text font-bold">Streak</span>
                    <span className="font-bold text-accent flex items-center gap-1.5">
                      <Fire size={13} className="fill-accent" />
                      {streak} {streak === 1 ? "day" : "days"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="  text-text font-bold">Export</span>
                    <span className="font-mono text-text">
                      {exportSize.width} × {exportSize.height}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    disabled={isExporting}
                    className="w-full bg-text text-bg font-heavy py-4 rounded-2xl hover:bg-text active:scale-[0.98] transition-all cursor-pointer text-xs   flex items-center justify-center gap-2   disabled:opacity-50"
                  >
                    <ShareNetwork size={16} />
                    <span>Share card</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={isExporting}
                    className="w-full bg-surface text-text font-heavy py-4 rounded-2xl border border-line hover:bg-surface active:scale-[0.98] transition-all cursor-pointer text-xs   flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <DownloadSimple size={16} />
                    <span>Download PNG</span>
                  </button>

                  <p className="text-[11px] text-secondary leading-relaxed">
                    The caption is pre-filled: “{shareText}”
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* OFFSCREEN EXPORT NODE — exact canvas size for the active format */}
        {selectedHabit && (
          <div
            style={{
              position: "fixed",
              left: "-9999px",
              top: "-9999px",
              width: spec.width,
              height: spec.height,
              overflow: "hidden",
              pointerEvents: "none",
              zIndex: -9999,
            }}
            aria-hidden="true"
          >
            <ShareCard
              cardRef={exportCardRef}
              template={template}
              format={format}
              authoritativeStreak={streak}
              userName={sanitizedUserName}
              userEmail={user?.email || ""}
              habitName={selectedHabit.name}
              habitIcon={selectedHabit.icon}
              habitColor={selectedHabit.color || selectedHabit.category}
              completedDates={selectedHabit.completedDates}
              completedToday={selectedHabit.completedToday}
            />
          </div>
        )}

        {/* DOWNLOAD FALLBACK */}
        <AnimatePresence>
          {fallback && (
            <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-bg backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
                transition={{ duration: 0.25 }}
                className="bg-surface border border-line rounded-3xl p-6 sm:p-7 max-w-md w-full  relative space-y-5 text-left"
              >
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-accent border border-accent flex items-center justify-center text-accent">
                    <Check size={24} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setFallback(null)}
                    className="w-8 h-8 rounded-xl bg-surface border border-line flex items-center justify-center text-text hover:text-text transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xl font-bold text-text ">Card saved</h3>
                  <p className="text-xs text-text leading-relaxed">
                    {fallback.dimensions} image downloaded
                    {fallback.copied ? " and the caption copied to your clipboard." : "."}
                  </p>
                </div>

                <div className="p-3.5 bg-surface border border-line rounded-2xl space-y-2.5">
                  <p className="text-xs font-mono text-text bg-bg p-2.5 rounded-xl border border-line leading-relaxed">
                    {fallback.shareText}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyAgain}
                    className="w-full py-2.5 px-3 rounded-xl bg-surface hover:bg-surface border border-line text-xs font-bold text-text flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedText ? (
                      <>
                        <Check size={14} className="text-secondary" />
                        <span className="text-secondary">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        <span>Copy caption</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setFallback(null)}
                  className="w-full bg-text text-bg font-heavy py-3.5 rounded-xl text-xs   hover:bg-text transition-colors cursor-pointer"
                >
                  Done
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
