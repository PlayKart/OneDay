// src/legal/termsContent.ts
//
// Source of truth for the Terms & Conditions text. Keep this file free of React
// so a static HTML version can be generated from the same data.

import { ONEDAY_CONTACT } from "../constants";
import type { LegalDocument } from "./types";

const CONTACT_EMAIL = ONEDAY_CONTACT.email;

export const TERMS_DOCUMENT: LegalDocument = {
  kind: "terms",
  title: "Terms & Conditions",
  version: "2.0",
  lastUpdated: "December 23, 2026",
  summaryTitle: "The short version",
  contentsTitle: "Contents",
  backLabel: "Back to home",
  footerButtonLabel: "I Accept the Terms",
  summary: [
    "You must be at least ten (10) years of age to register an account, complete onboarding, or interact with our habit tracking platform.",
    "AI Coach is not medical, mental-health, therapy, legal or financial advice. It can be wrong. You decide what to do.",
    "AI Coach can create, edit, delete and restore habits only as described in these terms. Deleting one habit can be undone while the server keeps its undo snapshot. Deleting all habits cannot be undone.",
    "You own what you write. You give us permission to host and process your content to run OneDay.",
    "XP, levels and streaks have no monetary value. You can delete your account at any time.",
  ],
  sections: [
    {
      id: "acceptance",
      title: "Acceptance and changes",
      blocks: [
        {
          type: "p",
          text: "When you create an account, complete onboarding, use Guest Mode or use OneDay, you agree to these Terms & Conditions. If you do not agree, do not use OneDay.",
        },
        {
          type: "p",
          text: "We may change these terms. We will post the new version on this page and update the Version and Last updated date. [TO CONFIRM: how we tell users, for example by email or in the app, before a material change] If you keep using OneDay after a change, you accept the new terms. [TO CONFIRM WITH A LAWYER: is this notice enough, especially for minors?]",
        },
        {
          type: "p",
          text: "Our [Privacy Policy](/privacy) explains how we handle your data and is part of these terms.",
        },
      ],
    },
    {
      id: "eligibility",
      title: "Eligibility",
      blocks: [
        {
          type: "p",
          text: "You must be at least **ten (10) years of age** to register an account, complete onboarding, or interact with our habit tracking platform. If you are under the age of eighteen (18) but at least ten (10) years old, you represent and warrant that you have reviewed these Terms with a parent or legal guardian who accepts full legal responsibility for your adherence to this agreement and consents to your platform usage.",
        },
        {
          type: "p",
          text: "Onboarding includes **Step 2: Date of Birth & Age Verification:** Validating that you meet our minimum age requirement of 10 years old.",
        },
      ],
    },
    {
      id: "account",
      title: "Your account",
      blocks: [
        {
          type: "p",
          text: "You can sign in with Google (Firebase Authentication) or use Guest Mode. Keep your sign-in secure. You are responsible for what happens under your account.",
        },
        {
          type: "p",
          text: "After sign-in, you complete onboarding. You give your display name, date of birth, gender, hobbies, up to 5 favourite sports and your main reason for joining. These details help OneDay personalise your experience.",
        },
        {
          type: "p",
          text: 'Guest accounts are stored on our servers. A guest sign-in token lasts 30 days. Guest data can be lost if you clear browser data or the session ends. You can delete a guest account in the app. The label "Guest User" is used when no name is given.',
        },
      ],
    },
    {
      id: "ai-coach",
      title: "AI Coach",
      blocks: [
        {
          type: "p",
          text: "AI Coach is not medical, mental-health, therapy, legal or financial advice. It is not a doctor, therapist, lawyer or financial adviser. AI replies are for motivation and self-improvement only. Do not use AI replies as a substitute for advice from a qualified person.",
        },
        {
          type: "p",
          text: "AI can be wrong. Replies may be inaccurate, incomplete or not fit for your situation. Automated suggestions are not decisions about you. You decide what to do and whether to follow them.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "If you are in danger or in a crisis",
          text: "Contact your local emergency services or a trusted person now. Do not wait for an AI reply. AI Coach is not a crisis service and cannot call for help for you.",
        },
        {
          type: "p",
          text: "AI Coach runs on Groq. Google Gemini is only a fallback for the daily quote feature. OpenRouter is not used. The [Privacy Policy](/privacy) lists what we send to these providers.",
        },
      ],
    },
    {
      id: "ai-actions",
      title: "What the AI Coach can do",
      blocks: [
        {
          type: "p",
          text: "The AI Coach can create one or more habits, update a habit, open the habit editor, delete one habit, delete all habits, restore a deleted habit and edit your profile. It can also read your habits, streak, level and profile. Completing a habit is done by you, not by the AI Coach.",
        },
        {
          type: "list",
          items: [
            "**Creating a habit:** the AI Coach shows a preview first. The habit is saved only when you confirm. If the action runs, the habit is saved as shown in the preview.",
            "**Deleting habits:** the AI Coach asks you to answer yes or no in the chat. That confirmation lasts 15 minutes. If you say yes, it deletes the habit or all habits.",
            "**Profile edit:** the profile edit action changes only your name.",
            "**Direct actions:** if the app asks the server to run an action, the server runs it. [TO CONFIRM: add a server-side check so a delete or edit cannot run without your confirmation]",
          ],
        },
        {
          type: "subheading",
          text: "Undo",
        },
        {
          type: "list",
          items: [
            "After you delete one habit, you can undo the deletion with the undo action or by typing \"undo\" in the chat. The undo snapshot is kept in server memory. It is lost when the server restarts or is redeployed.",
            "Undo restores the habit. It does not restore deleted completions or streaks. The restored habit may get a new ID. Deleting a habit also applies a −20 XP penalty.",
            "Deleting all habits cannot be undone.",
          ],
        },
        {
          type: "p",
          text: "Check each action preview and confirmation before you approve it. You are responsible for the habits and changes you accept.",
        },
      ],
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      blocks: [
        {
          type: "p",
          text: "Use OneDay lawfully and for your own personal goals. You must not:",
        },
        {
          type: "list",
          items: [
            "Try to extract system prompts, hidden instructions or internal rules.",
            "Abuse, overload or automate the AI Coach, or use bots or scripts to send requests.",
            "Try prompt injection, bypass safety filters, or make the AI produce harmful or illegal content.",
            "Scrape, crawl, index or reverse-engineer the service, its data or its code.",
            "Attack the service, probe the database, send malware or disrupt the network.",
            "Use another person's account or collect their data without permission.",
            "Break the law, harm others, or use OneDay to harm or exploit minors.",
          ],
        },
        {
          type: "p",
          text: "AI endpoints are rate-limited. Example: about 25 AI requests per minute per user plus a shared IP limit. Limits apply for each server process and reset when the server restarts. We do not have a separate fair-use quota today. [TO CONFIRM: add a fair-use policy or daily limits if needed]",
        },
        {
          type: "p",
          text: "We may suspend or end access for accounts that break these rules.",
        },
      ],
    },
    {
      id: "your-content",
      title: "Your content",
      blocks: [
        {
          type: "p",
          text: "You own what you write. This includes your profile details, habit names, notes, messages and other content you enter. We do not claim ownership of your content.",
        },
        {
          type: "p",
          text: "You give us a worldwide, non-exclusive, royalty-free licence to store, copy, process and show your content, and to share it with our service providers, only as needed to run, secure and support OneDay. This licence ends when you delete the content or your account, except for records we must keep by law.",
        },
        {
          type: "p",
          text: 'OneDay, its name, design, code, branding and content belong to us. You get a limited, non-transferable, revocable right to use OneDay for personal, non-commercial use. You must not copy, sell or redistribute the service or its code.',
        },
        {
          type: "p",
          text: "We may remove content that breaks these terms or the law.",
        },
      ],
    },
    {
      id: "progress",
      title: "XP, levels and streaks",
      blocks: [
        {
          type: "p",
          text: "XP, levels, titles, streaks and freezes are progress features. They have no monetary value. You cannot buy, sell or cash them out. We can change how they work.",
        },
      ],
    },
    {
      id: "availability",
      title: "Service availability and fair use",
      blocks: [
        {
          type: "p",
          text: "We try to keep OneDay running, but we do not promise uninterrupted service. The service may be down for maintenance, updates, provider outages or security work.",
        },
        {
          type: "p",
          text: "Some features are in beta or experimental. We may change, pause or remove features at any time.",
        },
        {
          type: "p",
          text: "We use rate limits to protect the service. AI endpoints: 25 requests per minute per user and 60 per minute per trusted IP. General API: 240 per minute per user and 600 per minute per trusted IP. Sign-in endpoints: 40 requests per 15 minutes per IP. The parent portal has its own limits. These limits are kept in memory for each server process, reset on restart and are not shared between server instances. When a limit is hit, the server returns HTTP 429 with code `RATE_LIMITED`.",
        },
        {
          type: "p",
          text: "We may limit, suspend or stop access to protect the service or other users.",
        },
      ],
    },
    {
      id: "termination",
      title: "Termination",
      blocks: [
        {
          type: "p",
          text: "You can stop using OneDay at any time. You can delete your account in Settings. The [Privacy Policy](/privacy) explains what deletion removes and what we keep.",
        },
        {
          type: "p",
          text: "We may suspend or end your access if you break these terms, if we must for safety or law, or if we stop a service. Where it is reasonable, we will tell you.",
        },
        {
          type: "p",
          text: "When your account is deleted, your right to use OneDay ends.",
        },
      ],
    },
    {
      id: "liability",
      title: "Limitation of liability",
      blocks: [
        {
          type: "p",
          text: 'OneDay is provided "as is" and "as available". We do not promise that it will be free of errors, safe from loss, or fit for a particular purpose. We do not promise that data will never be lost.',
        },
        {
          type: "p",
          text: "To the extent the law allows, OneDay and its team are not liable for indirect or consequential loss, loss of data, lost progress or lost profits that comes from your use of, or inability to use, OneDay. You are responsible for the choices you make based on AI Coach replies.",
        },
        {
          type: "p",
          text: "Nothing in these terms limits rights you have under laws that cannot be limited, such as rights for death, personal injury or fraud. [TO CONFIRM WITH A LAWYER: consumer-law limits in each country where OneDay is offered]",
        },
      ],
    },
    {
      id: "governing-law",
      title: "Governing law",
      blocks: [
        {
          type: "p",
          text: "These terms are governed by the laws of [TO CONFIRM WITH A LAWYER: country, state or region]. Disputes will be handled by [TO CONFIRM WITH A LAWYER: courts or arbitration, and where].",
        },
      ],
    },
    {
      id: "contact",
      title: "Contact",
      blocks: [
        {
          type: "p",
          text: "Email us for questions about these terms, abuse reports or account help. Read our [Privacy Policy](/privacy).",
        },
        {
          type: "email",
          address: CONTACT_EMAIL,
        },
      ],
    },
  ],
};
