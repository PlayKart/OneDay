// src/components/parental/ConsentShell.tsx
//
// Shared layout for every child-facing parental consent screen. Matches the
// existing OneDay design system: black canvas, white type, dark neutral cards.

import React from "react";
import { ShieldCheck } from "lucide-react";
import { MonolithLogo } from "../MonolithLogo";
import { cn } from "../../lib/utils";

export function ConsentShell({
  eyebrow,
  title,
  description,
  children,
  footer,
  maxWidth = "max-w-lg",
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
  className?: string;
}) {
  return (
    <div className="min-h-[100dvh] w-full bg-[#000000] text-white font-sans flex flex-col items-center px-5 py-10 sm:py-14 selection:bg-white/20">
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.05),transparent_60%)]" />
      <div className={cn("relative w-full", maxWidth, className)}>
        <div className="flex items-center gap-2 mb-8">
          <MonolithLogo size={22} />
          <span className="text-[11px] font-black uppercase tracking-[0.24em] text-neutral-400">
            OneDay
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            <ShieldCheck size={12} />
            Guardian approval
          </span>
        </div>

        <header className="space-y-3 mb-6">
          {eyebrow && (
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-neutral-500">
              {eyebrow}
            </span>
          )}
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">{title}</h1>
          {description && (
            <p className="text-sm text-neutral-400 leading-relaxed">{description}</p>
          )}
        </header>

        <div className="space-y-5">{children}</div>
        {footer && <div className="mt-8">{footer}</div>}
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
        "rounded-2xl border border-[#292929] bg-[#111111] p-4 sm:p-5 text-sm leading-relaxed text-neutral-300",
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
      className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3 text-xs font-medium text-rose-300"
    >
      {children}
    </div>
  );
}
