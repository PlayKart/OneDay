// src/components/parental/ParentalConsentGate.tsx
//
// The consent gate that sits between onboarding step 2 (date of birth) and step
// 3. It does not add or renumber a step: the header still reads "Step 2 of 7"
// behind it, and the user only advances once the backend says consent is settled.
//
// Under 10 → blocked. 10–17 → guardian request. 18+ → the gate is skipped by the
// caller, never by this component's own age maths.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, LifeBuoy, ShieldCheck } from "lucide-react";
import { Button } from "../ui/Button";
import { ParentalConsentForm } from "./ParentalConsentForm";
import { ParentalInvitationStatus } from "./ParentalInvitationStatus";
import { ConsentCard } from "./ConsentShell";
import { parentalApi, getConsentErrorMessage } from "../../api/parental";
import type { ConsentRequestInput, ParentalConsentSnapshot } from "../../types/parental";
import { formatTimestamp, getAgeBand, maskEmail } from "../../utils/parentConsent";
import { ONEDAY_CONTACT } from "../../constants";

export interface ParentalConsentGateProps {
  age: number | null;
  dob: string;
  onApproved: () => void;
  onBack: () => void;
}

export function ParentalConsentGate({ age, dob, onApproved, onBack }: ParentalConsentGateProps) {
  const band = getAgeBand(age);
  const eligible = band === "minor" || band === "adult";

  const [snapshot, setSnapshot] = useState<ParentalConsentSnapshot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestedEmail, setRequestedEmail] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const advanced = useRef(false);

  const invitationSent = Boolean(snapshot?.invitation) || Boolean(requestedEmail);
  const approved = snapshot?.status === "approved";

  const advance = useCallback(() => {
    if (advanced.current) return;
    advanced.current = true;
    onApproved();
  }, [onApproved]);

  // An adult classification (or a backend that says no consent is needed) skips
  // the gate. This is the backend's answer, not a local age calculation.
  useEffect(() => {
    if (snapshot && (snapshot.status === "not_required" || snapshot.status === "approved")) {
      advance();
    }
  }, [snapshot, advance]);

  const handleSubmit = async (input: ConsentRequestInput) => {
    setSubmitting(true);
    setError(null);
    try {
      const next = await parentalApi.requestConsent({ ...input });
      setRequestedEmail(input.guardianEmail);
      setSnapshot(next);
      setEmailSent(next?.emailDelivery ? next.emailDelivery.sent === true : true);
    } catch (err: any) {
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
    } catch (err: any) {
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
      if (next?.emailDelivery && next.emailDelivery.sent === false) {
        setError("We could not send the email. Try again.");
      } else {
        setError(null);
      }
    } catch (err: any) {
      setError(getConsentErrorMessage(err));
      void handleRefresh();
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#0d0d0d] overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/5 bg-[#0d0d0d]/95 px-6 sm:px-8 py-4 backdrop-blur">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} /> Date of birth
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
          <ShieldCheck size={12} /> Step 2 · consent
        </span>
      </div>

      <div className="flex-1 px-6 sm:px-8 py-6 space-y-5">
        {!eligible && (
          <>
            <div className="space-y-2">
              <h2 className="text-2xl font-black tracking-tight text-white">
                OneDay is for ages 10 and older
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                The date of birth you entered places this account below our minimum age, so
                onboarding can't continue. Check the date — exactly 10 years old is allowed.
              </p>
            </div>
            <ConsentCard className="border-amber-500/20 bg-amber-500/[0.04]">
              <p className="text-[13px] text-amber-100/90 leading-relaxed">
                If the date is correct, this account can't be created. A parent or guardian can
                contact our team if they believe it is wrong.
              </p>
            </ConsentCard>
            <div className="flex flex-col gap-2">
              <Button size="lg" fullWidth onClick={onBack}>
                Change date of birth
              </Button>
              <a
                href={ONEDAY_CONTACT.emailMailto}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-xs font-bold uppercase tracking-wider text-slate-300 hover:bg-white/5 transition-colors"
              >
                <LifeBuoy size={14} /> Contact support
              </a>
            </div>
          </>
        )}

        {eligible && !invitationSent && (
          <>
            <div className="space-y-2">
              <h2 className="text-2xl font-black tracking-tight text-white">
                A grown-up needs to approve this
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                You're under 18, so we ask a parent or legal guardian to approve your account before
                you continue. We'll email them a private link — it expires in 24 hours.
              </p>
              <p className="text-[11px] text-slate-500">
                Confirm your date of birth: {dob} · age {age}
              </p>
            </div>

            <ParentalConsentForm onSubmit={handleSubmit} submitting={submitting} error={error} />
          </>
        )}

        {eligible && invitationSent && (
          <>
            {!approved && (
              <div className="space-y-2">
                <h2 className="text-2xl font-black tracking-tight text-white">
                  Waiting for parental approval
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {emailSent === false
                    ? "Your request was saved, but we could not send the email. Use Resend invitation to try again."
                    : `We sent a private approval link${
                        requestedEmail ? ` to ${maskEmail(requestedEmail)}` : " to your guardian"
                      }.`}
                  You can finish the rest of onboarding once they approve.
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
            />

            {approved && snapshot?.consent?.approvedAt && (
              <p className="text-[11px] text-slate-500">
                Approved {formatTimestamp(snapshot.consent.approvedAt)}.
              </p>
            )}
          </>
        )}

      </div>
    </div>
  );
}
