export type BackendAuthCode = "SIGNUP_REQUIRED" | "IDENTITY_LINK_REQUIRED" | "IDENTITY_CONFLICT";

export function getBackendErrorCode(error: any): string | undefined {
  const data = error?.response?.data;
  const candidates = [
    data?.code,
    data?.error?.code,
    data?.errorCode,
    data?.error_code,
    data?.error?.action,
    typeof data?.error === "string" ? data.error : undefined,
    error?.code,
  ];
  return candidates.find((value) => typeof value === "string")?.toUpperCase();
}

export function getAuthErrorMessage(error: string | null | undefined): string {
  const code = getBackendErrorCode({ code: error?.split(":", 1)[0] });
  switch (code) {
    case "SIGNUP_REQUIRED":
      return "Your sign-in is valid, but your OneDay account needs to be created. Retry to finish account setup.";
    case "IDENTITY_LINK_REQUIRED":
      return "This sign-in belongs to an existing account. Sign in with that account’s original method, then link this identity in Account settings.";
    case "IDENTITY_CONFLICT":
      return "This identity is already linked to another account. Sign out and use the account it belongs to, or contact support.";
    default:
      return error || "We couldn't load your account data. Check your connection and retry.";
  }
}
