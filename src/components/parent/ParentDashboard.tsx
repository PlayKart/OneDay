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

function Pill({ value, label }: { value: string; label?: string }) {
  return (
    <span className="text-13 text-secondary">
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
      setError(err?.message || "We couldn't load your linked accounts. Check your connection and try again.");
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
      setDetail(base ?? null);
      setError(err?.message || "We couldn't load that account's summary. Try refreshing.");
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
      setConfirmError(err?.message || "We couldn't record that request. Check your connection and try again.");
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
      setCorrectionNotice("Request sent. We will review it and reply by email.");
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
      subtitle="Account status, approved progress summary and privacy controls for each child linked to this account."
      email={session.email}
      onLogout={onLogout}
      actions={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void refreshAll()}
          isLoading={refreshing}
        >
          Refresh
        </Button>
      }
    >
      {pendingCards.length > 0 && (
        <div className="space-y-3">
          {pendingCards.map((card) => (
            <div
              key={card.childId}
              className="rounded-card border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-15 font-medium text-text">{card.message}</p>
              <Button onClick={() => openConsentReview(card.childId)}>Review and approve</Button>
            </div>
          ))}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-3 text-15 text-secondary">
          <div className="w-5 h-5 border-2 border-line border-t-text rounded-full animate-spin" />
          Loading linked accounts...
        </div>
      )}

      {error && (
        <p role="alert" className="text-15 text-error leading-relaxed max-w-[65ch]">
          {error}
        </p>
      )}

      {!loading && children.length === 0 && !error && (
        <div className="space-y-2">
          <p className="text-17 font-semibold text-text">No linked accounts yet</p>
          <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
            When a child adds this email to their approval request, their account appears here.
            Invitations expire after 24 hours.
          </p>
        </div>
      )}

      {children.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Linked children">
          {children.map((child) => (
            <button
              key={child.childId}
              type="button"
              role="tab"
              aria-selected={child.childId === selectedId}
              onClick={() => setSelectedId(child.childId)}
              className={cn(
                "min-h-[40px] rounded-control border px-3 text-15 font-medium transition-colors duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                child.childId === selectedId
                  ? "border-accent bg-hover text-text"
                  : "border-line text-secondary hover:bg-hover hover:text-text"
              )}
            >
              {child.displayName}
            </button>
          ))}
        </div>
      )}

      {selected && (
        <>
          <section className="space-y-3">
            <SectionTitle label="Child account" />
            <div className="rounded-card border border-line bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-22 font-semibold leading-tight text-text">{selected.displayName}</h2>
                  <p className="text-13 text-secondary mt-1">
                    Account created {formatTimestamp(selected.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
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

          <section className="space-y-3">
            <SectionTitle label="Progress summary" />
            <div className="rounded-card border border-line bg-surface p-5">
              {loadingDetail && progressState === "unavailable" ? (
                <div className="flex items-center gap-2 text-15 text-secondary">
                  <div className="w-5 h-5 border-2 border-line border-t-text rounded-full animate-spin" />
                  Loading the summary...
                </div>
              ) : progressState === "disabled" ? (
                <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
                  {selected?.progress?.disabledFeature ||
                    "Progress sharing is turned off for this account right now. OneDay only shows what it is allowed to share."}
                </p>
              ) : progressState === "unavailable" ? (
                <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
                  {selected?.progress?.disabledFeature ||
                    "No progress summary is available for this account. This is not a zero streak. No summary was shared."}
                </p>
              ) : progressRows.length === 0 ? (
                <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
                  Progress sharing is on, but there are no values to show yet.
                </p>
              ) : (
                <dl className="divide-y divide-line">
                  {progressRows.map((row) => (
                    <div key={row.key} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                      <dt className="text-13 text-secondary">{row.label}</dt>
                      <dd className="text-17 font-medium tabular-nums text-text text-right">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="mt-3 text-13 text-secondary leading-relaxed max-w-[65ch]">
                Aggregate only. AI Coach conversations, private habit notes and personal content are
                never included.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle label="Consent" />
            <div className="rounded-card border border-line bg-surface divide-y divide-line">
              {!selected.decisionPending && (
                <>
                  <Row label="Current consent version" value={selected.consent?.version || "Not reported"} />
                  <Row label="Approval date" value={formatTimestamp(selected.consent?.approvedAt)} />
                </>
              )}
              <div className="p-5 space-y-3">
                <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
                  Withdrawing consent restricts the account right away. Deleting the account asks
                  us to remove its data.
                </p>
                <div className="space-y-3">
                  <Button
                    variant="danger"
                    fullWidth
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
                    fullWidth
                    onClick={() => {
                      setConfirmMode("delete");
                      setConfirmError(null);
                      setConfirmChecked(false);
                    }}
                    disabled={selected.accountStatus === "deleted"}
                  >
                    Delete account
                  </Button>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle label="Privacy controls" />
            <div className="rounded-card border border-line bg-surface p-5 space-y-4">
              <a
                href="/privacy"
                className="block text-15 font-medium text-text underline underline-offset-4"
              >
                Read the privacy notice
              </a>

              <div className="space-y-2">
                <label htmlFor="correction-field" className="block text-13 font-medium text-text">
                  Field to correct
                </label>
                <select
                  id="correction-field"
                  value={correctionField}
                  onChange={(event) => setCorrectionField(event.target.value)}
                  className="w-full min-h-[44px] rounded-control border border-line bg-bg px-3 text-15 text-text outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 transition-colors duration-200 ease-out"
                >
                  {ALLOWED_CORRECTION_FIELDS.map((field) => (
                    <option key={field} value={field}>
                      {field.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
                <label htmlFor="correction" className="block text-13 font-medium text-text">
                  Request a data correction
                </label>
                <textarea
                  id="correction"
                  value={correction}
                  onChange={(event) => setCorrection(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="Describe what should be corrected."
                  className="w-full rounded-control border border-line bg-bg px-3 py-3 text-15 text-text placeholder:text-secondary outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 transition-colors duration-200 ease-out resize-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-13 text-secondary tabular-nums">{correction.length} of 1000</span>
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
                  <p role="status" className="text-15 text-secondary">
                    {correctionNotice}
                  </p>
                )}
              </div>

              {selected.deletion && (
                <DeletionStatus deletion={selected.deletion} onRefresh={() => void refreshAll()} />
              )}
            </div>
          </section>

          <section className="space-y-3">
            <SectionTitle label="Account" />
            <div className="rounded-card border border-line bg-surface divide-y divide-line">
              <Row label="Signed in as" value={session.email || "Not reported"} />
              <Row label="Sign-in expires" value={formatTimestamp(session.expiresAt)} />
              <div className="p-5">
                <Button variant="secondary" onClick={onLogout}>
                  Sign out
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
          className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center bg-bg/80 backdrop-blur-md sm:p-4"
        >
          <div className="w-full sm:max-w-lg rounded-t-sheet sm:rounded-sheet border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-8 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="space-y-2">
              <h2 id="confirm-title" className="text-22 font-semibold leading-tight text-text">
                {confirmMode === "withdraw" ? "Withdraw consent" : "Delete account"}
              </h2>
              <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
                This affects <span className="text-text font-medium">{selected.displayName}</span>'s
                account. Read what happens before confirming.
              </p>
            </div>

            <ul className="space-y-2 rounded-control border border-error/40 bg-bg p-4 text-15 text-secondary leading-relaxed list-disc pl-5">
              {(confirmMode === "withdraw"
                ? [
                    "Your child loses access right away.",
                    "We record the withdrawal on the consent record.",
                    "You can contact support later if you want to discuss the account.",
                  ]
                : [
                    "The account and its data will be scheduled for deletion.",
                    "Habits, check-ins and coaching history are included.",
                    "Some records may be kept where the law requires, such as proof of consent.",
                    "We report deletion as complete only after it is confirmed.",
                  ]
              ).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>

            <div className="space-y-2">
              <label htmlFor="confirm-reason" className="block text-13 font-medium text-text">
                Reason (optional)
              </label>
              <input
                id="confirm-reason"
                autoFocus
                value={withdrawReason}
                onChange={(event) => setWithdrawReason(event.target.value)}
                maxLength={300}
                placeholder={confirmMode === "withdraw" ? "Why are you withdrawing consent?" : "Why should the account be deleted?"}
                className="w-full min-h-[44px] rounded-control border border-line bg-bg px-3 text-15 text-text placeholder:text-secondary outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 transition-colors duration-200 ease-out"
              />
            </div>

            <label className="flex items-start gap-3 rounded-control border border-line bg-bg p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(event) => setConfirmChecked(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent)]"
              />
              <span className="text-15 text-secondary leading-relaxed">
                {confirmMode === "withdraw"
                  ? "I understand this restricts the account right away."
                  : "I understand this asks us to delete the account and its data."}
              </span>
            </label>

            {confirmError && (
              <p role="alert" className="text-15 text-error leading-relaxed max-w-[65ch]">
                {confirmError}
              </p>
            )}

            <div className="space-y-3">
              <Button
                variant="secondary"
                fullWidth
                onClick={() => setConfirmMode(null)}
                disabled={confirmBusy}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                fullWidth
                onClick={() => void runConfirmedAction()}
                isLoading={confirmBusy}
                disabled={!confirmChecked || confirmBusy}
              >
                {confirmMode === "withdraw" ? "Confirm withdrawal" : "Confirm deletion"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ParentShell>
  );
}

function SectionTitle({ label }: { label: string }) {
  return <h2 className="text-17 font-semibold text-text">{label}</h2>;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-3.5">
      <span className="text-13 text-secondary">{label}</span>
      <span className="text-right text-15 font-medium text-text capitalize tabular-nums">{value}</span>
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
    requested: "Deletion requested. We are working on it.",
    processing: "Deletion in progress. We will report it when it is complete.",
    completed: "Deletion completed and confirmed.",
    failed: "The deletion request failed. Try again or contact support.",
  };

  return (
    <div className="rounded-control border border-line bg-bg p-4 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-15 font-medium text-text">Deletion request</p>
        <Pill value={deletion.status} />
      </div>
      <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">{copy[deletion.status]}</p>
      <p className="text-13 text-secondary">
        Requested {formatTimestamp(deletion.requestedAt)}
        {deletion.completedAt ? `. Completed ${formatTimestamp(deletion.completedAt)}` : ""}
      </p>
      <Button size="sm" variant="ghost" onClick={onRefresh}>
        Refresh deletion status
      </Button>
    </div>
  );
}
