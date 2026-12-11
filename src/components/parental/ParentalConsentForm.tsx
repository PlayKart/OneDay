// src/components/parental/ParentalConsentForm.tsx
//
// The child-facing consent screen.
//
// It collects the guardian's name, email and relationship and explains, in plain
// language, what is processed, what the AI Coach can see, what a guardian can
// manage, what they cannot see, and how consent is withdrawn. Nothing is
// preselected, and there is deliberately no checkbox: this screen only *requests*
// approval. The guardian gives the actual approval from their own portal.

import React, { useState } from "react";
import { ArrowRight, ChevronDown, Mail, User, Users } from "lucide-react";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { ConsentCard, ConsentError } from "./ConsentShell";
import { RELATIONSHIP_OPTIONS, CHILD_CONSENT_EXPLAINER, CONSENT_NOTICE_SECTIONS } from "../../constants/parental";
import type { ConsentRequestInput, ParentRelationship } from "../../types/parental";
import { cn } from "../../lib/utils";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface ParentalConsentFormProps {
  onSubmit: (input: ConsentRequestInput) => void | Promise<void>;
  submitting?: boolean;
  error?: string | null;
  initialGuardianName?: string;
  initialGuardianEmail?: string;
}

export function ParentalConsentForm({
  onSubmit,
  submitting = false,
  error,
  initialGuardianName = "",
  initialGuardianEmail = "",
}: ParentalConsentFormProps) {
  const [guardianName, setGuardianName] = useState(initialGuardianName);
  const [guardianEmail, setGuardianEmail] = useState(initialGuardianEmail);
  const [relationship, setRelationship] = useState<ParentRelationship | "">("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [noticeOpen, setNoticeOpen] = useState(false);

  const nameError =
    touched.guardianName && guardianName.trim().length < 2
      ? "Enter your guardian's full name."
      : null;
  const emailError =
    touched.guardianEmail && !EMAIL_PATTERN.test(guardianEmail.trim())
      ? "Enter a valid email address."
      : null;
  const relationshipError =
    touched.relationship && !relationship ? "Choose how this guardian is related to you." : null;

  const isValid =
    guardianName.trim().length >= 2 &&
    EMAIL_PATTERN.test(guardianEmail.trim()) &&
    Boolean(relationship);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched({ guardianName: true, guardianEmail: true, relationship: true });
    if (!isValid || !relationship) return;
    void onSubmit({
      guardianName: guardianName.trim(),
      guardianEmail: guardianEmail.trim(),
      relationship,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {CHILD_CONSENT_EXPLAINER.map((item) => (
          <ConsentCard key={item.title} className="text-[13px]">
            <p className="text-xs font-bold uppercase tracking-wider text-white mb-1.5">
              {item.title}
            </p>
            <p className="text-neutral-400 leading-relaxed">{item.body}</p>
          </ConsentCard>
        ))}
      </div>

      <div className="space-y-4 rounded-2xl border border-[#292929] bg-[#111111] p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-bold text-white">Who should approve this?</h2>
          <p className="text-xs text-neutral-500 mt-1">
            We email them a private link. They approve from their own dashboard — you never see
            their link.
          </p>
        </div>

        <Input
          label="Parent or guardian full name"
          placeholder="e.g. Jordan Ellis"
          value={guardianName}
          onChange={(event) => setGuardianName(event.target.value)}
          onBlur={() => setTouched((prev) => ({ ...prev, guardianName: true }))}
          error={nameError || undefined}
          leftIcon={<User size={15} />}
          autoComplete="name"
          maxLength={120}
        />

        <Input
          label="Parent or guardian email"
          type="email"
          inputMode="email"
          placeholder="guardian@example.com"
          value={guardianEmail}
          onChange={(event) => setGuardianEmail(event.target.value)}
          onBlur={() => setTouched((prev) => ({ ...prev, guardianEmail: true }))}
          error={emailError || undefined}
          leftIcon={<Mail size={15} />}
          autoComplete="email"
          maxLength={160}
        />

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-neutral-300 tracking-tight mb-1.5 flex items-center gap-1.5">
            <Users size={14} /> Relationship to you
          </legend>
          <div className="space-y-2" role="radiogroup" aria-label="Relationship to child">
            {RELATIONSHIP_OPTIONS.map((option) => {
              const selected = relationship === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setRelationship(option.id);
                    setTouched((prev) => ({ ...prev, relationship: true }));
                  }}
                  className={cn(
                    "w-full text-left rounded-xl border px-4 py-3 transition-all cursor-pointer min-h-[56px]",
                    selected
                      ? "border-white/40 bg-white/[0.07]"
                      : "border-[#292929] bg-[#0d0d0d] hover:border-[#3a3a3a]"
                  )}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span>
                      <span className="block text-[13px] font-semibold text-white">
                        {option.label}
                      </span>
                      <span className="block text-[11px] text-neutral-500 mt-0.5">
                        {option.description}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-4 w-4 shrink-0 rounded-full border transition-all",
                        selected ? "border-white bg-white" : "border-neutral-600"
                      )}
                    />
                  </span>
                </button>
              );
            })}
          </div>
          {relationshipError && (
            <p role="alert" className="text-xs text-rose-400 font-medium pt-1">
              {relationshipError}
            </p>
          )}
        </fieldset>
      </div>

      <ConsentCard className="bg-[#0d0d0d]">
        <button
          type="button"
          onClick={() => setNoticeOpen((open) => !open)}
          aria-expanded={noticeOpen}
          className="flex w-full items-center justify-between gap-3 text-left cursor-pointer"
        >
          <span>
            <span className="block text-[13px] font-semibold text-white">
              What you are asking them to approve
            </span>
            <span className="block text-[11px] text-neutral-500 mt-0.5">
              The same notice your guardian will read before deciding.
            </span>
          </span>
          <ChevronDown
            size={16}
            className={cn("shrink-0 text-neutral-500 transition-transform", noticeOpen && "rotate-180")}
          />
        </button>

        {noticeOpen && (
          <div className="mt-4 space-y-4 border-t border-white/5 pt-4">
            {CONSENT_NOTICE_SECTIONS.map((section) => (
              <section key={section.id} className="space-y-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                  {section.title}
                </h3>
                <p className="text-[13px] text-neutral-400 leading-relaxed">{section.body}</p>
              </section>
            ))}
          </div>
        )}
      </ConsentCard>

      <ConsentError>{error}</ConsentError>

      <div className="space-y-2">
        <Button type="submit" size="lg" fullWidth isLoading={submitting} rightIcon={<ArrowRight size={16} />}>
          Send approval request
        </Button>
        <p className="text-[11px] text-neutral-600 text-center leading-relaxed">
          Nothing is shared with your guardian until they approve. You can keep this screen open
          and refresh to check.
        </p>
      </div>
    </form>
  );
}
