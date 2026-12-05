// src/components/parent/ParentConsentApproval.tsx
//
// Guardian consent review and decision.
//
// Order is enforced in the UI and re-checked by the backend:
//   1. open the invitation,
//   2. complete provider identity / adult verification,
//   3. read the consent notice,
//   4. explicitly approve or decline.
// Approval is impossible while verification is not `verified`. No optimistic
// success state is shown: the result screen appears only after the POST resolves.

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
import type { ParentInvitationDetail, VerificationStatus } from "../../types/parental";
import { describeExpiry, formatTimestamp } from "../../utils/parentConsent";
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
    help: "Finish the verification steps in the window that opened, then return here.",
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

export function ParentConsentApproval({
  onDone,
  email,
  onLogout,
}: {
  onDone: () => void;
  email?: string | null;
  onLogout: () => void;
}) {
  const [invitation, setInvitation] = useState<ParentInvitationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [startingVerification, setStartingVerification] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState<"approve" | "decline" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [result, setResult] = useState<DecisionResult>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await parentApi.getInvitation();
      setInvitation(next);
      if (next?.alreadyDecided) {
        setResult(next.child.consentStatus === "declined" ? "declined" : "approved");
      }
    } catch (err: any) {
      setLoadError(err?.message || "We couldn't load this invitation.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll the provider while verification is pending. Nothing is assumed: the
  // status only changes when the backend reports it.
  useEffect(() => {
    if (!invitation || invitation.verificationStatus !== "pending") return;
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const status = await parentApi.getVerificationStatus(invitation.invitationId);
        if (cancelled) return;
        setInvitation((prev) => (prev ? { ...prev, verificationStatus: status } : prev));
      } catch {
        // transient; keep polling until the component unmounts
      }
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [invitation?.invitationId, invitation?.verificationStatus]);

  const startVerification = async () => {
    if (!invitation) return;
    setStartingVerification(true);
    setActionError(null);
    try {
      const { verificationUrl } = await parentApi.startVerification(invitation.invitationId);
      if (verificationUrl) {
        window.open(verificationUrl, "_blank", "noopener,noreferrer");
      }
      setInvitation((prev) => (prev ? { ...prev, verificationStatus: "pending" } : prev));
    } catch (err: any) {
      setActionError(err?.message || "We couldn't start verification.");
    } finally {
      setStartingVerification(false);
    }
  };

  const checkVerification = async () => {
    if (!invitation) return;
    setCheckingVerification(true);
    setActionError(null);
    try {
      const status = await parentApi.getVerificationStatus(invitation.invitationId);
      setInvitation((prev) => (prev ? { ...prev, verificationStatus: status } : prev));
    } catch (err: any) {
      setActionError(err?.message || "We couldn't check verification status.");
    } finally {
      setCheckingVerification(false);
    }
  };

  const decide = async (decision: "approve" | "decline") => {
    if (!invitation) return;
    if (decision === "approve" && invitation.verificationStatus !== "verified") return;

    setSubmitting(decision);
    setActionError(null);
    try {
      await parentApi.decide(invitation.invitationId, decision, invitation.consentVersion);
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

  if (loadError || !invitation) {
    return (
      <ParentShell title="Consent request">
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-5 space-y-3">
          <p className="flex items-start gap-2 text-sm text-rose-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            {loadError || "No active invitation was found for this guardian account."}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => void load()}>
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
                ? `${invitation.child.displayName} can keep using OneDay. The confirmation below came from our servers.`
                : `${invitation.child.displayName}'s account stays restricted. No approval was recorded.`}
            </p>
            <p className="text-[11px] text-neutral-600">
              {approved ? "Approved" : "Declined"} {formatTimestamp(new Date().toISOString())} · consent
              version {invitation.consentVersion || "—"}
            </p>
          </div>
        <Button size="lg" fullWidth onClick={onDone}>
          Go to dashboard
        </Button>
      </ParentShell>
    );
  }

  const verification = VERIFICATION_COPY[invitation.verificationStatus];
  const blockedReason =
    invitation.alreadyDecided
      ? "A decision has already been recorded for this invitation."
      : invitation.verificationStatus === "verified"
      ? null
      : "Complete identity verification before approving.";

  return (
    <ParentShell
      title="Consent request"
      subtitle={`${invitation.child.displayName} asked a guardian to approve their OneDay account.`}
      email={email}
      onLogout={onLogout}
      maxWidth="max-w-2xl"
      actions={
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#292929] px-3 text-[11px] font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          <RefreshCw size={13} /> Reload
        </button>
      }
    >
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <InfoTile label="Child account" value={invitation.child.displayName} />
        <InfoTile label="Account status" value={invitation.child.accountStatus.replace(/_/g, " ")} />
        <InfoTile label="Consent version" value={invitation.consentVersion || "—"} />
        <InfoTile
          label="Invitation expires"
          value={`${describeExpiry(invitation.expiresAt)}${
            invitation.expiresAt ? ` · ${formatTimestamp(invitation.expiresAt)}` : ""
          }`}
        />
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
            {invitation.verificationStatus === "pending" && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500">
                <Loader2 size={12} className="animate-spin" /> Checking automatically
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
              disabled={invitation.verificationStatus === "verified"}
            >
              {invitation.verificationStatus === "not_started"
                ? "Start verification"
                : "Restart verification"}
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
            shows a verified state until the provider confirms it.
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
            <span className="text-white font-semibold">{invitation.child.displayName}</span>. Approval
            lets them keep using OneDay under your supervision. You can withdraw it at any time from
            the dashboard.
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
                Boolean(blockedReason) ||
                submitting !== null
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
