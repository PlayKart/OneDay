// src/components/parental/ParentalAccessLock.tsx
//
// Renders the screen that matches a backend parental-access refusal code.
//
// It is used where no snapshot is available: a failed sync or a failed status
// check. Every action here is a real recovery path (retry, sign out, create an
// account). Nothing on this screen grants access.

import React from "react";
import { LogOut, RefreshCw } from "lucide-react";
import { Button } from "../ui/Button";
import { ConsentShell } from "./ConsentShell";
import {
  MissingDobScreen,
  ParentalDeletionPendingScreen,
  ParentalGuestRestrictedScreen,
  ParentalIneligibleScreen,
  ParentalMinorFeaturesDisabledScreen,
  ParentalNotClassifiedScreen,
  ParentalStatusError,
  ParentalVerificationScreen,
} from "./ParentalAccessScreens";
import type { ParentalAccessCode } from "../../types/parental";
import { accessFromParentalCode, PARENTAL_ACCESS_CODES } from "../../utils/parentalAccess";
import { PARENTAL_ACCESS_COPY } from "../../constants/parental";

export interface ParentalAccessLockProps {
  code: ParentalAccessCode;
  onSignOut: () => void;
  onCreateAccount: () => void;
  onRetry: () => void;
  retrying?: boolean;
  /** Optional DOB correction path, used where the session can save a new date. */
  onSaveDob?: (dob: string) => Promise<void>;
}

export function ParentalAccessLock({
  code,
  onSignOut,
  onCreateAccount,
  onRetry,
  retrying,
  onSaveDob,
}: ParentalAccessLockProps) {
  const access = accessFromParentalCode(code);
  const copy =
    PARENTAL_ACCESS_COPY[
      (PARENTAL_ACCESS_CODES as readonly string[]).includes(String(code).toUpperCase())
        ? (String(code).toUpperCase() as ParentalAccessCode)
        : "PARENTAL_ACCESS_CHECK_FAILED"
    ];

  switch (access) {
    case "guest_restricted":
      return (
        <ParentalGuestRestrictedScreen onSignOut={onSignOut} onCreateAccount={onCreateAccount} />
      );
    case "deletion_pending":
      return <ParentalDeletionPendingScreen onSignOut={onSignOut} />;
    case "ineligible":
      return <ParentalIneligibleScreen onSignOut={onSignOut} />;
    case "declined":
      return (
        <ParentalVerificationScreen
          variant="declined"
          onSnapshot={() => onRetry()}
          onSignOut={onSignOut}
        />
      );
    case "minor_features_disabled":
      return <ParentalMinorFeaturesDisabledScreen onSignOut={onSignOut} />;
    case "missing_dob":
      return <MissingDobScreen onSignOut={onSignOut} onSaveDob={onSaveDob} />;
    case "not_classified":
      return (
        <ParentalNotClassifiedScreen
          onSignOut={onSignOut}
          onRetry={onRetry}
          retrying={retrying}
        />
      );
    case "pending":
      return (
        <ConsentShell eyebrow="Guardian approval" title={copy.title} description={copy.description}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Button size="lg" onClick={onRetry} isLoading={retrying} leftIcon={<RefreshCw size={15} />}>
              Refresh status
            </Button>
            <Button size="lg" variant="secondary" onClick={onSignOut} leftIcon={<LogOut size={15} />}>
              Sign out
            </Button>
          </div>
        </ConsentShell>
      );
    case "check_failed":
    default:
      return (
        <ParentalStatusError
          message={copy.description}
          onRetry={onRetry}
          onSignOut={onSignOut}
          retrying={retrying}
        />
      );
  }
}
