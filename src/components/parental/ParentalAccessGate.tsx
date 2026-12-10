// src/components/parental/ParentalAccessGate.tsx
//
// Session gate for an existing account.
//
// Mounted once around the protected app. It asks the backend for the account's
// consent state and renders the matching experience. A child session is never
// allowed through on cached or client-side state: only an explicit backend
// `not_required` / `approved` status renders the application.
//
// There is no pass-through. If the backend answers 404, 501 or an unexpected
// payload, the gate shows an error screen and stays closed.

import React, { useCallback, useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { useStore } from "../../store/useStore";
import { useParentalStatus } from "../../hooks/useParentalStatus";
import { parentalApi, getConsentErrorMessage } from "../../api/parental";
import { resolveParentalAccess } from "../../utils/parentConsent";
import {
  MissingDobScreen,
  ParentalIneligibleScreen,
  ParentalPendingScreen,
  ParentalRestrictedScreen,
  ParentalStatusError,
  ParentalStatusLoading,
} from "./ParentalAccessScreens";

export function ParentalAccessGate({ children }: { children: React.ReactNode }) {
  const firebaseUser = useStore((state) => state.firebaseUser);
  const uid = firebaseUser?.uid ?? null;
  const { snapshot, state, error, refresh, setSnapshot } = useParentalStatus(uid, Boolean(uid));

  const [refreshing, setRefreshing] = useState(false);
  const [resending, setResending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSignOut = useCallback(() => {
    void signOut(auth);
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setActionError(null);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const handleResend = useCallback(async () => {
    setResending(true);
    setActionError(null);
    try {
      const next = await parentalApi.resendInvitation();
      setSnapshot(next);
      if (next?.emailDelivery && next.emailDelivery.sent === false) {
        setActionError("We could not send the email. Try again.");
      }
    } catch (err: any) {
      setActionError(getConsentErrorMessage(err));
      // Re-read so the counters reflect the backend's decision.
      void refresh();
    } finally {
      setResending(false);
    }
  }, [refresh, setSnapshot]);

  if (!uid) return <>{children}</>;

  if (state === "idle" || (state === "loading" && !snapshot)) {
    return <ParentalStatusLoading />;
  }

  if (state === "error" || !snapshot) {
    return (
      <ParentalStatusError
        message={error || "We couldn't reach our servers."}
        onRetry={() => void refresh()}
        onSignOut={handleSignOut}
        retrying={refreshing}
      />
    );
  }

  const access = resolveParentalAccess(snapshot);

  switch (access) {
    case "allow":
      return <>{children}</>;
    case "pending":
      return (
        <ParentalPendingScreen
          snapshot={snapshot}
          onRefresh={() => void handleRefresh()}
          onResend={() => void handleResend()}
          refreshing={refreshing}
          resending={resending}
          error={actionError}
        />
      );
    case "declined":
      return <ParentalRestrictedScreen snapshot={snapshot} onSignOut={handleSignOut} />;
    case "missing_dob":
      return <MissingDobScreen onSignOut={handleSignOut} />;
    case "ineligible":
      return <ParentalIneligibleScreen onSignOut={handleSignOut} />;
    default:
      return (
        <ParentalStatusError
          message="Our servers returned an account status this version of the app doesn't recognise."
          onRetry={() => void refresh()}
          onSignOut={handleSignOut}
          retrying={refreshing}
        />
      );
  }
}
