import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

describe("Legal page content", () => {
  it("has version, date, 5 summary bullets, unique anchors and a contact email on both documents", async () => {
    const { PRIVACY_DOCUMENT } = await import("../legal/privacyContent");
    const { TERMS_DOCUMENT } = await import("../legal/termsContent");

    for (const doc of [PRIVACY_DOCUMENT, TERMS_DOCUMENT]) {
      assert.equal(doc.version, "2.0");
      assert.equal(doc.lastUpdated, "December 23, 2026");
      assert.equal(doc.summary.length, 5, `${doc.kind}: summary must have 5 bullets`);
      assert.ok(doc.sections.length > 8, `${doc.kind}: must have short sections`);

      const ids = doc.sections.map((section) => section.id);
      assert.equal(new Set(ids).size, ids.length, `${doc.kind}: section ids must be unique`);
      for (const section of doc.sections) {
        assert.ok(section.id.length > 0);
        assert.ok(section.blocks.length > 0, `${section.id} must have content`);
      }

      const contact = doc.sections.find((section) => section.id === "contact");
      assert.ok(contact, `${doc.kind}: contact section must exist`);
      assert.ok(
        contact!.blocks.some((block) => block.type === "email"),
        `${doc.kind}: contact section must show an email`
      );
    }
  });

  it("privacy document keeps the required facts and tables", async () => {
    const { PRIVACY_DOCUMENT } = await import("../legal/privacyContent");
    const text = JSON.stringify(PRIVACY_DOCUMENT);

    for (const required of [
      "AI Coach runs on Groq",
      "Google Gemini is only a fallback for the daily quote feature",
      "OpenRouter is not used",
      "Japan (Tokyo)",
      "Singapore",
      "Vercel",
      "Firebase Authentication (Google)",
      "the date of birth itself is not sent",
      "the saved messages of the chat are sent with each chat request",
      "the last 20 earlier quote texts",
      "the last 10 chat messages",
      "first 4 active habits",
      "cut to 250 characters each",
      "has no long-term memory across different chats",
      "Do not share health, financial or other sensitive details in chat",
      "AI may be wrong",
      "Automated suggestions are not decisions about you",
      "Depending on where you live",
      "HTTPS",
      "oneday_parent_session",
      "oneday_parent_csrf",
      "Guest accounts are stored on our servers",
      "Deleting your account removes the Firebase sign-in record",
      "Deleting a chat also deletes its messages",
      "Older server logs may contain chat text",
    ]) {
      assert.ok(text.includes(required), `Privacy must include: ${required}`);
    }

    const collectTable = PRIVACY_DOCUMENT.sections
      .flatMap((section) => section.blocks)
      .find((block) => block.type === "table" && block.columns[0] === "Data");
    assert.ok(collectTable && collectTable.type === "table");
    assert.deepEqual(collectTable.columns, [
      "Data",
      "Why we collect it",
      "Who can see it",
      "How long we keep it",
    ]);

    const providers = PRIVACY_DOCUMENT.sections
      .flatMap((section) => section.blocks)
      .find((block) => block.type === "table" && block.columns[0] === "Provider");
    assert.ok(providers && providers.type === "table");
    assert.equal(providers.columns[2], "Where data is stored or processed");
  });

  it("terms document keeps the required sections and facts", async () => {
    const { TERMS_DOCUMENT } = await import("../legal/termsContent");
    const text = JSON.stringify(TERMS_DOCUMENT);

    for (const id of [
      "acceptance",
      "eligibility",
      "account",
      "ai-coach",
      "ai-actions",
      "acceptable-use",
      "your-content",
      "progress",
      "availability",
      "termination",
      "liability",
      "contact",
    ]) {
      assert.ok(
        TERMS_DOCUMENT.sections.some((section) => section.id === id),
        `Terms must have section: ${id}`
      );
    }

    assert.ok(
      !TERMS_DOCUMENT.sections.some((section) => section.id === "governing-law"),
      "Terms must not include a governing law section"
    );

    for (const required of [
      "not medical, mental-health, therapy, legal or financial advice",
      "AI can be wrong",
      "You decide what to do",
      "Contact your local emergency services or a trusted person",
      "extract system prompts",
      "Deleting all habits cannot be undone",
      "Deleting one habit",
      "Undo restores the habit. It does not restore deleted completions or streaks",
      "have no monetary value",
      "RATE_LIMITED",
      "You own what you write",
      "Actions the AI Coach carries out change your data straight away, so check them.",
      "limited, non-transferable, revocable right",
      "as is",
      "as available",
    ]) {
      assert.ok(text.includes(required), `Terms must include: ${required}`);
    }
  });

  it("has no TO CONFIRM notes in src/legal", () => {
    const dir = join(process.cwd(), "src", "legal");
    const files = readdirSync(dir);
    assert.ok(files.length > 0, "src/legal must contain files");
    for (const file of files) {
      const content = readFileSync(join(dir, file), "utf8");
      assert.ok(!/TO CONFIRM/i.test(content), `${file} must not contain TO CONFIRM notes`);
    }
  });

  it("keeps existing minors, age and parental consent wording unchanged", async () => {
    const { PRIVACY_DOCUMENT } = await import("../legal/privacyContent");
    const { TERMS_DOCUMENT } = await import("../legal/termsContent");
    const privacyText = JSON.stringify(PRIVACY_DOCUMENT);
    const termsText = JSON.stringify(TERMS_DOCUMENT);

    for (const sentence of [
      "You must be at least **10 years old** to create an account, complete onboarding, or use OneDay. Users between the ages of 10 and 17 must have the knowledge and consent of a parent or legal guardian to participate.",
      "Because our platform is accessible to individuals aged 10 and older, we enforce strict safeguards regarding youth data:",
      "**No Commercial Exploitation:** Your Date of Birth, hobbies, sports, and personal disclosures are never sold, rented, or shared with third-party advertisers or data brokers.",
      "**Age-Appropriate Guardrails:** Date of Birth is processed exclusively to calculate age and ensure compliance with our 10+ age requirement.",
      "**Parental Inquiries:** Parents or legal guardians of users under 18 may contact us at any time to review, modify, or request deletion of their child's account and stored metrics.",
      "Verifying that users are at least 10 years old and tailoring age-appropriate content boundaries.",
    ]) {
      assert.ok(privacyText.includes(sentence), `Privacy minors wording changed: ${sentence}`);
    }

    for (const sentence of [
      "You must be at least **ten (10) years of age** to register an account, complete onboarding, or interact with our habit tracking platform. If you are under the age of eighteen (18) but at least ten (10) years old, you represent and warrant that you have reviewed these Terms with a parent or legal guardian who accepts full legal responsibility for your adherence to this agreement and consents to your platform usage.",
      "Step 2: Date of Birth & Age Verification:** Validating that you meet our minimum age requirement of 10 years old.",
    ]) {
      assert.ok(termsText.includes(sentence), `Terms minors wording changed: ${sentence}`);
    }
  });
});
