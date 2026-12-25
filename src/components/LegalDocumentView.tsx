import React from "react";
import { motion } from "motion/react";
import { ArrowLeft, BookOpen } from "lucide-react";
import type { LegalBlock, LegalDocument } from "../legal/types";
import { sanitizeExternalUrl } from "../utils/urlSafety";

interface LegalDocumentViewProps {
  doc: LegalDocument;
  icon: React.ReactNode;
  onBack: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black rounded-sm";

function renderInline(text: string): React.ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  return text
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={index} className="font-semibold text-slate-200">
            {part.slice(2, -2)}
          </strong>
        );
      }

      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      if (link) {
        const label = link[1];
        const safeHref = sanitizeExternalUrl(link[2]);
        if (!safeHref) {
          return <React.Fragment key={index}>{label}</React.Fragment>;
        }
        const external = /^https?:\/\//.test(safeHref);
        return (
          <a
            key={index}
            href={safeHref}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className={`text-slate-200 underline decoration-white/30 underline-offset-2 hover:text-white ${FOCUS_RING}`}
          >
            {label}
          </a>
        );
      }

      return <React.Fragment key={index}>{part}</React.Fragment>;
    });
}

function LegalBlockView({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case "p":
      return <p>{renderInline(block.text)}</p>;

    case "subheading":
      return (
        <h3 className="text-base font-bold text-white tracking-tight pt-2">
          {renderInline(block.text)}
        </h3>
      );

    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <ListTag
          className={`${block.ordered ? "list-decimal" : "list-disc"} pl-5 space-y-2 text-slate-400`}
        >
          {block.items.map((item, index) => (
            <li key={index}>{renderInline(item)}</li>
          ))}
        </ListTag>
      );
    }

    case "table":
      return (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[640px] text-left text-xs md:text-sm">
            {block.caption ? (
              <caption className="sr-only">{block.caption}</caption>
            ) : null}
            <thead className="bg-white/[0.03] text-slate-200">
              <tr>
                {block.columns.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="px-4 py-3 font-semibold align-top"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td
                      key={cellIndex}
                      className="px-4 py-3 align-top text-slate-400"
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "callout": {
      const warning = block.tone === "warning";
      return (
        <div
          className={`rounded-2xl border p-5 space-y-2 ${
            warning
              ? "border-amber-500/25 bg-amber-500/[0.04]"
              : "border-white/10 bg-white/[0.02]"
          }`}
        >
          {block.title ? (
            <h3 className="text-sm font-bold text-white tracking-tight">
              {renderInline(block.title)}
            </h3>
          ) : null}
          <p className="text-sm text-slate-400">{renderInline(block.text)}</p>
        </div>
      );
    }

    case "email":
      return (
        <div className="bg-white/5 p-4 rounded-xl border border-white/5 inline-flex">
          <a
            href={sanitizeExternalUrl(`mailto:${block.address}`) ?? "#"}
            className={`font-mono text-slate-300 hover:text-white transition-colors text-sm font-semibold ${FOCUS_RING}`}
          >
            {block.address}
          </a>
        </div>
      );
  }
}

export function LegalDocumentView({ doc, icon, onBack }: LegalDocumentViewProps) {
  const handleAnchorClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    id: string
  ) => {
    event.preventDefault();
    const element = document.getElementById(id);
    if (!element) return;

    const yOffset = -100;
    const y = element.getBoundingClientRect().top + window.scrollY + yOffset;
    window.scrollTo({ top: y, behavior: "smooth" });
    window.history.replaceState(null, "", `#${id}`);
    document.getElementById(`${id}-heading`)?.focus();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="min-h-screen bg-[#000000] text-white font-sans selection:bg-white/30 px-6 py-20 md:py-28 flex flex-col items-center"
    >
      <main className="max-w-6xl w-full space-y-10">
        {/* Back Button */}
        <button
          type="button"
          onClick={onBack}
          className={`group flex items-center gap-2 text-slate-400 hover:text-white transition-colors text-sm font-bold tracking-tight cursor-pointer self-start ${FOCUS_RING}`}
        >
          <ArrowLeft
            size={16}
            aria-hidden="true"
            className="transform group-hover:-translate-x-1 transition-transform"
          />
          {doc.backLabel}
        </button>

        {/* Header */}
        <header className="space-y-4">
          <div className="inline-flex p-3 bg-white/5 border border-white/10 rounded-2xl">
            {icon}
          </div>
          <h1
            id="legal-title"
            className="text-4xl md:text-5xl font-black tracking-tighter"
          >
            {doc.title}
          </h1>
          <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-500 font-medium text-sm">
            <div className="flex gap-1">
              <dt>Version:</dt>
              <dd className="text-slate-400">{doc.version}</dd>
            </div>
            <div className="flex gap-1">
              <dt>Last updated:</dt>
              <dd className="text-slate-400">{doc.lastUpdated}</dd>
            </div>
          </dl>
        </header>

        <div className="h-px bg-white/10 w-full" />

        {/* Plain-language summary */}
        <section
          aria-labelledby="legal-summary-title"
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 md:p-6 space-y-3"
        >
          <h2
            id="legal-summary-title"
            className="text-base font-bold text-white tracking-tight"
          >
            {doc.summaryTitle}
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm md:text-base text-slate-300 leading-relaxed">
            {doc.summary.map((item, index) => (
              <li key={index}>{renderInline(item)}</li>
            ))}
          </ul>
        </section>

        {/* Core Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-10 pt-2">
          {/* Sticky Sidebar Table of Contents */}
          <aside className="lg:col-span-1 hidden lg:block">
            <nav aria-label={doc.contentsTitle} className="sticky top-28 space-y-4">
              <h2 className="flex items-center gap-2 text-white font-bold text-sm uppercase tracking-wider">
                <BookOpen size={16} aria-hidden="true" className="text-slate-400" />
                <span>{doc.contentsTitle}</span>
              </h2>
              <ol className="flex flex-col space-y-1.5 border-l border-white/10 pl-3">
                {doc.sections.map((section, index) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      onClick={(event) => handleAnchorClick(event, section.id)}
                      className={`text-xs font-medium text-slate-500 hover:text-white transition-colors py-1 block hover:translate-x-1 duration-150 transform ${FOCUS_RING}`}
                    >
                      {String(index + 1).padStart(2, "0")}. {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          {/* Content Column */}
          <div className="lg:col-span-3 space-y-12 text-slate-400 leading-relaxed text-sm md:text-base">
            {/* Mobile Table of Contents */}
            <nav
              aria-label={doc.contentsTitle}
              className="lg:hidden bg-white/[0.02] border border-white/5 rounded-2xl p-6 space-y-4"
            >
              <h2 className="flex items-center gap-2 text-white font-bold text-sm uppercase tracking-wider">
                <BookOpen size={16} aria-hidden="true" className="text-slate-400" />
                <span>{doc.contentsTitle}</span>
              </h2>
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                {doc.sections.map((section, index) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      onClick={(event) => handleAnchorClick(event, section.id)}
                      className={`text-xs text-slate-400 hover:text-white transition-colors ${FOCUS_RING}`}
                    >
                      {String(index + 1).padStart(2, "0")}. {section.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            {/* Sections */}
            {doc.sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                className="scroll-mt-28 space-y-4"
              >
                <h2
                  id={`${section.id}-heading`}
                  tabIndex={-1}
                  className="text-xl font-bold text-white tracking-tight flex items-baseline gap-2 focus:outline-none"
                >
                  <span className="text-slate-600" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}.
                  </span>
                  <span>{section.title}</span>
                </h2>
                {section.blocks.map((block, blockIndex) => (
                  <LegalBlockView key={blockIndex} block={block} />
                ))}
              </section>
            ))}
          </div>
        </div>

        <div className="h-px bg-white/10 w-full" />

        {/* Footer Back */}
        <div className="pt-4 flex justify-center">
          <button
            type="button"
            onClick={onBack}
            className={`bg-white text-black px-8 py-3.5 rounded-full text-sm font-bold tracking-tight hover:bg-slate-200 transition-all cursor-pointer ${FOCUS_RING}`}
          >
            {doc.footerButtonLabel}
          </button>
        </div>
      </main>
    </motion.div>
  );
}
