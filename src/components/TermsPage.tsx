import { Scale } from "lucide-react";
import { LegalDocumentView } from "./LegalDocumentView";
import { TERMS_DOCUMENT } from "../legal/termsContent";

interface TermsPageProps {
  onBack: () => void;
}

export function TermsPage({ onBack }: TermsPageProps) {
  return (
    <LegalDocumentView
      doc={TERMS_DOCUMENT}
      icon={<Scale size={32} className="text-white" aria-hidden="true" />}
      onBack={onBack}
    />
  );
}
