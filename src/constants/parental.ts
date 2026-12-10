// src/constants/parental.ts
//
// Copy, limits and options for the parental consent system.
// Kept in one place so the child flow and the parent portal always say the same
// thing about what is collected, what a guardian can see and how to withdraw.

import type { ParentRelationship } from "../types/parental";

/** Minimum age allowed to use OneDay at all. */
export const MINIMUM_AGE = 10;

/** Age of majority. At or above this, no guardian consent is required. */
export const ADULT_AGE = 18;

/**
 * Oldest date of birth the frontend accepts. The backend supports 100 years and
 * remains authoritative — this bound only stops obvious typos in the date input.
 */
export const MAX_SUPPORTED_AGE = 100;

/** Invitations expire 24 hours after they are sent. */
export const INVITATION_TTL_HOURS = 24;

/** Resends allowed per rolling 24 hours. The initial invitation is not a resend. */
export const RESEND_LIMIT_PER_WINDOW = 5;

/** Parent login links expire 24 hours after they are sent. */
export const PARENT_LOGIN_LINK_TTL_HOURS = 24;

/** Rolling time window used for the resend allowance. */
export const RESEND_WINDOW_HOURS = 24;

export const RELATIONSHIP_OPTIONS: Array<{
  id: ParentRelationship;
  label: string;
  description: string;
}> = [
  {
    id: "parent",
    label: "Parent",
    description: "I am the child's parent.",
  },
  {
    id: "legal_guardian",
    label: "Legal guardian",
    description: "I am the child's court-appointed legal guardian.",
  },
  {
    id: "authorised_guardian",
    label: "Other legally authorised guardian",
    description: "I am legally authorised to act for this child.",
  },
];

export function getRelationshipLabel(id: string | null | undefined): string {
  return RELATIONSHIP_OPTIONS.find((option) => option.id === id)?.label || "Guardian";
}

export interface ConsentNoticeSection {
  id: string;
  title: string;
  body: string;
}

/**
 * The consent notice a guardian reads before approving. It explains why consent
 * is needed, what is processed, what the parent can and cannot see, and how to
 * withdraw or delete — in plain language, without marketing claims.
 */
export const CONSENT_NOTICE_SECTIONS: ConsentNoticeSection[] = [
  {
    id: "why",
    title: "Why your approval is needed",
    body:
      "OneDay is used by people aged 10 and older. If the person using this account is under 18, we need a parent or legal guardian to approve before the account keeps going. This is how we meet child-privacy rules, and it keeps the decision with an adult who is responsible for them.",
  },
  {
    id: "processes",
    title: "What OneDay processes",
    body:
      "The date of birth used to check age, a display name, optional hobbies and sports, the reason they gave for joining, their habits and daily check-ins, streaks, levels and titles. We also record when the account was created and when it was last used.",
  },
  {
    id: "coach",
    title: "What the AI Coach can access",
    body:
      "The AI Coach receives the messages your child writes in it, plus summary context such as habit names, streak counts and the goals they selected. It does not receive their email address or password, and it never receives anything from this parent portal.",
  },
  {
    id: "manage",
    title: "What you can manage here",
    body:
      "You can see your child's account status and consent status, approve or decline this request, withdraw consent later, ask us to correct data, and ask us to delete the account and its data.",
  },
  {
    id: "cannot_see",
    title: "What you cannot see",
    body:
      "You cannot read AI Coach conversations, private habit notes, or personal content your child wrote for themselves. This portal only shows the progress summary the backend is allowed to share, and it stays hidden if OneDay switches that summary off for this account.",
  },
  {
    id: "withdraw",
    title: "How to withdraw consent",
    body:
      "Open the Parent Dashboard, choose the child, and select Withdraw Consent. Withdrawal takes effect immediately: the account becomes restricted and the deletion process starts. You can also email our privacy team at any time.",
  },
  {
    id: "deletion",
    title: "How account deletion works",
    body:
      "When you request deletion we start a removal process covering profile data, habits, check-ins and coaching history. Some records — such as proof that consent was given, or records we are legally required to keep — may be retained for the period the law requires. We only report the deletion as complete once the backend confirms it.",
  },
];

/** Plain-language summary used on the child-facing consent screen. */
export const CHILD_CONSENT_EXPLAINER = [
  {
    title: "Why we need a grown-up",
    body: "OneDay is for people 10 and older. Because you are under 18, a parent or guardian has to say yes before you can keep going.",
  },
  {
    title: "What we share with them",
    body: "Your account status, your streak and habit progress summary, and whether consent is approved. That is all.",
  },
  {
    title: "What stays private",
    body: "Your AI Coach chats and any private notes you write stay private. Your guardian cannot open them.",
  },
  {
    title: "You can change your mind",
    body: "Your guardian can withdraw approval later, which pauses the account. You can ask them, or contact support, at any time.",
  },
] as const;

/** Backend feature keys the child app checks before mounting a screen. */
export const PARENTAL_FEATURE_KEYS = {
  habits: "habits",
  coach: "ai_coach",
  share: "share_card",
  progression: "progression",
} as const;

/** Friendly copy for backend error codes returned by the consent endpoints. */
export const CONSENT_ERROR_COPY: Record<string, string> = {
  RESEND_LIMIT_REACHED:
    "You have reached the limit of 5 invitations in 24 hours. Try again once the window resets.",
  NO_PENDING_CONSENT_REQUEST:
    "There is no pending consent request to resend.",
  INVITATION_EXPIRED: "This invitation has expired. Send a new one to continue.",
  INVITATION_ALREADY_DECIDED: "A decision has already been recorded for this invitation.",
  CONSENT_ALREADY_APPROVED: "Consent is already approved for this account.",
  INVALID_GUARDIAN_EMAIL: "Enter a valid email address for your parent or guardian.",
  GUARDIAN_EMAIL_REQUIRED: "A parent or guardian email is required.",
  GUARDIAN_NAME_REQUIRED: "Enter your parent or guardian's full name.",
  RELATIONSHIP_REQUIRED: "Choose how this guardian is related to you.",
  PARENT_SESSION_EXPIRED: "Your parent session has expired. Request a new sign-in link.",
  PARENT_SESSION_REVOKED: "This parent session is no longer valid. Sign in again.",
  FORBIDDEN: "This account is not authorised to view that child.",
  LOGIN_LINK_EXPIRED: "That sign-in link has expired. Request a new one.",
  LOGIN_LINK_USED: "That sign-in link has already been used. Request a new one.",
  INVITATION_INVALID: "That invitation link is not valid. Ask your child to send a new one.",
  CSRF_TOKEN_INVALID: "Your security check expired. Reload the page and try again.",
  CSRF_TOKEN_MISSING: "Your security check expired. Reload the page and try again.",
  PARENT_PROGRESS_SUMMARY_DISABLED:
    "Progress sharing is turned off for this account right now.",
  RATE_LIMITED: "Too many attempts. Please wait a moment and try again.",
};
