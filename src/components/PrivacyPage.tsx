import React from "react";
import { Shield } from "lucide-react";

import { LegalPageLayout, type LegalSection } from "./legal/LegalPageLayout";

interface PrivacyPageProps {
  onBack: () => void;
}

/** Headings only. The legal text is added after approval. */
const SECTIONS: LegalSection[] = [
  { id: "who-is-responsible", title: "Who is responsible" },
  { id: "scope", title: "Scope" },
  { id: "information-we-process", title: "Information we process" },
  { id: "why-we-use-it", title: "Why we use it" },
  { id: "legal-basis-and-choices", title: "Legal basis and choices" },
  { id: "children-and-teens", title: "Children and teens" },
  { id: "ai-features-and-providers", title: "AI features and providers" },
  { id: "service-providers", title: "Service providers" },
  { id: "international-transfers", title: "International transfers" },
  { id: "retention", title: "Retention" },
  { id: "security", title: "Security" },
  {
    id: "access-export-correction-deletion",
    title: "Access, export, correction and deletion",
  },
  {
    id: "cookies-analytics-permissions",
    title: "Cookies, analytics and permissions",
  },
  { id: "third-party-links", title: "Third-party links" },
  { id: "changes", title: "Changes" },
  { id: "contact-and-complaints", title: "Contact and complaints" },
];

export function PrivacyPage({ onBack }: PrivacyPageProps) {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      subtitle="Draft outline. No policy text is published yet."
      icon={Shield}
      sections={SECTIONS}
      onBack={onBack}
    />
  );
}
