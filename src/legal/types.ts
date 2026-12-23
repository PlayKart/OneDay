// src/legal/types.ts
//
// Structured legal content. The page components render these documents, and a
// static HTML build can render the same data later.
//
// Inline text supports two forms:
//   **bold**
//   [label](href)

export type LegalBlock =
  | { type: "p"; text: string }
  | { type: "subheading"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  | {
      type: "table";
      columns: string[];
      rows: string[][];
      caption?: string;
    }
  | {
      type: "callout";
      tone?: "info" | "warning";
      title?: string;
      text: string;
    }
  | { type: "email"; address: string };

export interface LegalSection {
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  kind: "privacy" | "terms";
  title: string;
  version: string;
  lastUpdated: string;
  summaryTitle: string;
  summary: string[];
  contentsTitle: string;
  backLabel: string;
  footerButtonLabel: string;
  sections: LegalSection[];
}
