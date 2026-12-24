// src/components/parental/Under18ConfirmDialog.tsx
//
// Confirmation shown before a date of birth that makes the user under 18 is
// saved from Edit Profile or onboarding. Cancel saves nothing. Continue is the
// caller's signal to save and ask the backend what happens next.

import React from "react";
import { ShieldAlert } from "lucide-react";
import { Button } from "../ui/Button";
import { UNDER_18_CONFIRM_MESSAGE } from "../../constants/parental";

export function Under18ConfirmDialog({
  onContinue,
  onCancel,
  busy = false,
  error,
}: {
  onContinue: () => void;
  onCancel: () => void;
  busy?: boolean;
  error?: string | null;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Under-18 approval needed"
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0d0d0d] p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-300 shrink-0">
            <ShieldAlert size={18} aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-black tracking-tight text-white">
              Under-18 approval needed
            </h2>
            <p className="text-sm text-neutral-300 leading-relaxed">{UNDER_18_CONFIRM_MESSAGE}</p>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3 text-xs font-medium text-rose-300"
          >
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            type="button"
            size="lg"
            onClick={onContinue}
            isLoading={busy}
            disabled={busy}
          >
            Continue
          </Button>
          <Button
            type="button"
            size="lg"
            variant="secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
