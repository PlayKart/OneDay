// src/components/parent/ParentLoginScreen.tsx
//
// Passwordless guardian sign-in. The guardian enters an email, the backend sends
// a single-use login link that expires after 24 hours, and the portal exchanges
// the link's fragment token on arrival (see useParentSession).

import React, { useState } from "react";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { ParentShell } from "./ParentShell";
import { PARENT_LOGIN_LINK_TTL_HOURS } from "../../constants/parental";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ParentLoginScreen({
  onSendLink,
  error,
  expired,
  initialEmail,
}: {
  onSendLink: (email: string) => Promise<{ sent: boolean; message?: string }>;
  error?: string | null;
  expired?: boolean;
  initialEmail?: string | null;
}) {
  const [email, setEmail] = useState(initialEmail || "");
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const invalid = touched && !EMAIL_PATTERN.test(email.trim());

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    setLocalError(null);
    if (!EMAIL_PATTERN.test(email.trim())) return;
    setSending(true);
    try {
      await onSendLink(email.trim());
      setSentTo(email.trim());
    } catch {
      // The hook already recorded a friendly message.
    } finally {
      setSending(false);
    }
  };

  return (
    <ParentShell
      title="Sign in as a parent"
      subtitle="Use your email to get a one-time sign-in link. Your child's sign-in is never used here."
      maxWidth="max-w-md"
    >
      {sentTo ? (
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-13 text-secondary">Link sent</p>
            <h1 className="text-28 font-semibold leading-tight text-text">Check your email</h1>
            <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
              We sent a sign-in link to <span className="text-text font-medium">{sentTo}</span>.
              It works once and expires in {PARENT_LOGIN_LINK_TTL_HOURS} hours.
            </p>
            <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
              If it does not appear in a minute, check your spam folder. Use only the link from this
              request. An older link will be rejected.
            </p>
          </div>
          <Button variant="secondary" fullWidth onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          {(expired || error) && (
            <p
              role="alert"
              className="rounded-control border border-error/40 bg-surface px-4 py-3 text-15 text-error"
            >
              {error || "Your sign-in expired. Request a new sign-in link."}
            </p>
          )}

          <div className="rounded-card border border-line bg-surface p-5 space-y-4">
            <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
              Enter the email address that received the invitation. We only send links to
              addresses tied to an active invitation.
            </p>
            <Input
              label="Email address"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onBlur={() => setTouched(true)}
              error={invalid ? "Enter a valid email address, such as you@example.com." : undefined}
            />
            <Button
              type="submit"
              size="lg"
              fullWidth
              isLoading={sending}
            >
              Email me a sign-in link
            </Button>
          </div>

          <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
            Sign-in links work once and expire after {PARENT_LOGIN_LINK_TTL_HOURS} hours. We never
            store them in this browser.
          </p>
        </form>
      )}
    </ParentShell>
  );
}
