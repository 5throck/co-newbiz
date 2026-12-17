// Locale batch G (design 2026-12-17-locale-g-positional-placeholders-design):
// positional `{pN}` placeholder rename. Proves the frozen key→semantic-name
// maps cover every mapped catalog key in ko/en, the migrated admin/ops (G1)
// and pages (G2) namespaces carry zero positional placeholders (the four
// percentile-name keys stay untouched and unmigrated namespaces keep their
// positional placeholders), call-site bindings carry semantic names, and
// representative messages render identically in both locales through
// IntlMessageFormat.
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

  test("batch maps freeze the expected key/occurrence counts and only cover mapped namespaces", () => {
    const counts = Object.fromEntries(
      MAPS.map((map) => [
        map.batch,
        {
          keys: Object.keys(map.keys).length,
          occurrences: Object.values(map.keys).reduce((sum, mapping) => sum + Object.keys(mapping).length, 0),
        },
      ]),
    );
    expect(counts["admin-ops"]).toEqual({ keys: 88, occurrences: 109 });
    expect(counts.pages).toEqual({ keys: 111, occurrences: 131 });
    const pagesMap = MAPS.find((map) => map.batch === "pages");
    expect(pagesMap).toBeDefined();
    expect(pagesMap!.namespaces.every((ns) => ns.startsWith("pages."))).toBe(true);
    expect(Object.keys(pagesMap!.keys).every((key) => key.startsWith("pages."))).toBe(true);
    const adminMap = MAPS.find((map) => map.batch === "admin-ops");
    expect(adminMap!.namespaces.every((ns) => ns.startsWith("admin."))).toBe(true);
  });

  test("migrated admin/ops and pages namespaces carry zero positional placeholders; percentile names stay untouched", () => {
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

  test("unmigrated namespaces stay untouched with positional placeholders and remaining counts", () => {
    const mappedNamespaces = MAPS.flatMap((map) => map.namespaces);
    const mappedKeys = new Set(MAPS.flatMap((map) => Object.keys(map.keys)));
    const unmigratedKeys = Object.keys(KO).filter(
      (key) =>
        !mappedKeys.has(key) &&
        !mappedNamespaces.some((ns) => key.startsWith(`${ns}.`)) &&
        POSITIONAL.test(KO[key] ?? ""),
    );
    expect(unmigratedKeys).toHaveLength(482);
    const unmigratedOccurrences = unmigratedKeys.reduce(
      (sum, key) => sum + (KO[key].match(/\{\s*p[1-8]\s*[,}]/g)?.length ?? 0),
      0,
    );
    expect(unmigratedOccurrences).toBe(668);
    for (const prefix of ["components.", "stages.", "s1Reference.", "market.sizing.", "common."]) {
      expect(unmigratedKeys.filter((key) => key.startsWith(prefix)).length, prefix).toBeGreaterThan(0);
    }
    expect(unmigratedKeys.some((key) => key.startsWith("payload."))).toBe(false);
    expect(KO["stages.s5.stage.p1ItemSSavedTotal"]).toContain("{p1");
    expect(KO["components.capabilityAttainability.panel.selectedTargetP1"]).toContain("{p1}");
    expect(KO["s1Reference.baseLabel"]).toContain("{p1}");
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
    expect(KO["pages.flows.dryRunSession.ledgerLine"]).toBe(
      "LLM 호출 {calls, plural, other {#회}} · 런 {runs, plural, other {#회}}",
    );
    expect(EN["pages.flows.dryRunSession.ledgerLine"]).toBe(
      "{calls, plural, one {# LLM call} other {# LLM calls}} · {runs, plural, one {# run} other {# runs}}",
    );
    expect(KO["pages.flows.graph.markers.detailsSummary"]).toBe("마커 해설 {count, plural, other {#건}}");
    expect(EN["pages.flows.graph.markers.detailsSummary"]).toBe(
      "{count, plural, one {# marker note} other {# marker notes}}",
    );
  });

  test("admin and pages production sources/tests carry no positional { pN: bindings", () => {
    const roots = [
      "app/web-next/components/admin",
      "app/web-next/app/admin",
      "app/web-next/app/flows",
      "app/web-next/app/deals",
      "app/web-next/app/settings/connected-apps",
      "app/web-next/app/opportunities",
      "app/web-next/app/brownfield",
      "app/web-next/components/deals",
    ];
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
    for (const name of ["dry-run-view.test.ts", "flows-console-view.test.ts", "connected-apps-page.test.ts"]) {
      files.push(join(ROOT, "tests/unit", name));
    }
    // directory-scoped page sources are not single files (milestones/partnership/proxy-chain).
    for (const dir of [
      "app/web-next/app/projects/[id]/milestones",
      "app/web-next/app/projects/[id]/partnership",
      "app/web-next/app/projects/[id]/proxy-chain",
    ]) {
      for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
        if (entry.isFile() && (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx"))) {
          files.push(join(ROOT, dir, entry.name));
        }
      }
    }
    files.push(join(ROOT, "tests/unit/schedule-cron-picker.test.ts"));
    files.push(join(ROOT, "app/web-next/app/flows/flows-view-lib.ts"));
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

    expect(
      renderIcuMessage(EN["pages.flows.dryRunSession.createdValue"] as string, "en", {
        createdAt: "2026-12-17 10:00",
        createdBy: "Mina",
      }),
    ).toBe("2026-12-17 10:00 · by Mina");
    expect(
      renderIcuMessage(KO["pages.flows.dryRunSession.createdValue"] as string, "ko", {
        createdAt: "2026-12-17 10:00",
        createdBy: "Mina",
      }),
    ).toBe("2026-12-17 10:00 · Mina 님 작성");
    expect(renderIcuMessage(EN["pages.flows.dryRunSession.ledgerLine"] as string, "en", { calls: 1, runs: 2 })).toBe(
      "1 LLM call · 2 runs",
    );
    expect(renderIcuMessage(KO["pages.flows.dryRunSession.ledgerLine"] as string, "ko", { calls: 2, runs: 1 })).toBe(
      "LLM 호출 2회 · 런 1회",
    );
    expect(renderIcuMessage(EN["pages.flows.graph.markers.detailsSummary"] as string, "en", { count: 2 })).toBe(
      "2 marker notes",
    );
    expect(renderIcuMessage(KO["pages.flows.graph.markers.detailsSummary"] as string, "ko", { count: 2 })).toBe(
      "마커 해설 2건",
    );
    expect(renderIcuMessage(EN["pages.dealOverview.completionProgress"] as string, "en", { total: 5, done: 2 })).toBe(
      "2 of 5 complete",
    );
    expect(renderIcuMessage(KO["pages.dealOverview.completionProgress"] as string, "ko", { total: 5, done: 2 })).toBe(
      "5개 중 2개 완료",
    );
    expect(renderIcuMessage(EN["pages.connectedApps.slotsRemaining"] as string, "en", { remaining: 2, limit: 3 })).toBe(
      "2 of 3 active token slots remaining.",
    );
    expect(renderIcuMessage(KO["pages.connectedApps.slotsRemaining"] as string, "ko", { remaining: 2, limit: 3 })).toBe(
      "사용 중인 토큰 한도 3개 중 2개를 더 발급할 수 있습니다.",
    );
    expect(renderIcuMessage(EN["pages.deals.loadMore"] as string, "en", { remaining: 2 })).toBe("Show more (2 left)");
    expect(renderIcuMessage(KO["pages.deals.loadMore"] as string, "ko", { remaining: 2 })).toBe("더 보기 (2건 남음)");
  });
});
