/**
 * The training-profile preflight lives in db/lib/guarded-fetch.ts, so application code that imported the
 * network functions of scripts/lib/ssrf.ts directly would bypass it.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Glob } from "bun";

const ROOT = resolve(import.meta.dir, "../..");
const TREES = ["app/web-next/{app,components,lib}", "db", "mcp", "packages", "scripts/co-newbiz"];
/** A value import of safeFetch/fetchPinned from lib/ssrf, static or dynamic. `import type` lines are fine. */
const DIRECT = [
  /import\s+(?!type\b)\{[^}]*\b(safeFetch|fetchPinned)\b[^}]*\}\s*from\s*["'][^"']*lib\/ssrf\.ts["']/,
  /\{[^}]*\b(safeFetch|fetchPinned)\b[^}]*\}\s*=\s*await\s+import\(\s*["'][^"']*lib\/ssrf\.ts["']/,
];

describe("outbound fetch goes through the training-profile guard", () => {
  test("no application file takes safeFetch or fetchPinned from scripts/lib/ssrf.ts", () => {
    const offenders: string[] = [];
    let scanned = 0;
    for (const tree of TREES) {
      for (const file of new Glob(`${tree}/**/*.{ts,tsx}`).scanSync({ cwd: ROOT })) {
        const path = file.replaceAll("\\", "/");
        if (path.includes("node_modules/") || path === "db/lib/guarded-fetch.ts") continue;
        scanned++;
        const src = readFileSync(resolve(ROOT, path), "utf8");
        if (DIRECT.some((re) => re.test(src))) offenders.push(path);
      }
    }
    expect(scanned).toBeGreaterThan(100);
    expect(offenders).toEqual([]);
  });
});
