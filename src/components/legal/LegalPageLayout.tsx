import React from "react";
import { motion } from "motion/react";
import { ArrowLeft, BookOpen, FileWarning, type LucideIcon } from "lucide-react";

export interface LegalSection {
  /** Anchor id. Must be unique on the page. */
  id: string;
  /** Section heading. */
  title: string;
}

interface LegalPageLayoutProps {
  /** Page heading, for example "Privacy Policy". */
  title: string;
  /** Short line under the heading. */
  subtitle: string;
  /** Decorative icon shown in the header tile. */
  icon: LucideIcon;
  /** Numbered sections, in reading order. */
  sections: LegalSection[];
  onBack: () => void;
}

/**
 * Shared shell for the legal pages.
 *
 * The pages hold headings only: every section body says "Content pending
 * approval" until the legal text is written and approved. The table of
 * contents uses real anchor links, so it also works with the keyboard and
 * without JavaScript.
 */
export function LegalPageLayout({
  title,
  subtitle,
  icon: Icon,
  sections,
  onBack,
}: LegalPageLayoutProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="min-h-screen bg-[#000000] text-white font-sans selection:bg-white/30 px-4 sm:px-6 py-16 sm:py-20 md:py-24 flex flex-col items-center"
    >
      <div className="max-w-3xl w-full space-y-8 sm:space-y-10">
        {/* Skip link: mobile and keyboard users can jump past the header. */}
        <a
          href="#legal-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:bg-white focus:text-black focus:px-4 focus:py-2 focus:rounded-full focus:text-sm focus:font-bold focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-black"
        >
          Skip to content
        </a>

        {/* Back Button */}
        <button
          type="button"
          onClick={onBack}
          className="group flex items-center gap-2 text-slate-400 hover:text-white transition-colors text-sm font-bold tracking-tight cursor-pointer self-start rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          <ArrowLeft size={16} aria-hidden="true" className="transform group-hover:-translate-x-1 transition-transform" />
          Back to home
        </button>

        {/* Header */}
        <header className="space-y-4">
          <div className="inline-flex p-3 bg-white/5 border border-white/10 rounded-2xl">
            <Icon size={28} aria-hidden="true" className="text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tighter break-words">
            {title}
          </h1>
          <p className="text-slate-500 font-medium text-sm">{subtitle}</p>
        </header>

        {/* Draft banner */}
        <div
          role="note"
          aria-labelledby="draft-banner-title"
          className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] px-4 py-3.5 sm:px-5 sm:py-4"
        >
          <FileWarning
            size={18}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-amber-300"
          />
          <div className="space-y-1">
            <p
              id="draft-banner-title"
              className="text-sm font-bold tracking-tight text-amber-200"
            >
              Draft, not yet in effect
            </p>
            <p className="text-xs sm:text-sm text-amber-100/70 leading-relaxed">
              This page is not final. The sections below are placeholders and do
              not state the policy yet.
            </p>
          </div>
        </div>

        <div className="h-px bg-white/10 w-full" aria-hidden="true" />

        {/* Table of contents */}
        <nav
          aria-label={`${title} table of contents`}
          className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider">
            <BookOpen size={16} aria-hidden="true" className="text-slate-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider">Table of contents</h2>
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
            {sections.map((section, index) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="group flex items-start gap-2.5 rounded-lg px-2 py-2 -mx-2 text-sm text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <span className="font-mono text-[11px] tabular-nums text-slate-600 group-hover:text-slate-400 pt-0.5 shrink-0">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="leading-snug">{section.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* Sections */}
        <main id="legal-content" tabIndex={-1} className="space-y-10 sm:space-y-12 outline-none">
          {sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              tabIndex={-1}
              aria-labelledby={`${section.id}-heading`}
              className="scroll-mt-6 sm:scroll-mt-10 space-y-4 outline-none"
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="font-mono text-xs tabular-nums text-slate-500 border border-white/10 bg-white/5 rounded px-2 py-1 shrink-0"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h2
                  id={`${section.id}-heading`}
                  className="text-lg sm:text-xl font-bold text-white tracking-tight leading-snug"
                >
                  {section.title}
                </h2>
              </div>
              <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-3 text-sm text-slate-500">
                Content pending approval
              </p>
            </section>
          ))}
        </main>

        {/* Footer */}
        <footer className="space-y-6 pt-6">
          <div className="h-px bg-white/10 w-full" aria-hidden="true" />
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <a
              href="#legal-content"
              className="text-xs font-mono uppercase tracking-wider text-slate-500 hover:text-white transition-colors rounded-full px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              Back to top
            </a>
            <button
              type="button"
              onClick={onBack}
              className="w-full sm:w-auto bg-white text-black px-8 py-3.5 rounded-full text-sm font-bold tracking-tight hover:bg-slate-200 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Back to home
            </button>
          </div>
        </footer>
      </div>
    </motion.div>
  );
}
