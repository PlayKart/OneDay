// src/components/parental/MinorDobConsentFlow.tsx
//
// Parental consent flow after an Edit Profile date-of-birth change was saved
// and the backend reclassified the account as a minor.
//
// The backend stays authoritative for every state. The email form is reused
// from ParentalConsentForm (POST /api/parental-consent/request). "Invitation
// sent" appears only when the request response confirms delivery. When the
// backend reports manual_review, the manual-review screen replaces the form.

import React, { useCallback, useEffect, useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { ConsentShell } from "./ConsentShell";
import { ParentalConsentForm } from "./ParentalConsentForm";
import { ParentalInvitationStatus } from "./ParentalInvitationStatus";
import {
  ParentalGuestRestrictedScreen,
  ParentalIneligibleScreen,
  ParentalManualReviewScreen,
  ParentalMinorFeaturesDisabledScreen,
  ParentalRestrictedScreen,
  ParentalStatusError,
} from "./ParentalAccessScreens";
import { Button } from "../ui/Button";
import { parentalApi, getConsentErrorMessage } from "../../api/parental";
import type { ConsentRequestInput, ParentalConsentSnapshot } from "../../types/parental";
import {
  areMinorFeaturesDisabled,
  hasConsentRequest,
  isManualReviewSnapshot,
  maskEmail,
  resolveParentalAccess,
  wasConsentEmailSent,
} from "../../utils/parentConsent";

export function MinorDobConsentFlow({
  dob,
  childEmail,
  accountId,
  onDone,
  onSignOut,
}: {
  dob: string;
  childEmail?: string | null;
  accountId?: string | null;
  onDone?: () => void;
  onSignOut?: () => void;
}) {
  const [snapshot, setSnapshot] = useState<ParentalConsentSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [requestedEmail, setRequestedEmail] = useState<string | null>(null);
  const [invitationOutcome, setInvitationOutcome] = useState<"sent" | "failed" | null>(null);
  const [changingEmail, setChangingEmail] = useState(false);

  const loadStatus = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await parentalApi.getStatus();
      setSnapshot(next);
      setStatusError(null);
    } catch (err: any) {
      setStatusError(getConsentErrorMessage(err));
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSignOut = useCallback(() => {
    if (onSignOut) onSignOut();
    else void signOut(auth);
  }, [onSignOut]);

  const submitRequest = async (input: ConsentRequestInput) => {
    setSubmitting(true);
    setError(null);
    try {
      const next = await parentalApi.requestConsent(input);
      setRequestedEmail(input.guardianEmail);
      setSubmitted(true);
      setSnapshot(next);
      setChangingEmail(false);
      const delivered = wasConsentEmailSent(next);
      setInvitationOutcome(delivered === true ? "sent" : "failed");
      if (delivered !== true) {
        setError("We saved the request, but we could not send the email. Use Resend invitation to try again.");
      }
    } catch (err: any) {
      // Keep the form open and show what the backend needs, for example a
      // different email address or the 24-hour invitation limit.
      setError(getConsentErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const resendInvitation = async () => {
    setResending(true);
    setError(null);
    try {
      const next = await parentalApi.resendInvitation();
      setSnapshot(next);
      const delivered = wasConsentEmailSent(next);
      setInvitationOutcome(delivered === true ? "sent" : "failed");
      if (delivered !== true) {
        setError("We could not send the email. Use Resend invitation to try again.");
      }
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
      void loadStatus();
    } finally {
      setResending(false);
    }
  };

  const refreshStatus = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const next = await parentalApi.getConsentStatus();
      setSnapshot(next);
      setStatusError(null);
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  if (loading && !snapshot && !statusError) {
    return (
      <div className="fixed inset-0 z-[280] flex flex-col items-start justify-center gap-4 bg-bg px-6">
        <div className="w-8 h-8 border-2 border-line border-t-text rounded-full animate-spin" />
        <p className="text-15 text-secondary">Checking your account...</p>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ParentalStatusError
          message={statusError || "We couldn't confirm your account status. Try again."}
          onRetry={() => void loadStatus()}
          onSignOut={handleSignOut}
          retrying={refreshing}
        />
      </div>
    );
  }

  const access = resolveParentalAccess(snapshot);

  if (access === "manual_review" || isManualReviewSnapshot(snapshot)) {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ParentalManualReviewScreen
          snapshot={snapshot}
          accountId={accountId}
          onSignOut={handleSignOut}
          onSnapshot={setSnapshot}
        />
      </div>
    );
  }

  if (access === "minor_features_disabled" || areMinorFeaturesDisabled(snapshot)) {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ParentalMinorFeaturesDisabledScreen onSignOut={handleSignOut} />
      </div>
    );
  }

  if (access === "ineligible") {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ParentalIneligibleScreen onSignOut={handleSignOut} />
      </div>
    );
  }

  if (access === "declined") {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ParentalRestrictedScreen snapshot={snapshot} onSignOut={handleSignOut} />
      </div>
    );
  }

  if (access === "guest_restricted") {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ParentalGuestRestrictedScreen
          onSignOut={handleSignOut}
          onCreateAccount={handleSignOut}
        />
      </div>
    );
  }

  if (
    access === "check_failed" ||
    access === "unavailable" ||
    access === "not_classified" ||
    access === "deletion_pending" ||
    access === "missing_dob"
  ) {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ParentalStatusError
          message="We couldn't confirm what this account needs right now. Access stays locked. Try again or sign out."
          onRetry={() => void refreshStatus()}
          onSignOut={handleSignOut}
          retrying={refreshing}
        />
      </div>
    );
  }

  const approved = access === "allow" || snapshot.status === "approved";
  const hasRequest = Boolean(requestedEmail) || submitted || hasConsentRequest(snapshot);

  if (!hasRequest && !approved) {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ConsentShell
          title="Your parent needs to approve your account"
          description="You're under 18, so a parent or guardian must approve your account before you continue. Your features stay locked until then."
        >
          <p className="text-13 text-secondary">Date of birth: {dob}</p>
          <ParentalConsentForm
            emailLabel="Parent or guardian's email"
            childEmail={childEmail}
            onSubmit={submitRequest}
            submitting={submitting}
            error={error}
          />
          <Button type="button" variant="ghost" size="md" onClick={handleSignOut}>
            Sign out
          </Button>
        </ConsentShell>
      </div>
    );
  }

  if (hasRequest && !approved && changingEmail) {
    return (
      <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
        <ConsentShell
          title="Change parent email"
          description="Enter the new parent or guardian email. This uses the same approval request and its limits. A new invitation replaces the old one."
        >
          <ParentalConsentForm
            emailLabel="Parent or guardian's email"
            childEmail={childEmail}
            onSubmit={submitRequest}
            submitting={submitting}
            error={error}
          />
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => {
              setError(null);
              setChangingEmail(false);
            }}
          >
            Cancel
          </Button>
          <Button type="button" variant="ghost" size="md" onClick={handleSignOut}>
            Sign out
          </Button>
        </ConsentShell>
      </div>
    );
  }

  const sentConfirmed = invitationOutcome === "sent";
  const title = approved
    ? "Your parent approved your account"
    : sentConfirmed
    ? "Invitation sent"
    : invitationOutcome === "failed"
    ? "The invitation email did not send"
    : "Waiting for your parent to approve";

  const description = approved
    ? "Your account is approved. You can continue now."
    : sentConfirmed
    ? `We sent a private approval link${
        requestedEmail ? ` to ${maskEmail(requestedEmail)}` : " to your parent"
      }.`
    : invitationOutcome === "failed"
    ? "Your request was saved, but we could not send the email. Use Resend invitation to try again."
    : "Your account stays paused until a parent or guardian decides.";

  return (
    <div className="fixed inset-0 z-[280] overflow-y-auto bg-bg">
      <ConsentShell title={title} description={description}>
        <ParentalInvitationStatus
          snapshot={snapshot}
          onRefresh={() => void refreshStatus()}
          onResend={() => void resendInvitation()}
          refreshing={refreshing}
          resending={resending}
          error={error}
          requestExists
          deliveryError={invitationOutcome === "failed"}
          onContinue={approved ? onDone : undefined}
        />
        {hasRequest && !approved && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            fullWidth
            onClick={() => {
              setError(null);
              setChangingEmail(true);
            }}
          >
            Change parent email
          </Button>
        )}
        <Button type="button" variant="ghost" size="md" onClick={handleSignOut}>
          Sign out
        </Button>
      </ConsentShell>
    </div>
  );
}
