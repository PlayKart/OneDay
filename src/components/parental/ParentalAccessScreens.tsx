// src/components/parental/ParentalAccessScreens.tsx
//
// Full-screen states for a signed-in child account whose access depends on
// guardian consent. Each screen is driven by the backend snapshot only.

import React, { useState } from "react";
import { AlertTriangle, LifeBuoy, LogOut, ShieldAlert, ShieldOff, UserX } from "lucide-react";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { ConsentShell, ConsentCard, ConsentError } from "./ConsentShell";
import { ParentalInvitationStatus } from "./ParentalInvitationStatus";
import { ONEDAY_CONTACT, APP_NAME } from "../../constants";
import type { ParentalConsentSnapshot } from "../../types/parental";
import { getDobValidationError, formatTimestamp } from "../../utils/parentConsent";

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

export function DobConfirmationScreen({
  onSubmit,
  submitting,
  error,
  onSignOut,
}: {
  onSubmit: (dob: string) => void | Promise<void>;
  submitting?: boolean;
  error?: string | null;
  onSignOut: () => void;
}) {
  const [dob, setDob] = useState("");
  const [touched, setTouched] = useState(false);
  const validation = touched ? getDobValidationError(dob) : null;
  const missing = touched && !dob ? "Enter your date of birth to continue." : null;
  const invalid = validation || missing;

  return (
    <ConsentShell
      eyebrow="One detail missing"
      title="Confirm your date of birth"
      description="Your account doesn't have a date of birth yet, so we can't tell whether guardian approval is needed. This is the only thing standing between you and your dashboard."
    >
      <ConsentCard>
        <div className="flex items-start gap-3">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-neutral-400" />
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            Your date of birth is used to check age eligibility. It is never shown publicly, and it is
            not shared with other users.
          </p>
        </div>
      </ConsentCard>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTouched(true);
          if (!dob || getDobValidationError(dob)) return;
          void onSubmit(dob);
        }}
        noValidate
      >
        <Input
          label="Date of birth"
          type="date"
          value={dob}
          onChange={(event) => setDob(event.target.value)}
          error={invalid || undefined}
          max={new Date().toISOString().slice(0, 10)}
        />
        <ConsentError>{error}</ConsentError>
        <Button type="submit" size="lg" fullWidth isLoading={submitting}>
          Confirm and continue
        </Button>
      </form>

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
