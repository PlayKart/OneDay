import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "./ui/Button";
import { GUEST_CONFIRM_MESSAGE } from "../services/signOutService";
import {
  useSignOutPromptStore,
  runSignOutAndNotify,
} from "../store/signOutPromptStore";

/**
 * Global guest sign-out confirmation. Mounted once at the app root so every
 * screen, including parental and loading/error screens, uses the same dialog.
 */
export function SignOutConfirmHost() {
  const guestPromptOpen = useSignOutPromptStore((state) => state.guestPromptOpen);
  const busy = useSignOutPromptStore((state) => state.busy);
  const closeGuestPrompt = useSignOutPromptStore((state) => state.closeGuestPrompt);
  const setBusy = useSignOutPromptStore((state) => state.setBusy);

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await runSignOutAndNotify();
    } finally {
      setBusy(false);
      closeGuestPrompt();
    }
  };

  return (
    <AnimatePresence>
      {guestPromptOpen && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center p-4 sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-bg/80 backdrop-blur-md"
            onClick={() => {
              if (!busy) closeGuestPrompt();
            }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guest-sign-out-title"
            initial={{ opacity: 0, y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "100%" }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="relative z-10 w-full max-w-sm space-y-5 rounded-t-sheet border border-line bg-bg p-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-center sm:rounded-sheet sm:pb-7"
          >
            <div className="space-y-1.5">
              <h3 id="guest-sign-out-title" className="text-18 font-heavy text-text">
                Sign out?
              </h3>
              <p className="text-15 text-secondary">{GUEST_CONFIRM_MESSAGE}</p>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <Button
                variant="primary"
                size="md"
                fullWidth
                disabled={busy}
                isLoading={busy}
                onClick={handleConfirm}
              >
                Sign out
              </Button>
              <Button
                variant="outline"
                size="md"
                fullWidth
                disabled={busy}
                onClick={closeGuestPrompt}
              >
                Cancel
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
