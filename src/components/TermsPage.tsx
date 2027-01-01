import {
  Scales,
} from "@phosphor-icons/react";
import { LegalDocumentView } from "./LegalDocumentView";
import { TERMS_DOCUMENT } from "../legal/termsContent";

interface TermsPageProps {
  onBack: () => void;
}

export function TermsPage({ onBack }: TermsPageProps) {
  return (
    <LegalDocumentView
      doc={TERMS_DOCUMENT}
      icon={<Scales size={32} className="text-text" aria-hidden="true" />}
      onBack={onBack}
    />
  );
}
