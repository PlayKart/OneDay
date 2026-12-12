import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|css)$/.test(name)) out.push(full);
  }
  return out;
}

describe("Gradient removal", () => {
  it("has no purple/violet/indigo/fuchsia terms in src", () => {
    const files = walk("src").filter((f) => !f.includes("__tests__"));
    const bad = /purple|violet|indigo|fuchsia|#8b5cf6|#a855f7/i;
    const offenders: string[] = [];
    for (const f of files) {
      const content = readFileSync(f, "utf8");
      if (bad.test(content)) offenders.push(f);
    }
    assert.deepEqual(offenders, [], `Offending files: ${offenders.join(", ")}`);
  });

  it("keeps a gold gradient on the Protocol Alpha dashboard", () => {
    const dashboard = readFileSync("src/components/screens/DashboardScreen.tsx", "utf8");
    assert.match(dashboard, /bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400/);
  });
});
