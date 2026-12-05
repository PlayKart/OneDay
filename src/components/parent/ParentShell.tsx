// src/components/parent/ParentShell.tsx
//
// Minimal parent-portal chrome: black canvas, white type, dark neutral cards.
// Deliberately independent from the child application shell (MainLayout, bottom
// tabs, child Toaster) — the portal shares no session with the child app.

import React from "react";
import { LogOut } from "lucide-react";
import { MonolithLogo } from "../MonolithLogo";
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
    <div className="min-h-[100dvh] w-full bg-[#000000] text-white font-sans selection:bg-white/20">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.04),transparent_55%)]" />
      <header className="relative border-b border-white/5">
        <div className={cn("mx-auto w-full px-5 sm:px-8 py-4 flex items-center gap-3", maxWidth)}>
          <MonolithLogo size={22} />
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.24em] text-neutral-500">
              OneDay · Parent portal
            </p>
            <p className="text-[13px] font-semibold text-white truncate">{title}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {actions}
            {email && (
              <span className="hidden sm:inline text-[11px] text-neutral-500 max-w-[180px] truncate">
                {email}
              </span>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#292929] px-3 text-[11px] font-bold uppercase tracking-wider text-neutral-400 hover:text-white hover:border-[#3a3a3a] transition-colors cursor-pointer"
              >
                <LogOut size={13} /> Logout
              </button>
            )}
          </div>
        </div>
      </header>

      <main className={cn("relative mx-auto w-full px-5 sm:px-8 py-8 sm:py-12 space-y-8", maxWidth)}>
        {subtitle && <p className="text-sm text-neutral-400 leading-relaxed max-w-prose">{subtitle}</p>}
        {children}
      </main>

      <footer className={cn("relative mx-auto w-full px-5 sm:px-8 pb-10 pt-2", maxWidth)}>
        <p className="text-[11px] text-neutral-600 leading-relaxed">
          This portal uses a separate guardian session. It never uses a child's sign-in, and it never
          shows AI Coach conversations, private notes or personal content.
        </p>
      </footer>
    </div>
  );
}
