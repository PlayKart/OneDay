// src/legal/privacyContent.ts
//
// Source of truth for the Privacy Policy text. Keep this file free of React so
// a static HTML version can be generated from the same data.

import { ONEDAY_CONTACT } from "../constants";
import type { LegalDocument } from "./types";

const CONTACT_EMAIL = ONEDAY_CONTACT.email;

export const PRIVACY_DOCUMENT: LegalDocument = {
  kind: "privacy",
  title: "Privacy Policy",
  version: "2.0",
  lastUpdated: "December 23, 2026",
  summaryTitle: "The short version",
  contentsTitle: "Contents",
  backLabel: "Back to home",
  footerButtonLabel: "I Understand",
  summary: [
    "We collect the profile, habit and chat data that you give us. We use it to run OneDay and your AI Coach.",
    "AI Coach runs on Groq. Google Gemini is only a fallback for the daily quote feature. OpenRouter is not used.",
    "Your chats are stored in our database (Supabase, Tokyo). The backend runs on Render (Singapore). The website runs on Vercel. Sign-in uses Firebase/Google.",
    "You can delete a chat and delete your account in the app. You can also ask us to access, correct, export or delete your data.",
    "AI may be wrong. Do not share health, financial or other sensitive details in chat.",
  ],
  sections: [
    {
      id: "who-we-are",
      title: "Who we are",
      blocks: [
        {
          type: "p",
          text: 'OneDay ("we", "our", "us") operates the website and applications designed to assist users in habit tracking, discipline building, and AI productivity coaching. This Privacy Policy details our practices concerning the collection, storage, and processing of personal data for users accessing our services.',
        },
        {
          type: "p",
          text: "This policy explains what data we collect, why we collect it, who can see it, how long we keep it and how you can control it.",
        },
        {
          type: "callout",
          tone: "info",
          text: "**Minimum Age Requirement:** You must be at least **10 years old** to create an account, complete onboarding, or use OneDay. Users between the ages of 10 and 17 must have the knowledge and consent of a parent or legal guardian to participate.",
        },
      ],
    },
    {
      id: "what-we-collect",
      title: "Information we collect",
      blocks: [
        {
          type: "p",
          text: "The table shows the main data we collect, why we collect it, who can see it and how long we keep it.",
        },
        {
          type: "table",
          caption: "Data we collect, why we collect it, who can see it and how long we keep it",
          columns: ["Data", "Why we collect it", "Who can see it", "How long we keep it"],
          rows: [
            [
              "**Profile and onboarding data:** your name, date of birth and calculated age, gender, hobbies, up to 5 favourite sports, your reason for joining and what you want to improve.",
              "To create your profile, check the minimum age, personalise habits and give the AI Coach context.",
              "You; our team; Groq when you use AI Coach (name, age, gender, reason for joining, what to improve, hobbies and sports). Google Gemini does not get these fields.",
              "Until you delete your account, unless we must keep a record by law. [TO CONFIRM: backup retention period]",
            ],
            [
              "**Sign-in data:** your email address, profile picture and sign-in tokens from Firebase Authentication (Google Sign-In).",
              "To sign you in and keep your session secure.",
              "Firebase (Google) and our backend.",
              "Until you delete your account. [TO CONFIRM: the current delete endpoint does not ask Firebase to delete the sign-in record]",
            ],
            [
              '**Guest data:** a guest ID (starts with `guest:`), your name (default "Guest User"), a synthetic email address (`<uid>@oneday.local`) and a guest sign-in token that lasts 30 days.',
              "To let you use OneDay without a Google sign-in.",
              "Our backend and database.",
              "Until you delete the guest account or a parent deletes it. We have no automatic purge job.",
            ],
            [
              "**Habit and progress data:** habits, schedules, notes and purpose, completions, timestamps, XP, level, titles, streaks and freeze status.",
              "To track habits, show progress, calculate XP and give the AI Coach context.",
              "You; our team; Groq when you use AI Coach or ask it to create a habit.",
              "Until you delete your account. Level-up events are saved with a 10-year expiry.",
            ],
            [
              "**AI chats:** messages that you and the AI Coach write, chat titles and chat session records.",
              "To keep your chat history and send context to the AI provider.",
              "You; our team; Groq (the saved messages of the chat are sent with each chat request); Google Gemini only for daily quotes that include a chat session (last 10 messages).",
              "Until you delete the chat or your account. Some server logs contain chat text (see section 10). [TO CONFIRM: log retention]",
            ],
            [
              "**Daily quotes:** quote text, a 10-minute expiry time and the last 20 earlier quote texts that are used to build new quotes.",
              "To show your daily quote.",
              "Our database; Groq; Google Gemini when it is used as fallback.",
              "Rows are not deleted by a cleanup job. They stay until you delete your account. [TO CONFIRM: expiry cleanup]",
            ],
            [
              "**Parent and guardian data:** guardian name, guardian email, child name, consent status, invitation and login tokens, parent session cookies, and a SHA-256 hash of your IP address and browser user-agent for each parent login session.",
              "To send consent emails and run the parent portal.",
              "Our team, database and backend; the Gmail API sends the email when the parent feature is enabled.",
              "Invitation tokens, login tokens and parent sessions expire after 24 hours. Consent and deletion records stay after account deletion. [TO CONFIRM: retention and removal]",
            ],
            [
              "**Server logs:** request method, path without query string, part or all of your public user ID, error details and some operation results. Some logs include chat text (see section 10).",
              "To find errors, check abuse and keep the service reliable.",
              "Our team and our hosting provider (Render or Cloudflare).",
              "[TO CONFIRM: how long Render and Cloudflare keep logs]",
            ],
          ],
        },
      ],
    },
    {
      id: "age-and-youth",
      title: "Age and youth data protection",
      blocks: [
        {
          type: "p",
          text: "Because our platform is accessible to individuals aged 10 and older, we enforce strict safeguards regarding youth data:",
        },
        {
          type: "list",
          items: [
            "**No Commercial Exploitation:** Your Date of Birth, hobbies, sports, and personal disclosures are never sold, rented, or shared with third-party advertisers or data brokers.",
            "**Age-Appropriate Guardrails:** Date of Birth is processed exclusively to calculate age and ensure compliance with our 10+ age requirement.",
            "**Parental Inquiries:** Parents or legal guardians of users under 18 may contact us at any time to review, modify, or request deletion of their child's account and stored metrics.",
          ],
        },
        {
          type: "p",
          text: "We use data for age eligibility: Verifying that users are at least 10 years old and tailoring age-appropriate content boundaries.",
        },
      ],
    },
    {
      id: "ai-coach",
      title: "AI Coach and your chats",
      blocks: [
        {
          type: "p",
          text: "AI Coach runs on Groq. Chat replies, coach actions, chat titles and daily quotes use Groq first. Google Gemini is only a fallback for the daily quote feature. OpenRouter is not used. These providers process the data for us to give you these features.",
        },
        {
          type: "subheading",
          text: "What we send to Groq",
        },
        {
          type: "p",
          text: "**When you send a chat message**, the prompt contains:",
        },
        {
          type: "list",
          items: [
            "Your name, your age (calculated from your date of birth; the date of birth itself is not sent), gender, equipped title, level, XP, current streak, longest streak and freeze status.",
            "Your reason for joining, what you want to improve, favourite sports and hobbies.",
            "Today's scheduled, completed and pending habits: names, difficulty, XP, schedule, habit streak, and notes or purpose.",
            "Today's counts and XP, 7-day completion counts, the chat title, a short summary of earlier messages (about the first 400 characters) and a habit analytics report built from your habits and completions, including habit notes.",
            "The saved messages in the current chat session. When you use Regenerate, we send the last 10 messages.",
          ],
        },
        {
          type: "p",
          text: "Your email address is not put in the prompt text.",
        },
        {
          type: "list",
          items: [
            "**Coach actions:** the intent classifier sends only your current message. A normal reply sends only your message. Creating a habit sends your message and your existing habits (ID, title, difficulty and repeat type).",
            "**Daily quote:** the prompt contains the chosen theme, your improvement focus, the titles of your first 4 active habits, the last 20 earlier quote texts, and, only if a chat session is included, the last 10 chat messages. Your name, sports, hobbies and reason for joining help us pick the theme on our server. They are not in the quote prompt.",
            "**Chat titles:** your first message and the first AI reply, cut to 250 characters each.",
          ],
        },
        {
          type: "subheading",
          text: "Provider terms and data use",
        },
        {
          type: "p",
          text: 'Groq\'s Services Agreement says: "Groq is not permitted to use Inputs or Outputs for training or fine-tuning any AI Model Services or other models, unless explicitly granted permission or instructed by Customer." Groq\'s data page says it does not retain inference data by default, may keep logs for up to 30 days for reliability and abuse checks, and lets customers turn on zero data retention. Read the [Groq Services Agreement](https://console.groq.com/docs/legal/services-agreement) and [Groq data page](https://console.groq.com/docs/your-data) for the current terms. [TO CONFIRM: our Groq data-controls setting]',
        },
        {
          type: "p",
          text: "Google's Gemini API terms depend on the plan. On an unpaid plan, Google uses prompts and responses to improve its products and services, and human reviewers may read them. On a paid plan, Google says it does not use prompts or responses to improve its products. Read the current [Gemini API terms](https://ai.google.dev/gemini-api/terms). [TO CONFIRM: whether our Gemini project uses a paid plan]",
        },
        {
          type: "subheading",
          text: "What the AI Coach remembers",
        },
        {
          type: "p",
          text: "The AI Coach has no long-term memory across different chats. Inside a chat, it uses the saved messages of that chat and a short summary in the prompt. For daily quotes, it also uses up to the last 20 earlier quote texts. A chat stays in our database until you delete it or your account.",
        },
        {
          type: "subheading",
          text: "Delete a chat",
        },
        {
          type: "p",
          text: "You can delete a chat in the app. You can also edit or delete one message. To delete your whole account, see section 7. [TO CONFIRM: deleting a chat removes the chat record, but the saved message rows stay in our database. Fix this before publication.]",
        },
        {
          type: "callout",
          tone: "warning",
          title: "Do not share sensitive details",
          text: "Do not share health, financial or other sensitive details in chat. Do not use AI Coach for medical, mental-health, legal or financial advice. If you are in danger or in a crisis, contact your local emergency services or a trusted person.",
        },
        {
          type: "p",
          text: "**AI may be wrong.** Replies can be wrong, incomplete or out of date. Automated suggestions are not decisions about you. You decide what to do.",
        },
      ],
    },
    {
      id: "service-providers",
      title: "Service providers and where data is stored",
      blocks: [
        {
          type: "p",
          text: "These providers help us run OneDay. They receive data only to provide their part of the service.",
        },
        {
          type: "table",
          caption: "Service providers and the countries where data is stored or processed",
          columns: ["Provider", "What it does", "Where data is stored or processed"],
          rows: [
            [
              "**Supabase**",
              "Database (PostgreSQL) and Auth admin API. App data and chats are stored here.",
              "Japan (Tokyo)",
            ],
            ["**Render**", "Runs the backend API.", "Singapore"],
            [
              "**Vercel**",
              "Hosts the website.",
              "Vercel edge network [TO CONFIRM: region]",
            ],
            [
              "**Cloudflare Workers**",
              "Runs the same backend code when the worker deployment is used.",
              "Cloudflare network [TO CONFIRM: whether this deployment is active]",
            ],
            [
              "**Firebase Authentication (Google)**",
              "Sign-in with Google and checks of sign-in tokens.",
              "Google infrastructure [TO CONFIRM: region]",
            ],
            [
              "**Groq**",
              "AI Coach chat, coach actions, chat titles and daily quotes.",
              "United States (Groq data page)",
            ],
            [
              "**Google Gemini**",
              "Fallback for the daily quote only.",
              "Google infrastructure [TO CONFIRM: region and plan]",
            ],
            [
              "**Gmail API (Google)**",
              "Sends parent and guardian emails when the parent feature is enabled.",
              "Google infrastructure",
            ],
          ],
        },
        {
          type: "p",
          text: "We do not sell your data. We share it only with these providers to run OneDay, or when the law requires it. This list comes from our current code and setup. [TO CONFIRM: check it matches every live deployment]",
        },
      ],
    },
    {
      id: "retention",
      title: "How long we keep data",
      blocks: [
        {
          type: "p",
          text: "We do not have a scheduled cleanup job. Data stays until you delete it, delete your account, or a parent or guardian deletes a child account, unless we must keep it by law. [TO CONFIRM: backup retention and deletion job removal]",
        },
        {
          type: "list",
          items: [
            "**Chats, habits, completions, profile data and daily quote cache:** until you delete your account. Daily quote cache rows have a 10-minute expiry field, but the app does not delete them. They stay until you delete your account.",
            "**Level-up events:** saved with a 10-year expiry.",
            "**Parent invitations, login links and parent sessions:** 24 hours.",
            "**Parent portal cookies:** 24 hours, or sooner when you log out.",
            "**Account deletion records:** we keep one deletion job and a record for each step. Each record has a `retention_until` date set to 30 days after deletion completes. Current code does not delete these rows or backups. [TO CONFIRM: how deletion records and backups are removed]",
            "**Server logs:** [TO CONFIRM: how long log storage keeps these logs]",
            "**Guest accounts:** no automatic purge. They stay until you delete the account or a parent or guardian deletes it.",
          ],
        },
      ],
    },
    {
      id: "delete-account",
      title: "Delete your account",
      blocks: [
        {
          type: "p",
          text: "You can delete your account in Settings. You can also email us. Deleting your account removes app data and database sign-in records, and leaves a minimal deletion record.",
        },
        {
          type: "list",
          items: [
            "**Removed:** habits and habit completions, chats and chat sessions, achievements, daily quote cache, your profile row, hobbies and sports, and your database sign-in record. We also ask Supabase Auth to delete the sign-in identity.",
            "**Kept:** a minimal deletion record with the deletion job and step records and a retention date set to 30 days after deletion completes.",
            "**Child accounts:** a parent or guardian can delete a child account from the parent portal. That process also deletes the Firebase sign-in identity, the Supabase sign-in identity and the app records listed above.",
          ],
        },
        {
          type: "p",
          text: "[TO CONFIRM: the current delete endpoint does not remove the Firebase sign-in record, parent or guardian consent records, legacy notification rows or the deletion records. Confirm these removals or change the deletion flow before publication.]",
        },
      ],
    },
    {
      id: "your-choices",
      title: "Your choices and rights",
      blocks: [
        {
          type: "p",
          text: "Depending on where you live, you may have the right to access, correct, delete or export your data, and to object to or restrict some processing. These rights are not the same in every country. We handle requests under the laws that apply to you. [TO CONFIRM WITH A LAWYER: request process, identity checks and time limits]",
        },
        {
          type: "list",
          items: [
            "**Access and correction:** you can review and update your profile data in Settings.",
            "**Export:** Settings → Export My Data downloads a JSON file with your profile and habits. You can also export one chat session as a Markdown file. [TO CONFIRM: how to reach chat export in the app; there is no export of all chats]",
            "**Deletion:** see section 7. You can delete a chat in the app and delete your account in Settings.",
            "**Contact:** email us to make a request. We answer privacy requests as fast as we can. [TO CONFIRM: response time]",
          ],
        },
        {
          type: "email",
          address: CONTACT_EMAIL,
        },
      ],
    },
    {
      id: "security",
      title: "Security",
      blocks: [
        {
          type: "list",
          items: [
            "Connections to the OneDay website and API use HTTPS.",
            "Our backend checks your sign-in token on protected requests.",
            "AI provider calls are made from our backend, not from your browser.",
            "Parent portal cookies are HttpOnly for the session cookie, Secure in production, SameSite Lax by default, limited to `/api/parent-portal` and expire after 24 hours. We clear them on logout.",
          ],
        },
        {
          type: "p",
          text: "No system is fully secure. We cannot promise that data will never be lost or accessed without permission.",
        },
      ],
    },
    {
      id: "server-logs",
      title: "Server logs",
      blocks: [
        {
          type: "p",
          text: "Our backend writes logs for errors and operations. Error logs contain the request method, the path without the query string, the first 8 characters of your user ID, an error code, the error name, message and stack. We remove emails, dates, bearer tokens, JWTs and token parameters from these logs. We do not write request bodies, headers, cookies or IP addresses to application logs.",
        },
        {
          type: "p",
          text: "Some logs contain chat text:",
        },
        {
          type: "list",
          items: [
            "Chat title generation logs your first message and the generated title.",
            "AI intent logs include your message.",
            "Edit-habit logs include the requested habit name and the habit title.",
            "Daily quote logs include the generated directive and the quote text.",
          ],
        },
        {
          type: "p",
          text: "Some operation logs contain your full public user ID, timings, habit counts and results. Sign-in logs say that a token was verified, and do not contain tokens, UIDs or emails. Rate limiters keep IP addresses and user IDs in memory to count requests. The parent portal stores a SHA-256 hash of the IP address and browser user-agent with each parent login session. [TO CONFIRM: how long log storage keeps these logs]",
        },
      ],
    },
    {
      id: "cookies-and-storage",
      title: "Cookies and local storage",
      blocks: [
        {
          type: "p",
          text: "The main API does not set cookies. The parent portal sets two cookies: `oneday_parent_session` and `oneday_parent_csrf`. They are limited to `/api/parent-portal`, are Secure in production, expire after 24 hours and are cleared on logout. The session cookie is HttpOnly. The CSRF cookie can be read by the page.",
        },
        {
          type: "p",
          text: "Your browser keeps local data to run the app:",
        },
        {
          type: "list",
          items: [
            "Your sign-in token (`oneday_firebase_token`) and cached chat data (`oneday_cached_chat_sessions`, `activeChatId`).",
            "Your daily quote cache (`oneday_mindset_current`, `oneday_mindset_previous`, `oneday_mindset_next_refresh`).",
            "Onboarding progress and markers (`oneday_onboarding_step`, `oneday_onboarding_data`, onboarding and intro flags).",
            "Tutorial and title markers, your offline sync queue, sound settings and the policy acceptance flag (`oneday_policy_accepted_v1`).",
          ],
        },
        {
          type: "p",
          text: "You can clear these in your browser settings. If you clear them, you will be signed out and local caches will be removed. [TO CONFIRM: full list of local storage keys and whether any consent banner is needed]",
        },
      ],
    },
    {
      id: "guest-accounts",
      title: "Guest accounts",
      blocks: [
        {
          type: "p",
          text: 'Guest accounts are stored on our servers as regular accounts with a guest ID that starts with `guest:`. They use a synthetic email address (`<uid>@oneday.local`) and a name, default "Guest User". A guest sign-in token lasts 30 days. While minor status is not resolved, some protected features are not available to guest accounts.',
        },
        {
          type: "p",
          text: "Guest data stays until you delete the account or a parent or guardian deletes it. We have no automatic purge job. Deleting a guest account uses the same deletion flow as a normal account. [TO CONFIRM: live guest data and any planned expiry policy]",
        },
      ],
    },
    {
      id: "changes",
      title: "Changes to this policy",
      blocks: [
        {
          type: "p",
          text: "We may change this policy. When we make a material change, we will update the Version and Last updated date at the top and post the new version on this page. [TO CONFIRM: how we tell users, for example by email or in the app, before a change starts] If a change needs your consent under the law, we will ask for it.",
        },
        {
          type: "p",
          text: "If you keep using OneDay after a change, we treat that as acceptance of the updated policy. [TO CONFIRM WITH A LAWYER: is this notice enough for your users, especially minors?]",
        },
      ],
    },
    {
      id: "contact",
      title: "Contact",
      blocks: [
        {
          type: "p",
          text: "For privacy questions, or to ask for access, correction, export or deletion, email us. Parents and guardians can also use this address for requests about a child's account.",
        },
        {
          type: "email",
          address: CONTACT_EMAIL,
        },
      ],
    },
  ],
};
