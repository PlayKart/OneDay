// src/components/parental/ParentalConsentGate.tsx
//
// The consent gate that sits between onboarding step 2 (date of birth) and step
// 3. It does not add or renumber a step: the header still reads "Step 2 of 7"
// behind it, and the user only advances once the backend says consent is settled.
//
// Under 10 -> blocked. 10-17 -> guardian request. 18+ -> the gate is skipped by the
// caller, never by this component's own age maths.
//
// On mount it re-reads the backend status, so a returning minor sees the real
// waiting, declined, withdrawn, deletion or DOB state instead of a second
// request form. The backend always stays authoritative.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { auth } from "../../lib/firebase";
import { performSignOut } from "../../services/signOutService";
import { requestSignOut } from "../../store/signOutPromptStore";
import { ParentalConsentForm } from "./ParentalConsentForm";
import { ParentalInvitationStatus } from "./ParentalInvitationStatus";
import {
  MissingDobScreen,
  ParentalDeletionPendingScreen,
  ParentalGuestRestrictedScreen,
  ParentalIneligibleScreen,
  ParentalMinorFeaturesDisabledScreen,
  ParentalManualReviewScreen,
  ParentalNotClassifiedScreen,
  ParentalStatusError,
  ParentalVerificationScreen,
} from "./ParentalAccessScreens";
import { Button } from "../ui/Button";
import { parentalApi, getConsentErrorMessage } from "../../api/parental";
import type {
  ConsentRequestInput,
  ParentalAccess,
  ParentalConsentSnapshot,
} from "../../types/parental";
import {
  formatTimestamp,
  hasConsentRequest,
  maskEmail,
  resolveParentalAccess,
  wasConsentEmailSent,
} from "../../utils/parentConsent";
import {
  getParentalAccessFailure,
  type ParentalAccessFailure,
} from "../../utils/parentalAccess";
import { userService } from "../../services/userService";
import { useStore } from "../../store/useStore";
import { PARENTAL_FLOW_COPY } from "../../constants/parental";

export interface ParentalConsentGateProps {
  dob: string;
  onApproved: () => void;
  onBack: () => void;
}

export function ParentalConsentGate({ dob, onApproved, onBack }: ParentalConsentGateProps) {
  const [snapshot, setSnapshot] = useState<ParentalConsentSnapshot | null>(null);
  const [failure, setFailure] = useState<ParentalAccessFailure | null>(null);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestedEmail, setRequestedEmail] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [savingDob, setSavingDob] = useState(false);
  const advanced = useRef(false);

  const access: ParentalAccess | null = snapshot
    ? resolveParentalAccess(snapshot)
    : failure?.access ?? null;

  const invitationSent = hasConsentRequest(snapshot) || Boolean(requestedEmail);

  const approved = access === "allow";

  const advance = useCallback(() => {
    if (advanced.current) return;
    advanced.current = true;
    onApproved();
  }, [onApproved]);

  useEffect(() => {
    if (snapshot && resolveParentalAccess(snapshot) === "allow") advance();
  }, [snapshot, advance]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const next = await parentalApi.getStatus();
        if (cancelled) return;
        setSnapshot(next);
        setFailure(null);
        setStatusError(null);
        if (next.emailDelivery) setEmailSent(next.emailDelivery.sent === true);
      } catch (err: any) {
        if (cancelled) return;
        setFailure(getParentalAccessFailure(err));
        setStatusError(getConsentErrorMessage(err));
      } finally {
        if (!cancelled) setStatusLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignOut = useCallback(() => {
    requestSignOut();
  }, []);

  const handleCreateAccount = useCallback(() => {
    void performSignOut().finally(() => {
      if (typeof window !== "undefined") window.location.assign("/landing");
    });
  }, []);

  const handleSaveDob = useCallback(async (value: string) => {
    setSavingDob(true);
    try {
      await userService.correctDateOfBirth(value);
      await useStore.getState().refreshFromBackend();
      const next = await parentalApi.getStatus();
      setSnapshot(next);
      setFailure(null);
    } finally {
      setSavingDob(false);
    }
  }, []);

  const handleSubmit = async (input: ConsentRequestInput) => {
    setSubmitting(true);
    setError(null);
    try {
      const next = await parentalApi.requestConsent({ ...input });
      setRequestedEmail(input.guardianEmail);
      setSnapshot(next);
      setFailure(null);
      const delivered = wasConsentEmailSent(next);
      setEmailSent(delivered === true);
    } catch (err: any) {
      setFailure(getParentalAccessFailure(err));
      setError(getConsentErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const next = await parentalApi.getConsentStatus();
      setSnapshot(next);
      setFailure(null);
      setStatusError(null);
    } catch (err: any) {
      setFailure(getParentalAccessFailure(err));
      setStatusError(getConsentErrorMessage(err));
      setError(getConsentErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setError(null);
    try {
      const next = await parentalApi.resendInvitation();
      setSnapshot(next);
      setFailure(null);
      if (wasConsentEmailSent(next) === false) {
        setError("We could not send the email. Use Resend invitation to try again.");
      }
    } catch (err: any) {
      setFailure(getParentalAccessFailure(err));
      setError(getConsentErrorMessage(err));
      void handleRefresh();
    } finally {
      setResending(false);
    }
  };

  if (!statusLoaded) {
    return (
      <div className="absolute inset-0 z-20 flex flex-col items-start justify-center gap-4 bg-bg px-6">
        <div className="w-8 h-8 border-2 border-line border-t-text rounded-full animate-spin" />
        <p className="text-15 text-secondary">Checking your account...</p>
      </div>
    );
  }

  if (
    access === "check_failed" ||
    access === "unavailable" ||
    (!snapshot && !failure && Boolean(statusError))
  ) {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalStatusError
          message={statusError || "We couldn't confirm your account status. Try again."}
          onRetry={() => void handleRefresh()}
          onSignOut={handleSignOut}
          retrying={refreshing}
        />
      </div>
    );
  }

  if (failure?.access === "guest_restricted" || access === "guest_restricted") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalGuestRestrictedScreen
          onSignOut={handleSignOut}
          onCreateAccount={handleCreateAccount}
        />
      </div>
    );
  }

  if (access === "deletion_pending") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalDeletionPendingScreen onSignOut={handleSignOut} />
      </div>
    );
  }

  if (access === "ineligible") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalIneligibleScreen onSignOut={handleSignOut} />
      </div>
    );
  }

  if (access === "manual_review") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalManualReviewScreen
          snapshot={snapshot}
          accountId={auth.currentUser?.uid}
          onSignOut={handleSignOut}
          onSnapshot={setSnapshot}
        />
      </div>
    );
  }

  if (access === "minor_features_disabled") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalMinorFeaturesDisabledScreen onSignOut={handleSignOut} />
      </div>
    );
  }

  if (access === "declined") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalVerificationScreen
          variant="declined"
          audience="new"
          childEmail={auth.currentUser?.email}
          onSnapshot={setSnapshot}
          onSignOut={handleSignOut}
        />
      </div>
    );
  }

  if (access === "missing_dob") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <MissingDobScreen onSignOut={handleSignOut} onSaveDob={handleSaveDob} />
      </div>
    );
  }

  if (access === "not_classified") {
    return (
      <div className="absolute inset-0 z-20 overflow-y-auto bg-bg">
        <ParentalNotClassifiedScreen
          onSignOut={handleSignOut}
          onRetry={() => void handleRefresh()}
          retrying={refreshing}
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-bg overflow-y-auto text-text">
      <div className="flex-1 overflow-y-auto px-6 pt-8 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-13 text-secondary tabular-nums">Step 2 of 7</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
          >
            Back
          </Button>
        </div>

        {!invitationSent && (
          <div className="mt-6 space-y-5">
            <div className="space-y-2">
              <h2 className="text-28 font-semibold leading-tight text-text max-w-[65ch]">
                {PARENTAL_FLOW_COPY.newMinorVerificationTitle}
              </h2>
              <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
                You're under 18, so a parent or legal guardian must approve your account before
                you continue. We'll email them a private link. It expires in 24 hours.
              </p>
              <p className="text-13 text-secondary">Date of birth: {dob}</p>
            </div>

            <ParentalConsentForm
              childEmail={auth.currentUser?.email}
              onSubmit={handleSubmit}
              submitting={submitting}
              error={error}
            />
          </div>
        )}

        {invitationSent && (
          <div className="mt-6 space-y-5">
            {!approved && (
              <div className="space-y-2">
                <h2 className="text-28 font-semibold leading-tight text-text max-w-[65ch]">
                  {emailSent === true
                    ? "Invitation sent"
                    : emailSent === false
                    ? "The invitation email did not send"
                    : "Waiting for your parent to approve"}
                </h2>
                <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
                  {emailSent === false
                    ? "Your request was saved, but we could not send the email. Use Resend invitation to try again."
                    : emailSent === true
                    ? `We sent a private approval link${
                        requestedEmail ? ` to ${maskEmail(requestedEmail)}` : " to your parent"
                      }.`
                    : "Your account stays paused until a parent or guardian decides."}
                </p>
              </div>
            )}

            <ParentalInvitationStatus
              snapshot={snapshot}
              onRefresh={() => void handleRefresh()}
              onResend={() => void handleResend()}
              refreshing={refreshing}
              resending={resending}
              error={error}
              onContinue={approved ? advance : undefined}
              requestExists={invitationSent}
              deliveryError={emailSent === false}
            />

            {approved && snapshot?.consent?.approvedAt && (
              <p className="text-13 text-secondary">
                Approved {formatTimestamp(snapshot.consent.approvedAt)}.
              </p>
            )}
          </div>
        )}

        {savingDob && (
          <p role="status" className="mt-4 text-13 text-secondary">
            Saving your date of birth...
          </p>
        )}
      </div>
    </div>
  );
}
