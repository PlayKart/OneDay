// src/components/parent/ParentShell.tsx
//
// Minimal parent-portal chrome: black canvas, text colors from tokens.
// Deliberately independent from the child application shell (MainLayout, bottom
// tabs, child Toaster). The portal shares no sign-in with the child app.

import React from "react";
import { MonolithLogo } from "../MonolithLogo";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";

export function ParentShell({
  title,
  subtitle,
  email,
  onLogout,
  children,
  actions,
  maxWidth = "max-w-3xl",
}: {
  title: string;
  subtitle?: string;
  email?: string | null;
  onLogout?: () => void;
  children: React.ReactNode;
  actions?: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="min-h-[100dvh] w-full bg-bg text-text font-sans">
      <header className="relative border-b border-line">
        <div className={cn("mx-auto w-full px-6 sm:px-8 py-4 flex items-center gap-3", maxWidth)}>
          <MonolithLogo size={22} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-13 text-secondary">OneDay parent portal</p>
            <p className="text-17 font-medium text-text truncate">{title}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {actions}
            {email && (
              <span className="hidden sm:inline text-13 text-secondary max-w-[180px] truncate">
                {email}
              </span>
            )}
            {onLogout && (
              <Button type="button" variant="secondary" size="sm" onClick={onLogout}>
                Sign out
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className={cn("relative mx-auto w-full px-6 sm:px-8 py-8 sm:py-12 space-y-8", maxWidth)}>
        {subtitle && <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">{subtitle}</p>}
        {children}
      </main>

      <footer className={cn("relative mx-auto w-full px-6 sm:px-8 pb-10 pt-2", maxWidth)}>
        <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
          This portal has its own sign-in. It never uses your child's account and never shows AI
          Coach conversations, private notes or personal content.
        </p>
      </footer>
    </div>
  );
}
