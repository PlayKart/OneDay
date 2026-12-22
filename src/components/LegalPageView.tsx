// src/components/LegalPageView.tsx
import { useEffect } from "react";
import { PrivacyPage } from "./PrivacyPage";
import { TermsPage } from "./TermsPage";
import { applyPageMeta, resolvePageMeta } from "../utils/pageMeta";
import { notifyRouteChange } from "../utils/routes";
import { LEGAL_BACK_FALLBACK_PATH, type LegalRoute } from "../utils/legalRoutes";

/**
 * Full-screen legal page. It renders with no auth, onboarding or parental gate
 * and makes no API calls.
 */
export function LegalPageView({ route }: { route: LegalRoute }) {
  useEffect(() => {
    applyPageMeta(resolvePageMeta(route.canonicalPath, "UNAUTHENTICATED", "settings"));
  }, [route.canonicalPath]);

  const handleBack = () => {
    if (typeof window === "undefined") return;
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    // Direct load with no history: go to the home page.
    window.history.replaceState({}, "", LEGAL_BACK_FALLBACK_PATH);
    notifyRouteChange();
    window.location.assign(LEGAL_BACK_FALLBACK_PATH);
  };

  if (route.kind === "privacy") {
    return <PrivacyPage onBack={handleBack} />;
  }
  return <TermsPage onBack={handleBack} />;
}
