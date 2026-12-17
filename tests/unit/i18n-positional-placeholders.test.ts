// Locale batch G (design 2026-12-17-locale-g-positional-placeholders-design):
// positional `{pN}` placeholder rename. Proves the frozen key→semantic-name
// maps cover every mapped catalog key in ko/en, the migrated admin/ops (G1),
// pages (G2) and components (G3) namespaces carry zero positional placeholders
// (the four percentile-name keys stay untouched and unmigrated namespaces keep
// their positional placeholders), call-site bindings carry semantic names, and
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
    expect(counts.components).toEqual({ keys: 114, occurrences: 161 });
    const pagesMap = MAPS.find((map) => map.batch === "pages");
    expect(pagesMap).toBeDefined();
    expect(pagesMap!.namespaces.every((ns) => ns.startsWith("pages."))).toBe(true);
    expect(Object.keys(pagesMap!.keys).every((key) => key.startsWith("pages."))).toBe(true);
    const adminMap = MAPS.find((map) => map.batch === "admin-ops");
    expect(adminMap!.namespaces.every((ns) => ns.startsWith("admin."))).toBe(true);
    const componentsMap = MAPS.find((map) => map.batch === "components");
    expect(componentsMap).toBeDefined();
    expect(componentsMap!.namespaces.every((ns) => ns.startsWith("components."))).toBe(true);
    expect(Object.keys(componentsMap!.keys).every((key) => key.startsWith("components."))).toBe(true);
  });

  test("migrated admin/ops, pages and components namespaces carry zero positional placeholders; percentile names stay untouched", () => {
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
    expect(unmigratedKeys).toHaveLength(368);
    const unmigratedOccurrences = unmigratedKeys.reduce(
      (sum, key) => sum + (KO[key].match(/\{\s*p[1-8]\s*[,}]/g)?.length ?? 0),
      0,
    );
    expect(unmigratedOccurrences).toBe(507);
    for (const prefix of ["stages.", "s1Reference.", "market.sizing.", "common."]) {
      expect(unmigratedKeys.filter((key) => key.startsWith(prefix)).length, prefix).toBeGreaterThan(0);
    }
    expect(unmigratedKeys.some((key) => key.startsWith("components."))).toBe(false);
    expect(unmigratedKeys.some((key) => key.startsWith("payload."))).toBe(false);
    const earlyStages = unmigratedKeys.filter((key) => /^stages\.s[1-5]\./.test(key));
    expect(earlyStages).toHaveLength(143);
    expect(KO["stages.s5.stage.p1ItemSSavedTotal"]).toContain("{p1");
    expect(KO["s1Reference.baseLabel"]).toContain("{p1}");
    expect(KO["common.gate.lockedReason"]).toContain("{p1}");
    expect(KO["market.sizing.growth.growthGapText"]).toContain("{p1}");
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
    expect(KO["components.capabilityJudgement.editor.p1ItemS"]).toBe(" ({count, plural, other {#건}})");
    expect(EN["components.capabilityJudgement.editor.p1ItemS"]).toBe(
      " ({count, plural, one {# item} other {# items}})",
    );
    expect(KO["components.capabilityJudgement.editor.p1MoreRowSExceed"]).toBe(
      "{rows, plural, other {#개 행}}은 한 번에 {limit}개까지라 다음 제안에서 처리합니다.",
    );
    expect(EN["components.capabilityJudgement.editor.p1MoreRowSExceed"]).toBe(
      "{rows, plural, one {# row} other {# rows}} over the {limit}-row batch limit will be handled in the next proposal run.",
    );
    expect(EN["components.brownfieldTarget.evalTab.pendingChanges"]).toBe(
      "{count, plural, one {# unsaved change} other {# unsaved changes}} — scores refresh after saving",
    );
    expect(KO["components.brownfieldTarget.evalTab.pendingChanges"]).toBe(
      "저장 전 변경 {count, plural, other {#건}} — 점수는 저장 후 갱신됩니다",
    );
    expect(EN["components.segmentRemapDialog.appliedP1P2"]).toBe(
      "Moved {references, plural, one {# stored reference} other {# stored references}} — {opportunities, plural, one {# opportunity} other {# opportunities}}.",
    );
    expect(KO["components.segmentRemapDialog.appliedP1P2"]).toBe(
      "저장된 참조 {references, plural, other {#건}}을 옮겼습니다 — 기회 {opportunities, plural, other {#건}}.",
    );
  });

  test("admin, pages and components production sources/tests carry no positional { pN: bindings", () => {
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
    // Batch G3 — components.* production sources (excluding the two files that
    // still carry an unmigrated-namespace binding: TargetScopeEditor's
    // `market.sizing.countryData.optionLabel` and TargetEvalTab's
    // `stages.s67.aiEval.acceptOneLabel`, covered by explicit checks below).
    for (const rel of [
      "app/web-next/components/DriverLinksPanel.tsx",
      "app/web-next/components/EntryMarketContextStrip.tsx",
      "app/web-next/components/EntryMarketDerivationPanel.tsx",
      "app/web-next/components/FinancialAnalysisPanel.tsx",
      "app/web-next/components/SegmentRemapDialog.tsx",
      "app/web-next/components/brownfield-target/CompetitorRegistryBlock.tsx",
      "app/web-next/components/brownfield-target/TargetAiProfileTab.tsx",
      "app/web-next/components/brownfield-target/TargetDataTabs.tsx",
      "app/web-next/components/brownfield-target/TargetOverviewTabs.tsx",
      "app/web-next/components/brownfield-target/TargetPrecheckTab.tsx",
      "app/web-next/components/stages/CapabilityAttainabilityPanel.tsx",
      "app/web-next/components/stages/CapabilityHeldDialog.tsx",
      "app/web-next/components/stages/CapabilityJudgementDialog.tsx",
      "app/web-next/components/stages/CapabilityJudgementEditor.tsx",
      "app/web-next/components/stages/CapabilityJudgementTable.tsx",
      "app/web-next/components/stages/our-company/BusinessTargetsPanel.tsx",
      "app/web-next/components/stages/our-company/MembersPanel.tsx",
      "app/web-next/components/stages/our-company/ProfileEvidence.tsx",
      "app/web-next/components/stages/our-company/ProfileFinancialsTab.tsx",
      "app/web-next/components/stages/our-company/profile-evidence.ts",
      "app/web-next/components/stages/our-company/useOurGroups.ts",
      "app/web-next/lib/s5-linkage-labels.ts",
      "tests/unit/capability-s3-simplification.test.ts",
      "tests/unit/capability-attainability-panel.test.ts",
      "tests/unit/profile-user-evidence.test.ts",
      "tests/unit/s7-eval-save-and-gate-hint.test.ts",
      "tests/unit/s5-connect.test.ts",
      "tests/unit/s8-s5-pnl.test.ts",
    ]) {
      files.push(join(ROOT, rel));
    }
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(POSITIONAL_BINDING);
    }
    const targetScopeSrc = readFileSync(join(ROOT, "app/web-next/components/TargetScopeEditor.tsx"), "utf8");
    expect(targetScopeSrc).toContain('t("confidenceP1", { grade: linked.confidence_grade })');
    expect(targetScopeSrc).toContain('t("unitP1", { unit: linked.scope.unit_basis })');
    expect(targetScopeSrc).not.toContain("{ p1: linked.confidence_grade }");
    expect(targetScopeSrc).not.toContain("{ p1: r.label");
    const targetEvalSrc = readFileSync(
      join(ROOT, "app/web-next/components/brownfield-target/TargetEvalTab.tsx"),
      "utf8",
    );
    expect(targetEvalSrc).toContain('t("scoreOf100", { score: catScore.score })');
    expect(targetEvalSrc).not.toContain("{ p1: catScore.score }");
    const gateDecisionSrc = readFileSync(join(ROOT, "app/web-next/components/GateDecisionPanel.tsx"), "utf8");
    expect(gateDecisionSrc).toContain('t("recordTheP1P2Decision", { gate:');
    expect(gateDecisionSrc).not.toMatch(/recordTheP1P2Decision[\s\S]{0,140}?\bp[1-8]\s*:/);
    expect(gateDecisionSrc).not.toContain("{ p1: labelOf(g) }");
    const capabilityLinkageSrc = readFileSync(join(ROOT, "tests/unit/capability-linkage.test.ts"), "utf8");
    expect(capabilityLinkageSrc).toContain("values?.entities");
    expect(capabilityLinkageSrc).not.toContain("values?.p1");
  });

  test("representative migrated admin, pages and components keys render in ko and en", () => {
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

    expect(renderIcuMessage(EN["components.capabilityJudgement.editor.p1ItemS"] as string, "en", { count: 2 })).toBe(
      " (2 items)",
    );
    expect(renderIcuMessage(KO["components.capabilityJudgement.editor.p1ItemS"] as string, "ko", { count: 2 })).toBe(
      " (2건)",
    );
    expect(
      renderIcuMessage(EN["components.capabilityJudgement.dialog.p1PerCycleWindowP2"] as string, "en", {
        cost: 100,
        window: 3,
      }),
    ).toBe("100 per cycle × window 3 yr");
    expect(
      renderIcuMessage(KO["components.capabilityJudgement.dialog.p1PerCycleWindowP2"] as string, "ko", {
        cost: 100,
        window: 3,
      }),
    ).toBe("주기당 100 × 창구 3년");
    expect(
      renderIcuMessage(EN["components.capabilityJudgement.heldDialog.existingHoldingEntitiesP1"] as string, "en", {
        entities: "A, B",
      }),
    ).toBe("Existing holding entities: A, B");
    expect(
      renderIcuMessage(KO["components.capabilityJudgement.heldDialog.existingHoldingEntitiesP1"] as string, "ko", {
        entities: "A, B",
      }),
    ).toBe("기존 보유 주체: A, B");
    expect(
      renderIcuMessage(EN["components.entryMarketContext.strip.s1AnchorVP1P2"] as string, "en", {
        version: 2,
        anchor: "1,000",
        unit: " M",
      }),
    ).toBe(" (S1 anchor v2: 1,000 M)");
    expect(
      renderIcuMessage(KO["components.entryMarketContext.strip.s1AnchorVP1P2"] as string, "ko", {
        version: 2,
        anchor: "1,000",
        unit: " M",
      }),
    ).toBe(" (S1 앵커 v2: 1,000 M)");
    expect(
      renderIcuMessage(EN["components.financialAnalysis.panel.p1HundredMillions"] as string, "en", { value: "12" }),
    ).toBe("12 ×100M");
    expect(
      renderIcuMessage(KO["components.financialAnalysis.panel.p1HundredMillions"] as string, "ko", { value: "12" }),
    ).toBe("12억");
    expect(
      renderIcuMessage(EN["components.gateDecision.panel.recordedTheP1P2Decision"] as string, "en", {
        gate: "Pre-FS",
        decision: "GO",
      }),
    ).toBe("Recorded the Pre-FS GO decision.");
    expect(
      renderIcuMessage(KO["components.gateDecision.panel.recordedTheP1P2Decision"] as string, "ko", {
        gate: "Pre-FS",
        decision: "GO",
      }),
    ).toBe("Pre-FS GO 결정을 기록했습니다.");
    expect(
      renderIcuMessage(EN["components.ourCompany.membersPanel.p2OfP1AffiliatesAnalyzed"] as string, "en", {
        total: 5,
        analyzed: 3,
        lastDate: "2026-12-17",
      }),
    ).toBe("3 of 5 affiliates analyzed · latest analysis 2026-12-17");
    expect(
      renderIcuMessage(KO["components.ourCompany.membersPanel.p2OfP1AffiliatesAnalyzed"] as string, "ko", {
        total: 5,
        analyzed: 3,
        lastDate: "2026-12-17",
      }),
    ).toBe("계열사 5개 중 3개 분석 · 최근 분석 2026-12-17");
    expect(
      renderIcuMessage(EN["components.ourCompany.useOurGroups.p1IsMissingItsDart"] as string, "en", {
        company: "Demo",
      }),
    ).toBe('"Demo" is missing its DART ID');
    expect(
      renderIcuMessage(KO["components.ourCompany.useOurGroups.p1IsMissingItsDart"] as string, "ko", {
        company: "Demo",
      }),
    ).toBe('"Demo" DART 고유번호 미입력');
    expect(
      renderIcuMessage(EN["components.s5Linkage.sourceRatio"] as string, "en", {
        opex: "60.00%",
        capex: "10.00%",
        initial: "50.00%",
      }),
    ).toBe(
      "Not linked to S5 — no plan to import into S5, so ratio estimation is used (opex 60.00%, capex 10.00%, year-0 = 50.00% of revenue)",
    );
    expect(
      renderIcuMessage(KO["components.s5Linkage.sourceRatio"] as string, "ko", {
        opex: "60.00%",
        capex: "10.00%",
        initial: "50.00%",
      }),
    ).toBe(
      "S5와 연결 안 됨 — S5에 가져올 계획이 없어 비율 추정을 사용합니다 (운영비 60.00%, 설비투자 10.00%, year-0 = 매출의 50.00%)",
    );
    expect(
      renderIcuMessage(EN["components.targetScope.editor.segmentNotInPinnedVersion"] as string, "en", {
        version: "v3",
        segments: "A, B",
      }),
    ).toBe("Segments missing from this version (v3): A, B — please select again.");
    expect(
      renderIcuMessage(KO["components.targetScope.editor.segmentNotInPinnedVersion"] as string, "ko", {
        version: "v3",
        segments: "A, B",
      }),
    ).toBe("이 버전(v3)에 없는 세그먼트: A, B — 다시 선택하세요.");
    expect(
      renderIcuMessage(EN["components.brownfieldTarget.evalTab.judgedCountLabel"] as string, "en", {
        judged: 2,
        total: 5,
      }),
    ).toBe("(2/5 items judged)");
    expect(
      renderIcuMessage(KO["components.brownfieldTarget.evalTab.judgedCountLabel"] as string, "ko", {
        judged: 2,
        total: 5,
      }),
    ).toBe("(판정 2/5 항목)");
    expect(
      renderIcuMessage(EN["components.brownfieldTarget.precheckTab.confirmedChipTitle"] as string, "en", {
        assessed: 3,
        total: 5,
      }),
    ).toBe("Confirmed verdicts 3/5");
    expect(
      renderIcuMessage(KO["components.brownfieldTarget.precheckTab.confirmedChipTitle"] as string, "ko", {
        assessed: 3,
        total: 5,
      }),
    ).toBe("확정 판정 3/5");
    expect(
      renderIcuMessage(EN["components.driverLinks.attachSelectAria"] as string, "en", { opportunity: "Opp" }),
    ).toBe("Select an S1 driver to link to opportunity Opp");
    expect(
      renderIcuMessage(KO["components.driverLinks.attachSelectAria"] as string, "ko", { opportunity: "Opp" }),
    ).toBe("기회 Opp에 연결할 S1 드라이버 선택");
    expect(
      renderIcuMessage(EN["components.entryMarketDerivationPanel.segmentRemapAppliedP1P2P3P4"] as string, "en", {
        fromVersion: "v1",
        toVersion: "v2",
        appliedAt: "2026-12-17",
        appliedBy: "Mina",
      }),
    ).toBe("Stored references were moved by a segment-axis mapping (v1 → v2) — applied 2026-12-17 by Mina.");
    expect(
      renderIcuMessage(KO["components.entryMarketDerivationPanel.segmentRemapAppliedP1P2P3P4"] as string, "ko", {
        fromVersion: "v1",
        toVersion: "v2",
        appliedAt: "2026-12-17",
        appliedBy: "Mina",
      }),
    ).toBe("저장된 참조를 축 사상(v1 → v2)으로 옮겼습니다 — 2026-12-17 적용, Mina.");
    expect(
      renderIcuMessage(EN["components.segmentRemapDialog.appliedP1P2"] as string, "en", {
        references: 1,
        opportunities: 2,
      }),
    ).toBe("Moved 1 stored reference — 2 opportunities.");
    expect(
      renderIcuMessage(KO["components.segmentRemapDialog.appliedP1P2"] as string, "ko", {
        references: 2,
        opportunities: 1,
      }),
    ).toBe("저장된 참조 2건을 옮겼습니다 — 기회 1건.");
    expect(EN["components.capabilityAttainability.panel.selectedTargetP1"]).toBe(" (selected target: {target})");
    expect(KO["components.capabilityAttainability.panel.selectedTargetP1"]).toBe(" (선정 대상: {target})");
  });
});
