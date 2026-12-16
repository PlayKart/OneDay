// src/components/parental/ParentalAccessGate.tsx
//
// Session gate for an existing account.
//
// Mounted once around the protected app. It asks the backend for the account's
// access state and renders the matching experience. A child session is never
// allowed through on cached or client-side state: only an explicit backend
// `not_required` / `approved` / `active` answer renders the application.
//
// The gate also handles the backend's PARENTAL_ACCESS_* refusal codes. A guest
// session gets an account-creation prompt; the prompt never claims the guest is
// an adult and never changes the backend decision.

import React, { useCallback, useEffect, useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { useStore } from "../../store/useStore";
import { invalidateParentalStatus, useParentalStatus } from "../../hooks/useParentalStatus";
import { parentalApi, getConsentErrorMessage } from "../../api/parental";
import { resolveParentalAccess, wasConsentEmailSent } from "../../utils/parentConsent";
import { PARENTAL_ACCESS_CODES } from "../../utils/parentalAccess";
import type { ParentalAccessCode } from "../../types/parental";
import { userService } from "../../services/userService";
import { REGISTRATION_PATH } from "../../constants/parental";
import {
  MissingDobScreen,
  ParentalDeletionPendingScreen,
  ParentalGuestRestrictedScreen,
  ParentalIneligibleScreen,
  ParentalMinorFeaturesDisabledScreen,
  ParentalNotClassifiedScreen,
  ParentalPendingScreen,
  ParentalStatusError,
  ParentalVerificationScreen,
} from "./ParentalAccessScreens";
import { ParentalAccessLock } from "./ParentalAccessLock";
import { OnboardingModal } from "../OnboardingModal";

export function ParentalAccessGate({ children }: { children: React.ReactNode }) {
  const firebaseUser = useStore((state) => state.firebaseUser);
  const uid = firebaseUser?.uid ?? null;
  const { snapshot, state, error, errorCode, refresh, setSnapshot } = useParentalStatus(
    uid,
    Boolean(uid)
  );
  const access = snapshot ? resolveParentalAccess(snapshot) : null;
  const nextStep =
    typeof snapshot?.nextStep === "string" ? snapshot.nextStep.trim().toLowerCase() : "";

  const [refreshing, setRefreshing] = useState(false);
  const [resending, setResending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [requestingDeletion, setRequestingDeletion] = useState(false);
  const [deletionReceived, setDeletionReceived] = useState(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);

  const handleSignOut = useCallback(() => {
    void signOut(auth);
  }, []);

  /**
   * Registering needs a real account, so the guest session is ended first and
   * the browser goes to the public start page. No protected route is opened.
   */
  const handleCreateAccount = useCallback(() => {
    void signOut(auth).finally(() => {
      if (typeof window !== "undefined") {
        window.location.assign(REGISTRATION_PATH);
      }
    });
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
      if (wasConsentEmailSent(next) === false) {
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

  /** Record a deletion request. It deletes nothing and it changes no access. */
  const handleRequestDeletion = useCallback(async () => {
    setRequestingDeletion(true);
    setDeletionError(null);
    try {
      const result = await parentalApi.requestDeletion();
      if (result.snapshot) setSnapshot(result.snapshot);
      setDeletionReceived(true);
    } catch (err: any) {
      setDeletionError(getConsentErrorMessage(err));
    } finally {
      setRequestingDeletion(false);
    }
  }, [setSnapshot]);

  /** Save a corrected date of birth, then re-read the backend answer. */
  const handleSaveDob = useCallback(
    async (dob: string) => {
      await userService.correctDateOfBirth(dob);
      await useStore.getState().refreshFromBackend();
      invalidateParentalStatus(uid);
      await refresh();
    },
    [uid, refresh]
  );

  // Re-check an allowed account at most once a minute. A guardian can withdraw
  // consent from another browser, and no protected screen may stay stale.
  useEffect(() => {
    if (access !== "allow") return;
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void refresh();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [access, refresh]);

  if (!uid) return <>{children}</>;

  if (state === "idle" || (state === "loading" && !snapshot)) {
    return (
      <div className="min-h-[100dvh] bg-[#000000] flex flex-col items-center justify-center gap-4 text-white">
        <div className="w-8 h-8 border-2 border-white/10 border-t-white rounded-full animate-spin" />
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">
          Checking your account…
        </p>
      </div>
    );
  }

  if (state === "error" || !snapshot) {
    if (errorCode) {
      return (
        <ParentalAccessLock
          code={
            errorCode && (PARENTAL_ACCESS_CODES as readonly string[]).includes(String(errorCode).toUpperCase())
              ? (String(errorCode).toUpperCase() as ParentalAccessCode)
              : "PARENTAL_ACCESS_CHECK_FAILED"
          }
          onSignOut={handleSignOut}
          onCreateAccount={handleCreateAccount}
          onRetry={() => void handleRefresh()}
          retrying={refreshing}
        />
      );
    }
    return (
      <ParentalStatusError
        message={error || "We couldn't reach our servers."}
        onRetry={() => void refresh()}
        onSignOut={handleSignOut}
        retrying={refreshing}
      />
    );
  }

  switch (access) {
    case "allow":
      // An adult or an approved minor who has not finished onboarding gets the
      // remaining onboarding steps, even on a direct URL or refresh.
      if (nextStep === "onboarding") {
        return (
          <OnboardingModal
            isOpen={true}
            onComplete={() => {
              invalidateParentalStatus(uid);
              void useStore.getState().refreshFromBackend();
              void refresh();
            }}
          />
        );
      }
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
    case "consent_required":
      return (
        <ParentalVerificationScreen
          childEmail={firebaseUser?.email}
          onSnapshot={setSnapshot}
          onSignOut={handleSignOut}
        />
      );
    case "declined":
      return (
        <ParentalVerificationScreen
          childEmail={firebaseUser?.email}
          variant="declined"
          onSnapshot={setSnapshot}
          onSignOut={handleSignOut}
        />
      );
    case "minor_features_disabled":
      return (
        <ParentalMinorFeaturesDisabledScreen
          onSignOut={handleSignOut}
          onRequestDeletion={() => void handleRequestDeletion()}
          requestingDeletion={requestingDeletion}
          deletionReceived={deletionReceived}
          error={deletionError}
        />
      );
    case "missing_dob":
      return <MissingDobScreen onSignOut={handleSignOut} onSaveDob={handleSaveDob} />;
    case "ineligible":
      return <ParentalIneligibleScreen onSignOut={handleSignOut} />;
    case "guest_restricted":
      return (
        <ParentalGuestRestrictedScreen
          onSignOut={handleSignOut}
          onCreateAccount={handleCreateAccount}
        />
      );
    case "deletion_pending":
      return <ParentalDeletionPendingScreen onSignOut={handleSignOut} />;
    case "not_classified":
      return (
        <ParentalNotClassifiedScreen
          onSignOut={handleSignOut}
          onRetry={() => void handleRefresh()}
          retrying={refreshing}
        />
      );
    default:
      // Every documented status is handled above. This branch only runs for a
      // value the frontend does not know, and it stays locked on purpose.
      return (
        <ParentalStatusError
          message="We could not confirm whether this account may use OneDay. Access stays locked until our servers give a clear answer."
          onRetry={() => void refresh()}
          onSignOut={handleSignOut}
          retrying={refreshing}
        />
      );
  }
}
