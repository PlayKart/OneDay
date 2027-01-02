import { create } from "zustand";
import toast from "react-hot-toast";
import { isGuestSession, performSignOut } from "../services/signOutService";

interface SignOutPromptState {
  guestPromptOpen: boolean;
  busy: boolean;
  openGuestPrompt: () => void;
  closeGuestPrompt: () => void;
  setBusy: (busy: boolean) => void;
}

export const useSignOutPromptStore = create<SignOutPromptState>((set) => ({
  guestPromptOpen: false,
  busy: false,
  openGuestPrompt: () => set({ guestPromptOpen: true }),
  closeGuestPrompt: () => set({ guestPromptOpen: false }),
  setBusy: (busy) => set({ busy }),
}));

/**
 * Run the real sign-out and show success only after the device has signed out.
 */
export async function runSignOutAndNotify(): Promise<boolean> {
  const { backendConfirmed } = await performSignOut();
  toast.success(backendConfirmed ? "Signed out." : "Signed out on this device.");
  return backendConfirmed;
}

/**
 * Every Sign out button calls this. A guest gets a confirmation first because
 * a guest account cannot be recovered after sign-out.
 */
export function requestSignOut(): void {
  if (isGuestSession()) {
    useSignOutPromptStore.getState().openGuestPrompt();
    return;
  }
  void runSignOutAndNotify();
}
