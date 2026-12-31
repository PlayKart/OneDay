// src/components/settings/StreakProtectionSection.tsx

import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Check,
  CircleNotch,
  Lock,
  ShieldCheck,
  Snowflake,
  Warning,
  X,
} from "@phosphor-icons/react";
import { useStore } from "../../store/useStore";
import { useFreezeCountdown, formatFreezeDate } from "../../utils/freezeUtils";
import toast from "react-hot-toast";

const card = "rounded-card border border-line bg-surface";

export function StreakProtectionSection() {
  const { user, freezeStreak, refreshFromBackend } = useStore();
  const { isFrozen, formattedEndDate, timeRemaining, credits } = useFreezeCountdown(user, () => {
    // Authoritative expiration verification with backend
    refreshFromBackend();
  });

  const streak =
    typeof user?.currentStreak === "number"
      ? user.currentStreak
      : typeof user?.streak === "number"
      ? user.streak
      : 0;

  const [freezeDays, setFreezeDays] = useState(7);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [activating, setActivating] = useState(false);
  const [showActivationSuccess, setShowActivationSuccess] = useState(false);

  // Compute preview end date for selected days
  const previewEndDate = new Date(Date.now() + freezeDays * 24 * 60 * 60 * 1000);
  const formattedPreviewDate = formatFreezeDate(previewEndDate.toISOString(), true);

  const handleOpenConfirm = () => {
    if (isFrozen) return;
    if (streak <= 0) {
      toast.error("You have no active streak to protect.");
      return;
    }
    if (credits <= 0) {
      toast.error("You have no freeze credits available.");
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmActivate = async () => {
    try {
      setActivating(true);
      await freezeStreak(freezeDays);
      setShowConfirmModal(false);
      setShowActivationSuccess(true);
      setTimeout(() => {
        setShowActivationSuccess(false);
      }, 2600);
    } catch (e: any) {
      console.error("[Streak Protection] Activation error:", e);
      toast.error(e?.message || "Failed to activate Streak Freeze.");
    } finally {
      setActivating(false);
    }
  };

  const rules = [
    "A Streak Freeze protects your current streak for the selected protection period.",
    "Habit completion is unavailable while frozen.",
    "AI Coach remains available.",
    "Habit completion XP cannot be earned while frozen.",
    "Your existing progress is preserved.",
    "You cannot activate another freeze while one is active.",
    "A freeze cannot be cancelled early.",
    "A freeze cannot be shortened.",
    "A freeze cannot be extended.",
    "The freeze ends automatically at expiration.",
    "Normal habit completion resumes after the freeze expires.",
  ];

  return (
    <section className="space-y-3" id="streak-protection-section">
      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <h2 className="text-14 font-medium text-secondary">Streak protection</h2>
          <p className="mt-0.5 text-14 text-secondary">
            {isFrozen
              ? "Your streak is protected until the freeze ends."
              : "Protect your streak when you need time away."}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-13 text-text">
          {credits} {credits === 1 ? "credit" : "credits"}
        </span>
      </div>

      <div className={card}>
        {isFrozen ? (
          <div className="space-y-5 p-5">
            <div className="flex items-start gap-3 border-b border-line pb-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line text-accent">
                <Snowflake size={22} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-17 font-heavy text-text">Streak protected</h3>
                  <span className="rounded-full border border-accent px-2 py-0.5 text-13 text-accent">
                    Frozen
                  </span>
                </div>
                <p className="mt-0.5 text-14 text-secondary">Your streak is currently protected.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-control border border-line p-3">
                <div className="text-13 text-secondary">Expires</div>
                <div className="mt-0.5 text-15 font-medium text-text">
                  {formattedEndDate || "Scheduled date"}
                </div>
              </div>
              <div className="rounded-control border border-line p-3">
                <div className="text-13 text-secondary">Remaining</div>
                <div className="mt-0.5 text-15 font-medium tabular-nums text-text">
                  {timeRemaining.displayRemaining}
                </div>
              </div>
              <div className="rounded-control border border-line p-3">
                <div className="text-13 text-secondary">Freeze credits</div>
                <div className="mt-0.5 text-15 font-medium text-text">{credits}</div>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-control border border-line p-4">
              <Lock size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-text" />
              <div>
                <p className="text-15 font-medium text-text">Freeze locked until expiration</p>
                <p className="mt-0.5 text-14 text-secondary">
                  Once activated, your freeze cannot be deactivated in the middle of the protection
                  period. Normal habit completion resumes after the freeze expires.
                </p>
              </div>
            </div>

            <ul className="space-y-2 rounded-control border border-line p-4">
              {rules.map((rule) => (
                <li key={rule} className="flex items-start gap-2 text-14 text-secondary">
                  <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line text-text">
                <ShieldCheck size={22} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-15 font-medium text-text">Streak protection</h3>
                <p className="mt-0.5 text-14 text-secondary">
                  {streak <= 0
                    ? "Streak protection needs an active streak to protect."
                    : "Protect your streak when you need time away."}
                </p>
              </div>
            </div>

            {streak <= 0 ? (
              <div className="rounded-control border border-line p-4 text-center">
                <p className="text-15 font-medium text-text">No active streak to protect</p>
                <p className="mx-auto mt-1 max-w-sm text-14 text-secondary">
                  Your current streak is 0 days. Complete your scheduled habits today to start a
                  streak. You can activate a Streak Freeze after you have an active streak.
                </p>
                <span className="mt-3 inline-flex rounded-full border border-line px-3 py-1 text-13 text-secondary">
                  Current streak: 0 days
                </span>
              </div>
            ) : (
              <>
                <div className="space-y-3 rounded-control border border-line p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-14 text-secondary">Freeze duration</span>
                    <span className="rounded-control border border-line px-2.5 py-1 text-14 text-text">
                      {freezeDays} {freezeDays === 1 ? "day" : "days"}
                    </span>
                  </div>

                  <input
                    type="range"
                    min="1"
                    max="10"
                    aria-label="Freeze duration in days"
                    value={freezeDays}
                    onChange={(e) => setFreezeDays(parseInt(e.target.value))}
                    className="h-11 w-full cursor-pointer accent-[var(--color-accent)]"
                  />

                  <div className="grid grid-cols-4 gap-2">
                    {[1, 3, 7, 10].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setFreezeDays(d)}
                        aria-pressed={freezeDays === d}
                        className={`min-h-11 rounded-control border px-2 text-14 font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          freezeDays === d
                            ? "border-accent bg-accent text-bg"
                            : "border-line text-secondary hover:bg-hover hover:text-text"
                        }`}
                      >
                        {d} {d === 1 ? "day" : "days"}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t border-line pt-3 text-14">
                    <span className="text-secondary">Protection ends on</span>
                    <span className="font-medium text-text">{formattedPreviewDate}</span>
                  </div>
                </div>

                <div className="space-y-2 rounded-control border border-line p-4">
                  <h4 className="text-15 font-medium text-text">Important rules</h4>
                  <ul className="space-y-1.5 text-14 text-secondary">
                    <li>Your streak is safely held for the duration.</li>
                    <li>Habit completion is locked while frozen.</li>
                    <li className="font-medium text-text">
                      Once activated, a freeze cannot be cancelled early.
                    </li>
                  </ul>
                </div>

                {credits > 0 ? (
                  <button
                    type="button"
                    id="activate-freeze-button"
                    onClick={handleOpenConfirm}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-accent px-4 text-15 font-medium text-bg transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Lock size={18} aria-hidden="true" />
                    Activate streak freeze
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-control border border-line px-4 text-15 font-medium text-secondary opacity-60"
                  >
                    <Warning size={18} aria-hidden="true" />
                    No freeze credits available
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* PRE-ACTIVATION WARNING / CONFIRMATION MODAL */}
      <AnimatePresence>
        {showConfirmModal && (
          <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !activating && setShowConfirmModal(false)}
              className="absolute inset-0 bg-bg/85 backdrop-blur-md"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="freeze-confirm-title"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-full max-w-md space-y-4 rounded-t-sheet border border-line bg-bg p-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:rounded-sheet sm:pb-7"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-text">
                  <Snowflake size={18} aria-hidden="true" />
                  <span className="text-14 font-medium text-secondary">Streak freeze</span>
                </div>
                <button
                  type="button"
                  disabled={activating}
                  onClick={() => setShowConfirmModal(false)}
                  aria-label="Close"
                  className="flex h-11 w-11 items-center justify-center rounded-control text-secondary transition-colors hover:bg-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1.5">
                <h3 id="freeze-confirm-title" className="text-22 font-heavy text-text">
                  Protect your streak. Lock your freeze.
                </h3>
                <p className="text-15 text-secondary">
                  Once activated, this freeze cannot be deactivated early.
                </p>
              </div>

              <div className="space-y-3 rounded-control border border-line p-4 text-14">
                <div className="space-y-2">
                  <p className="text-secondary">During the freeze:</p>
                  <div className="flex items-start gap-2 text-text">
                    <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                    <span>Your current streak is protected.</span>
                  </div>
                  <div className="flex items-start gap-2 text-text">
                    <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                    <span>Your AI Coach remains available.</span>
                  </div>
                  <div className="flex items-start gap-2 text-text">
                    <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                    <span>Your progress remains saved.</span>
                  </div>
                </div>

                <div className="space-y-2 border-t border-line pt-3">
                  <p className="text-secondary">You cannot:</p>
                  <div className="flex items-start gap-2 text-secondary">
                    <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-error" />
                    <span>Complete habits while frozen.</span>
                  </div>
                  <div className="flex items-start gap-2 text-secondary">
                    <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-error" />
                    <span>Earn habit XP through completion.</span>
                  </div>
                  <div className="flex items-start gap-2 text-secondary">
                    <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-error" />
                    <span>Activate another freeze.</span>
                  </div>
                  <div className="flex items-start gap-2 font-medium text-text">
                    <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-error" />
                    <span>Cancel, shorten or extend the freeze.</span>
                  </div>
                  <div className="flex items-start gap-2 text-secondary">
                    <X size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-error" />
                    <span>The freeze ends automatically when the protection period expires.</span>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-control border border-error/30 p-3.5 text-14 text-error">
                <Warning size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span>You cannot deactivate a Streak Freeze in the middle of the protection period.</span>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  id="confirm-activate-freeze-button"
                  disabled={activating}
                  onClick={handleConfirmActivate}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-accent px-4 text-15 font-medium text-bg transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                >
                  {activating ? (
                    <>
                      <CircleNotch size={18} aria-hidden="true" className="animate-spin" />
                      Locking freeze...
                    </>
                  ) : (
                    <>
                      <Lock size={18} aria-hidden="true" />
                      Activate streak freeze
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={activating}
                  onClick={() => setShowConfirmModal(false)}
                  className="flex min-h-12 w-full items-center justify-center rounded-control border border-line px-4 text-15 font-medium text-text transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ACTIVATION SUCCESS OVERLAY */}
      <AnimatePresence>
        {showActivationSuccess && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-bg/90 backdrop-blur-xl"
            />

            <motion.div
              role="status"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 320 }}
              className="relative z-10 w-full max-w-sm space-y-4 rounded-sheet border border-line bg-bg p-7 text-center"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-card border border-accent text-accent">
                <Snowflake size={28} aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="text-14 text-secondary">Freeze active</p>
                <h3 className="text-22 font-heavy text-text">Progress protected</h3>
                <p className="mx-auto max-w-[260px] text-14 text-secondary">
                  Your streak is safely held until {formattedPreviewDate}. Habit completion is
                  paused until automatic defrost.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-13 text-secondary">
                <Lock size={14} aria-hidden="true" />
                Locked until expiration
              </span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}

export default StreakProtectionSection;
