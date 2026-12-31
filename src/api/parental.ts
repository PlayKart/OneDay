// src/api/parental.ts
//
// Child-session parental consent API.
//
// Uses the existing authenticated `apiClient` (Firebase bearer token attached by
// the shared interceptor). Nothing here is cached in the client: every call
// returns the backend's view of the account, which is the only view the UI acts
// on.
//
// Paths come from `parentalEndpoints.ts` and match the backend's mounted routes.

import { apiClient } from "./client";
import { CHILD_PARENTAL_PATHS } from "./parentalEndpoints";
import type { ConsentRequestInput, ParentalConsentSnapshot } from "../types/parental";
import { normalizeParentalSnapshot } from "../utils/parentConsent";
import { CONSENT_ERROR_COPY } from "../constants/parental";

export interface ConsentApiError extends Error {
  status?: number;
  code?: string;
  isNetworkError?: boolean;
}

/** True when the backend route itself is absent or not implemented. */
export function isEndpointMissing(error: any): boolean {
  const status = error?.status ?? error?.response?.status;
  return status === 404 || status === 501;
}

/** Friendly message for a consent API failure. Never echoes raw server text blindly. */
export function getConsentErrorMessage(error: any): string {
  const data = error?.response?.data;
  const rawCode =
    (typeof error?.code === "string" && error.code) ||
    (typeof data?.code === "string" && data.code) ||
    (typeof data?.error?.code === "string" && data.error.code) ||
    (typeof data?.error?.error === "string" && data.error.error) ||
    "";
  const code = rawCode.trim().toUpperCase();
  if (code && CONSENT_ERROR_COPY[code]) return CONSENT_ERROR_COPY[code];

  // If the backend refuses for a reason without fixed copy, show what it says it needs.
  const serverMessage =
    (typeof data?.error?.message === "string" && data.error.message) ||
    (typeof data?.message === "string" && data.message) ||
    (typeof data?.error === "string" && data.error) ||
    "";
  if (code && serverMessage.trim()) return serverMessage.trim();

  const status = error?.status ?? error?.response?.status;
  if (isEndpointMissing(error)) {
    return "We can't check parent approval right now. Try again in a moment.";
  }
  if (status === 429) return CONSENT_ERROR_COPY.RATE_LIMITED;
  if (status === 401) {
    return "Your session ended before this could be saved. Sign in again and retry.";
  }
  if (status === 403) {
    return "This account is not allowed to do that. Sign in again and retry.";
  }
  const message = typeof error?.message === "string" ? error.message.trim() : "";
  if (message && !/^request failed with status code/i.test(message)) return message;
  return "We couldn't complete that request. Check your connection and try again.";
}

async function readSnapshot(promise: Promise<any>): Promise<ParentalConsentSnapshot> {
  const response = await promise;
  const payload = response?.data?.data ?? response?.data;
  const snapshot = normalizeParentalSnapshot(payload);
  if (!snapshot) {
    throw Object.assign(new Error("We got an unexpected answer from OneDay. Try again."), {
      status: 502,
    });
  }
  snapshot.statusCode = response?.status;
  return snapshot;
}

export const parentalApi = {
  /** GET /api/parental-consent/status — the authoritative account consent state. */
  async getStatus(): Promise<ParentalConsentSnapshot> {
    return readSnapshot(apiClient.get(CHILD_PARENTAL_PATHS.status));
  },

  /** POST /api/parental-consent/request — create the guardian invitation. */
  async requestConsent(input: ConsentRequestInput): Promise<ParentalConsentSnapshot> {
    // The backend requires only the guardian email. Name and relationship are
    // optional, so an empty value is left out instead of being sent blank.
    const body: Record<string, string> = {
      guardian_email: input.guardianEmail.trim().toLowerCase(),
    };
    const guardianName = input.guardianName?.trim();
    if (guardianName) body.guardian_full_name = guardianName;
    if (input.relationship) body.guardian_relationship = input.relationship;

    const response = await apiClient.post(CHILD_PARENTAL_PATHS.request, body);
    const payload = response?.data?.data ?? response?.data;
    const snapshot = normalizeParentalSnapshot(payload);
    if (!snapshot) {
      throw Object.assign(new Error("We got an unexpected answer from OneDay. Try again."), {
        status: 502,
      });
    }
    const emailDelivery =
      payload?.emailDelivery && typeof payload.emailDelivery === "object"
        ? payload.emailDelivery
        : payload?.email_delivery && typeof payload.email_delivery === "object"
        ? payload.email_delivery
        : null;
    if (emailDelivery) snapshot.emailDelivery = emailDelivery;
    snapshot.statusCode = response?.status;
    if (payload?.nextStep) snapshot.nextStep = payload.nextStep;
    if (payload?.accessStatus || payload?.access_status) {
      snapshot.accessStatus = payload.accessStatus || payload.access_status;
    }
    const outerResponseStatus =
      payload?.responseStatus || payload?.response_status || payload?.status;
    if (
      typeof outerResponseStatus === "string" &&
      (outerResponseStatus === "success" || outerResponseStatus === "partial")
    ) {
      snapshot.responseStatus = outerResponseStatus;
    }
    return snapshot;
  },

  /** POST /api/parental-consent/resend — the backend enforces the 5/24h limit. */
  async resendInvitation(): Promise<ParentalConsentSnapshot> {
    const response = await apiClient.post(CHILD_PARENTAL_PATHS.resend);
    const payload = response?.data?.data ?? response?.data;
    const snapshot = normalizeParentalSnapshot(payload);
    if (!snapshot) {
      throw Object.assign(new Error("We got an unexpected answer from OneDay. Try again."), {
        status: 502,
      });
    }
    const emailDelivery =
      payload?.emailDelivery && typeof payload.emailDelivery === "object"
        ? payload.emailDelivery
        : payload?.email_delivery && typeof payload.email_delivery === "object"
        ? payload.email_delivery
        : null;
    if (emailDelivery) snapshot.emailDelivery = emailDelivery;
    snapshot.statusCode = response?.status;
    if (payload?.nextStep) snapshot.nextStep = payload.nextStep;
    if (payload?.accessStatus || payload?.access_status) {
      snapshot.accessStatus = payload.accessStatus || payload.access_status;
    }
    const outerResponseStatus2 =
      payload?.responseStatus || payload?.response_status || payload?.status;
    if (
      typeof outerResponseStatus2 === "string" &&
      (outerResponseStatus2 === "success" || outerResponseStatus2 === "partial")
    ) {
      snapshot.responseStatus = outerResponseStatus2;
    }
    return snapshot;
  },

  /**
   * POST /api/parental-consent/deletion-request
   *
   * Records a deletion request for a blocked minor. It deletes nothing and it
   * does not unlock the account. The backend answers 202 the first time and 200
   * with `already_requested` after that.
   */
  async requestDeletion(reason?: string): Promise<{
    alreadyRequested: boolean;
    snapshot: ParentalConsentSnapshot | null;
    statusCode?: number;
  }> {
    const body: Record<string, string> = {};
    const cleanReason = reason?.trim();
    if (cleanReason) body.reason = cleanReason;

    const response = await apiClient.post(CHILD_PARENTAL_PATHS.deletionRequest, body);
    const payload = response?.data?.data ?? response?.data;
    const snapshot = normalizeParentalSnapshot(payload);
    if (snapshot) {
      snapshot.statusCode = response?.status;
    }

    const deletion = payload?.deletion;
    const status =
      typeof payload?.status === "string" ? payload.status.trim().toLowerCase() : "";
    return {
      alreadyRequested:
        deletion?.alreadyRequested === true ||
        deletion?.already_requested === true ||
        status === "already_requested",
      snapshot,
      statusCode: response?.status,
    };
  },

  /**
   * Re-read the authoritative status. Used where the portal used to poll a
   * separate consent-status route: the backend exposes one status endpoint.
   */
  async getConsentStatus(): Promise<ParentalConsentSnapshot> {
    return this.getStatus();
  },
};
