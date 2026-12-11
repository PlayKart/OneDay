// src/types/parental.ts
//
// Contract types for the OneDay parental consent system.
//
// Every field in here is populated from a backend response. The frontend does
// not derive consent, age classification or eligibility on its own: the backend
// is authoritative for all three, and these types only describe what it sends.

/** Access codes the backend uses to refuse a protected request. */
export type ParentalAccessCode =
  | "PARENTAL_ACCESS_GUEST_RESTRICTED"
  | "PARENTAL_ACCESS_NOT_CLASSIFIED"
  | "PARENTAL_ACCESS_DOB_REQUIRED"
  | "PARENTAL_ACCESS_CONSENT_PENDING"
  | "PARENTAL_ACCESS_INELIGIBLE"
  | "PARENTAL_ACCESS_CONSENT_WITHDRAWN"
  | "PARENTAL_ACCESS_DELETION_PENDING"
  | "PARENTAL_ACCESS_CHECK_FAILED";

/** Next step reported by the child-facing parental consent status endpoint. */
export type ConsentNextStep =
  | "dob"
  | "guardian_details"
  | "await_guardian"
  | "active"
  | "blocked"
  | "none";

/** Age classification reported by the backend. */
export type AgeBand = "under_10" | "minor" | "adult" | "unknown";

/** Consent lifecycle for a child account. */
export type ConsentStatus =
  | "not_required" // adult account, no consent needed
  | "pending" // invitation sent, waiting for guardian
  | "approved" // guardian approved
  | "declined" // guardian declined
  | "withdrawn" // guardian approved, then withdrew
  | "expired" // invitation expired without a decision
  | "missing_dob" // backend cannot classify age until DOB is confirmed
  | "ineligible" // backend reports the account is below the minimum age
  | "unknown";

export type InvitationStatus = "pending" | "approved" | "declined" | "expired" | "revoked";

export type ParentRelationship = "parent" | "legal_guardian" | "authorised_guardian";

export interface ConsentInvitation {
  id: string;
  /** Guardian email as sent by the backend, already masked. */
  parentEmailMasked: string;
  status: InvitationStatus;
  expiresAt: string | null;
  lastSentAt: string | null;
  /** Total invitations sent, including the initial one. */
  sendCount: number;
  /** Resends already used inside the current rolling 24h window. */
  resendCount: number;
  /** Resends still available inside the current rolling 24h window. */
  resendRemaining: number;
  /** Timestamp from which another resend is permitted, as reported by the backend. */
  nextResendAt: string | null;
}

export interface ConsentRecord {
  version: string | null;
  /** Hash of the notice text the guardian reviewed, as reported by the backend. */
  noticeHash?: string | null;
  approvedAt: string | null;
  declinedAt: string | null;
  withdrawnAt: string | null;
}

/** Aggregate, backend-allowlisted progress. Never contains private content. */
export interface ParentProgressSummary {
  enabled: boolean;
  totalHabits: number | null;
  currentStreak: number | null;
  longestStreak: number | null;
  completionsLast7Days: number | null;
  activeDaysLast30Days: number | null;
  lastActiveDate: string | null;
}

export interface ParentAccountOverview {
  childId: string;
  displayName: string;
  accountStatus: "active" | "restricted" | "deletion_pending" | "deleted" | "unknown";
  consentStatus: ConsentStatus;
  createdAt: string | null;
}

export interface DeletionRequest {
  id: string;
  status: "requested" | "processing" | "completed" | "failed";
  requestedAt: string | null;
  completedAt: string | null;
  errorMessage?: string | null;
}

export interface ParentalConsentSnapshot {
  status: ConsentStatus;
  /** Backend-reported consent status (alias of `status`). */
  consentStatus?: ConsentStatus;
  ageBand: AgeBand;
  isMinor: boolean;
  consentRequired: boolean;
  /** Backend-reported next step for the child flow. */
  nextStep?: ConsentNextStep | string | null;
  /** Backend-reported access status for the account. */
  accessStatus?: string | null;
  /** Backend refusal code, when the payload or the error carries one. */
  accessCode?: ParentalAccessCode | string | null;
  /** Guardian details reported by the child consent endpoints, when present. */
  guardian?: Record<string, unknown> | null;
  /** Email delivery result reported by request/resend endpoints. */
  emailDelivery?: { sent: boolean; [key: string]: unknown } | null;
  /** HTTP status captured for request/resend responses. */
  statusCode?: number;
  /**
   * Backend-reported outcome of the request/resend call ("success" or "partial"),
   * kept separate from the consent lifecycle status.
   */
  responseStatus?: "success" | "partial" | string;
  /** Feature keys the backend currently permits for this account. */
  features: Record<string, boolean>;
  invitation: ConsentInvitation | null;
  consent: ConsentRecord | null;
  account: ParentAccountOverview | null;
  progress: ParentProgressSummary | null;
  deletion: DeletionRequest | null;
}

/** Decision the child session resolves to, derived only from the backend snapshot. */
export type ParentalAccess =
  | "allow"
  | "pending"
  | "declined"
  | "missing_dob"
  | "ineligible"
  | "guest_restricted"
  | "not_classified"
  | "deletion_pending"
  | "check_failed"
  | "unavailable";

export interface ParentChildSummary extends ParentAccountOverview {
  progress: ParentProgressSummary | null;
  deletion: DeletionRequest | null;
  consent: ConsentRecord | null;
  /** Only present when the backend includes it in the child payload. */
  invitationId?: string | null;
  /** Hash of the consent notice the backend wants echoed back on a decision. */
  noticeHash?: string | null;
}

/** Consent notice returned by GET /api/parent-portal/children/:childId/consent-notice. */
export interface ParentConsentNotice {
  childId: string | null;
  /** Top-level consent version reported by the backend. */
  consentVersion: string | null;
  /** Top-level notice hash reported by the backend. */
  noticeHash: string | null;
  /** The notice the guardian must read. */
  notice: {
    title: string | null;
    body: string | null;
    version: string | null;
    bodyHash: string | null;
  } | null;
  /** Convenience copies of the notice fields. */
  title: string | null;
  body: string | null;
  /** Whether the backend currently allows approval. */
  approvable: boolean;
  /** Reason approval is blocked, when approvable is false. */
  approvalBlockedReason: string | null;
}

/** Input for POST /api/parent-portal/consent/approve. */
export interface ParentApprovalInput {
  childId: string;
  /** Reported by the backend; an approval without it is refused. */
  consentVersion?: string | null;
  /** Reported by the backend; an approval without it is refused. */
  noticeHash?: string | null;
  /** Guardian allowed the aggregate progress summary. Optional. */
  progressAccess?: boolean;
}

/** Input for POST /api/parent-portal/consent/decline. */
export interface ParentDeclineInput {
  childId: string;
  reason?: string | null;
}

/** Response of POST /api/parent-portal/invitation/exchange. No session. */
export interface ParentInvitationExchange {
  /** The backend reports "sign_in" for a fresh invitation. */
  nextStep: string | null;
  email: string | null;
}

/** Response of POST /api/parent-portal/login/exchange. */
export interface ParentLoginExchange {
  session: ParentSession | null;
  nextStep: string | null;
}

export interface ParentSession {
  parentId: string;
  email: string;
  /** ISO timestamp reported by the backend; never computed locally. */
  expiresAt: string | null;
  verifiedAt: string | null;
}

export interface ConsentRequestInput {
  guardianName: string;
  guardianEmail: string;
  relationship: ParentRelationship;
}
