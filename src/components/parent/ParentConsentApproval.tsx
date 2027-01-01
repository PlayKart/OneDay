// src/components/parent/ParentConsentApproval.tsx
//
// Guardian consent review and decision.
//
// Data comes from the two parent endpoints that exist:
//   GET /api/parent-portal/children              -> linked accounts
//   GET /api/parent-portal/children/:id/summary  -> consent record and progress
// and the decision is recorded through
//   POST /api/parent-portal/consent/approve | /consent/decline
//
// The order is: open the invitation, read the consent notice, then explicitly
// approve or decline. There is no upload step: the invitation email itself is
// the guardian's proof of control over that mailbox, and the backend re-checks
// everything before it records the decision.
//
// No optimistic success state is shown: the result screen appears only after the
// POST resolves.

import React, { useCallback, useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { ParentShell } from "./ParentShell";
import {
  CONSENT_NOTICE_MISMATCH_COPY,
  CONSENT_NOTICE_MISSING_COPY,
  MISSING_CONSENT_DETAILS_COPY,
  hasConsentDetails,
  parentApi,
} from "../../api/parentClient";
import type { ParentChildSummary, ParentConsentNotice } from "../../types/parental";
import { consentNoticeValuesMatch, getConsentNoticeApprovalValues } from "../../utils/parentConsent";
import { formatTimestamp } from "../../utils/parentConsent";

type DecisionResult = "approved" | "declined" | null;

export function ParentConsentApproval({
  onDone,
  email,
  onLogout,
  childId,
}: {
  onDone: () => void;
  email?: string | null;
  onLogout: () => void;
  childId?: string | null;
}) {
  const [child, setChild] = useState<ParentChildSummary | null>(null);
  const [notice, setNotice] = useState<ParentConsentNotice | null>(null);
  const [noticeError, setNoticeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [progressAccess, setProgressAccess] = useState(false);
  const [submitting, setSubmitting] = useState<"approve" | "decline" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [result, setResult] = useState<DecisionResult>(null);

  const reload = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setLoadError(null);
      try {
        const children = await parentApi.getChildren();
        const target =
          (childId ? children.find((item) => item.childId === childId) : undefined) ??
          children.find((item) => item.consentStatus === "pending") ??
          children[0] ??
          null;

        if (!target) {
          setChild(null);
          setLoadError("No active invitation was found for this parent account.");
          return;
        }

        const summary = await parentApi.getChildSummary(target.childId, target);
        const next = summary ?? target;
        setChild(next);
        if (next.consentStatus === "approved") setResult("approved");
        else if (next.consentStatus === "declined") setResult("declined");

        try {
          const loadedNotice = await parentApi.getConsentNotice(next.childId);
          setNotice(loadedNotice);
          setNoticeError(loadedNotice ? null : CONSENT_NOTICE_MISSING_COPY);
        } catch (err: any) {
          setNotice(null);
          setNoticeError(err?.message || CONSENT_NOTICE_MISSING_COPY);
        }
      } catch (err: any) {
        setLoadError(err?.message || "We couldn't load this invitation. Try again.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [childId]
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  const decide = async (decision: "approve" | "decline") => {
    if (!child) return;

    setActionError(null);

    if (decision === "approve") {
      if (!notice) {
        setActionError(noticeError || CONSENT_NOTICE_MISSING_COPY);
        return;
      }
      if (notice.approvable === false) {
        setActionError(notice.approvalBlockedReason || "Approval is not available right now.");
        return;
      }
      if (!consentNoticeValuesMatch(notice)) {
        setActionError(CONSENT_NOTICE_MISMATCH_COPY);
        return;
      }
      const approvalValues = getConsentNoticeApprovalValues(notice);
      if (!approvalValues) {
        setActionError(MISSING_CONSENT_DETAILS_COPY);
        return;
      }
      const consentVersion = approvalValues.consentVersion;
      const noticeHash = approvalValues.noticeHash;
      if (!hasConsentDetails({ consentVersion, noticeHash })) {
        setActionError(MISSING_CONSENT_DETAILS_COPY);
        return;
      }

      setSubmitting(decision);
      try {
        await parentApi.approveConsent({
          childId: child.childId,
          consentVersion,
          noticeHash,
          progressAccess,
        });

        const fresh = await parentApi.getChildSummary(child.childId, child);
        if (fresh) setChild(fresh);
        setResult("approved");
      } catch (err: any) {
        setActionError(err?.message || "We couldn't record that decision. Try again.");
      } finally {
        setSubmitting(null);
      }
      return;
    }

    setSubmitting(decision);
    try {
      await parentApi.declineConsent({ childId: child.childId });

      const fresh = await parentApi.getChildSummary(child.childId, child);
      if (fresh) setChild(fresh);
      setResult("declined");
    } catch (err: any) {
      setActionError(err?.message || "We couldn't record that decision. Try again.");
    } finally {
      setSubmitting(null);
    }
  };

  if (loading) {
    return (
      <ParentShell title="Consent request">
        <div className="flex items-center gap-3 text-15 text-secondary">
          <div className="w-5 h-5 border-2 border-line border-t-text rounded-full animate-spin" />
          Loading the invitation...
        </div>
      </ParentShell>
    );
  }

  if (loadError || !child) {
    return (
      <ParentShell title="Consent request">
        <div className="space-y-4">
          <p role="alert" className="text-15 text-error leading-relaxed max-w-[65ch]">
            {loadError || "No active invitation was found for this parent account."}
          </p>
          <div className="space-y-3">
            <Button variant="secondary" fullWidth onClick={() => void reload()}>
              Try again
            </Button>
            <Button fullWidth onClick={onDone}>
              Go to dashboard
            </Button>
          </div>
        </div>
      </ParentShell>
    );
  }

  if (result) {
    const approved = result === "approved";
    return (
      <ParentShell
        title={approved ? "Consent approved" : "Consent declined"}
        email={email}
        onLogout={onLogout}
        maxWidth="max-w-xl"
      >
        <div className="space-y-3">
          <h1 className="text-28 font-semibold leading-tight text-text">
            {approved ? "Approval recorded" : "Decline recorded"}
          </h1>
          <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
            {approved
              ? `${child.displayName} can keep using OneDay.`
              : `${child.displayName}'s account stays restricted. No approval was recorded.`}
          </p>
          <p className="text-13 text-secondary">
            {approved ? "Approved" : "Declined"}{" "}
            {formatTimestamp(child.consent?.approvedAt || child.consent?.declinedAt)}. Consent
            version {child.consent?.version || "not reported"}.
          </p>
        </div>
        <Button size="lg" fullWidth onClick={onDone}>
          Go to dashboard
        </Button>
      </ParentShell>
    );
  }

  return (
    <ParentShell
      title="Consent request"
      subtitle={`${child.displayName} asked a parent or guardian to approve their OneDay account.`}
      email={email}
      onLogout={onLogout}
      maxWidth="max-w-2xl"
      actions={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void reload(true)}
        >
          Reload
        </Button>
      }
    >
      <section className="rounded-card border border-line bg-surface divide-y divide-line">
        <InfoRow label="Child account" value={child.displayName} />
        <InfoRow label="Account status" value={child.accountStatus.replace(/_/g, " ")} />
        <InfoRow label="Consent status" value={child.consentStatus.replace(/_/g, " ")} />
        <InfoRow
          label="Consent version"
          value={notice?.consentVersion || notice?.notice?.version || child.consent?.version || "Not reported"}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-17 font-semibold text-text">Read the consent notice</h2>
        {noticeError ? (
          <div className="space-y-3">
            <p role="alert" className="text-15 text-error leading-relaxed max-w-[65ch]">
              {noticeError}
            </p>
            <Button variant="secondary" onClick={() => void reload(true)}>
              Try again
            </Button>
          </div>
        ) : !notice ? (
          <div className="flex items-center gap-3 text-15 text-secondary">
            <div className="w-5 h-5 border-2 border-line border-t-text rounded-full animate-spin" />
            Loading the consent notice...
          </div>
        ) : (
          <div className="rounded-card border border-line bg-surface p-5 space-y-3">
            <h3 className="text-17 font-semibold text-text">
              {notice.title || notice.notice?.title || "Consent notice"}
            </h3>
            <div className="text-15 text-secondary leading-relaxed whitespace-pre-wrap max-w-[65ch]">
              {notice.body || notice.notice?.body}
            </div>
            {notice.approvalBlockedReason && (
              <p role="alert" className="text-15 text-error leading-relaxed max-w-[65ch]">
                {notice.approvalBlockedReason}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-17 font-semibold text-text">Record your decision</h2>
        <div className="rounded-card border border-line bg-surface p-5 space-y-4">
          <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
            You are acting as the parent or legal guardian of{" "}
            <span className="text-text font-medium">{child.displayName}</span>. Approval lets them
            keep using OneDay under your supervision. You can withdraw it at any time from the
            dashboard.
          </p>

          <label className="flex items-start gap-3 rounded-control border border-line bg-bg p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent)] transition-transform duration-150 ease-out active:scale-75"
            />
            <span className="text-15 text-secondary leading-relaxed">
              I have read the consent notice and I confirm I am this child's parent or legally
              authorised guardian.
            </span>
          </label>

          <label className="flex items-start gap-3 rounded-control border border-line bg-bg p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={progressAccess}
              onChange={(event) => setProgressAccess(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent)] transition-transform duration-150 ease-out active:scale-75"
            />
            <span className="text-15 text-secondary leading-relaxed">
              Share an aggregate progress summary with me: current streak and totals only. I
              understand I will never see habit names, daily tasks, AI Coach conversations or
              private notes. You can turn this off later by withdrawing consent.
            </span>
          </label>

          {actionError && (
            <p role="alert" className="text-15 text-error leading-relaxed max-w-[65ch]">
              {actionError}
            </p>
          )}

          <div className="space-y-3 pt-2">
            <Button
              size="lg"
              variant="danger"
              fullWidth
              onClick={() => void decide("decline")}
              isLoading={submitting === "decline"}
              disabled={!confirmed || submitting !== null}
            >
              Decline
            </Button>
            <Button
              size="lg"
              fullWidth
              onClick={() => void decide("approve")}
              isLoading={submitting === "approve"}
              disabled={
                !confirmed ||
                submitting !== null ||
                !notice ||
                notice.approvable === false ||
                !consentNoticeValuesMatch(notice)
              }
            >
              Approve consent
            </Button>
          </div>
        </div>
      </section>
    </ParentShell>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5">
      <span className="text-13 text-secondary">{label}</span>
      <span className="text-right text-15 font-medium text-text tabular-nums">{value || "Not reported"}</span>
    </div>
  );
}
