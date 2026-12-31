// src/components/ui/ErrorState.tsx
import React from "react";
import {
  Warning,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Button } from "./Button";

export interface ErrorStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryText?: string;
  isRetrying?: boolean;
}

export function ErrorState({
  title = "Something went wrong",
  message = "An unexpected error occurred while loading this view.",
  onRetry,
  retryText = "Try Again",
  isRetrying = false,
  className,
  ...props
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center text-center p-8 bg-surface border border-error rounded-2xl w-full",
        className
      )}
      {...props}
    >
      <div className="w-12 h-12 rounded-2xl bg-error/15 border border-error flex items-center justify-center text-error mb-4 shrink-0">
        <Warning size={22} />
      </div>
      <h3 className="text-base font-bold  text-text mb-1.5">
        {title}
      </h3>
      <p className="text-xs text-text max-w-sm mb-6 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          isLoading={isRetrying}
          leftIcon={<ArrowClockwise size={13} />}
          onClick={onRetry}
        >
          {retryText}
        </Button>
      )}
    </div>
  );
}
