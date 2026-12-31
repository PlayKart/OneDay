import {
  Shield,
} from "@phosphor-icons/react";
import { LegalDocumentView } from "./LegalDocumentView";
import { PRIVACY_DOCUMENT } from "../legal/privacyContent";

interface PrivacyPageProps {
  onBack: () => void;
}

export function PrivacyPage({ onBack }: PrivacyPageProps) {
  return (
    <LegalDocumentView
      doc={PRIVACY_DOCUMENT}
      icon={<Shield size={32} className="text-text" aria-hidden="true" />}
      onBack={onBack}
    />
  );
}
