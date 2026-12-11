import { BackendAuthCode, isIdentityReviewCode } from "./backendErrors";
import { isParentalAccessCode } from "./parentalAccess";

export const SYNC_UNAVAILABLE_MESSAGE =
  "We couldn't load your account. Check your connection and retry.";

export interface SyncFailureState {
  profileSynced: boolean;
  backendError: string | null;
}

/**
 * Decides how a failed sync affects the app:
 * - identity 409 codes always force the full error screen (account review),
 * - a failure after a successful sync keeps the app mounted (`profileSynced` stays true)
 *   and reports only the non-blocking sync status,
 * - a failed first sync shows the full error screen.
 */
export function resolveSyncFailureState({
  alreadySynced,
  code,
}: {
  alreadySynced: boolean;
  code?: BackendAuthCode;
}): SyncFailureState {
  if (isIdentityReviewCode(code) || isParentalAccessCode(code)) {
    return { profileSynced: false, backendError: code as string };
  }
  if (alreadySynced) {
    return { profileSynced: true, backendError: null };
  }
  return { profileSynced: false, backendError: SYNC_UNAVAILABLE_MESSAGE };
}
