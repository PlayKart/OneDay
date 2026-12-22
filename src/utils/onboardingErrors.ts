// src/utils/onboardingErrors.ts
//
// User-facing messages for onboarding save failures.
//
// A 5xx server error and a network failure get different messages so the user
// knows what went wrong. Both keep the entered name and date of birth on screen
// and never advance the step.

export const ONBOARDING_SERVER_ERROR_MESSAGE =
  "Something went wrong saving your details, try again.";

export const ONBOARDING_NETWORK_ERROR_MESSAGE =
  "We couldn't reach the server. Check your connection and try again.";

export const ONBOARDING_UNKNOWN_ERROR_MESSAGE =
  "We couldn't save your details. Try again.";

function getStatus(error: any): number | undefined {
  const status = error?.status ?? error?.response?.status;
  return typeof status === "number" ? status : undefined;
}

/** True when the request never reached the server (offline, DNS, timeout, CORS). */
export function isOnboardingNetworkError(error: any): boolean {
  if (!error) return false;
  if (error.isNetworkError === true) return true;
  const status = getStatus(error);
  if (status !== undefined) return false;
  if (error.response) return false;
  return true;
}

/** True when the server answered with a 5xx status. */
export function isOnboardingServerError(error: any): boolean {
  const status = getStatus(error);
  return typeof status === "number" && status >= 500;
}

/** Clear retry message for a failed onboarding save. */
export function getOnboardingErrorMessage(error: any): string {
  if (isOnboardingServerError(error)) return ONBOARDING_SERVER_ERROR_MESSAGE;
  if (isOnboardingNetworkError(error)) return ONBOARDING_NETWORK_ERROR_MESSAGE;
  const data = error?.response?.data;
  const serverMessage =
    data?.error?.message ?? data?.error ?? data?.message ?? error?.message;
  if (typeof serverMessage === "string" && serverMessage.trim()) {
    const text = serverMessage.trim();
    if (!/^request failed with status code/i.test(text) && text !== "Network Error") {
      return text;
    }
  }
  return ONBOARDING_UNKNOWN_ERROR_MESSAGE;
}
