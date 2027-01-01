import React, { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import { auth } from "../../lib/firebase";
import { signOut } from "firebase/auth";
import { clearClientSessionStorage, getOfflineQueueStorageKey } from "../../utils/sessionCleanup";
import { quoteService } from "../../services/quoteService";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  CalendarBlank,
  CaretRight,
  Check,
  CircleNotch,
  Clock,
  Copy,
  DownloadSimple,
  EnvelopeSimple,
  FileText,
  Fingerprint,
  Key,
  ShieldCheck,
  SignOut,
  Trash,
  User,
  Warning,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "react-hot-toast";

interface AccountScreenProps {
  onBack: () => void;
  onNavigatePrivacy?: () => void;
  onNavigateTerms?: () => void;
}

/** Hold for 2 seconds to confirm a destructive action. Works with pointer and keyboard. */
function HoldToDeleteButton({
  onConfirm,
  busy,
  label = "Hold to delete account",
}: {
  onConfirm: () => void;
  busy: boolean;
  label?: string;
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const doneRef = useRef(false);

  const stop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setHolding(false);
    if (!doneRef.current) setProgress(0);
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    if (busy || holding || doneRef.current) return;
    setHolding(true);
    startRef.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startRef.current) / 2000);
      setProgress(p);
      if (p >= 1) {
        doneRef.current = true;
        rafRef.current = null;
        setHolding(false);
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [busy, holding, onConfirm]);

  return (
    <button
      type="button"
      disabled={busy}
      onPointerDown={(e) => {
        e.preventDefault();
        start();
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          stop();
        }
      }}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={busy ? "Deleting account" : `${label}. Hold for 2 seconds.`}
      className="relative flex h-12 w-full select-none items-center justify-center gap-2 overflow-hidden rounded-control border border-error/40 text-15 font-medium text-error transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:opacity-50"
      style={{ touchAction: "none" }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 bg-error/20"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <span className="relative z-10 flex items-center gap-2">
        {busy ? (
          <CircleNotch size={18} aria-hidden="true" className="animate-spin" />
        ) : (
          <Trash size={18} aria-hidden="true" />
        )}
        {busy ? "Deleting..." : holding ? "Keep holding..." : "Hold to delete account"}
      </span>
    </button>
  );
}

export function AccountScreen({
  onBack,
  onNavigatePrivacy,
  onNavigateTerms,
}: AccountScreenProps) {
  const { user, firebaseUser, resetProgress, deleteAccount } = useStore();

  const [copiedId, setCopiedId] = useState(false);

  // Destructive confirmation modals
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const userDisplayName = user?.name || firebaseUser?.displayName || "Account User";
  const userEmail = firebaseUser?.email || user?.email || "No email connected";
  // Only genuine email addresses become mailto: links (guests have no email).
  const userEmailMailto = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)
    ? `mailto:${userEmail}`
    : null;
  const userId = firebaseUser?.uid || user?.id || user?.userId || "—";

  // Provider detection
  const providerId = firebaseUser?.providerData?.[0]?.providerId || "password";
  const providerLabel =
    providerId === "google.com"
      ? "Google Account"
      : providerId === "password"
      ? "Email & Password"
      : providerId === "anonymous"
      ? "Anonymous Guest"
      : providerId;

  // Metadata timestamps
  const creationTime = firebaseUser?.metadata?.creationTime
    ? new Date(firebaseUser.metadata.creationTime).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

  const lastSignInTime = firebaseUser?.metadata?.lastSignInTime
    ? new Date(firebaseUser.metadata.lastSignInTime).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "Active now";

  const handleCopyId = () => {
    if (!userId || userId === "—") return;
    navigator.clipboard.writeText(userId);
    setCopiedId(true);
    toast.success("Account ID copied to clipboard");
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleExportData = () => {
    try {
      const currentState = useStore.getState();
      const exportPayload = {
        app: "OneDay",
        version: "1.0",
        exportedAt: new Date().toISOString(),
        account: {
          id: userId,
          email: userEmail,
          provider: providerLabel,
          createdAt: creationTime,
          lastSignIn: lastSignInTime,
        },
        profile: {
          name: userDisplayName,
          level: user?.level || 1,
          xp: user?.xp || 0,
          streak: user?.currentStreak ?? user?.streak ?? 0,
          equippedTitle: user?.equippedTitle || null,
          hobbies: user?.hobbies || [],
          favouriteSports: user?.favouriteSports || (user as any)?.favorite_sports || [],
          reasonForJoining: user?.reasonForJoining || user?.whyOneday || user?.why_oneday || "",
        },
        habits: currentState.habits || [],
      };

      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(exportPayload, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute(
        "download",
        `oneday-account-export-${new Date().toISOString().split("T")[0]}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      toast.success("Account data exported successfully.");
    } catch (err: any) {
      console.error("Export data failed:", err);
      toast.error("Failed to export data.");
    }
  };

  const handleSignOutConfirm = async () => {
    try {
      await signOut(auth);
      clearClientSessionStorage();
      quoteService.clearCache();
      setConfirmSignOut(false);
      toast.success("Successfully signed out.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to sign out.");
    }
  };

  const handleResetConfirm = async () => {
    try {
      setResetting(true);
      await resetProgress();
      setConfirmReset(false);
      toast.success("Progress reset successfully.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to reset progress.");
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteAccountConfirm = async () => {
    const deletedUid = firebaseUser?.uid || auth.currentUser?.uid || null;
    try {
      setDeleting(true);
      await deleteAccount();
      clearClientSessionStorage();
      quoteService.clearCache();
      if (deletedUid && typeof localStorage !== "undefined") {
        localStorage.removeItem(getOfflineQueueStorageKey(deletedUid));
      }
      if (typeof sessionStorage !== "undefined") sessionStorage.clear();
      await signOut(auth);
      setConfirmDelete(false);
      toast.success("Account deleted successfully.");
    } catch (e: any) {
      const msg =
        e?.code === "auth/requires-recent-login"
          ? "Please sign out and sign in again to confirm permanent account deletion."
          : e?.message || "Failed to delete account.";
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const rowClass =
    "flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-200 ease-out hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent";

  const iconBox = "flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line";

  const modalCard =
    "relative z-10 w-full max-w-sm space-y-5 rounded-t-sheet border bg-bg p-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-center sm:rounded-sheet sm:pb-7";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="mx-auto max-w-xl space-y-6 px-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6"
    >
      {/* Header */}
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Settings"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-text transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h1 className="text-28 font-heavy text-text">Account</h1>
          <p className="text-14 text-secondary">Identity, sign-in and security.</p>
        </div>
      </header>

      {/* Account identity card */}
      <section className="space-y-4 rounded-card border border-line bg-surface p-5">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-bg">
            {firebaseUser?.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt={`${userDisplayName}'s profile avatar`}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-18 font-heavy text-text" aria-hidden="true">
                {userDisplayName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="truncate text-17 font-heavy text-text">{userDisplayName}</h2>
            {userEmailMailto ? (
              <a
                href={userEmailMailto}
                aria-label={`Email ${userEmail}`}
                className="block max-w-full truncate text-14 text-secondary underline underline-offset-4 transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {userEmail}
              </a>
            ) : (
              <p className="truncate text-14 text-secondary">{userEmail}</p>
            )}
            <p className="inline-flex items-center gap-1.5 text-14 text-secondary">
              <ShieldCheck size={16} aria-hidden="true" className="text-accent" />
              Signed in
            </p>
          </div>
        </div>

        <div className="divide-y divide-line border-t border-line">
          <div className="flex min-h-[48px] items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2 text-14 text-secondary">
              <EnvelopeSimple size={18} aria-hidden="true" />
              Primary email
            </span>
            <span className="break-anywhere max-w-[60%] truncate text-right text-14 text-text">
              {userEmail}
            </span>
          </div>
          <div className="flex min-h-[48px] items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2 text-14 text-secondary">
              <Key size={18} aria-hidden="true" />
              Sign-in provider
            </span>
            <span className="text-14 text-text">{providerLabel}</span>
          </div>
          <div className="flex min-h-[48px] items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2 text-14 text-secondary">
              <Fingerprint size={18} aria-hidden="true" />
              Account ID
            </span>
            <span className="flex items-center gap-2">
              <span className="break-anywhere max-w-[130px] truncate text-14 text-secondary sm:max-w-[200px]">
                {userId}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                aria-label={copiedId ? "Account ID copied" : "Copy account ID"}
                className="flex h-11 w-11 items-center justify-center rounded-control border border-line text-text transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {copiedId ? (
                  <Check size={18} aria-hidden="true" className="text-accent" />
                ) : (
                  <Copy size={18} aria-hidden="true" />
                )}
              </button>
            </span>
          </div>
          <div className="flex min-h-[48px] items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2 text-14 text-secondary">
              <CalendarBlank size={18} aria-hidden="true" />
              Member since
            </span>
            <span className="text-14 text-text">{creationTime}</span>
          </div>
          <div className="flex min-h-[48px] items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2 text-14 text-secondary">
              <Clock size={18} aria-hidden="true" />
              Last active
            </span>
            <span className="text-14 text-text">{lastSignInTime}</span>
          </div>
        </div>
      </section>

      {/* Data and legal */}
      <section className="space-y-2">
        <h2 className="px-1 text-14 font-medium text-secondary">Data and privacy</h2>
        <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          <button type="button" onClick={handleExportData} className={rowClass}>
            <span aria-hidden="true" className={`${iconBox} text-text`}>
              <DownloadSimple size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-15 font-medium text-text">Export my data</span>
              <span className="mt-0.5 block text-14 text-secondary">
                Download a complete JSON export of your OneDay data.
              </span>
            </span>
            <CaretRight size={18} aria-hidden="true" className="shrink-0 text-secondary" />
          </button>
          {onNavigatePrivacy && (
            <button type="button" onClick={onNavigatePrivacy} className={rowClass}>
              <span aria-hidden="true" className={`${iconBox} text-text`}>
                <ShieldCheck size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-15 font-medium text-text">Privacy Policy</span>
                <span className="mt-0.5 block text-14 text-secondary">
                  How OneDay handles and secures your data.
                </span>
              </span>
              <CaretRight size={18} aria-hidden="true" className="shrink-0 text-secondary" />
            </button>
          )}
          {onNavigateTerms && (
            <button type="button" onClick={onNavigateTerms} className={rowClass}>
              <span aria-hidden="true" className={`${iconBox} text-text`}>
                <FileText size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-15 font-medium text-text">Terms & Conditions</span>
                <span className="mt-0.5 block text-14 text-secondary">
                  User guidelines and system terms.
                </span>
              </span>
              <CaretRight size={18} aria-hidden="true" className="shrink-0 text-secondary" />
            </button>
          )}
        </div>
      </section>

      {/* Account actions */}
      <section className="space-y-2">
        <h2 className="px-1 text-14 font-medium text-secondary">Account actions</h2>
        <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          <button type="button" onClick={() => setConfirmSignOut(true)} className={rowClass}>
            <span aria-hidden="true" className={`${iconBox} text-text`}>
              <SignOut size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-15 font-medium text-text">Sign out</span>
              <span className="mt-0.5 block text-14 text-secondary">
                Sign out of this device.
              </span>
            </span>
            <CaretRight size={18} aria-hidden="true" className="shrink-0 text-secondary" />
          </button>
        </div>
      </section>

      {/* Danger zone */}
      <section className="space-y-2">
        <h2 className="px-1 text-14 font-medium text-error">Danger zone</h2>
        <div className="divide-y divide-error/20 overflow-hidden rounded-card border border-error/30 bg-surface">
          <button type="button" onClick={() => setConfirmReset(true)} className={rowClass}>
            <span aria-hidden="true" className={`${iconBox} border-error/30 text-error`}>
              <ArrowCounterClockwise size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-15 font-medium text-error">Reset progress</span>
              <span className="mt-0.5 block text-14 text-secondary">
                Reset your XP, level and streaks. Your account stays.
              </span>
            </span>
            <CaretRight size={18} aria-hidden="true" className="shrink-0 text-error" />
          </button>
          <button type="button" onClick={() => setConfirmDelete(true)} className={rowClass}>
            <span aria-hidden="true" className={`${iconBox} border-error/30 text-error`}>
              <Trash size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-15 font-medium text-error">Delete account</span>
              <span className="mt-0.5 block text-14 text-secondary">
                Permanently delete your account and all data.
              </span>
            </span>
            <CaretRight size={18} aria-hidden="true" className="shrink-0 text-error" />
          </button>
        </div>
      </section>

      {/* MODAL 1: SIGN OUT CONFIRMATION */}
      <AnimatePresence>
        {confirmSignOut && (
          <div className="fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-bg/80 backdrop-blur-md"
              onClick={() => setConfirmSignOut(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="account-signout-title"
              initial={{ opacity: 0, y: "100%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className={`${modalCard} border-line`}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-card border border-line bg-surface text-text">
                <SignOut size={24} aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 id="account-signout-title" className="text-18 font-heavy text-text">
                  Sign out?
                </h3>
                <p className="text-15 text-secondary">
                  You will need to sign in again to open OneDay on this device.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleSignOutConfirm}
                  className="flex h-12 w-full items-center justify-center rounded-control bg-accent px-4 text-15 font-medium text-bg transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Sign out
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(false)}
                  className="flex h-12 w-full items-center justify-center rounded-control border border-line bg-surface px-4 text-15 font-medium text-text transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: RESET PROGRESS CONFIRMATION */}
      <AnimatePresence>
        {confirmReset && (
          <div className="fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-bg/80 backdrop-blur-md"
              onClick={() => {
                if (!resetting) setConfirmReset(false);
              }}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="account-reset-title"
              initial={{ opacity: 0, y: "100%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className={`${modalCard} border-error/30`}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-card border border-error/30 bg-error/10 text-error">
                <Warning size={24} aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 id="account-reset-title" className="text-18 font-heavy text-text">
                  Reset your progress?
                </h3>
                <p className="text-15 text-secondary">
                  This resets your XP, level, streaks and progress to zero. You cannot undo this.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleResetConfirm}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-control border border-error/40 px-4 text-15 font-medium text-error transition-colors hover:bg-error/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:opacity-50"
                >
                  {resetting ? (
                    <>
                      <CircleNotch size={18} aria-hidden="true" className="animate-spin" />
                      Resetting...
                    </>
                  ) : (
                    "Reset progress"
                  )}
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => setConfirmReset(false)}
                  className="flex h-12 w-full items-center justify-center rounded-control border border-line bg-surface px-4 text-15 font-medium text-text transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: DELETE ACCOUNT CONFIRMATION (2 second hold) */}
      <AnimatePresence>
        {confirmDelete && (
          <div className="fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-bg/80 backdrop-blur-md"
              onClick={() => {
                if (!deleting) setConfirmDelete(false);
              }}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="account-delete-title"
              initial={{ opacity: 0, y: "100%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className={`${modalCard} border-error/30`}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-card border border-error/30 bg-error/10 text-error">
                <Trash size={24} aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 id="account-delete-title" className="text-18 font-heavy text-text">
                  Delete your account?
                </h3>
                <p className="text-15 text-secondary">
                  This permanently deletes your OneDay account and all data. You cannot undo this.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <HoldToDeleteButton busy={deleting} onConfirm={handleDeleteAccountConfirm} />
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="flex h-12 w-full items-center justify-center rounded-control border border-line bg-surface px-4 text-15 font-medium text-text transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default AccountScreen;
