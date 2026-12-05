// src/components/parental/ParentalAccessGate.tsx
//
// Session gate for an existing account.
//
// Mounted once around the protected app. It asks the backend for the account's
// consent state and renders the matching experience. A child session is never
// allowed through on cached or client-side state: only an explicit backend
// `not_required` / `approved` status renders the application.
//
// If the backend reports that the parental endpoints do not exist yet (404/501),
// the gate steps aside and the app renders normally. That keeps existing adult
// accounts usable while the backend ships, and it is the only case where the
// gate allows through without a consent decision.

import React, { useCallback, useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { useStore } from "../../store/useStore";
import { useParentalStatus } from "../../hooks/useParentalStatus";
import { parentalApi, getConsentErrorMessage } from "../../api/parental";
import { resolveParentalAccess } from "../../utils/parentConsent";
import {
  DobConfirmationScreen,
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
  const [confirmingDob, setConfirmingDob] = useState(false);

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
    } catch (err: any) {
      setActionError(getConsentErrorMessage(err));
      // Re-read so the counters reflect the backend's decision.
      void refresh();
    } finally {
      setResending(false);
    }
  }, [refresh, setSnapshot]);

  const handleConfirmDob = useCallback(
    async (dob: string) => {
      setConfirmingDob(true);
      setActionError(null);
      try {
        const next = await parentalApi.confirmDob(dob);
        setSnapshot(next);
      } catch (err: any) {
        setActionError(getConsentErrorMessage(err));
      } finally {
        setConfirmingDob(false);
      }
    },
    [setSnapshot]
  );

  if (!uid) return <>{children}</>;

  if (state === "idle" || (state === "loading" && !snapshot)) {
    return <ParentalStatusLoading />;
  }

  if (state === "error") {
    return (
      <ParentalStatusError
        message={error || "We couldn't reach our servers."}
        onRetry={() => void refresh()}
        onSignOut={handleSignOut}
        retrying={refreshing}
      />
    );
  }

  if (state === "unavailable") {
    return <>{children}</>;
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
      return (
        <DobConfirmationScreen
          onSubmit={handleConfirmDob}
          submitting={confirmingDob}
          error={actionError}
          onSignOut={handleSignOut}
        />
      );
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
