// src/components/parental/ParentalInvitationStatus.tsx
//
// "Waiting for parental approval" screen.
//
// Everything shown here comes from the backend snapshot: masked guardian email,
// invitation status, expiry, last send time and the resend allowance. Resending
// is a request, not a local state change; the counters are re-read afterwards
// and the account is never marked approved from a frontend update.

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Button } from "../ui/Button";
import { ConsentCard, ConsentError } from "./ConsentShell";
import type { ParentalConsentSnapshot } from "../../types/parental";
import {
  describeExpiry,
  formatTimestamp,
  getResendAvailability,
  hasConsentRequest,
  isInvitationExpired,
  maskEmail,
  wasConsentEmailSent,
} from "../../utils/parentConsent";
import { RESEND_LIMIT_PER_WINDOW } from "../../constants/parental";
import { cn } from "../../lib/utils";

export interface ParentalInvitationStatusProps {
  snapshot: ParentalConsentSnapshot | null;
  onRefresh: () => void;
  onResend: () => void;
  refreshing?: boolean;
  resending?: boolean;
  error?: string | null;
  onContinue?: () => void;
  /**
   * Overrides the snapshot check for whether an invitation exists. The request
   * and resend responses may not repeat the guardian or requestedAt fields.
   */
  requestExists?: boolean;
  /**
   * Set when the last request/resend response did not confirm delivery. When
   * false, the snapshot's own delivery field decides.
   */
  deliveryError?: boolean;
}

function StatusPill({ tone, children }: { tone: "amber" | "emerald" | "rose" | "neutral"; children: React.ReactNode }) {
  const tones = {
    amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    rose: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    neutral: "border-white/10 bg-white/5 text-neutral-300",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider",
        tones[tone]
      )}
    >
      {children}
    </span>
  );
}

export function ParentalInvitationStatus({
  snapshot,
  onRefresh,
  onResend,
  refreshing = false,
  resending = false,
  error,
  onContinue,
  requestExists,
  deliveryError,
}: ParentalInvitationStatusProps) {
  const invitation = snapshot?.invitation || null;
  const approved = snapshot?.status === "approved";
  const minorFeaturesOff = snapshot?.capability?.minorFeaturesEnabled === false;
  const emailSent = wasConsentEmailSent(snapshot);
  const hasRequest = Boolean(requestExists) || hasConsentRequest(snapshot);
  const resend = invitation
    ? getResendAvailability(invitation)
    : {
        allowed: hasRequest && !approved,
        remaining: RESEND_LIMIT_PER_WINDOW,
        nextAvailableAt: null,
        reason: null,
      };
  const expired = isInvitationExpired(invitation);
  const deliveryFailed = !approved && (deliveryError === true || (deliveryError !== false && emailSent === false));
  // The current backend contract sends the guardian email inside the consent
  // payload and no invitation object. Fall back to it so the screen still tells
  // the child where the link went.
  const guardianEmail =
    invitation?.parentEmailMasked ||
    maskEmail(
      typeof (snapshot?.guardian as any)?.email === "string"
        ? String((snapshot?.guardian as any).email)
        : ""
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-start gap-3">
        <StatusPill tone={approved ? "emerald" : deliveryFailed || expired ? "rose" : "amber"}>
          {approved ? <CheckCircle2 size={12} /> : deliveryFailed || expired ? <AlertTriangle size={12} /> : <Clock size={12} />}
          {approved
            ? "Approved"
            : deliveryFailed
            ? "Email not sent"
            : expired
            ? "Invitation expired"
            : "Waiting for parental approval"}
        </StatusPill>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
          {approved
            ? "Your guardian approved your account"
            : deliveryFailed
            ? "We saved the request, but the email did not send"
            : "We've contacted your guardian"}
        </h1>
        <p className="text-sm text-neutral-400 leading-relaxed max-w-prose">
          {approved
            ? minorFeaturesOff
              ? "Our servers recorded the approval, but under-18 features are still turned off for this account."
              : "Our servers recorded the approval. The status below came from our servers, not from this screen."
            : deliveryFailed
            ? "Your account stays paused. We could not send the email to your parent yet. Use Resend invitation to try again, or contact support."
            : "Your account stays paused until a parent or guardian approves. You can refresh this screen at any time — nothing changes here until our servers confirm it."}
        </p>
      </div>

      {invitation ? (
        <div className="rounded-2xl border border-[#292929] bg-[#111111] divide-y divide-[#1f1f1f]">
          <Row
            icon={<Mail size={14} />}
            label="Sent to"
            value={invitation.parentEmailMasked || "Guardian email on file"}
          />
          <Row
            icon={<Clock size={14} />}
            label="Invitation expires"
            value={`${describeExpiry(invitation.expiresAt)}${
              invitation.expiresAt ? ` · ${formatTimestamp(invitation.expiresAt)}` : ""
            }`}
            tone={expired ? "rose" : undefined}
          />
          <Row
            icon={<Send size={14} />}
            label="Last invitation sent"
            value={formatTimestamp(invitation.lastSentAt)}
          />
          <Row
            icon={<ShieldCheck size={14} />}
            label="Invitations left today"
            value={`${resend.remaining} of ${RESEND_LIMIT_PER_WINDOW} resends`}
            tone={resend.remaining === 0 ? "amber" : undefined}
          />
        </div>
      ) : (
        <ConsentCard>
          <p className="text-[13px] text-neutral-300 leading-relaxed">
            {approved
              ? "Our servers recorded the approval."
              : deliveryFailed
              ? `Your request was saved, but we could not send the email to ${
                  guardianEmail || "your parent or guardian"
                }. Use Resend invitation to try again, or contact support.`
              : `We sent a private approval link to ${
                  guardianEmail || "your parent or guardian"
                }. Ask them to check their inbox.`}
          </p>
          {!approved && (
            <p className="mt-2 text-[11px] text-neutral-500 leading-relaxed">
              {deliveryFailed
                ? "Your account stays paused until the email is delivered and your guardian decides."
                : "The link opens the parent dashboard. Your account stays paused until they decide."}
            </p>
          )}
        </ConsentCard>
      )}

      <ConsentError>{error}</ConsentError>

      <div className={cn("grid grid-cols-1 gap-3", (invitation || hasRequest || deliveryFailed) && "sm:grid-cols-2")}>
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          onClick={onRefresh}
          isLoading={refreshing}
          leftIcon={<RefreshCw size={15} />}
        >
          Refresh status
        </Button>
        {(invitation || hasRequest || deliveryFailed) && (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={onResend}
            isLoading={resending}
            disabled={(invitation ? !resend.allowed : false) || resending}
            leftIcon={<Send size={15} />}
          >
            {invitation && resend.remaining <= 0 ? "Resend limit reached" : "Resend invitation"}
          </Button>
        )}
      </div>

      {invitation && resend.reason && !approved && (
        <p className="text-[11px] text-neutral-500 leading-relaxed">
          {resend.reason}
          {resend.nextAvailableAt ? ` Next resend available ${formatTimestamp(resend.nextAvailableAt)}.` : ""}
        </p>
      )}

      {invitation && (
        <p className="text-[11px] text-neutral-600 leading-relaxed">
          Each new invitation replaces the previous one immediately, and expires after 24 hours. The
          limit of {RESEND_LIMIT_PER_WINDOW} resends per 24 hours is enforced by our servers.
        </p>
      )}

      {approved && onContinue && (
        <Button size="lg" fullWidth onClick={onContinue}>
          Continue
        </Button>
      )}
    </div>
  );
}

function Row({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: "rose" | "amber";
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 sm:px-5 py-3.5">
      <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
        <span className="text-neutral-600">{icon}</span>
        {label}
      </span>
      <span
        className={cn(
          "text-right text-[13px] font-semibold",
          tone === "rose" ? "text-rose-300" : tone === "amber" ? "text-amber-300" : "text-white"
        )}
      >
        {value}
      </span>
    </div>
  );
}
