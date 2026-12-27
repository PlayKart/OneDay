// src/components/parental/ParentalAccessScreens.tsx
//
// Full-screen states for a signed-in child account whose access depends on
// guardian consent. Each screen is driven by the backend snapshot only.

import React, { useState } from "react";
import { Button } from "../ui/Button";
import { useLightThemeColor } from "../onboarding-light/OnboardingLight";
import { Input } from "../ui/Input";
import { ConsentShell, ConsentCard } from "./ConsentShell";
import { ParentalInvitationStatus } from "./ParentalInvitationStatus";
import { ParentalConsentForm } from "./ParentalConsentForm";
import { parentalApi, getConsentErrorMessage } from "../../api/parental";
import { ONEDAY_CONTACT, APP_NAME } from "../../constants";
import {
  MINIMUM_AGE,
  MINOR_FEATURES_DISABLED_COPY,
  PARENTAL_ACCESS_COPY,
  PARENTAL_FLOW_COPY,
} from "../../constants/parental";
import type { ConsentRequestInput, ParentalConsentSnapshot } from "../../types/parental";
import {
  formatTimestamp,
  getDobValidationError,
  hasConsentRequest,
  isDobAccepted,
  maskEmail,
  wasConsentEmailSent,
} from "../../utils/parentConsent";

const primaryLinkClass =
  "inline-flex w-full items-center justify-center h-12 px-5 rounded-control bg-text text-surface text-17 font-medium min-h-[48px] transition-colors duration-200 ease-out hover:bg-text/90 active:bg-text/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg";

function SupportLink() {
  return (
    <a
      href={ONEDAY_CONTACT.emailMailto}
      className="text-15 text-text underline underline-offset-4"
    >
      Contact support
    </a>
  );
}

export function ParentalStatusLoading({ label = "Checking your account..." }: { label?: string }) {
  useLightThemeColor();

  return (
    <div className="ol-light min-h-[100dvh] bg-bg flex flex-col items-start justify-center gap-4 px-6 text-text">
      <div className="w-8 h-8 border-2 border-line border-t-text rounded-full animate-spin" />
      <p className="text-15 text-secondary">{label}</p>
    </div>
  );
}

export function ParentalStatusError({
  message,
  onRetry,
  onSignOut,
  retrying,
}: {
  message: string;
  onRetry: () => void;
  onSignOut: () => void;
  retrying?: boolean;
}) {
  return (
    <ConsentShell
      title="We couldn't check your account"
      description="We could not confirm your account status. Your access stays locked. Try again, or sign out and sign back in."
    >
      <p role="alert" className="text-15 text-error max-w-[65ch]">{message}</p>
      <div className="space-y-3">
        <Button size="lg" fullWidth variant="secondary" onClick={onSignOut}>
          Sign out
        </Button>
        <Button size="lg" fullWidth onClick={onRetry} isLoading={retrying}>
          Try again
        </Button>
      </div>
      <p className="text-15 text-secondary">
        Still stuck? <SupportLink />
      </p>
    </ConsentShell>
  );
}

export function ParentalPendingScreen({
  snapshot,
  onRefresh,
  onResend,
  refreshing,
  resending,
  error,
}: {
  snapshot: ParentalConsentSnapshot | null;
  onRefresh: () => void;
  onResend: () => void;
  refreshing?: boolean;
  resending?: boolean;
  error?: string | null;
}) {
  return (
    <ConsentShell
      title="Waiting for your parent to approve"
      description="OneDay is for ages 10 and older, so an account for someone under 18 needs a parent or guardian to approve it first."
    >
      <ParentalInvitationStatus
        snapshot={snapshot}
        onRefresh={onRefresh}
        onResend={onResend}
        refreshing={refreshing}
        resending={resending}
        error={error}
      />
    </ConsentShell>
  );
}

export function ParentalConsentRequestScreen({
  snapshot,
  childEmail,
  onSnapshot,
  onRefresh,
  refreshing,
  onSignOut,
}: {
  snapshot: ParentalConsentSnapshot | null;
  childEmail?: string | null;
  onSnapshot: (snapshot: ParentalConsentSnapshot) => void;
  onRefresh: () => void;
  refreshing?: boolean;
  onSignOut?: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [requestedEmail, setRequestedEmail] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showWaiting = submitted || hasConsentRequest(snapshot);

  const submitRequest = async (input: ConsentRequestInput) => {
    setSubmitting(true);
    setError(null);
    try {
      const next = await parentalApi.requestConsent(input);
      setRequestedEmail(input.guardianEmail);
      setSubmitted(true);
      onSnapshot(next);
      const delivered = wasConsentEmailSent(next);
      setEmailSent(delivered === true);
    } catch (err: any) {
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
      onSnapshot(next);
      if (wasConsentEmailSent(next) === false) {
        setError("We could not send the email. Use Resend invitation to try again.");
      }
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
      onRefresh();
    } finally {
      setResending(false);
    }
  };

  if (!showWaiting) {
    return (
      <ConsentShell
        title="Your parent needs to approve your account"
        description="You're under 18, so a parent or guardian must approve your account before you continue. We'll email them a private link. It expires in 24 hours."
      >
        <ParentalConsentForm
          childEmail={childEmail}
          onSubmit={submitRequest}
          submitting={submitting}
          error={error}
        />
        {onSignOut && (
          <Button type="button" variant="ghost" size="md" onClick={onSignOut}>
            Sign out
          </Button>
        )}
      </ConsentShell>
    );
  }

  return (
    <ConsentShell
      title="Waiting for your parent to approve"
      description={
        emailSent === false
          ? "Your request was saved, but we could not send the email. Use Resend invitation to try again."
          : `We sent a private approval link${
              requestedEmail ? ` to ${maskEmail(requestedEmail)}` : " to your parent"
            }. You can continue once they approve.`
      }
    >
      <ParentalInvitationStatus
        snapshot={snapshot}
        onRefresh={onRefresh}
        onResend={() => void resendInvitation()}
        refreshing={refreshing}
        resending={resending}
        error={error}
        requestExists
        deliveryError={emailSent === false}
      />
      {onSignOut && (
        <Button type="button" variant="ghost" size="md" onClick={onSignOut}>
          Sign out
        </Button>
      )}
    </ConsentShell>
  );
}

export function ParentalRestrictedScreen({
  snapshot,
  onSignOut,
}: {
  snapshot: ParentalConsentSnapshot | null;
  onSignOut: () => void;
}) {
  const declined = snapshot?.status === "declined";
  const decidedAt =
    snapshot?.consent?.declinedAt || snapshot?.consent?.withdrawnAt || snapshot?.invitation?.lastSentAt || null;

  return (
    <ConsentShell
      title={declined ? "Your parent declined the request" : "Your parent withdrew approval"}
      description={
        declined
          ? "A parent or guardian reviewed the request and did not approve it. The account stays restricted, and your habits and progress are kept."
          : "The parent or guardian who approved this account has since withdrawn approval. Access is paused and the account stays restricted."
      }
    >
      <ConsentCard>
        <p>
          Nothing was deleted from this device. Your account data is removed only through the
          parent deletion process, and only after it is confirmed.
        </p>
        {decidedAt && (
          <p className="mt-2 text-13 text-secondary">Decision recorded {formatTimestamp(decidedAt)}.</p>
        )}
      </ConsentCard>

      <div className="space-y-3 text-15 text-secondary leading-relaxed max-w-[65ch]">
        <p>
          If you think this is a mistake, ask your parent to review the invitation email again, or
          contact support and we will look into it.
        </p>
        <p>You can sign out now. Signing back in will not change this decision.</p>
      </div>

      <div className="space-y-3">
        <Button size="lg" variant="secondary" fullWidth onClick={onSignOut}>
          Sign out
        </Button>
        <a href={ONEDAY_CONTACT.emailMailto} className={primaryLinkClass}>
          Contact support
        </a>
      </div>

      <p className="text-13 text-secondary">
        {APP_NAME} privacy team, {ONEDAY_CONTACT.email}
      </p>
    </ConsentShell>
  );
}

export function ParentalIneligibleScreen({ onSignOut }: { onSignOut: () => void }) {
  return (
    <ConsentShell
      title="OneDay is for ages 10 and older"
      description="Our records show this account is below the minimum age, so it cannot continue. If the date of birth on the account is wrong, a parent or guardian can ask us to correct it."
    >
      <ConsentCard>
        <p>
          We do not keep this account active while it is below the minimum age. Contact support
          with the correct date of birth and we will review the account.
        </p>
      </ConsentCard>
      <div className="space-y-3">
        <Button size="lg" variant="secondary" fullWidth onClick={onSignOut}>
          Sign out
        </Button>
        <a href={ONEDAY_CONTACT.emailMailto} className={primaryLinkClass}>
          Contact support
        </a>
      </div>
    </ConsentShell>
  );
}

export function MissingDobScreen({
  onSignOut,
  onSaveDob,
}: {
  onSignOut: () => void;
  onSaveDob?: (dob: string) => Promise<void>;
}) {
  const [dob, setDob] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const validationError = dob ? getDobValidationError(dob) : null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onSaveDob) return;
    if (!isDobAccepted(dob)) {
      setError(validationError || "Enter a valid date of birth.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveDob(dob.trim());
      setSaved(true);
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ConsentShell
      title="What's your date of birth?"
      description="Your account does not have a valid date of birth, so we can't check if you need parent approval. Enter it below to continue. Access stays locked until then."
    >
      <ConsentCard>
        <p>
          We only use your date of birth to check age. It is never shown publicly.{" "}
          {onSaveDob
            ? "Enter the correct date and we will check the account again."
            : "Contact support with the correct date and we will update the account."}
        </p>
      </ConsentCard>

      {onSaveDob && (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input
            label="Date of birth"
            type="date"
            value={dob}
            onChange={(event) => {
              setDob(event.target.value);
              setError(null);
              setSaved(false);
            }}
            error={validationError || undefined}
            max={new Date().toISOString().slice(0, 10)}
            className="[color-scheme:dark]"
          />
          {error && (
            <p role="alert" className="text-15 text-error">
              {error}
            </p>
          )}
          {saved && (
            <p role="status" className="text-15 text-secondary">
              Date saved. We're checking your account now.
            </p>
          )}
          <Button type="submit" size="lg" fullWidth isLoading={saving} disabled={!dob}>
            Save date of birth
          </Button>
        </form>
      )}

      <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
        OneDay is for ages {MINIMUM_AGE} and older. If the date is correct and the account is still
        locked, contact support.
      </p>

      <div className="flex items-center justify-between gap-4 text-15">
        <SupportLink />
        <Button type="button" variant="ghost" size="md" onClick={onSignOut}>
          Sign out
        </Button>
      </div>
    </ConsentShell>
  );
}

export function ParentalGuestRestrictedScreen({
  onSignOut,
  onCreateAccount,
}: {
  onSignOut: () => void;
  onCreateAccount: () => void;
}) {
  const copy = PARENTAL_ACCESS_COPY.PARENTAL_ACCESS_GUEST_RESTRICTED;
  return (
    <ConsentShell title={copy.title} description={copy.description}>
      <ConsentCard>
        <p>
          Creating an account keeps your habits and progress. You will add your date of birth
          during setup. If you are under 18, a parent or guardian must approve the account before
          personal features unlock.
        </p>
      </ConsentCard>

      <div className="space-y-3">
        <Button size="lg" variant="secondary" fullWidth onClick={onSignOut}>
          Sign out
        </Button>
        <Button size="lg" fullWidth onClick={onCreateAccount}>
          Create a free account
        </Button>
      </div>

      <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
        A guest session is not the same as an adult account. Creating an account lets you use
        personal features.
      </p>
    </ConsentShell>
  );
}

export function ParentalDeletionPendingScreen({ onSignOut }: { onSignOut: () => void }) {
  const copy = PARENTAL_ACCESS_COPY.PARENTAL_ACCESS_DELETION_PENDING;
  return (
    <ConsentShell title={copy.title} description={copy.description}>
      <ConsentCard>
        <p>
          If a parent did not ask for this deletion, contact support and we will review the
          request. Signing out and back in does not cancel it.
        </p>
      </ConsentCard>
      <div className="space-y-3">
        <Button size="lg" variant="secondary" fullWidth onClick={onSignOut}>
          Sign out
        </Button>
        <a href={ONEDAY_CONTACT.emailMailto} className={primaryLinkClass}>
          Contact support
        </a>
      </div>
    </ConsentShell>
  );
}

export function ParentalVerificationScreen({
  childEmail,
  variant = "notice",
  audience = "existing",
  onSnapshot,
  onSignOut,
}: {
  childEmail?: string | null;
  variant?: "notice" | "declined";
  audience?: "new" | "existing";
  onSnapshot: (snapshot: ParentalConsentSnapshot) => void;
  onSignOut: () => void;
}) {
  const [mode, setMode] = useState<"main" | "delete_confirm" | "deletion_done">("main");
  const [submitting, setSubmitting] = useState(false);
  const [requestingDeletion, setRequestingDeletion] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletionNote, setDeletionNote] = useState<string | null>(null);

  const submitRequest = async (input: ConsentRequestInput) => {
    setSubmitting(true);
    setError(null);
    try {
      const next = await parentalApi.requestConsent(input);
      onSnapshot(next);
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const requestDeletion = async () => {
    setRequestingDeletion(true);
    setError(null);
    try {
      const result = await parentalApi.requestDeletion();
      if (result.snapshot) onSnapshot(result.snapshot);
      setDeletionNote(
        result.alreadyRequested
          ? "We received your deletion request earlier. We will review it."
          : PARENTAL_FLOW_COPY.deletionRequestReceived
      );
      setMode("deletion_done");
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
    } finally {
      setRequestingDeletion(false);
    }
  };

  if (mode === "delete_confirm") {
    return (
      <ConsentShell
        title="Send an account deletion request?"
        description="This asks us to review deleting this account. Nothing is deleted yet. You cannot undo this request."
      >
        <ConsentCard>
          <p>
            Your account stays locked while we review the request. Signing out and back in does
            not cancel it.
          </p>
        </ConsentCard>
        {error && (
          <p role="alert" className="text-15 text-error">
            {error}
          </p>
        )}
        <div className="space-y-3">
          <Button
            size="lg"
            variant="secondary"
            fullWidth
            onClick={() => {
              setError(null);
              setMode("main");
            }}
            disabled={requestingDeletion}
          >
            Keep my account
          </Button>
          <Button
            size="lg"
            variant="danger"
            fullWidth
            onClick={() => void requestDeletion()}
            isLoading={requestingDeletion}
          >
            Send deletion request
          </Button>
        </div>
      </ConsentShell>
    );
  }

  if (mode === "deletion_done") {
    return (
      <ConsentShell
        title="Deletion request received"
        description={deletionNote || "We received your request. We will review it."}
      >
        <ConsentCard>
          <p>
            Nothing on your device changed. Account data is deleted only after it is confirmed.
          </p>
        </ConsentCard>
        <Button size="lg" fullWidth onClick={onSignOut}>
          Sign out
        </Button>
        <p className="text-15 text-secondary">
          Questions? <SupportLink />
        </p>
      </ConsentShell>
    );
  }

  const title =
    variant === "declined"
      ? audience === "new"
        ? PARENTAL_FLOW_COPY.newMinorDeclinedTitle
        : PARENTAL_FLOW_COPY.existingMinorDeclinedTitle
      : PARENTAL_FLOW_COPY.existingMinorNoticeTitle;

  return (
    <ConsentShell
      title={title}
      description={
        variant === "declined"
          ? "You can ask us to delete this account below. Signing out and back in will not change this decision."
          : "OneDay is for people 10 and older. Because this account is under 18, a parent or guardian must approve it. Enter your parent or guardian's email below, or ask us to delete the account."
      }
    >
      <ConsentCard>
        <p>
          {variant === "declined"
            ? "Your account stays locked. If you ask us to delete the account, we send a deletion request for review."
            : "Your habits and progress stay safe while the account is locked. Enter your parent or guardian's email so we can email them a private link to approve or decline this account."}
        </p>
      </ConsentCard>

      {variant === "notice" ? (
        <ParentalConsentForm
          childEmail={childEmail}
          onSubmit={submitRequest}
          submitting={submitting}
          error={error}
        />
      ) : error ? (
        <p role="alert" className="text-15 text-error">
          {error}
        </p>
      ) : null}

      <div className="space-y-3">
        <Button
          size="lg"
          variant="secondary"
          fullWidth
          onClick={() => {
            setError(null);
            setMode("delete_confirm");
          }}
        >
          Request account deletion
        </Button>
      </div>

      <div className="flex items-center justify-between gap-4 text-15">
        <SupportLink />
        <Button type="button" variant="ghost" size="md" onClick={onSignOut}>
          Sign out
        </Button>
      </div>
    </ConsentShell>
  );
}

export function ParentalMinorFeaturesDisabledScreen({
  onSignOut,
  onRequestDeletion,
  requestingDeletion,
  deletionReceived,
  error,
}: {
  onSignOut: () => void;
  onRequestDeletion?: () => void;
  requestingDeletion?: boolean;
  deletionReceived?: boolean;
  error?: string | null;
}) {
  return (
    <ConsentShell
      title={MINOR_FEATURES_DISABLED_COPY.title}
      description={MINOR_FEATURES_DISABLED_COPY.description}
    >
      <ConsentCard>
        <p>
          Your account is safe. Personal features stay locked until OneDay turns on the under-18
          experience. This is not a problem with your device or browser.
        </p>
      </ConsentCard>

      {error && (
        <p role="alert" className="text-15 text-error">
          {error}
        </p>
      )}

      {deletionReceived && (
        <ConsentCard>
          <p role="status">
            We received your deletion request. We will review it.
          </p>
        </ConsentCard>
      )}

      <div className="space-y-3">
        {onRequestDeletion && !deletionReceived && (
          <Button
            size="lg"
            variant="danger"
            fullWidth
            onClick={onRequestDeletion}
            isLoading={requestingDeletion}
          >
            Request account deletion
          </Button>
        )}
        <Button size="lg" variant="secondary" fullWidth onClick={onSignOut}>
          Sign out
        </Button>
        <a href={ONEDAY_CONTACT.emailMailto} className={primaryLinkClass}>
          Contact support
        </a>
      </div>

      <p className="text-13 text-secondary">
        {APP_NAME} privacy team, {ONEDAY_CONTACT.email}
      </p>
    </ConsentShell>
  );
}

export function ParentalManualReviewScreen({
  snapshot,
  accountId,
  onSignOut,
  onSnapshot,
}: {
  snapshot?: ParentalConsentSnapshot | null;
  accountId?: string | null;
  onSignOut: () => void;
  onSnapshot?: (snapshot: ParentalConsentSnapshot) => void;
}) {
  const [requestingDeletion, setRequestingDeletion] = useState(false);
  const [deletionReceived, setDeletionReceived] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedAccountId =
    accountId ||
    snapshot?.childUserId ||
    snapshot?.account?.childId ||
    null;

  const requestDeletion = async () => {
    setRequestingDeletion(true);
    setError(null);
    try {
      const result = await parentalApi.requestDeletion();
      if (result.snapshot && onSnapshot) onSnapshot(result.snapshot);
      setDeletionReceived(true);
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
    } finally {
      setRequestingDeletion(false);
    }
  };

  return (
    <ConsentShell
      title="We need to check this change."
      description="Contact support."
    >
      <ConsentCard>
        <div className="space-y-2 text-15 text-secondary">
          <p>Your account stays locked while we review this change.</p>
          <p>
            Support email:{" "}
            <a
              href={ONEDAY_CONTACT.emailMailto}
              className="text-text underline underline-offset-4"
            >
              {ONEDAY_CONTACT.email}
            </a>
          </p>
          <p>Account ID: {resolvedAccountId || "Not reported"}</p>
        </div>
      </ConsentCard>

      {error && (
        <p role="alert" className="text-15 text-error">
          {error}
        </p>
      )}

      {deletionReceived ? (
        <ConsentCard>
          <p role="status">
            We received your deletion request. We will review it.
          </p>
        </ConsentCard>
      ) : (
        <div className="space-y-3">
          <Button size="lg" variant="secondary" fullWidth onClick={onSignOut}>
            Sign out
          </Button>
          <Button
            size="lg"
            variant="danger"
            fullWidth
            onClick={() => void requestDeletion()}
            isLoading={requestingDeletion}
          >
            Delete account
          </Button>
        </div>
      )}

      <p className="text-13 text-secondary">
        {APP_NAME} privacy team, {ONEDAY_CONTACT.email}
      </p>
    </ConsentShell>
  );
}

export function ParentalNotClassifiedScreen({
  onSignOut,
  onRetry,
  retrying,
}: {
  onSignOut: () => void;
  onRetry: () => void;
  retrying?: boolean;
}) {
  const copy = PARENTAL_ACCESS_COPY.PARENTAL_ACCESS_NOT_CLASSIFIED;
  return (
    <ConsentShell title={copy.title} description={copy.description}>
      <div className="space-y-3">
        <Button size="lg" variant="secondary" fullWidth onClick={onSignOut}>
          Sign out
        </Button>
        <Button size="lg" fullWidth onClick={onRetry} isLoading={retrying}>
          Retry check
        </Button>
      </div>
      <p className="text-15 text-secondary">
        Still stuck? <SupportLink />
      </p>
    </ConsentShell>
  );
}
