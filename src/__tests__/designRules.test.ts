import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const ALLOWLIST_PATH = join(ROOT, "design-migration-allowlist.json");

// The token files are the only place where raw color values may live.
const TOKEN_FILES = new Set([
  "src/components/index.css",
  "src/components/ui/tokens.ts",
]);

interface Rule {
  name: string;
  pattern: RegExp;
  skipTokenFiles?: boolean;
}

const RULES: Rule[] = [
  { name: "uppercase", pattern: /\buppercase\b/ },
  { name: "tracking-*", pattern: /\btracking-/ },
  { name: "gradient", pattern: /gradient/i },
  { name: "shadow-*", pattern: /\bshadow-[a-z0-9[\]-]/ },
  { name: "hover:scale", pattern: /hover:scale/ },
  { name: "Sparkle", pattern: /Sparkle/ },
  { name: "font-black/extrabold", pattern: /\bfont-(?:black|extrabold)\b/ },
  {
    name: "colored Tailwind class",
    pattern: /\b(?:amber|emerald|cyan|rose|sky|orange|lime|teal|yellow|green|blue|red)-\d{2,3}\b/,
  },
  {
    name: "raw hex",
    pattern: /#[0-9a-fA-F]{3,8}\b/,
    skipTokenFiles: true,
  },
];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "__tests__") continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|css|js|jsx)$/.test(name)) out.push(full);
  }
  return out;
}

function relPath(full: string): string {
  return relative(ROOT, full).split(sep).join("/");
}

interface Violation {
  file: string;
  line: number;
  rule: string;
  text: string;
}

function findViolations(): Violation[] {
  const violations: Violation[] = [];
  for (const full of walk(SRC)) {
    const file = relPath(full);
    const isTokenFile = TOKEN_FILES.has(file);
    const lines = readFileSync(full, "utf8").split(/\r?\n/);
    lines.forEach((text, index) => {
      for (const rule of RULES) {
        if (rule.skipTokenFiles && isTokenFile) continue;
        if (rule.pattern.test(text)) {
          violations.push({ file, line: index + 1, rule: rule.name, text: text.trim().slice(0, 120) });
        }
      }
    });
  }
  return violations;
}

function readAllowlist(): string[] {
  if (!existsSync(ALLOWLIST_PATH)) return [];
  return JSON.parse(readFileSync(ALLOWLIST_PATH, "utf8")) as string[];
}

function format(violations: Violation[]): string {
  return violations
    .map((v) => `${v.file}:${v.line} [${v.rule}] ${v.text}`)
    .join("\n");
}

describe("Design rules", () => {
  it("has no violations outside design-migration-allowlist.json", () => {
    const allowlist = new Set(readAllowlist());
    const violations = findViolations();
    const unexpected = violations.filter((v) => !allowlist.has(v.file));
    assert.equal(
      unexpected.length,
      0,
      `Design rule violations found. Fix them, or add existing screens to design-migration-allowlist.json for this migration phase:\n${format(unexpected)}`
    );
  });

  it("allowlist is exact: every listed file still violates a rule", () => {
    const allowlist = readAllowlist();
    const violatingFiles = new Set(findViolations().map((v) => v.file));
    const stale = allowlist.filter((file) => !violatingFiles.has(file));
    assert.deepEqual(
      stale,
      [],
      `Remove these files from design-migration-allowlist.json; they no longer violate a design rule: ${stale.join(", ")}`
    );
  });

  it("allowlist is sorted and has no duplicates", () => {
    const allowlist = readAllowlist();
    const sorted = [...new Set(allowlist)].sort();
    assert.deepEqual(allowlist, sorted, "design-migration-allowlist.json must be sorted with no duplicates");
  });
});
