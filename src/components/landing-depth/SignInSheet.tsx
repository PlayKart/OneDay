// The sign-in sheet from LandingScreen.tsx, copied so the live page stays
// untouched while this prototype is reviewed. The steps, the consent check, the
// messages and the Firebase calls are the same. Two differences: the sheet is
// solid, because this page is brighter behind it, and after sign-in it opens the
// app, which loads the account as it does for a returning user.

import { useEffect, useState } from "react";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { signInWithPopup, GoogleAuthProvider, signInAnonymously } from "firebase/auth";
import { toast, Toaster } from "react-hot-toast";
import { auth } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { colors } from "../ui/tokens";

interface SignInSheetProps {
  open: boolean;
  onClose: () => void;
  onSignedIn: () => void;
}

export default function SignInSheet({ open, onClose, onSignedIn }: SignInSheetProps) {
  const [isChecked, setIsChecked] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIsChecked(false);
    setTermsAccepted(false);
    const root = document.documentElement;
    root.classList.add("ol-modal-open");
    return () => root.classList.remove("ol-modal-open");
  }, [open]);

  const handleGoogleLogin = async () => {
    if (!termsAccepted) {
      toast.error("Agree to the Terms and Privacy Policy first.");
      return;
    }
    if (authLoading) return;

    setAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      const credential = await signInWithPopup(auth, provider);
      if (!credential || !credential.user) {
        throw new Error("No user credential returned from Firebase.");
      }

      localStorage.setItem("oneday_policy_accepted_v1", "true");

      onSignedIn();
    } catch (error: any) {
      console.warn("[AUTH] Google login failed:", error);
      const code = String(error?.code || "");
      if (code === "auth/unauthorized-domain") {
        toast.error("Sign-in isn't available right now. Try again later, or contact support.");
      } else if (code === "auth/popup-blocked") {
        toast.error(
          window.self !== window.top
            ? "The preview frame blocks the sign-in popup. Open the app in its own browser tab, then try again."
            : "Your browser blocked the sign-in popup. Allow popups for this site, then try again."
        );
      } else if (code === "auth/popup-closed-by-user") {
        toast.error("Sign-in was closed before it finished. Try again.");
      } else if (
        code === "auth/operation-not-supported-in-this-environment" ||
        code === "auth/web-storage-unsupported"
      ) {
        toast.error("This browser blocks Google sign-in. Open the app in a normal browser tab and try again.");
      } else if (code === "auth/operation-not-allowed") {
        toast.error("Sign-in isn't available right now. Try again later, or contact support. You can still continue as a guest.");
      } else {
        toast.error("We could not sign you in. Check your connection and try again.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    if (!termsAccepted) {
      toast.error("Agree to the Terms and Privacy Policy first.");
      return;
    }
    if (authLoading) return;

    setAuthLoading(true);
    try {
      const credential = await signInAnonymously(auth);
      if (!credential || !credential.user) {
        throw new Error("No guest user credential returned.");
      }

      localStorage.setItem("oneday_policy_accepted_v1", "true");

      onSignedIn();
    } catch (error: any) {
      console.warn("[Auth] Guest login failed:", error);
      const guestCode = String(error?.code || "");
      const guestMessage = String(error?.message || "");
      if (
        guestCode === "auth/admin-restricted-operation" ||
        guestCode === "auth/operation-not-allowed" ||
        guestMessage.includes("ADMIN_ONLY_OPERATION")
      ) {
        toast.error(
          "Sign-in isn't available right now. Try again later, or contact support. You can still sign in with Google."
        );
      } else if (guestCode === "auth/unauthorized-domain") {
        toast.error("Sign-in isn't available right now. Try again later, or contact support.");
      } else {
        toast.error("We could not start a guest session. Check your connection and try again.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
  <AnimatePresence>
    {open && (
      <div className="ol-firstrun fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="ol-scrim absolute inset-0 backdrop-blur-md"
          onClick={() => {
            if (!authLoading) {
              onClose();
              setTermsAccepted(false);
              setIsChecked(false);
            }
          }}
        />
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Sign in to OneDay"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="relative z-10 w-full sm:max-w-md min-h-[70dvh] sm:min-h-0 sm:max-h-[90dvh] bg-bg border border-line rounded-t-sheet sm:rounded-sheet p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-8 flex flex-col text-left"
        >
          <p className="text-13 text-secondary">OneDay</p>

          {!termsAccepted ? (
            <div className="flex-1 flex flex-col pt-6">
              <h2 className="text-28 font-semibold leading-tight text-text">
                Do you agree to the Terms and Privacy Policy?
              </h2>
              <p className="mt-3 text-15 text-secondary max-w-[65ch]">
                Read both, then tick the box to continue.
              </p>

              <label className="mt-6 flex items-start gap-3 rounded-card border border-line bg-surface p-4 cursor-pointer">
                <input
                  type="checkbox"
                  id="agree-policies"
                  checked={isChecked}
                  onChange={(e) => setIsChecked(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)] transition-transform duration-150 ease-out active:scale-75 cursor-pointer"
                />
                <span className="text-15 text-secondary leading-relaxed">
                  I agree to the{" "}
                  <a href="/terms" className="text-text underline">
                    Terms
                  </a>{" "}
                  and{" "}
                  <a href="/privacy" className="text-text underline">
                    Privacy Policy
                  </a>
                  .
                </span>
              </label>

              <div className="mt-auto pt-8">
                <Button
                  size="lg"
                  fullWidth
                  onClick={() => {
                    if (isChecked) {
                      setTermsAccepted(true);
                    }
                  }}
                  disabled={!isChecked}
                >
                  Agree and continue
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col pt-6">
              <h2 className="text-28 font-semibold leading-tight text-text">
                How do you want to sign in?
              </h2>
              <p className="mt-3 text-15 text-secondary max-w-[65ch]">
                Use a Google account, or continue as a guest.
              </p>

              <div className="mt-auto pt-8 space-y-3">
                <Button
                  size="lg"
                  fullWidth
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  isLoading={authLoading}
                >
                  {authLoading ? "Signing in..." : "Continue with Google"}
                </Button>
                <Button
                  size="lg"
                  fullWidth
                  variant="secondary"
                  onClick={handleGuestLogin}
                  disabled={authLoading}
                  isLoading={authLoading}
                >
                  {authLoading ? "Signing in..." : "Continue as guest"}
                </Button>
                {!authLoading && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={() => setTermsAccepted(false)}
                  >
                    Back
                  </Button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    )}
  </AnimatePresence>
      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: colors.bg,
            color: colors.text,
            border: `1px solid ${colors.line}`,
            fontSize: "14px",
          },
        }}
      />
    </MotionConfig>
  );
}
