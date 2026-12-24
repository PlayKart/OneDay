// src/components/parental/ParentalAccessScreens.tsx
//
// Full-screen states for a signed-in child account whose access depends on
// guardian consent. Each screen is driven by the backend snapshot only.

import React, { useState } from "react";
import {
  AlertTriangle,
  LifeBuoy,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
  UserX,
} from "lucide-react";
import { Button } from "../ui/Button";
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

function SupportLink() {
  return (
    <a
      href={ONEDAY_CONTACT.emailMailto}
      className="inline-flex items-center gap-1.5 text-neutral-400 hover:text-white transition-colors underline underline-offset-4 decoration-white/20"
    >
      <LifeBuoy size={13} /> Contact support
    </a>
  );
}

export function ParentalStatusLoading({ label = "Checking your account…" }: { label?: string }) {
  return (
    <div className="min-h-[100dvh] bg-[#000000] flex flex-col items-center justify-center gap-4 text-white">
      <div className="w-8 h-8 border-2 border-white/10 border-t-white rounded-full animate-spin" />
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">{label}</p>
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
      eyebrow="Account check"
      title="We couldn't confirm your account status"
      description="Your account access depends on a check with our servers. Nothing has changed on your account — retry, or sign out and back in."
    >
      <ConsentCard className="border-rose-500/20 bg-rose-500/[0.04] text-rose-200">
        <p className="flex items-start gap-2 text-[13px]">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{message}</span>
        </p>
      </ConsentCard>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Button size="lg" onClick={onRetry} isLoading={retrying}>
          Retry
        </Button>
        <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
          Sign out
        </Button>
      </div>
      <p className="text-[11px] text-neutral-600">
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
      eyebrow="Guardian approval"
      title="Waiting for parental approval"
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

/**
 * Entry screen for a minor whose backend status needs guardian approval.
 *
 * When the status shows no consent request and no guardian, this screen shows
 * the guardian-email form instead of the waiting screen. After the request is
 * sent, it shows the invitation status with resend. Access still unlocks only
 * when the backend reports approval.
 */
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
        eyebrow="Guardian approval"
        title="A grown-up needs to approve this"
        description="You're under 18, so we ask a parent or legal guardian to approve your account before you continue. We'll email them a private link — it expires in 24 hours."
      >
        <ParentalConsentForm
          childEmail={childEmail}
          onSubmit={submitRequest}
          submitting={submitting}
          error={error}
        />
        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer"
          >
            <LogOut size={12} /> Sign out
          </button>
        )}
      </ConsentShell>
    );
  }

  return (
    <ConsentShell
      eyebrow="Guardian approval"
      title="Waiting for parental approval"
      description={
        emailSent === false
          ? "Your request was saved, but we could not send the email. Use Resend invitation to try again."
          : `We sent a private approval link${
              requestedEmail ? ` to ${maskEmail(requestedEmail)}` : " to your guardian"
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
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer"
        >
          <LogOut size={12} /> Sign out
        </button>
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
      eyebrow="Restricted account"
      title={declined ? "Guardian consent was declined" : "Guardian consent was withdrawn"}
      description={
        declined
          ? "A parent or guardian reviewed the request and did not approve it. The account stays restricted, and your habits and progress are kept intact."
          : "The guardian who approved this account has since withdrawn consent. Access is paused and the deletion process may have started."
      }
    >
      <ConsentCard className="border-amber-500/20 bg-amber-500/[0.04]">
        <div className="flex items-start gap-3">
          <ShieldOff size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <div className="space-y-2">
            <p className="text-[13px] text-amber-100/90">
              Nothing was deleted from this device. Your account data is only removed through the
              guardian deletion flow, and only after our servers confirm it.
            </p>
            {decidedAt && (
              <p className="text-[11px] text-amber-200/60">Decision recorded {formatTimestamp(decidedAt)}.</p>
            )}
          </div>
        </div>
      </ConsentCard>

      <div className="space-y-2 text-[13px] text-neutral-400 leading-relaxed">
        <p>
          If you think this is a mistake, ask your guardian to review the invitation email again, or
          contact our team and we will look into it.
        </p>
        <p>
          You can sign out now. Signing back in will not bypass this decision — the restriction comes
          from the server.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
          Sign out
        </Button>
        <a
          href={ONEDAY_CONTACT.emailMailto}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#292929] px-5 text-sm font-medium text-white hover:bg-white/[0.04] transition-colors"
        >
          <LifeBuoy size={15} /> Contact support
        </a>
      </div>

      <p className="text-[11px] text-neutral-600">
        {APP_NAME} privacy team · {ONEDAY_CONTACT.email}
      </p>
    </ConsentShell>
  );
}

export function ParentalIneligibleScreen({ onSignOut }: { onSignOut: () => void }) {
  return (
    <ConsentShell
      eyebrow="Age requirement"
      title="OneDay is for ages 10 and older"
      description="Our records show this account is below the minimum age, so it cannot continue. If the date of birth on the account is wrong, a parent or guardian can ask us to correct it."
    >
      <ConsentCard>
        <div className="flex items-start gap-3">
          <UserX size={18} className="mt-0.5 shrink-0 text-neutral-400" />
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            We do not keep this account active while it is below the minimum age. Contact support
            with the correct date of birth and we will review the account.
          </p>
        </div>
      </ConsentCard>
      <div className="flex flex-col sm:flex-row gap-3">
        <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
          Sign out
        </Button>
        <a
          href={ONEDAY_CONTACT.emailMailto}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#292929] px-5 text-sm font-medium text-white hover:bg-white/[0.04] transition-colors"
        >
          <LifeBuoy size={15} /> Contact support
        </a>
      </div>
    </ConsentShell>
  );
}

/**
 * Shown when the backend reports a missing or invalid date of birth.
 *
 * The saved value is sent through the existing profile update route, and the
 * backend status is re-read afterwards. Access is never granted from the form.
 */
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
      eyebrow="One detail missing"
      title="We need your date of birth"
      description="Your account doesn't have a valid date of birth on our servers, so we can't tell whether guardian approval is needed. Access stays paused until that is fixed."
    >
      <ConsentCard>
        <div className="flex items-start gap-3">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-neutral-400" />
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            Your date of birth is only used to check age eligibility. It is never shown publicly.
            {onSaveDob
              ? " Enter the correct date and we will re-check the account."
              : " Contact our team with the correct date and we will update the account."}
          </p>
        </div>
      </ConsentCard>

      {onSaveDob && (
        <form onSubmit={submit} className="space-y-3" noValidate>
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
          />
          {error && (
            <p role="alert" className="text-[11px] font-medium text-rose-300">
              {error}
            </p>
          )}
          {saved && (
            <p role="status" className="text-[11px] text-emerald-300">
              Date saved. We are checking the account now.
            </p>
          )}
          <Button type="submit" size="lg" fullWidth isLoading={saving} disabled={!dob}>
            Save date of birth
          </Button>
        </form>
      )}

      <p className="text-[11px] text-neutral-600 leading-relaxed">
        OneDay is for ages {MINIMUM_AGE} and older. If the date is correct and the account is still
        locked, contact support.
      </p>

      <div className="flex items-center justify-between text-[11px] text-neutral-600">
        <SupportLink />
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 hover:text-neutral-300 transition-colors cursor-pointer"
        >
          <LogOut size={12} /> Sign out
        </button>
      </div>
    </ConsentShell>
  );
}

/** Shown when the backend restricts a guest session. */
export function ParentalGuestRestrictedScreen({
  onSignOut,
  onCreateAccount,
}: {
  onSignOut: () => void;
  onCreateAccount: () => void;
}) {
  const copy = PARENTAL_ACCESS_COPY.PARENTAL_ACCESS_GUEST_RESTRICTED;
  return (
    <ConsentShell eyebrow="Guest session" title={copy.title} description={copy.description}>
      <ConsentCard>
        <div className="flex items-start gap-3">
          <UserPlus size={18} className="mt-0.5 shrink-0 text-neutral-400" />
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            Creating an account keeps your habits and progress. You will confirm your date of birth
            during setup. If you are under 18, a parent or guardian must approve the account before
            personal features unlock.
          </p>
        </div>
      </ConsentCard>

      <div className="flex flex-col sm:flex-row gap-3">
        <Button size="lg" onClick={onCreateAccount} leftIcon={<UserPlus size={15} />}>
          Create a free account
        </Button>
        <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
          Sign out
        </Button>
      </div>

      <p className="text-[11px] text-neutral-600 leading-relaxed">
        A guest session never counts as adult approval. The restriction comes from our servers, so
        changing this screen or the URL will not unlock personal features.
      </p>
    </ConsentShell>
  );
}

/** Shown when the backend reports a deletion request in progress. */
export function ParentalDeletionPendingScreen({ onSignOut }: { onSignOut: () => void }) {
  const copy = PARENTAL_ACCESS_COPY.PARENTAL_ACCESS_DELETION_PENDING;
  return (
    <ConsentShell eyebrow="Account deletion" title={copy.title} description={copy.description}>
      <ConsentCard>
        <div className="flex items-start gap-3">
          <Trash2 size={18} className="mt-0.5 shrink-0 text-neutral-400" />
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            If the guardian did not ask for this deletion, contact support and we will review the
            request. Signing out and back in does not cancel it.
          </p>
        </div>
      </ConsentCard>
      <div className="flex flex-col sm:flex-row gap-3">
        <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
          Sign out
        </Button>
        <a
          href={ONEDAY_CONTACT.emailMailto}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#292929] px-5 text-sm font-medium text-white hover:bg-white/[0.04] transition-colors"
        >
          <LifeBuoy size={15} /> Contact support
        </a>
      </div>
    </ConsentShell>
  );
}

/**
 * Main notice for an existing under-18 account that cannot use OneDay.
 *
 * It offers exactly two choices: verify a parent, or send an account deletion
 * request. The notice, the form and the deletion request all go through the
 * backend; none of them changes access locally.
 */
export function ParentalVerificationScreen({
  childEmail,
  variant = "notice",
  audience = "existing",
  onSnapshot,
  onSignOut,
}: {
  childEmail?: string | null;
  variant?: "notice" | "declined";
  /** "new" means this screen opened during onboarding, before the first finish. */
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
          ? "We received your deletion request earlier. Our team will review it."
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
        eyebrow="Account deletion"
        title="Send an account deletion request?"
        description="This sends a request for our team to review this account. It does not delete anything right away, and you cannot undo it."
      >
        <ConsentCard className="border-amber-500/20 bg-amber-500/[0.04]">
          <div className="flex items-start gap-3">
            <Trash2 size={18} className="mt-0.5 shrink-0 text-amber-300" />
            <p className="text-[13px] text-amber-100/90 leading-relaxed">
              Your account stays locked while the request is reviewed. Signing out and back in does
              not cancel it.
            </p>
          </div>
        </ConsentCard>
        {error && (
          <p role="alert" className="text-[11px] font-medium text-rose-300">
            {error}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            size="lg"
            fullWidth
            onClick={() => void requestDeletion()}
            isLoading={requestingDeletion}
            leftIcon={<Trash2 size={15} />}
          >
            Send deletion request
          </Button>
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
        </div>
      </ConsentShell>
    );
  }

  if (mode === "deletion_done") {
    return (
      <ConsentShell
        eyebrow="Account deletion"
        title="Deletion request received"
        description={deletionNote || "We received your request. Our team will review it."}
      >
        <ConsentCard>
          <div className="flex items-start gap-3">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-300" />
            <p className="text-[13px] text-neutral-300 leading-relaxed">
              Nothing on your device was changed. We only delete account data after our servers
              confirm it.
            </p>
          </div>
        </ConsentCard>
        <div className="flex flex-col sm:flex-row gap-3">
          <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
            Sign out
          </Button>
        </div>
        <p className="text-[11px] text-neutral-600">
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
      eyebrow={variant === "declined" ? "Restricted account" : "Guardian approval needed"}
      title={title}
      description={
        variant === "declined"
          ? "You can request account deletion below. Signing out and back in will not change this decision."
          : "OneDay is for people 10 and older. Because this account is under 18, a parent or guardian must approve it. Enter your parent's Gmail below, or request account deletion."
      }
    >
      <ConsentCard>
        <div className="flex items-start gap-3">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-neutral-400" />
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            {variant === "declined"
              ? "Your account stays locked. If you ask us to delete the account, we send a deletion request for our team to review."
              : "Your habits and progress stay safe while the account is locked. Enter your parent's Gmail so we can email them a private link to approve or decline this account."}
          </p>
        </div>
      </ConsentCard>

      {variant === "notice" ? (
        <ParentalConsentForm
          childEmail={childEmail}
          onSubmit={submitRequest}
          submitting={submitting}
          error={error}
        />
      ) : error ? (
        <p role="alert" className="text-[11px] font-medium text-rose-300">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          variant="secondary"
          fullWidth
          onClick={() => {
            setError(null);
            setMode("delete_confirm");
          }}
          leftIcon={<Trash2 size={15} />}
        >
          Request account deletion
        </Button>
      </div>

      <div className="flex items-center justify-between text-[11px] text-neutral-600">
        <SupportLink />
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 hover:text-neutral-300 transition-colors cursor-pointer"
        >
          <LogOut size={12} /> Sign out
        </button>
      </div>
    </ConsentShell>
  );
}

/**
 * Shown when the backend reports that the under-18 feature set is switched off,
 * even for an account a guardian approved. Nothing here unlocks the app.
 */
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
      eyebrow="Account restricted"
      title={MINOR_FEATURES_DISABLED_COPY.title}
      description={MINOR_FEATURES_DISABLED_COPY.description}
    >
      <ConsentCard>
        <div className="flex items-start gap-3">
          <ShieldOff size={18} className="mt-0.5 shrink-0 text-neutral-400" />
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            Your account is safe. Personal features stay locked until the backend allows them for
            minors. This is not a problem with your device or browser.
          </p>
        </div>
      </ConsentCard>

      {error && (
        <p role="alert" className="text-[11px] font-medium text-rose-300">
          {error}
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        {onRequestDeletion && !deletionReceived && (
          <Button
            size="lg"
            variant="secondary"
            onClick={onRequestDeletion}
            isLoading={requestingDeletion}
            leftIcon={<Trash2 size={15} />}
          >
            Request account deletion
          </Button>
        )}
        <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
          Sign out
        </Button>
        <a
          href={ONEDAY_CONTACT.emailMailto}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#292929] px-5 text-sm font-medium text-white hover:bg-white/[0.04] transition-colors"
        >
          <LifeBuoy size={15} /> Contact support
        </a>
      </div>

      {deletionReceived && (
        <ConsentCard className="border-emerald-500/20 bg-emerald-500/[0.04]">
          <p role="status" className="text-[13px] text-emerald-200/90 leading-relaxed">
            We received your deletion request. Our team will review it.
          </p>
        </ConsentCard>
      )}

      <p className="text-[11px] text-neutral-600">
        {APP_NAME} privacy team · {ONEDAY_CONTACT.email}
      </p>
    </ConsentShell>
  );
}

/**
 * Shown when the backend holds an account change for manual review.
 * Nothing unlocks here. The screen shows the support email and account ID,
 * and offers Sign out and Delete account.
 */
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
      eyebrow="Manual review"
      title="We need to check this change."
      description="Contact support."
    >
      <ConsentCard className="border-amber-500/20 bg-amber-500/[0.04]">
        <div className="flex items-start gap-3">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <div className="space-y-1.5 text-[13px] text-amber-100/90">
            <p>Your account stays locked while our team checks this change.</p>
            <p>
              Support email:{" "}
              <a
                href={ONEDAY_CONTACT.emailMailto}
                className="underline underline-offset-4 decoration-white/20 hover:text-white"
              >
                {ONEDAY_CONTACT.email}
              </a>
            </p>
            <p>Account ID: {resolvedAccountId || "Not reported"}</p>
          </div>
        </div>
      </ConsentCard>

      {error && (
        <p role="alert" className="text-[11px] font-medium text-rose-300">
          {error}
        </p>
      )}

      {deletionReceived ? (
        <ConsentCard className="border-emerald-500/20 bg-emerald-500/[0.04]">
          <p role="status" className="text-[13px] text-emerald-200/90 leading-relaxed">
            We received your deletion request. Our team will review it.
          </p>
        </ConsentCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            size="lg"
            variant="secondary"
            onClick={() => void requestDeletion()}
            isLoading={requestingDeletion}
            leftIcon={<Trash2 size={15} />}
          >
            Delete account
          </Button>
          <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
            Sign out
          </Button>
        </div>
      )}

      <p className="text-[11px] text-neutral-600">
        {APP_NAME} privacy team · {ONEDAY_CONTACT.email}
      </p>
    </ConsentShell>
  );
}

/** Shown when the backend cannot classify the account yet. */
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
    <ConsentShell eyebrow="Account check" title={copy.title} description={copy.description}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Button size="lg" onClick={onRetry} isLoading={retrying}>
          Retry check
        </Button>
        <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
          Sign out
        </Button>
      </div>
      <p className="text-[11px] text-neutral-600">
        Still stuck? <SupportLink />
      </p>
    </ConsentShell>
  );
}
