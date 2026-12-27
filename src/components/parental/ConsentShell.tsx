// src/components/parental/ConsentShell.tsx
//
// Shared layout for every child-facing parental consent screen.
// Black canvas, text colors from tokens, one column, left aligned.

import React from "react";
import { cn } from "../../lib/utils";
import { useLightThemeColor } from "../onboarding-light/OnboardingLight";

export function ConsentShell({
  title,
  description,
  children,
  footer,
  maxWidth = "max-w-lg",
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
  className?: string;
}) {
  // Child-side parental screens use the light first-run theme.
  useLightThemeColor();

  return (
    <div className="ol-light min-h-[100dvh] w-full bg-bg text-text font-sans flex flex-col px-6 py-8 sm:py-12">
      <div className={cn("w-full mx-auto flex-1 flex flex-col", maxWidth, className)}>
        <p className="text-15 font-medium text-text mb-8">OneDay</p>

        <header className="space-y-3 mb-6">
          <h1 className="text-28 font-semibold leading-tight text-text max-w-[65ch]">{title}</h1>
          {description && (
            <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">{description}</p>
          )}
        </header>

        <div className="space-y-5">{children}</div>
        {footer && <div className="mt-auto pt-8">{footer}</div>}
      </div>
    </div>
  );
}

export function ConsentCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "ol-surface rounded-card p-4 text-15 leading-relaxed text-secondary",
        className
      )}
    >
      {children}
    </div>
  );
}

export function ConsentError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div
      role="alert"
      className="rounded-control border border-error/40 bg-surface px-4 py-3 text-15 text-error"
    >
      {children}
    </div>
  );
}
