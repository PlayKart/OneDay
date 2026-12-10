// src/components/parent/ParentConsentApproval.tsx
//
// Guardian consent review and decision.
//
// Data comes from the two parent endpoints that exist:
//   GET /api/parent-portal/children            → pending invitations
//   GET /api/parent-portal/children/:id/summary → consent, verification, progress
// and the decision is recorded through
//   POST /api/parent-portal/consent/approve | /consent/decline
//
// Order is enforced in the UI and re-checked by the backend:
//   1. open the invitation,
//   2. complete provider identity / adult verification,
//   3. read the consent notice,
//   4. explicitly approve or decline.
// No optimistic success state is shown: the result screen appears only after the
// POST resolves and the summary is re-read.

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "../ui/Button";
import { ParentShell } from "./ParentShell";
import { parentApi } from "../../api/parentClient";
import type { ParentChildSummary, VerificationStatus } from "../../types/parental";
import { formatTimestamp } from "../../utils/parentConsent";
import { CONSENT_NOTICE_SECTIONS } from "../../constants/parental";
import { cn } from "../../lib/utils";

type DecisionResult = "approved" | "declined" | null;

const VERIFICATION_COPY: Record<VerificationStatus, { label: string; tone: string; help: string }> = {
  not_started: {
    label: "Not started",
    tone: "border-white/10 bg-white/5 text-neutral-300",
    help: "Verify your identity and that you are an adult to continue.",
  },
  pending: {
    label: "Verification in progress",
    tone: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    help: "Finish the verification steps in the window that opened, then reload this page.",
  },
  verified: {
    label: "Verified adult guardian",
    tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    help: "Your identity and adult status are confirmed.",
  },
  failed: {
    label: "Verification failed",
    tone: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    help: "We can't record approval without a successful verification. You can retry.",
  },
  unavailable: {
    label: "Verification unavailable",
    tone: "border-white/10 bg-white/5 text-neutral-400",
    help: "The verification provider isn't reachable right now. Try again shortly.",
  },
};

const NOT_REPORTED = {
  label: "Verification status not reported",
  tone: "border-white/10 bg-white/5 text-neutral-400",
  help: "Our servers didn't send a verification status for this request. They check it again when you approve.",
};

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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [startingVerification, setStartingVerification] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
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

  const startVerification = async () => {
    if (!child) return;
    setStartingVerification(true);
    setActionError(null);
    try {
      const { verificationUrl } = await parentApi.startVerification({
        childId: child.childId,
        invitationId: child.invitationId ?? null,
      });
      if (verificationUrl) {
        window.open(verificationUrl, "_blank", "noopener,noreferrer");
      }
      // The provider decides the outcome. Re-read the summary instead of
      // assuming a verified state.
      await reload(true);
    } catch (err: any) {
      setActionError(err?.message || "We couldn't start verification.");
    } finally {
      setStartingVerification(false);
    }
  };

  const checkVerification = async () => {
    setCheckingVerification(true);
    setActionError(null);
    try {
      await reload(true);
    } catch (err: any) {
      setActionError(err?.message || "We couldn't check verification status.");
    } finally {
      setCheckingVerification(false);
    }
  };

  const decide = async (decision: "approve" | "decline") => {
    if (!child) return;

    setSubmitting(decision);
    setActionError(null);
    try {
      const input = {
        childId: child.childId,
        invitationId: child.invitationId ?? null,
        consentVersion: child.consent?.version ?? null,
      };
      if (decision === "approve") await parentApi.approveConsent(input);
      else await parentApi.declineConsent(input);

      // Confirm from the backend before showing anything as decided.
      const fresh = await parentApi.getChildSummary(child.childId, child);
      if (fresh) setChild(fresh);
      setResult(decision === "approve" ? "approved" : "declined");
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

  const verificationStatus = child.verificationStatus ?? child.consent?.verificationStatus;
  const verification = verificationStatus ? VERIFICATION_COPY[verificationStatus] : NOT_REPORTED;
  const verified = verificationStatus === "verified";
  const statusUnknown = !verificationStatus;
  const blockedReason = verified || statusUnknown
    ? null
    : "Complete identity verification before approving.";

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
        <InfoTile label="Consent version" value={child.consent?.version || "—"} />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
          1. Verify your identity
        </h2>
        <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider",
                verification.tone
              )}
            >
              <ShieldCheck size={12} /> {verification.label}
            </span>
            {verificationStatus === "pending" && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500">
                <Loader2 size={12} className="animate-spin" /> Reload after you finish
              </span>
            )}
          </div>
          <p className="text-[13px] text-neutral-400 leading-relaxed">{verification.help}</p>

          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              size="md"
              onClick={() => void startVerification()}
              isLoading={startingVerification}
              leftIcon={<ExternalLink size={15} />}
              disabled={verified}
            >
              {verificationStatus === "not_started" ? "Start verification" : "Restart verification"}
            </Button>
            <Button
              size="md"
              variant="secondary"
              onClick={() => void checkVerification()}
              isLoading={checkingVerification}
              leftIcon={<RefreshCw size={15} />}
            >
              Check status
            </Button>
          </div>

          <p className="text-[11px] text-neutral-600 leading-relaxed">
            Verification happens with our identity provider in a separate window. This page never
            shows a verified state until our servers report it.
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
          2. Read the consent notice
        </h2>
        <div className="rounded-2xl border border-[#292929] bg-[#111111] divide-y divide-[#1f1f1f]">
          {CONSENT_NOTICE_SECTIONS.map((section) => (
            <div key={section.id} className="p-5 space-y-1.5">
              <h3 className="text-[13px] font-bold text-white">{section.title}</h3>
              <p className="text-[13px] text-neutral-400 leading-relaxed">{section.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
          3. Record your decision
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

          {blockedReason && (
            <p className="flex items-start gap-2 text-[11px] font-medium text-amber-300">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {blockedReason}
            </p>
          )}
          {statusUnknown && (
            <p className="flex items-start gap-2 text-[11px] font-medium text-neutral-500">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> No verification status was
              reported for this request. Our servers check it again when you approve.
            </p>
          )}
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
              disabled={!confirmed || Boolean(blockedReason) || submitting !== null}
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
