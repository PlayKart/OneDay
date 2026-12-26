// src/components/parental/ParentalInvitationStatus.tsx
//
// "Waiting for parental approval" screen.
//
// Everything shown here comes from the backend snapshot: masked guardian email,
// invitation status, expiry, last send time and the resend allowance. Resending
// is a request, not a local state change; the counters are re-read afterwards
// and the account is never marked approved from a frontend update.

import React from "react";
import { Button } from "../ui/Button";
import { ConsentError } from "./ConsentShell";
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

export interface ParentalInvitationStatusProps {
  snapshot: ParentalConsentSnapshot | null;
  onRefresh: () => void;
  onResend: () => void;
  refreshing?: boolean;
  resending?: boolean;
  error?: string | null;
  onContinue?: () => void;
  requestExists?: boolean;
  deliveryError?: boolean;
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
  const guardianEmail =
    invitation?.parentEmailMasked ||
    maskEmail(
      typeof (snapshot?.guardian as any)?.email === "string"
        ? String((snapshot?.guardian as any).email)
        : ""
    );

  const statusLabel = approved
    ? "Approved"
    : deliveryFailed
    ? "Email not sent"
    : expired
    ? "Invitation expired"
    : "Waiting for your parent";

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-13 text-secondary">{statusLabel}</p>
        <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
          {approved
            ? minorFeaturesOff
              ? "Your parent approved the account, but under-18 features are still turned off for this account."
              : "Your parent approved your account. You can continue once the screen updates."
            : deliveryFailed
            ? "Your account stays paused. We could not send the email to your parent. Use Resend invitation to try again, or contact support."
            : "Your account stays paused until a parent or guardian approves. Refresh this screen to check again."}
        </p>
      </div>

      {invitation ? (
        <div className="rounded-card border border-line bg-surface divide-y divide-line">
          <Row label="Sent to" value={invitation.parentEmailMasked || "Parent email on file"} />
          <Row
            label="Expires"
            value={`${describeExpiry(invitation.expiresAt)}${
              invitation.expiresAt ? `, ${formatTimestamp(invitation.expiresAt)}` : ""
            }`}
            tone={expired ? "error" : undefined}
          />
          <Row label="Last sent" value={formatTimestamp(invitation.lastSentAt)} />
          <Row
            label="Sends left today"
            value={`${resend.remaining} of ${RESEND_LIMIT_PER_WINDOW} left`}
            tone={resend.remaining === 0 ? "quiet" : undefined}
          />
        </div>
      ) : (
        <div className="rounded-card border border-line bg-surface p-4 text-15 leading-relaxed text-secondary">
          <p>
            {approved
              ? "Your parent approved the account."
              : deliveryFailed
              ? `Your request was saved, but we could not send the email to ${
                  guardianEmail || "your parent or guardian"
                }. Use Resend invitation to try again, or contact support.`
              : `We sent a private link to ${
                  guardianEmail || "your parent or guardian"
                }. Ask them to check their inbox.`}
          </p>
          {!approved && (
            <p className="mt-2 text-13 text-secondary max-w-[65ch]">
              {deliveryFailed
                ? "Your account stays paused until the email is sent and your parent decides."
                : "The link opens the parent dashboard. Your account stays paused until they decide."}
            </p>
          )}
        </div>
      )}

      <ConsentError>{error}</ConsentError>

      <div className="space-y-3">
        {approved && onContinue ? (
          <>
            <Button variant="secondary" size="lg" fullWidth onClick={onRefresh} isLoading={refreshing}>
              Refresh status
            </Button>
            <Button size="lg" fullWidth onClick={onContinue}>
              Continue
            </Button>
          </>
        ) : (
          <>
            {(invitation || hasRequest || deliveryFailed) && (
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                onClick={onResend}
                isLoading={resending}
                disabled={(invitation ? !resend.allowed : false) || resending}
              >
                {invitation && resend.remaining <= 0 ? "Resend limit reached" : "Resend invitation"}
              </Button>
            )}
            <Button size="lg" fullWidth onClick={onRefresh} isLoading={refreshing}>
              Refresh status
            </Button>
          </>
        )}
      </div>

      {invitation && resend.reason && !approved && (
        <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
          {resend.reason}
          {resend.nextAvailableAt ? ` You can resend again at ${formatTimestamp(resend.nextAvailableAt)}.` : ""}
        </p>
      )}

      {invitation && (
        <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
          Each new invitation replaces the previous one and expires after 24 hours. You can send up
          to {RESEND_LIMIT_PER_WINDOW} invitations in 24 hours.
        </p>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "error" | "quiet";
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5">
      <span className="text-13 text-secondary">{label}</span>
      <span
        className={`text-right text-15 font-medium ${
          tone === "error" ? "text-error" : tone === "quiet" ? "text-secondary" : "text-text"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
