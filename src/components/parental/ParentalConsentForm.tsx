// src/components/parental/ParentalConsentForm.tsx
//
// The child-facing consent screen.
//
// The backend requires only the guardian's email address. The guardian name and
// relationship are optional and are left out of the request when empty. Nothing
// is preselected, and there is deliberately no checkbox: this screen only
// requests approval. The guardian gives the actual approval from their own
// portal.

import React, { useState } from "react";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { ConsentError } from "./ConsentShell";
import {
  RELATIONSHIP_OPTIONS,
  CHILD_CONSENT_EXPLAINER,
  CONSENT_NOTICE_SECTIONS,
} from "../../constants/parental";
import type { ConsentRequestInput, ParentRelationship } from "../../types/parental";
import { guardianEmailDiffers, isGmailAddress } from "../../utils/parentConsent";
import { cn } from "../../lib/utils";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface ParentalConsentFormProps {
  onSubmit: (input: ConsentRequestInput) => void | Promise<void>;
  submitting?: boolean;
  error?: string | null;
  childEmail?: string | null;
  initialGuardianEmail?: string;
  emailLabel?: string;
}

export function ParentalConsentForm({
  onSubmit,
  submitting = false,
  error,
  childEmail,
  initialGuardianEmail = "",
  emailLabel = "Parent or guardian's email",
}: ParentalConsentFormProps) {
  const [guardianEmail, setGuardianEmail] = useState(initialGuardianEmail);
  const [guardianName, setGuardianName] = useState("");
  const [relationship, setRelationship] = useState<ParentRelationship | "">("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [noticeOpen, setNoticeOpen] = useState(false);

  const trimmedEmail = guardianEmail.trim();
  const sameAsChild = !guardianEmailDiffers(trimmedEmail, childEmail);

  const emailError = !touched.guardianEmail
    ? null
    : !EMAIL_PATTERN.test(trimmedEmail)
    ? "Enter a valid email address, such as parent@example.com."
    : !isGmailAddress(trimmedEmail)
    ? "Use an email address that ends with @gmail.com."
    : sameAsChild
    ? "Use a different email from your own."
    : null;

  const isValid =
    EMAIL_PATTERN.test(trimmedEmail) && isGmailAddress(trimmedEmail) && !sameAsChild;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ guardianEmail: true });
    if (!isValid) return;
    void onSubmit({
      guardianEmail: trimmedEmail,
      guardianName: guardianName.trim() || undefined,
      relationship: relationship || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <section className="divide-y divide-line border-y border-line">
        {CHILD_CONSENT_EXPLAINER.map((item) => (
          <div key={item.title} className="py-4 first:pt-0 last:pb-0">
            <p className="text-15 font-medium text-text">{item.title}</p>
            <p className="mt-1 text-15 text-secondary leading-relaxed max-w-[65ch]">{item.body}</p>
          </div>
        ))}
      </section>

      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-17 font-semibold text-text">Which parent should approve this?</h2>
          <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
            Enter your parent or guardian's email address. We email them a private link. They approve from
            their own dashboard, and you never see their link.
          </p>
        </div>

        <Input
          label={emailLabel}
          type="email"
          inputMode="email"
          placeholder="parent@example.com"
          value={guardianEmail}
          onChange={(event) => {
            setGuardianEmail(event.target.value);
          }}
          onBlur={() => setTouched((prev) => ({ ...prev, guardianEmail: true }))}
          error={emailError || undefined}
          autoComplete="email"
          maxLength={160}
        />

        <details className="group rounded-control border border-line bg-bg p-4">
          <summary className="cursor-pointer list-none text-15 text-secondary hover:text-text transition-colors duration-200 ease-out">
            Optional details
          </summary>
          <div className="mt-4 space-y-4">
            <Input
              label="Parent's name (optional)"
              placeholder="Parent's name"
              value={guardianName}
              onChange={(event) => setGuardianName(event.target.value)}
              autoComplete="name"
              maxLength={120}
            />

            <fieldset className="space-y-2">
              <legend className="text-13 font-medium text-text mb-2">
                Relationship to you (optional)
              </legend>
              <div className="space-y-2" role="radiogroup" aria-label="Relationship to you">
                {RELATIONSHIP_OPTIONS.map((option) => {
                  const selected = relationship === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setRelationship(selected ? "" : option.id);
                      }}
                      className={cn(
                        "w-full text-left rounded-control border px-4 py-3 transition-colors duration-200 ease-out cursor-pointer min-h-[56px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                        selected
                          ? "border-accent bg-hover"
                          : "border-line bg-bg hover:bg-hover"
                      )}
                    >
                      <span className="block text-15 font-medium text-text">{option.label}</span>
                      <span className="block text-13 text-secondary mt-0.5">
                        {option.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </details>
      </div>

      <section className="rounded-card border border-line bg-surface p-4">
        <button
          type="button"
          onClick={() => setNoticeOpen((open) => !open)}
          aria-expanded={noticeOpen}
          className="flex w-full items-start justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control"
        >
          <span>
            <span className="block text-15 font-medium text-text">
              What you are asking them to approve
            </span>
            <span className="block text-13 text-secondary mt-0.5">
              The same notice your parent will read before deciding.
            </span>
          </span>
          <span className="shrink-0 text-13 text-secondary">{noticeOpen ? "Hide" : "Show"}</span>
        </button>

        {noticeOpen && (
          <div className="mt-4 space-y-4 border-t border-line pt-4">
            {CONSENT_NOTICE_SECTIONS.map((section) => (
              <section key={section.id} className="space-y-1">
                <h3 className="text-15 font-medium text-text">{section.title}</h3>
                <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">{section.body}</p>
              </section>
            ))}
          </div>
        )}
      </section>

      <ConsentError>{error}</ConsentError>

      <div className="space-y-2">
        <Button type="submit" size="lg" fullWidth isLoading={submitting}>
          Send approval request
        </Button>
        <p className="text-13 text-secondary leading-relaxed max-w-[65ch]">
          Nothing is shared with your parent until they approve. You can keep this screen open
          and refresh to check.
        </p>
      </div>
    </form>
  );
}
