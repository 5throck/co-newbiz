// Locale batch G (design 2026-12-17-locale-g-positional-placeholders-design):
// positional `{pN}` placeholder rename. Proves the frozen key→semantic-name
// maps cover every mapped catalog key in ko/en, the migrated admin/ops
// namespaces carry zero positional placeholders (the four percentile-name keys
// stay untouched), call-site bindings carry semantic names, and representative
// messages render identically in both locales through IntlMessageFormat.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ko from "../../app/web-next/locales/ko.json";
import en from "../../app/web-next/locales/en.json";
import { renderIcuMessage } from "./helpers/icu-render.ts";

type Catalog = Record<string, unknown>;

const ROOT = join(import.meta.dirname, "../..");
const MAPS_DIR = join(ROOT, "scripts/co-newbiz/placeholder-renames");

interface RenameMapFile {
  batch: string;
  namespaces: string[];
  keys: Record<string, Record<string, string>>;
  dynamicCallSites?: Array<{ file: string; namespace: string; map: Record<string, string> }>;
}

function loadMaps(): RenameMapFile[] {
  return readdirSync(MAPS_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(MAPS_DIR, name), "utf8")) as RenameMapFile);
}

function flatten(obj: Catalog, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object") Object.assign(out, flatten(value as Catalog, path));
    else out[path] = String(value);
  }
  return out;
}

const KO = flatten(ko as Catalog);
const EN = flatten(en as Catalog);
const POSITIONAL = /\{\s*p[1-8]\s*[,}]/;
const POSITIONAL_BINDING = /\{\s*p[1-8]\s*:/;
const MAPS = loadMaps();

function placeholderNames(value: string): string[] {
  return [...new Set([...value.matchAll(/\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*[,}]/g)].map((m) => m[1]))].sort();
}

describe("batch G — positional placeholder rename maps", () => {
  test("every mapped key exists in both catalogs with exactly the mapped placeholder names", () => {
    expect(MAPS.length).toBeGreaterThan(0);
    for (const map of MAPS) {
      for (const [key, mapping] of Object.entries(map.keys)) {
        const expected = [...new Set(Object.values(mapping))].sort();
        expect(placeholderNames(KO[key] ?? ""), `ko ${key}`).toEqual(expected);
        expect(placeholderNames(EN[key] ?? ""), `en ${key}`).toEqual(expected);
        expect(KO[key]).not.toMatch(POSITIONAL);
        expect(EN[key]).not.toMatch(POSITIONAL);
      }
    }
  });

  test("migrated admin/ops namespaces carry zero positional placeholders; percentile names stay untouched", () => {
    for (const map of MAPS) {
      for (const ns of map.namespaces) {
        const offending = [...Object.entries(KO), ...Object.entries(EN)].filter(
          ([key, value]) => key.startsWith(`${ns}.`) && POSITIONAL.test(value),
        );
        expect(offending, ns).toEqual([]);
      }
    }
    // Four non-positional percentile-name keys (payload namespace) are intentionally excluded.
    const percentileKeys = [
      "payload.s8.invest_uncertainty.total",
      "payload.s8.bc.summary.distribution.npv",
      "payload.s8.bc.summary.risk.downside_stress",
      "payload.report.npv_line",
    ];
    for (const key of percentileKeys) {
      expect(KO[key], key).toMatch(/\{p(?:05|50|95)\b/);
      expect(EN[key], key).toMatch(/\{p(?:05|50|95)\b/);
      expect(KO[key], key).not.toMatch(POSITIONAL);
    }
  });

  test("ICU plural and select structure is preserved with the semantic names", () => {
    expect(KO["admin.connectedApps.userCount"]).toBe("{count, plural, other {#명}}");
    expect(EN["admin.connectedApps.userCount"]).toBe("{count, plural, one {# user} other {# users}}");
    expect(EN["admin.connectedApps.stoppedToast"]).toContain(
      "{connections, plural, one {# connection} other {# connections}}",
    );
    expect(KO["admin.connectedApps.stoppedToast"]).toContain(
      "{connections, plural, other {#개 연결이 해지되었습니다}}",
    );
    expect(KO["admin.watches.rulesCount"]).toBe("{enabled} / {total}");
    expect(EN["admin.watches.rulesCount"]).toBe("{enabled} / {total}");
  });

  test("admin components and admin tests carry no positional { pN: bindings", () => {
    const roots = ["app/web-next/components/admin", "app/web-next/app/admin"];
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) files.push(full);
      }
    };
    for (const root of roots) walk(join(ROOT, root));
    for (const name of readdirSync(join(ROOT, "tests/unit"))) {
      if (name.startsWith("admin-") && name.endsWith(".test.ts")) files.push(join(ROOT, "tests/unit", name));
    }
    files.push(join(ROOT, "tests/unit/schedule-cron-picker.test.ts"));
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(POSITIONAL_BINDING);
    }
  });

  test("representative migrated admin keys render in ko and en", () => {
    expect(renderIcuMessage(EN["admin.connectedApps.userCount"] as string, "en", { count: 1 })).toBe("1 user");
    expect(renderIcuMessage(EN["admin.connectedApps.userCount"] as string, "en", { count: 2 })).toBe("2 users");
    expect(renderIcuMessage(KO["admin.connectedApps.userCount"] as string, "ko", { count: 1 })).toBe("1명");

    expect(
      renderIcuMessage(EN["admin.connectedApps.stoppedToast"] as string, "en", { app: "Demo", connections: 1 }),
    ).toBe("Stopped ‘Demo’. 1 connection revoked.");
    expect(
      renderIcuMessage(EN["admin.connectedApps.stoppedToast"] as string, "en", { app: "Demo", connections: 2 }),
    ).toBe("Stopped ‘Demo’. 2 connections revoked.");
    expect(
      renderIcuMessage(KO["admin.connectedApps.stoppedToast"] as string, "ko", { app: "Demo", connections: 2 }),
    ).toBe("‘Demo’ 앱을 중단했습니다. 2개 연결이 해지되었습니다");

    expect(
      renderIcuMessage(EN["admin.glossarySection.dupItem"] as string, "en", {
        field: "name",
        value: "X",
        term: "alpha",
        entryField: "alias",
      }),
    ).toBe("name ‘X’ matches the alias of existing term ‘alpha’");
    expect(
      renderIcuMessage(KO["admin.glossarySection.dupItem"] as string, "ko", {
        field: "name",
        value: "X",
        term: "alpha",
        entryField: "alias",
      }),
    ).toBe("name ‘X’ — 기존 용어 ‘alpha’의 alias와 같습니다");

    expect(
      renderIcuMessage(EN["admin.ops.policySummary"] as string, "en", {
        basis: "created_at",
        months: 24,
        handling: "archive",
      }),
    ).toBe("archive after 24 months, counted from created_at");
    expect(renderIcuMessage(KO["admin.sourceDomains.errDomainInvalid"] as string, "ko", { domain: "bad domain" })).toBe(
      "도메인 형식이 올바르지 않습니다: bad domain",
    );
    expect(renderIcuMessage(KO["admin.ops.runNowLanded"] as string, "ko", { at: "2026-12-17 10:00" })).toBe(
      "실행이 기록되었습니다 (2026-12-17 10:00).",
    );
  });
});
