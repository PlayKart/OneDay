// src/components/parent/ParentConsentApproval.tsx
//
// Guardian consent review and decision.
//
// Data comes from the two parent endpoints that exist:
//   GET /api/parent-portal/children              → linked accounts
//   GET /api/parent-portal/children/:id/summary  → consent record and progress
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
import { AlertTriangle, BadgeCheck, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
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
import { cn } from "../../lib/utils";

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
  // Off by default: the guardian must opt in to the aggregate progress summary.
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
          setLoadError("No active invitation was found for this guardian account.");
          return;
        }

        const summary = await parentApi.getChildSummary(target.childId, target);
        const next = summary ?? target;
        setChild(next);
        if (next.consentStatus === "approved") setResult("approved");
        else if (next.consentStatus === "declined") setResult("declined");

        // The notice is authoritative: its title, body, version and hash all
        // come from the backend, never from this file.
        try {
          const loadedNotice = await parentApi.getConsentNotice(next.childId);
          setNotice(loadedNotice);
          setNoticeError(loadedNotice ? null : CONSENT_NOTICE_MISSING_COPY);
        } catch (err: any) {
          setNotice(null);
          setNoticeError(err?.message || CONSENT_NOTICE_MISSING_COPY);
        }
      } catch (err: any) {
        setLoadError(err?.message || "We couldn't load this invitation.");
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
      // A decline is not an approval payload: only the child is required.
      await parentApi.declineConsent({ childId: child.childId });

      // Confirm from the backend before showing anything as decided.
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
        <div className="flex items-center gap-3 text-sm text-neutral-400">
          <Loader2 size={16} className="animate-spin" /> Loading the invitation…
        </div>
      </ParentShell>
    );
  }

  if (loadError || !child) {
    return (
      <ParentShell title="Consent request">
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-5 space-y-3">
          <p className="flex items-start gap-2 text-sm text-rose-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            {loadError || "No active invitation was found for this guardian account."}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => void reload()}>
              Retry
            </Button>
            <Button onClick={onDone}>Go to dashboard</Button>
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
        <div className="rounded-2xl border border-[#292929] bg-[#111111] p-6 space-y-3 text-center">
          <div
            className={cn(
              "mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border",
              approved
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-neutral-700 bg-white/[0.03] text-neutral-400"
            )}
          >
            {approved ? <BadgeCheck size={22} /> : <XCircle size={22} />}
          </div>
          <h1 className="text-xl font-black tracking-tight">
            {approved ? "Approval recorded" : "Decline recorded"}
          </h1>
          <p className="text-sm text-neutral-400 leading-relaxed">
            {approved
              ? `${child.displayName} can keep using OneDay. The confirmation below came from our servers.`
              : `${child.displayName}'s account stays restricted. No approval was recorded.`}
          </p>
          <p className="text-[11px] text-neutral-600">
            {approved ? "Approved" : "Declined"}{" "}
            {formatTimestamp(child.consent?.approvedAt || child.consent?.declinedAt)} · consent version{" "}
            {child.consent?.version || "—"}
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
      subtitle={`${child.displayName} asked a guardian to approve their OneDay account.`}
      email={email}
      onLogout={onLogout}
      maxWidth="max-w-2xl"
      actions={
        <button
          type="button"
          onClick={() => void reload(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#292929] px-3 text-[11px] font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          <RefreshCw size={13} /> Reload
        </button>
      }
    >
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <InfoTile label="Child account" value={child.displayName} />
        <InfoTile label="Account status" value={child.accountStatus.replace(/_/g, " ")} />
        <InfoTile label="Consent status" value={child.consentStatus.replace(/_/g, " ")} />
        <InfoTile
          label="Consent version"
          value={notice?.consentVersion || notice?.notice?.version || child.consent?.version || "—"}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
          1. Read the consent notice
        </h2>
        {noticeError ? (
          <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-5 space-y-3">
            <p className="flex items-start gap-2 text-sm text-rose-200">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              {noticeError}
            </p>
            <Button variant="secondary" onClick={() => void reload(true)}>
              Retry
            </Button>
          </div>
        ) : !notice ? (
          <div className="flex items-center gap-3 text-sm text-neutral-400">
            <Loader2 size={16} className="animate-spin" /> Loading the consent notice…
          </div>
        ) : (
          <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-3">
            <h3 className="text-[13px] font-bold text-white">
              {notice.title || notice.notice?.title || "Consent notice"}
            </h3>
            <div className="text-[13px] text-neutral-400 leading-relaxed whitespace-pre-wrap">
              {notice.body || notice.notice?.body}
            </div>
            {notice.approvalBlockedReason && (
              <p role="alert" className="flex items-start gap-2 text-[11px] font-medium text-rose-300">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                {notice.approvalBlockedReason}
              </p>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
          2. Record your decision
        </h2>
        <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-4">
          <p className="text-[13px] text-neutral-400 leading-relaxed">
            You are acting as the parent or legal guardian of{" "}
            <span className="text-white font-semibold">{child.displayName}</span>. Approval lets them
            keep using OneDay under your supervision. You can withdraw it at any time from the
            dashboard.
          </p>

          <label className="flex items-start gap-3 rounded-xl border border-[#292929] bg-[#0d0d0d] p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-white"
            />
            <span className="text-[13px] text-neutral-300 leading-relaxed">
              I have read the consent notice and I confirm I am this child's parent or legally
              authorised guardian.
            </span>
          </label>

          <label className="flex items-start gap-3 rounded-xl border border-[#292929] bg-[#0d0d0d] p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={progressAccess}
              onChange={(event) => setProgressAccess(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-white"
            />
            <span className="text-[13px] text-neutral-300 leading-relaxed">
              Share an aggregate progress summary with me: current streak and totals only. I
              understand I will never see habit names, daily tasks, AI Coach conversations or
              private notes. You can turn this off later by withdrawing consent.
            </span>
          </label>

          {actionError && (
            <p role="alert" className="flex items-start gap-2 text-[11px] font-medium text-rose-300">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {actionError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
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
              leftIcon={<CheckCircle2 size={16} />}
            >
              Approve consent
            </Button>
            <Button
              size="lg"
              variant="danger"
              fullWidth
              onClick={() => void decide("decline")}
              isLoading={submitting === "decline"}
              disabled={!confirmed || submitting !== null}
              leftIcon={<XCircle size={16} />}
            >
              Decline
            </Button>
          </div>
        </div>
      </section>
    </ParentShell>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#292929] bg-[#111111] p-4">
      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-white capitalize">{value || "—"}</p>
    </div>
  );
}
