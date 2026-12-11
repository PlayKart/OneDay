// src/components/parent/ParentLoginScreen.tsx
//
// Passwordless guardian sign-in. The guardian enters an email, the backend sends
// a single-use login link that expires after 24 hours, and the portal exchanges
// the link's fragment token on arrival (see useParentSession).

import React, { useState } from "react";
import { ArrowRight, Mail, ShieldCheck } from "lucide-react";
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
      title="Guardian sign-in"
      subtitle="A separate, passwordless session for parents and legal guardians. Your child's sign-in is never used here."
      maxWidth="max-w-md"
    >
      {sentTo ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300">
              <Mail size={12} /> Link sent
            </div>
            <h1 className="text-xl font-black tracking-tight">Check your email</h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              We sent a sign-in link to <span className="text-white font-semibold">{sentTo}</span>.
              It works once and expires in {PARENT_LOGIN_LINK_TTL_HOURS} hours.
            </p>
            <p className="text-[11px] text-neutral-600 leading-relaxed">
              If it doesn't appear in a minute, check your spam folder. Only use the link from this
              request — an older link will be rejected.
            </p>
          </div>
          <Button variant="secondary" fullWidth onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          {(expired || error) && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-xs font-medium text-amber-200"
            >
              {error || "Your parent session expired. Request a new sign-in link."}
            </div>
          )}

          <div className="rounded-2xl border border-[#292929] bg-[#111111] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-neutral-400" />
              <p className="text-[13px] text-neutral-400 leading-relaxed">
                Enter the email address that received the consent invitation. We only send links to
                addresses tied to an active invitation.
              </p>
            </div>
            <Input
              label="Guardian email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="guardian@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onBlur={() => setTouched(true)}
              error={invalid ? "Enter a valid email address." : undefined}
              leftIcon={<Mail size={15} />}
            />
            <Button
              type="submit"
              size="lg"
              fullWidth
              isLoading={sending}
              rightIcon={<ArrowRight size={16} />}
            >
              Email me a sign-in link
            </Button>
          </div>

          <p className="text-[11px] text-neutral-600 leading-relaxed text-center">
            Sign-in links are single-use and expire after {PARENT_LOGIN_LINK_TTL_HOURS} hours. We never
            store them in this browser.
          </p>
        </form>
      )}
    </ParentShell>
  );
}
