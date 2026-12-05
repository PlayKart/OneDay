// src/api/parental.ts
//
// Child-session parental consent API.
//
// Uses the existing authenticated `apiClient` (Firebase bearer token attached by
// the shared interceptor). Nothing here is cached in the client: every call
// returns the backend's view of the account, which is the only view the UI acts
// on.

import { apiClient } from "./client";
import type {
  ConsentRequestInput,
  ParentalConsentSnapshot,
} from "../types/parental";
import { normalizeParentalSnapshot } from "../utils/parentConsent";
import { CONSENT_ERROR_COPY } from "../constants/parental";

export interface ConsentApiError extends Error {
  status?: number;
  code?: string;
  isNetworkError?: boolean;
  isEndpointMissing?: boolean;
}

/**
 * A backend that has not shipped the parental endpoints yet answers 404 (or 501).
 * That is reported explicitly so the UI can degrade instead of inventing a
 * consent decision.
 */
export function isEndpointMissing(error: any): boolean {
  const status = error?.status ?? error?.response?.status;
  return status === 404 || status === 501;
}

/** Friendly message for a consent API failure. Never echoes raw server text blindly. */
export function getConsentErrorMessage(error: any): string {
  const code = typeof error?.code === "string" ? error.code.trim().toUpperCase() : "";
  if (code && CONSENT_ERROR_COPY[code]) return CONSENT_ERROR_COPY[code];

  const status = error?.status ?? error?.response?.status;
  if (isEndpointMissing(error)) {
    return "Parental approval isn't available from our servers right now. Please try again in a moment.";
  }
  if (status === 429) return CONSENT_ERROR_COPY.RATE_LIMITED;
  if (status === 401 || status === 403) {
    return "Your session ended before this could be saved. Sign in again and retry.";
  }
  const message = typeof error?.message === "string" ? error.message.trim() : "";
  if (message && !/^request failed with status code/i.test(message)) return message;
  return "We couldn't complete that request. Check your connection and try again.";
}

async function readSnapshot(promise: Promise<any>): Promise<ParentalConsentSnapshot> {
  const response = await promise;
  const snapshot = normalizeParentalSnapshot(response?.data);
  if (!snapshot) {
    throw Object.assign(new Error("The server returned an unexpected parental consent response."), {
      status: 502,
    });
  }
  return snapshot;
}

export const parentalApi = {
  /** GET /api/parental/status — the authoritative account consent state. */
  async getStatus(): Promise<ParentalConsentSnapshot> {
    return readSnapshot(apiClient.get("/api/parental/status"));
  },

  /** POST /api/parental/consent/request — create the guardian invitation. */
  async requestConsent(input: ConsentRequestInput): Promise<ParentalConsentSnapshot> {
    return readSnapshot(
      apiClient.post("/api/parental/consent/request", {
        guardianName: input.guardianName.trim(),
        guardian_name: input.guardianName.trim(),
        guardianEmail: input.guardianEmail.trim().toLowerCase(),
        guardian_email: input.guardianEmail.trim().toLowerCase(),
        relationship: input.relationship,
      })
    );
  },

  /** GET /api/parental/consent/status — poll while waiting for approval. */
  async getConsentStatus(): Promise<ParentalConsentSnapshot> {
    return readSnapshot(apiClient.get("/api/parental/consent/status"));
  },

  /** POST /api/parental/consent/resend — the backend enforces the 5/24h limit. */
  async resendInvitation(): Promise<ParentalConsentSnapshot> {
    return readSnapshot(apiClient.post("/api/parental/consent/resend", {}));
  },

  /** POST /api/parental/dob — confirm a DOB for an account that is missing one. */
  async confirmDob(dob: string): Promise<ParentalConsentSnapshot> {
    return readSnapshot(
      apiClient.post("/api/parental/dob", { dob, dateOfBirth: dob, date_of_birth: dob })
    );
  },
};
