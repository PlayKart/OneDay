import React, { createContext, useContext } from "react";
import type { ParentalConsentSnapshot } from "../../types/parental";

const ParentalAccessContext = createContext<ParentalConsentSnapshot | null>(null);

/**
 * Shares the backend parental snapshot with the allowed app subtree so screens
 * can hide features the backend does not allow. Outside the gate the value is
 * null, and isFeatureAllowed treats that as "no parental gate in play".
 */
export function ParentalAccessProvider({
  snapshot,
  children,
}: {
  snapshot: ParentalConsentSnapshot | null;
  children: React.ReactNode;
}) {
  return (
    <ParentalAccessContext.Provider value={snapshot}>
      {children}
    </ParentalAccessContext.Provider>
  );
}

export function useParentalSnapshot(): ParentalConsentSnapshot | null {
  return useContext(ParentalAccessContext);
}
