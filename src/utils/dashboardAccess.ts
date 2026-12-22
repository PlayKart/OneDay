// src/utils/dashboardAccess.ts
//
// Single rule for loading dashboard data (habits, achievements, progression,
// level-up, chat sessions).
//
// Dashboard data may load only when both conditions are true:
// 1. The backend has resolved parental access as allowed.
// 2. The backend profile shows that onboarding is complete.
//
// Anything else (unknown access, pending consent, incomplete onboarding)
// stays locked so the app does not send requests the backend will refuse.

import type { User } from "../types";
import { resolveOnboardingStatus } from "./index";

export function isDashboardDataAllowed(
  user: User | null | undefined,
  parentalAccessAllowed: boolean
): boolean {
  if (parentalAccessAllowed !== true) return false;
  if (!user) return false;
  return resolveOnboardingStatus(user) === "complete";
}
