import React, { useEffect, useState, useRef } from "react";
import { Button } from "./ui/Button";
import { ProgressBar } from "./ui/ProgressBar";
import { useLightThemeColor } from "./onboarding-light/OnboardingLight";

export type TransitionVariant = "calibrating" | "building" | "protocol" | "one-day" | "ready";
export type TransitionStatus = "syncing" | "success" | "error";

export interface OnboardingTransitionProps {
  variant?: TransitionVariant;
  status?: TransitionStatus;
  progress?: number;
  errorMessage?: string | null;
  onComplete?: () => void;
  onRetry?: () => void;
  userName?: string;
  persistent?: boolean;
  buttonText?: string;
  onAction?: () => void;
  onSignOut?: () => void;
  timeoutMs?: number;
}

const VARIANT_COPY: Record<TransitionVariant, { title: string; description: string }> = {
  calibrating: {
    title: "Setting up OneDay",
    description: "This only takes a moment.",
  },
  building: {
    title: "Setting up your day",
    description: "Your habits and goals are ready to go.",
  },
  protocol: {
    title: "Checking your account",
    description: "We are confirming your details before your dashboard opens.",
  },
  "one-day": {
    title: "One day at a time",
    description: "You are ready to begin.",
  },
  ready: {
    title: "You're ready",
    description: "Your account is set up.",
  },
};

export function OnboardingTransition({
  variant = "calibrating",
  status = "syncing",
  progress: externalProgress,
  errorMessage,
  onComplete,
  onRetry,
  userName = "there",
  persistent = false,
  buttonText,
  onAction,
  onSignOut,
  timeoutMs = 15000,
}: OnboardingTransitionProps) {
  // Transition is a first-run screen, so it uses the light theme.
  useLightThemeColor();

  const [internalProgress, setInternalProgress] = useState(0);
  const [timeoutError, setTimeoutError] = useState<string | null>(null);
  const [completedFired, setCompletedFired] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const currentStatus: TransitionStatus = errorMessage || timeoutError ? "error" : status;
  const displayError = errorMessage || timeoutError;

  const effectiveProgress = externalProgress !== undefined
    ? externalProgress
    : internalProgress;

  useEffect(() => {
    if (currentStatus === "error") {
      return;
    }

    if (currentStatus === "success") {
      setInternalProgress(100);
      if (!completedFired) {
        setCompletedFired(true);
        if (onCompleteRef.current) {
          onCompleteRef.current();
        }
      }
      return;
    }

    if (!persistent && status === "syncing") {
      const startTime = Date.now();
      const duration = 2400;

      const interval = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const current = Math.min(90, Math.round((elapsed / duration) * 90));
        setInternalProgress(current);
      }, 30);

      return () => clearInterval(interval);
    }

    if (persistent && status === "syncing") {
      const interval = setInterval(() => {
        setInternalProgress((prev) => (prev >= 90 ? 90 : prev + 3));
      }, 100);

      const timeoutId = setTimeout(() => {
        setTimeoutError("This is taking longer than expected. Check your connection and try again.");
      }, timeoutMs);

      return () => {
        clearInterval(interval);
        clearTimeout(timeoutId);
      };
    }
  }, [currentStatus, status, persistent, timeoutMs, completedFired]);

  useEffect(() => {
    if (currentStatus === "success" && effectiveProgress >= 100 && !completedFired) {
      setCompletedFired(true);
      if (onCompleteRef.current) {
        onCompleteRef.current();
      }
    }
  }, [currentStatus, effectiveProgress, completedFired]);

  const handleAction = () => {
    if (currentStatus === "error") {
      setTimeoutError(null);
      if (onRetry) {
        onRetry();
      } else if (onAction) {
        onAction();
      }
    } else if (currentStatus === "success") {
      if (onCompleteRef.current) {
        onCompleteRef.current();
      }
    } else {
      if (onAction) {
        onAction();
      }
    }
  };

  const copy = VARIANT_COPY[variant] || VARIANT_COPY.calibrating;
  const showProgress = currentStatus === "syncing";
  const isError = currentStatus === "error";

  return (
    <div className="ol-light fixed inset-0 z-[300] flex flex-col bg-bg px-6 py-10 sm:items-center sm:justify-center">
      <div className="w-full max-w-md flex flex-1 flex-col sm:flex-none text-left">
        <h2 className="text-28 font-semibold leading-tight text-text">{isError ? "Something went wrong" : copy.title}</h2>
        {!isError && (
          <p className="mt-3 text-15 text-secondary max-w-[65ch]">
            {copy.description}
          </p>
        )}

        {variant === "ready" && currentStatus === "success" && (
          <p className="mt-2 text-17 text-text">Welcome, {userName}.</p>
        )}

        {showProgress && (
          <div className="mt-8">
            <ProgressBar value={effectiveProgress} />
            <p className="mt-2 text-13 text-secondary tabular-nums">{Math.round(effectiveProgress)}%</p>
          </div>
        )}

        {currentStatus === "error" && (
          <p role="alert" className="mt-6 text-15 text-error max-w-[65ch]">
            {displayError || "We could not finish this step. Check your connection and try again."}
          </p>
        )}

        <div className="mt-auto pt-10 sm:mt-10 space-y-3">
          {currentStatus === "error" ? (
            <Button size="lg" fullWidth className="ol-primary" onClick={handleAction}>
              {buttonText || "Try again"}
            </Button>
          ) : currentStatus === "success" ? (
            <Button size="lg" fullWidth className="ol-primary" onClick={handleAction}>
              {buttonText || "Go to OneDay"}
            </Button>
          ) : persistent ? (
            <Button size="lg" fullWidth variant="secondary" isLoading onClick={handleAction}>
              {buttonText || "Setting up OneDay"}
            </Button>
          ) : (
            <Button size="lg" fullWidth className="ol-primary" onClick={handleAction}>
              {buttonText || "Continue"}
            </Button>
          )}

          {currentStatus === "error" && onSignOut && (
            <Button size="lg" fullWidth variant="secondary" onClick={onSignOut}>
              Sign out
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
