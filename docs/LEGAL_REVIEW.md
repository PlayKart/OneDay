# Legal review notes

Branch: `legal/rewrite-v2`
Review date: December 23, 2026

This file supports the rewrite of `src/components/PrivacyPage.tsx` and
`src/components/TermsPage.tsx`. The text lives in `src/legal/privacyContent.ts`
and `src/legal/termsContent.ts`. Anything still marked `[TO CONFIRM]` in those
files must be checked before publication.

## 1. `[TO CONFIRM]` items in the Privacy Policy

Section 2, table:

1. Profile data retention: backup retention period.
2. Sign-in data retention: the current delete endpoint does not ask Firebase to delete the sign-in record.
3. AI chats retention: log retention period.
4. Daily quotes retention: expiry cleanup for `mindset_cache` rows.
5. Parent and guardian data retention: retention and removal of consent records.
6. Server logs retention: how long Render and Cloudflare keep logs.

Section 4, AI Coach:

7. Groq data-controls setting: confirm whether zero data retention is on.
8. Gemini project plan: confirm whether the project uses a paid plan.
9. Delete a chat: deleting a chat removes the chat record, but the saved message rows stay in the database. Fix before publication.

Section 5, service providers:

10. Vercel region.
11. Cloudflare Workers: whether this deployment is active.
12. Firebase/Google region.
13. Google Gemini region and plan.
14. Check that the provider list matches every live deployment.

Section 6, retention:

15. Backup retention and deletion job removal.
16. How deletion records and backups are removed (`retention_until` rows are not deleted by current code).
17. Server log retention (same item as 6).

Section 7, delete your account:

18. The current delete endpoint does not remove the Firebase sign-in record, parent or guardian consent records, legacy notification rows or the deletion records. Confirm the removals or change the deletion flow.
19. The user-facing promise says deletion removes app data and sign-in records. That promise does not match the current code for Firebase sign-in records. Fix the code or change the text.

Section 8, your choices and rights:

20. Request process, identity checks and time limits for access, correction, deletion and export requests (lawyer).
21. How to reach chat export in the app. There is no export of all chats.
22. Response time for privacy requests.

Section 10, server logs:

23. How long log storage keeps these logs.

Section 11, cookies and local storage:

24. Full list of local storage keys and whether a consent banner or consent flow is needed.

Section 12, guest accounts:

25. Live guest data and any planned expiry policy.

Section 13, changes:

26. How users are told about a change (email, in-app notice, etc.).
27. Whether continued use is enough notice, especially for minors (lawyer).

## 2. `[TO CONFIRM]` items in the Terms & Conditions

Section 1, acceptance and changes:

1. How users are told about a material change.
2. Whether continued use is enough notice, especially for minors (lawyer).

Section 5, what the AI Coach can do:

3. Direct actions: add a server-side check so a delete or edit cannot run without your confirmation. The current `/api/coach/action/execute` accepts any intent immediately with no server-side confirmation check. `/api/coach/action/restore` is also unguarded. Both are missing from the AI rate limiter.

Section 6, acceptable use:

4. Add a fair-use policy or daily limits if needed. No fair-use rule or daily AI limit exists in the code today.

Section 11, limitation of liability:

5. Consumer-law limits in each country where OneDay is offered (lawyer).

Section 12, governing law:

6. Country, state or region (lawyer).
7. Courts or arbitration, and where (lawyer).

## 3. Claims that depend on third-party provider terms

These claims were checked on December 23, 2026. Provider terms change. Read the
live pages before publication and keep a dated copy.

### Groq

Sources read:

- Groq Services Agreement, last modified June 22, 2026:
  https://console.groq.com/docs/legal/services-agreement
- Your Data in GroqCloud: https://console.groq.com/docs/your-data

Claims in the Privacy Policy:

- "Groq is not permitted to use Inputs or Outputs for training or fine-tuning any AI Model Services or other models, unless explicitly granted permission or instructed by Customer." This is a direct quote from the Services Agreement, Section 4 (Inputs and Outputs).
- "Groq does not retain inference data by default, may keep logs for up to 30 days for reliability and abuse checks, and lets customers turn on zero data retention." This matches the Groq data page: inference requests are not retained by default; temporary logs are kept up to 30 days; all customers may enable Zero Data Retention in Data Controls.
- "United States" storage location: the Groq data page says customer data is retained in Google Cloud Platform buckets in the United States.
- Open items: confirm whether Zero Data Retention is enabled for our Groq organization. The Services Agreement says "Eligible Customers" may enable it; the data page says all customers may enable it. Confirm eligibility and the current setting.
- Groq's Services Agreement covers business use and requires the customer to have all necessary consents and notices for end-user data (Section 6.2). Confirm this is acceptable for a consumer app used by minors.

### Google Gemini

Sources read:

- Gemini API Additional Terms of Service: https://ai.google.dev/gemini-api/terms
- Data logging and sharing: https://ai.google.dev/gemini-api/docs/logs-policy

Claims in the Privacy Policy:

- Unpaid services: Google uses submitted content and generated responses to provide, improve and develop Google products and services and machine learning technologies. Human reviewers may read, annotate and process API input and output. Google says: "Do not submit sensitive, confidential, or personal information to the Unpaid Services."
- Paid services: Google says it does not use prompts or responses to improve its products and processes them under the Data Processing Addendum for Products Where Google is a Data Processor.
- Users in the EEA, Switzerland or the UK get the paid-services data terms even on unpaid quota.
- Open items: confirm whether the Gemini project is on a paid plan. If it is unpaid, the daily quote prompt can include user data (theme, focus areas, habit titles, earlier quotes, optional last 10 chat messages). This is a risk for minors and sensitive data. Consider moving to a paid plan or removing Gemini before publication.
- Do not write "Google does not train on your data" until the plan is confirmed and a source is cited.

### Other providers

The policy names Supabase, Render, Vercel, Cloudflare, Firebase Authentication
(Google) and Gmail API (Google). The text only states what the code and config
show: data stored in Supabase (Tokyo given by the product owner), backend on
Render (Singapore given by the product owner), website on Vercel, same app
deployable on Cloudflare Workers, sign-in on Firebase/Google, and Gmail only
when the parent email feature is enabled. It does not claim that these
providers do not train on or reuse data. Confirm their DPAs and terms before
publication. Regions marked `[TO CONFIRM]` are not verified from code.

### "We do not sell your data"

This is a policy commitment, not a code fact. No advertising or data-broker
integration was found in the backend search, but the team must confirm the
business practice before publication.

## 4. Fact-sheet issues that affect legal accuracy

These are not all `[TO CONFIRM]` markers in the page text, but they change what
the pages can truthfully say.

1. **Delete one chat leaves message rows.** `DELETE /api/chat/session/:id` deletes only `chat_sessions`. `chat_messages.session_id` has no foreign key, and the handler does not delete message rows. The response says "purged". Fix or disclose.
2. **Account delete is incomplete.** `DELETE /api/account` does not delete the Firebase Authentication user, guardian/consent records, legacy `notifications` rows or `account_deletion_*` rows. It uses `Promise.allSettled` but returns success even when steps fail. Fix before promising "deletes all data".
3. **No cleanup job.** Nothing purges mindset cache, notifications, guest accounts or deletion job records. `retention_until` (30 days) is written but not enforced in code. Backup purging is assumed to be the provider's job; confirm.
4. **Delete chat has no working "clear all chats" endpoint.** `POST /api/coach/chat/clear` clears only in-memory pending actions. The old Terms said users can reset or export all data in settings; the new text states only what exists.
5. **AI action confirmation is client-side for most actions.** Habit creation inserts only on client `execute`, and delete asks a yes/no question in chat, but `/api/coach/action/execute` and `/restore` accept intents with no server-side confirmation check. Fix before relying on the Terms wording.
6. **AI rate limiter gap.** `/api/coach/action/execute`, `/restore`, `/history` and `/preview` fall only under the general API limit (240/min per user, 600/min per IP).
7. **`COMPLETE_HABIT` returns success but writes nothing.** The Terms now say completing a habit is done by the user, not the AI Coach.
8. **Chat text is in server logs.** Chat title logs (`firstUserMessage`, generated title), `[AI INTENT]` message, `[EDIT_HABIT]` habit names, `[MINDSET]` directive and quote text. The Privacy Policy discloses this. Consider removing chat text from logs.
9. **No crisis, self-harm or moderation logic in the backend or prompts.** The Terms and Privacy Policy tell users to contact local emergency services or a trusted person. Product and legal should decide whether to add crisis handling.
10. **System prompt tells the model not to name its provider** ("NEVER answer that you were created by ... Groq ..."). The Terms now say AI Coach runs on Groq. This is not a legal problem but is inconsistent.
11. **Export in the app is local only.** `AccountScreen` / `SettingsScreen` download a JSON file built from local state (account, profile, habits). It is not a server-side export. Chat export exists only as `GET /api/chat/export?sessionId=...` (one session, Markdown) and has no UI wire-up found. A full account-wide export endpoint does not exist.
12. **Parent/guardian portal data.** Parent login sessions store a SHA-256 hash of IP and user-agent. Parent tokens and sessions expire in 24 hours. Deletion through the parent portal is more complete than self-serve deletion (it deletes Firebase Auth and Supabase Auth identities and more tables).
13. **Gmail.** Parent emails are sent only when all five `GMAIL_*` values and `PARENT_PORTAL_BASE_URL` are set. Confirm whether this feature is enabled in production.
14. **Cloudflare Workers.** `worker.ts` and `wrangler.toml` deploy the same app. Confirm whether this deployment is live; if not, remove Cloudflare from the provider table.
15. **Old statements removed.** The old pages said AI ran on "OpenRouter / Google Gemini", said chat data "is never used to train public foundational AI models", promised "advanced Row-Level Security", "absolute right" to deletion, and "zero liability". These are replaced with facts from the fact sheet and provider terms.

## 5. Questions a lawyer should answer

1. **Legal entity and governing law.** What legal entity operates OneDay? Which country, state or region governs the Terms? Which courts or arbitration forum, and where? Is mandatory consumer protection in users' countries a limit?
2. **Age and minors.** The current text says age 10+ and parent/guardian knowledge and consent for users aged 10–17. Is that enough under COPPA, GDPR Article 8, UK Age Appropriate Design Code, US state child privacy laws and other applicable laws? What age verification or parental verification is required? The minors wording is frozen until May 2027 per the brief, but the parent portal flow still needs review.
3. **Children's data and parental rights.** Does the parent portal satisfy parental consent, review, correction and deletion rights? What must be kept as consent evidence? How long can consent records be kept? What if a guardian cannot be reached?
4. **Account deletion.** How long may we keep a minimal deletion record? Is a deletion ledger allowed? What about backups, legal holds and fraud/abuse records? Is the self-serve flow complete enough, and what must happen when a step fails?
5. **International transfers.** Data is stored in Japan (Supabase) and processed in Singapore (Render), the United States (Groq) and on Google/Vercel/Cloudflare global infrastructure. What transfer mechanism and DPAs are needed? Are standard contractual clauses and transfer impact assessments required?
6. **Privacy rights.** What access, correction, deletion, export, objection, restriction and portability rights apply in each market? What identity checks, response times, appeal routes and authorised-agent rules apply? Is "depending on where you live" adequate?
7. **Automated decision-making and AI disclosure.** Do suggested habits, coach actions or streak/XP changes count as automated decision-making or profiling? Are extra notices or human review needed? Does the EU AI Act apply?
8. **AI safety and disclaimers.** Are the medical, mental-health, legal and financial disclaimers enough? Is the crisis wording enough when the backend has no crisis detection? Should local crisis resources be listed by country? What are our duties when a minor asks about self-harm?
9. **Terms enforceability with minors.** Can a minor accept the Terms? What role does the parent/guardian acceptance play? Are limitation of liability, warranty disclaimers and content licences enforceable against minors and consumers? Is an indemnity clause needed?
10. **Liability and consumer rights.** What limitation of liability wording is valid in each market? Can liability be capped? Which rights cannot be limited? Is a class-action or arbitration clause wanted?
11. **User content.** Is the content licence wide enough to run backups, AI processing and provider sharing? Do we need a moderation or takedown process? What about copyright complaints?
12. **Termination and changes.** What notice is needed for changes to Terms or the Privacy Policy? Can continued use count as acceptance? How must a material change be told to minors and guardians? What notice is needed before suspending an account?
13. **Cookies and local storage.** Are the parent portal cookies strictly necessary? Is consent needed for local storage items (quote cache, chat id, policy flag)? Does the EU ePrivacy Directive or local law require a consent banner?
14. **Service providers.** Are DPAs signed with Supabase, Render, Vercel, Cloudflare, Groq and Google? Is the Gemini unpaid plan acceptable for user data, especially data from minors? Is Groq's business-only Services Agreement acceptable for consumer end-user data? Is a minor's data allowed under each provider's terms?
15. **Guest accounts and age.** Are guest accounts "accounts" under the applicable age laws? Is the current block on protected features for unresolved minor status enough?
16. **Log data.** Is keeping chat text in server logs allowed under data minimisation rules? What retention limit applies? Should chat text be removed from logs before launch?
17. **Fair use and rate limits.** Are the rate limits and account suspension rules fair and enforceable? Is a separate fair-use policy needed?
18. **Paid features and refunds.** Are there any paid features, purchases or subscriptions? If yes, what refund, cancellation and consumer withdrawal rules apply? If no, confirm the Terms can say the service is free.

## 6. Wording kept unchanged for minors

Per the brief, existing statements about minors, ages and parental consent were
copied unchanged into the new structure:

- Privacy: "Minimum Age Requirement: You must be at least 10 years old to create an account, complete onboarding, or use OneDay. Users between the ages of 10 and 17 must have the knowledge and consent of a parent or legal guardian to participate."
- Privacy: the full "Age and youth data protection" text (No Commercial Exploitation, Age-Appropriate Guardrails, Parental Inquiries) and "Verifying that users are at least 10 years old and tailoring age-appropriate content boundaries."
- Terms: the full "Eligibility" paragraph (ten (10) years of age; under eighteen (18) with parent or guardian review and consent) and "Step 2: Date of Birth & Age Verification: Validating that you meet our minimum age requirement of 10 years old."
