// src/components/parent/ParentDashboard.tsx
//
// Guardian dashboard. Every value is rendered from the parent API response:
// account overview, the backend-allowlisted progress summary, consent record,
// privacy controls and session information. No progress number is computed or
// inferred here, and private content (AI chats, habit notes) is never requested.
//
// Endpoints used:
//   GET  /api/parent-portal/children
//   GET  /api/parent-portal/children/:childId/summary
//   POST /api/parent-portal/children/:childId/withdraw
//   POST /api/parent-portal/children/:childId/delete
//   POST /api/parent-portal/children/:childId/correction-request

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { Button } from "../ui/Button";
import { ParentShell } from "./ParentShell";
import { ALLOWED_CORRECTION_FIELDS, parentApi } from "../../api/parentClient";
import type { ParentChildSummary, ParentSession } from "../../types/parental";
import {
  consentReviewHref,
  describeProgressState,
  formatTimestamp,
  getPendingApprovalCards,
  getProgressRows,
} from "../../utils/parentConsent";
import { notifyRouteChange } from "../../utils/routes";
import { cn } from "../../lib/utils";

function statusTone(value: string) {
  switch (value) {
    case "approved":
    case "active":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "pending":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "declined":
    case "withdrawn":
    case "restricted":
    case "deletion_pending":
    case "failed":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
    default:
      return "border-white/10 bg-white/5 text-neutral-300";
  }
}

function Pill({ value, label }: { value: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider",
        statusTone(value)
      )}
    >
      {label ?? value.replace(/_/g, " ")}
    </span>
  );
}

type ConfirmMode = "withdraw" | "delete" | null;

export function ParentDashboard({
  session,
  onLogout,
}: {
  session: ParentSession;
  onLogout: () => void;
}) {
  const [children, setChildren] = useState<ParentChildSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ParentChildSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [confirmMode, setConfirmMode] = useState<ConfirmMode>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [withdrawReason, setWithdrawReason] = useState("");

  // Confirmation dialog: Escape closes it and focus starts on the reason field.
  useEffect(() => {
    if (!confirmMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !confirmBusy) setConfirmMode(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmMode, confirmBusy]);

  const [correction, setCorrection] = useState("");
  const [correctionField, setCorrectionField] = useState<string>(ALLOWED_CORRECTION_FIELDS[0] ?? "full_name");
  const [sendingCorrection, setSendingCorrection] = useState(false);
  const [correctionNotice, setCorrectionNotice] = useState<string | null>(null);

  const loadList = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const list = await parentApi.getChildren();
      setChildren(list);
      setSelectedId((current) => {
        if (current && list.some((child) => child.childId === current)) return current;
        return list[0]?.childId ?? null;
      });
    } catch (err: any) {
      setError(err?.message || "We couldn't load your children's accounts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadDetail = useCallback(async (childId: string, base?: ParentChildSummary | null) => {
    setLoadingDetail(true);
    try {
      const summary = await parentApi.getChildSummary(childId, base ?? null);
      setDetail(summary);
    } catch (err: any) {
      // The list payload is still valid data from the backend, so keep rendering
      // it and report that the detail is missing rather than inventing values.
      setDetail(base ?? null);
      setError(err?.message || "We couldn't load that account's summary.");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    const base = children.find((child) => child.childId === selectedId) || null;
    setDetail(base);
    void loadDetail(selectedId, base);
    // Only re-read when the selection changes; `children` is updated by refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const selected = detail ?? children.find((child) => child.childId === selectedId) ?? null;
  const pendingCards = getPendingApprovalCards(children);
  const progressRows = getProgressRows(selected?.progress);
  // "disabled" means the backend switched the summary off for this account.
  // "unavailable" means it sent no summary at all. Neither may show a number.
  const progressState = describeProgressState(selected?.progress);

  const refreshAll = async () => {
    await loadList(true);
    if (selectedId) await loadDetail(selectedId, children.find((c) => c.childId === selectedId) ?? null);
  };

  const runConfirmedAction = async () => {
    if (!selected || !confirmMode) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      const reason = withdrawReason.trim() || undefined;
      if (confirmMode === "withdraw") await parentApi.withdrawConsent(selected.childId, reason);
      else await parentApi.requestDeletion(selected.childId, reason);

      setConfirmMode(null);
      setConfirmChecked(false);
      setWithdrawReason("");
      await refreshAll();
    } catch (err: any) {
      setConfirmError(err?.message || "We couldn't record that request. Try again.");
    } finally {
      setConfirmBusy(false);
    }
  };

  const submitCorrection = async () => {
    if (!selected || !correctionField || correction.trim().length < 5) return;
    setSendingCorrection(true);
    setCorrectionNotice(null);
    try {
      await parentApi.requestDataCorrection(selected.childId, [correctionField], correction);
      setCorrection("");
      setCorrectionNotice("Request sent. Our team will review it and reply by email.");
    } catch (err: any) {
      setCorrectionNotice(err?.message || "We couldn't send that request. Try again.");
    } finally {
      setSendingCorrection(false);
    }
  };

  const openConsentReview = (childId: string) => {
    if (typeof window === "undefined") return;
    window.history.pushState({}, "", consentReviewHref(childId));
    notifyRouteChange();
  };

  return (
    <ParentShell
      title="Parent dashboard"
      subtitle="Account status, approved progress summary and privacy controls for each child linked to this guardian account."
      email={session.email}
      onLogout={onLogout}
      actions={
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#292929] px-3 text-[11px] font-bold uppercase tracking-wider text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          {refreshing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          Refresh
        </button>
      }
    >
      {pendingCards.length > 0 && (
        <div className="space-y-3">
          {pendingCards.map((card) => (
            <div
              key={card.childId}
              className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-5 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-sm font-semibold text-white">{card.message}</p>
              <Button onClick={() => openConsentReview(card.childId)}>Review and approve</Button>
            </div>
          ))}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-3 text-sm text-neutral-400">
          <Loader2 size={16} className="animate-spin" /> Loading linked accounts…
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-4 flex items-start gap-2 text-sm text-rose-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {!loading && children.length === 0 && !error && (
        <div className="rounded-2xl border border-[#292929] bg-[#111111] p-6 text-center space-y-2">
          <Users size={22} className="mx-auto text-neutral-500" />
          <p className="text-sm font-semibold text-white">No linked accounts yet</p>
          <p className="text-xs text-neutral-500 leading-relaxed max-w-sm mx-auto">
            When a child adds this email to their consent request, their account appears here.
            Invitations expire after 24 hours.
          </p>
        </div>
      )}

      {children.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Linked children">
          {children.map((child) => (
            <button
              key={child.childId}
              role="tab"
              aria-selected={child.childId === selectedId}
              onClick={() => setSelectedId(child.childId)}
              className={cn(
                "min-h-[40px] rounded-xl border px-3 text-[12px] font-semibold transition-colors cursor-pointer",
                child.childId === selectedId
                  ? "border-white/30 bg-white/[0.08] text-white"
                  : "border-[#292929] text-neutral-400 hover:text-white"
              )}
            >
              {child.displayName}
            </button>
          ))}
        </div>
      )}

      {selected && (
        <>
          {/* A. Child account overview */}
          <section className="space-y-3">
            <SectionTitle label="Child account" icon={<Users size={14} />} />
            <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black tracking-tight">{selected.displayName}</h2>
                  <p className="text-[11px] text-neutral-500 mt-1">
                    Account created {formatTimestamp(selected.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.decisionPending ? (
                    <Pill value="pending" label="Waiting for approval" />
                  ) : (
                    <>
                      <Pill value={selected.accountStatus} />
                      <Pill value={selected.consentStatus} />
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* B. Progress summary */}
          <section className="space-y-3">
            <SectionTitle label="Progress summary" icon={<CheckCircle2 size={14} />} />
            <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5">
              {loadingDetail && progressState === "unavailable" ? (
                <div className="flex items-center gap-2 text-[13px] text-neutral-500">
                  <Loader2 size={14} className="animate-spin" /> Loading the summary…
                </div>
              ) : progressState === "disabled" ? (
                <div className="flex items-start gap-3 text-[13px] text-neutral-400 leading-relaxed">
                  <Lock size={16} className="mt-0.5 shrink-0 text-neutral-500" />
                  <span>
                    {selected?.progress?.disabledFeature ||
                      "Progress sharing is turned off for this account right now. OneDay only shows the summary the server is allowed to share."}
                  </span>
                </div>
              ) : progressState === "unavailable" ? (
                <div className="flex items-start gap-3 text-[13px] text-neutral-400 leading-relaxed">
                  <Lock size={16} className="mt-0.5 shrink-0 text-neutral-500" />
                  <span>
                    {selected?.progress?.disabledFeature ||
                      "No progress summary is available for this account. This is not a zero streak — the server simply did not send a summary."}
                  </span>
                </div>
              ) : progressRows.length === 0 ? (
                <p className="text-[13px] text-neutral-500">
                  The server has enabled the summary but hasn't reported any values yet.
                </p>
              ) : (
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {progressRows.map((row) => (
                    <div key={row.key} className="rounded-xl border border-[#1f1f1f] bg-[#0d0d0d] p-3">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        {row.label}
                      </dt>
                      <dd className="mt-1 text-lg font-black tabular-nums text-white">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="mt-3 text-[11px] text-neutral-600 leading-relaxed">
                Aggregate only. AI Coach conversations, private habit notes and personal content are
                never included.
              </p>
            </div>
          </section>

          {/* C. Consent management */}
          <section className="space-y-3">
            <SectionTitle label="Consent" icon={<ShieldCheck size={14} />} />
            <div className="rounded-2xl border border-[#292929] bg-[#111111] divide-y divide-[#1f1f1f]">
              {!selected.decisionPending && (
                <>
                  <Row label="Current consent version" value={selected.consent?.version || "—"} />
                  <Row label="Approval date" value={formatTimestamp(selected.consent?.approvedAt)} />
                </>
              )}
              <div className="p-5 space-y-3">
                <p className="text-[13px] text-neutral-400 leading-relaxed">
                  Withdrawing consent restricts the account immediately. Deleting the account asks our
                  servers to remove its data.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    variant="danger"
                    onClick={() => {
                      setConfirmMode("withdraw");
                      setConfirmError(null);
                      setConfirmChecked(false);
                    }}
                    disabled={selected.consentStatus === "withdrawn" || selected.accountStatus === "deleted"}
                  >
                    Withdraw consent
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setConfirmMode("delete");
                      setConfirmError(null);
                      setConfirmChecked(false);
                    }}
                    disabled={selected.accountStatus === "deleted"}
                    leftIcon={<Trash2 size={15} />}
                  >
                    Delete account
                  </Button>
                </div>
              </div>
            </div>
          </section>

          {/* D. Privacy controls */}
          <section className="space-y-3">
            <SectionTitle label="Privacy controls" icon={<FileText size={14} />} />
            <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-4">
              <a
                href="/privacy"
                className="flex items-center justify-between gap-3 rounded-xl border border-[#1f1f1f] bg-[#0d0d0d] px-4 py-3 text-[13px] font-semibold text-white hover:border-[#3a3a3a] transition-colors"
              >
                Read the privacy notice
                <ChevronRight size={15} className="text-neutral-500" />
              </a>

              <div className="space-y-2">
                <label htmlFor="correction-field" className="block text-[12px] font-semibold text-neutral-300">
                  Field to correct
                </label>
                <select
                  id="correction-field"
                  value={correctionField}
                  onChange={(event) => setCorrectionField(event.target.value)}
                  className="w-full rounded-xl border border-[#292929] bg-[#0d0d0d] px-3.5 py-3 text-[13px] text-white outline-none focus:border-white/30 transition-colors"
                >
                  {ALLOWED_CORRECTION_FIELDS.map((field) => (
                    <option key={field} value={field}>
                      {field.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
                <label htmlFor="correction" className="block text-[12px] font-semibold text-neutral-300">
                  Request a data correction
                </label>
                <textarea
                  id="correction"
                  value={correction}
                  onChange={(event) => setCorrection(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="Describe what should be corrected."
                  className="w-full rounded-xl border border-[#292929] bg-[#0d0d0d] px-3.5 py-3 text-[13px] text-white placeholder-neutral-600 outline-none focus:border-white/30 transition-colors resize-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-neutral-600">{correction.length} / 1000</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void submitCorrection()}
                    isLoading={sendingCorrection}
                    disabled={!correctionField || correction.trim().length < 5}
                  >
                    Send request
                  </Button>
                </div>
                {correctionNotice && (
                  <p role="status" className="text-[11px] text-neutral-400">
                    {correctionNotice}
                  </p>
                )}
              </div>

              {selected.deletion && (
                <DeletionStatus deletion={selected.deletion} onRefresh={() => void refreshAll()} />
              )}
            </div>
          </section>

          {/* E. Account controls */}
          <section className="space-y-3">
            <SectionTitle label="Account" icon={<Clock size={14} />} />
            <div className="rounded-2xl border border-[#292929] bg-[#111111] divide-y divide-[#1f1f1f]">
              <Row label="Signed in as" value={session.email || "—"} />
              <Row label="Session expires" value={formatTimestamp(session.expiresAt)} />
              <div className="p-5">
                <Button variant="secondary" onClick={onLogout} leftIcon={<LogOut size={15} />}>
                  Logout
                </Button>
              </div>
            </div>
          </section>
        </>
      )}

      {confirmMode && selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#292929] bg-[#0d0d0d] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="space-y-1">
              <h2 id="confirm-title" className="text-lg font-black tracking-tight text-white">
                {confirmMode === "withdraw" ? "Withdraw consent" : "Delete account"}
              </h2>
              <p className="text-[13px] text-neutral-400 leading-relaxed">
                This affects <span className="text-white font-semibold">{selected.displayName}</span>'s
                account. Read what happens before confirming.
              </p>
            </div>

            <ul className="space-y-2 rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-4 text-[13px] text-rose-100/90 leading-relaxed">
              {(confirmMode === "withdraw"
                ? [
                    "Child access will be restricted immediately.",
                    "Our servers record the withdrawal against the consent record.",
                    "You can contact support later if you want to discuss the account.",
                  ]
                : [
                    "The account and its data will be scheduled for deletion.",
                    "Habits, check-ins and coaching history are part of that request.",
                    "Certain records may be retained where the law requires, such as proof of consent.",
                    "We only report the deletion as complete once our servers confirm it.",
                  ]
              ).map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {line}
                </li>
              ))}
            </ul>

            <div className="space-y-2">
              <label htmlFor="confirm-reason" className="block text-[12px] font-semibold text-neutral-300">
                Reason (optional)
              </label>
              <input
                id="confirm-reason"
                autoFocus
                value={withdrawReason}
                onChange={(event) => setWithdrawReason(event.target.value)}
                maxLength={300}
                placeholder={confirmMode === "withdraw" ? "Why are you withdrawing consent?" : "Why should the account be deleted?"}
                className="w-full min-h-[44px] rounded-xl border border-[#292929] bg-[#111111] px-3.5 text-[13px] text-white placeholder-neutral-600 outline-none focus:border-white/30 transition-colors"
              />
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-[#292929] bg-[#111111] p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(event) => setConfirmChecked(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-white"
              />
              <span className="text-[13px] text-neutral-300 leading-relaxed">
                {confirmMode === "withdraw"
                  ? "I understand this restricts the account immediately."
                  : "I understand this asks our servers to delete the account and its data."}
              </span>
            </label>

            {confirmError && (
              <p role="alert" className="flex items-start gap-2 text-[11px] text-rose-300">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {confirmError}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                variant="danger"
                fullWidth
                onClick={() => void runConfirmedAction()}
                isLoading={confirmBusy}
                disabled={!confirmChecked || confirmBusy}
              >
                {confirmMode === "withdraw" ? "Confirm withdrawal" : "Confirm deletion"}
              </Button>
              <Button
                variant="secondary"
                fullWidth
                onClick={() => setConfirmMode(null)}
                disabled={confirmBusy}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </ParentShell>
  );
}

function SectionTitle({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-neutral-500">
      <span className="text-neutral-600">{icon}</span>
      {label}
    </h2>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-3.5">
      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">{label}</span>
      <span className="text-right text-[13px] font-semibold text-white capitalize">{value}</span>
    </div>
  );
}

function DeletionStatus({
  deletion,
  onRefresh,
}: {
  deletion: NonNullable<ParentChildSummary["deletion"]>;
  onRefresh: () => void;
}) {
  const copy: Record<string, string> = {
    requested: "Deletion requested. Our servers are processing it.",
    processing: "Deletion in progress. We'll report completion only when the backend confirms it.",
    completed: "Deletion completed and confirmed by our servers.",
    failed: "The deletion request failed. You can retry or contact support.",
  };

  return (
    <div className="rounded-xl border border-[#1f1f1f] bg-[#0d0d0d] p-4 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] font-bold uppercase tracking-wider text-neutral-400">
          Deletion request
        </p>
        <Pill value={deletion.status} />
      </div>
      <p className="text-[13px] text-neutral-400 leading-relaxed">{copy[deletion.status]}</p>
      <p className="text-[11px] text-neutral-600">
        Requested {formatTimestamp(deletion.requestedAt)}
        {deletion.completedAt ? ` · Completed ${formatTimestamp(deletion.completedAt)}` : ""}
      </p>
      <Button size="sm" variant="ghost" onClick={onRefresh}>
        Refresh deletion status
      </Button>
    </div>
  );
}
