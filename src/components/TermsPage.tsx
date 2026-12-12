import React from "react";
import { Scale } from "lucide-react";

import { LegalPageLayout, type LegalSection } from "./legal/LegalPageLayout";

interface TermsPageProps {
  onBack: () => void;
}

/** Headings only. The legal text is added after approval. */
const SECTIONS: LegalSection[] = [
  { id: "about-oneday", title: "About OneDay" },
  { id: "acceptance-and-eligibility", title: "Acceptance and eligibility" },
  { id: "guardians-and-minor-safeguards", title: "Guardians and minor safeguards" },
  { id: "accounts-and-security", title: "Accounts and security" },
  { id: "acceptable-use", title: "Acceptable use" },
  { id: "your-content-and-data", title: "Your content and data" },
  {
    id: "productivity-habit-ai-features",
    title: "Productivity, habit and AI features",
  },
  { id: "intellectual-property", title: "Intellectual property" },
  { id: "third-party-services", title: "Third-party services" },
  { id: "availability-and-changes", title: "Availability and changes" },
  { id: "fees-and-payments", title: "Fees and payments" },
  { id: "suspension-and-termination", title: "Suspension and termination" },
  { id: "disclaimers", title: "Disclaimers" },
  { id: "limitation-of-liability", title: "Limitation of liability" },
  { id: "indemnity", title: "Indemnity" },
  { id: "governing-law-and-disputes", title: "Governing law and disputes" },
  { id: "changes-to-terms", title: "Changes to Terms" },
  { id: "contact", title: "Contact" },
];

export function TermsPage({ onBack }: TermsPageProps) {
  return (
    <LegalPageLayout
      title="Terms & Conditions"
      subtitle="Draft outline. No terms text is published yet."
      icon={Scale}
      sections={SECTIONS}
      onBack={onBack}
    />
  );
}
