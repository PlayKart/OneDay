// src/components/parental/Under18ConfirmDialog.tsx
//
// Confirmation shown before a date of birth that makes the user under 18 is
// saved from Edit Profile or onboarding. Cancel saves nothing. Continue is the
// caller's signal to save and ask the backend what happens next.

import React from "react";
import { Button } from "../ui/Button";
import { useLightThemeColor } from "../onboarding-light/OnboardingLight";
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
  useLightThemeColor();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Under-18 approval needed"
      className="ol-light fixed inset-0 z-[300] flex items-end sm:items-center justify-center bg-bg/80 backdrop-blur-md sm:p-4"
    >
      <div className="ol-surface w-full sm:max-w-md rounded-t-sheet sm:rounded-sheet p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-8 space-y-5 text-left">
        <h2 className="text-28 font-semibold leading-tight text-text">
          Your parent needs to approve
        </h2>
        <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">{UNDER_18_CONFIRM_MESSAGE}</p>

        {error && (
          <p
            role="alert"
            className="rounded-control border border-error/40 bg-bg px-4 py-3 text-15 text-error"
          >
            {error}
          </p>
        )}

        <div className="pt-2 space-y-3">
          <Button
            type="button"
            size="lg"
            fullWidth
            className="ol-primary"
            onClick={onContinue}
            isLoading={busy}
            disabled={busy}
          >
            Continue
          </Button>
          <Button
            type="button"
            size="lg"
            fullWidth
            variant="secondary"
            className="ol-secondary"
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
