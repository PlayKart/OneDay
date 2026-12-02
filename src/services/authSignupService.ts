import { apiClient } from "../api/client";
import { getBackendErrorCode } from "../utils/backendErrors";

const signupRequests = new Map<string, Promise<void>>();

export function isSignupRequiredConflict(error: any): boolean {
  return (error?.status ?? error?.response?.status) === 409 && getBackendErrorCode(error) === "SIGNUP_REQUIRED";
}

/** Create the backend account once per Firebase identity, sharing concurrent requests. */
export function signupRequiredAccount(
  uid: string,
  getIdToken: () => Promise<string>,
  signup: (body: { idToken: string }) => Promise<unknown> = (body) =>
    apiClient.post("/api/auth/signup", body, { _skipAuthRetry: true } as any).then(() => undefined),
): Promise<void> {
  const pending = signupRequests.get(uid);
  if (pending) return pending;

  const request = (async () => {
    const idToken = await getIdToken();
    if (!idToken) throw new Error("Unable to retrieve your sign-in token. Please retry.");
    await signup({ idToken });
  })().finally(() => {
    if (signupRequests.get(uid) === request) signupRequests.delete(uid);
  });

  signupRequests.set(uid, request);
  return request;
}
