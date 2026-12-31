// src/components/SyncStatusBadge.tsx

import React from "react";
import { syncService, SyncState } from "../services/syncService";
import {
  CircleNotch,
  WarningCircle,
} from "@phosphor-icons/react";

interface SyncStatusBadgeProps {
  className?: string;
  showAlways?: boolean;
}

export function SyncStatusBadge({ className = "", showAlways = false }: SyncStatusBadgeProps) {
  const [syncState, setSyncState] = React.useState<SyncState>(syncService.getState());

  React.useEffect(() => {
    const unsubscribe = syncService.subscribe((newState) => {
      setSyncState(newState);
    });
    return unsubscribe;
  }, []);

  const { status, pendingCount } = syncState;

  // Only surface actionable status by default; idle/success stay quiet.
  if (!showAlways && (status === 'idle' || status === 'success')) {
    return null;
  }

  const canRetry = status === 'error' || status === 'offline';

  const handleManualRetry = () => {
    if (canRetry) {
      syncService.syncUserData(true).catch((e) => console.warn("Manual retry failed:", e));
    }
  };

  const label =
    status === 'syncing'
      ? "Syncing"
      : status === 'retrying'
        ? "Couldn't sync. Retrying."
        : status === 'offline'
          ? pendingCount > 0
            ? `Offline. ${pendingCount} ${pendingCount === 1 ? "change" : "changes"} will retry.`
            : "Offline. Changes will retry."
          : status === 'error'
            ? "Sync failed. Tap to retry."
            : "Synced";

  const content = (
    <>
      {status === 'syncing' && (
        <CircleNotch size={14} weight="regular" className="shrink-0 animate-spin" aria-hidden="true" />
      )}
      {(status === 'retrying' || status === 'offline' || status === 'error') && (
        <WarningCircle
          size={14}
          weight="regular"
          className={`shrink-0 ${status === 'error' ? "text-error" : "text-secondary"}`}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </>
  );

  const classes = `inline-flex items-center gap-1.5 rounded-full border bg-surface px-3 py-1 text-13 ${
    status === 'error' ? "border-error/40 text-error" : "border-line text-secondary"
  } ${canRetry ? "cursor-pointer" : ""} ${className}`;

  if (canRetry) {
    return (
      <button type="button" onClick={handleManualRetry} className={classes}>
        {content}
      </button>
    );
  }

  return (
    <div role="status" className={classes}>
      {content}
    </div>
  );
}
