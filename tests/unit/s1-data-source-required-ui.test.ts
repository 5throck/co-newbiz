// S1 data_source_required UI/API/i18n seam (design
// 2026-12-15-s1-data-source-required-gate-design D-10/D-11/D-13, DEC-20261215-06):
// DataSourceRequiredNotice empty/retained states, the one-line guidance,
// the external-reference form wiring, list chips/filters, detail empty-state
// suppression, ko/en parity and source-level wiring.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import ko from "../../app/web-next/locales/ko.json";
import en from "../../app/web-next/locales/en.json";
import { dataSourceRequiredErrorMessage } from "../../app/web-next/lib/s1-grounding.ts";

const WEB = "../../app/web-next";
const { renderToStaticMarkup } = (await import(`${WEB}/node_modules/react-dom/server.js`)) as {
  renderToStaticMarkup: (el: unknown) => string;
};
const { createElement } = (await import(`${WEB}/node_modules/react/index.js`)) as {
  createElement: (type: unknown, props: unknown, ...c: unknown[]) => unknown;
};
const { NextIntlClientProvider } = (await import(`${WEB}/node_modules/next-intl`)) as {
  NextIntlClientProvider: unknown;
};
const { DataSourceRequiredNotice } = (await import(`${WEB}/components/stages/market/DataSourceRequiredNotice.tsx`)) as {
  DataSourceRequiredNotice: unknown;
};
const { IndustryTable } = (await import(`${WEB}/components/stages/market/IndustryTable.tsx`)) as {
  IndustryTable: unknown;
};
const { emptyLegacyRefAction } = (await import(`${WEB}/components/stages/market/legacy-reference.ts`)) as {
  emptyLegacyRefAction: () => Record<string, unknown>;
};

const render = (el: unknown, locale: "ko" | "en" = "ko") =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, messages: locale === "ko" ? ko : en, now: new Date(), timeZone: "Asia/Seoul" },
      el,
    ),
  );

const noticeProps = (over: Record<string, unknown> = {}) => ({
  analysisId: "ana-1",
  industryId: "ind-1",
  status: "data_source_required",
  hasGroundedVersions: false,
  latestGroundedVersionNo: null,
  geography: "global" as const,
  mode: "empty" as const,
  onRerun: () => {},
  ...over,
});

const lookup = (obj: unknown, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined),
      obj,
    );

describe("DataSourceRequiredNotice — empty state (ko)", () => {
  test("renders title/body as a polite status region, one-line guidance, reference form and rerun action (no duplicate checklist)", () => {
    const html = render(createElement(DataSourceRequiredNotice, noticeProps()));
    expect(html).toContain('data-testid="data-source-required-notice"');
    expect(html).toContain('data-mode="empty"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("<h2");
    expect(html).toContain("시장 분석 자료 필요");
    expect(html).toContain("외부 근거가 있는 시장 분석 출처가 없어 분석을 진행하지 않았습니다.");
    expect(html).toContain("자료가 없어 새 버전을 만들지 않았습니다.");
    expect(html).not.toContain("sizing-note-list");
    expect(html).not.toContain("<ul");
    expect(html).not.toContain("<li");
    expect(html).not.toContain("필요한 자료");
    expect(html).toContain(
      "아래 외부 참조 등록에서 시장 범위·기준연도·기준 시장규모·성장률(CAGR)·출처명·URL을 입력하면 됩니다.",
    );
    expect(html).toContain("시장 정의·범위 근거는 출처명과 URL에 시장 정의와 범위가 드러나도록 기재하세요.");
    expect(html).toContain('data-testid="data-source-required-reference-form"');
    expect(html).toContain("외부 참조 등록");
    expect(html).toContain('name="source_label"');
    expect(html).toContain('name="source_url"');
    expect(html).toContain('name="market_geography"');
    expect(html).toContain('name="base_year"');
    expect(html).toContain('name="base_size_b"');
    expect(html).toContain('name="target_year"');
    expect(html).toContain('name="external_cagr_pct"');
    expect(html).toContain('name="external_size_b"');
    expect(html).toContain('data-testid="external-reference-geography"');
    expect(html).toMatch(/<option[^>]*value="global"[^>]*selected/);
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>자료 등록 후 재분석<\/button>/);
    expect(html).not.toContain("SizingReport");
  });
});

describe("DataSourceRequiredNotice — retained state", () => {
  test("renders the retained banner with the kept grounded version and keeps the same guidance/form/action", () => {
    const html = render(
      createElement(
        DataSourceRequiredNotice,
        noticeProps({
          status: "completed",
          hasGroundedVersions: true,
          latestGroundedVersionNo: 13,
          mode: "retained",
        }),
      ),
    );
    expect(html).toContain('data-mode="retained"');
    expect(html).toContain('data-has-grounded-versions="true"');
    expect(html).toContain("시장 분석 자료 필요 — 최신 유효 버전 v13 유지");
    expect(html).not.toContain("<ul");
    expect(html).not.toContain("<li");
    expect(html).toContain("아래 외부 참조 등록에서 시장 범위");
    expect(html).toContain('data-testid="data-source-required-reference-form"');
    expect(html).toContain("자료 등록 후 재분석");
  });

  test("en locale parity for title/body/guidance/actions and retained banner", () => {
    const emptyEn = render(createElement(DataSourceRequiredNotice, noticeProps()), "en");
    expect(emptyEn).toContain("Market analysis data required");
    expect(emptyEn).toContain("No externally grounded market source was found, so the analysis did not run.");
    expect(emptyEn).not.toContain("<ul");
    expect(emptyEn).not.toContain("Required materials");
    expect(emptyEn).toContain(
      "Enter market scope, base year, base market size, growth rate (CAGR), source name and URL in the external reference form below.",
    );
    expect(emptyEn).toContain(
      "For market definition and scope evidence, make sure the source name and URL identify the market definition and scope.",
    );
    expect(emptyEn).toContain("Register external reference");
    expect(emptyEn).toContain("Re-analyze after providing data");
    const retainedEn = render(
      createElement(
        DataSourceRequiredNotice,
        noticeProps({
          status: "completed",
          hasGroundedVersions: true,
          latestGroundedVersionNo: 13,
          mode: "retained",
        }),
      ),
      "en",
    );
    expect(retainedEn).toContain("Market analysis data required — latest valid v13 is kept");
  });

  test("viewers without curation rights see the notice and guidance without the form/rerun action", () => {
    const html = render(createElement(DataSourceRequiredNotice, noticeProps({ canCurate: false })));
    expect(html).toContain("시장 분석 자료 필요");
    expect(html).not.toContain("<ul");
    expect(html).not.toContain("<li");
    expect(html).toContain("아래 외부 참조 등록에서 시장 범위");
    expect(html).not.toContain('data-testid="data-source-required-reference-form"');
    expect(html).not.toContain("자료 등록 후 재분석");
  });
});

describe("i18n catalog — data_source_required keys (ko/en)", () => {
  test("design key table exists non-empty in both locales with exact required copy", () => {
    const required = [
      "stages.s1.dataSourceRequired.title",
      "stages.s1.dataSourceRequired.body",
      "stages.s1.dataSourceRequired.guidance",
      "stages.s1.dataSourceRequired.registerReference",
      "stages.s1.dataSourceRequired.formHint",
      "stages.s1.dataSourceRequired.referenceSaved",
      "stages.s1.dataSourceRequired.rerunAfterReference",
      "stages.s1.dataSourceRequired.retainedBanner",
      "stages.s1.dataSourceRequired.noVersionBumped",
      "stages.s1.industryTable.dataSourceRequiredChip",
      "stages.s1.industryTable.dataSourceRequiredRetainedChip",
      "stages.s1.industryTable.dataSourceRequiredChipTitle",
      "stages.s1.industryTable.dataSourceRequiredRetainedChipTitle",
      "stages.s1.industryTable.dataSourceRequiredInline",
      "stages.s1.industryTable.dataSourceRequiredRetainedInline",
      "stages.s1.industryTable.dataSourceRequiredOpenReport",
      "stages.s1.industryListSection.dataSourceRequired",
      "errors.codes.data_source_required",
    ];
    for (const key of required) {
      for (const cat of [ko, en]) {
        const v = lookup(cat, key);
        expect([key, typeof v]).toEqual([key, "string"]);
        expect(String(v).length).toBeGreaterThan(0);
      }
    }
    expect(lookup(ko, "stages.s1.dataSourceRequired.title")).toBe("시장 분석 자료 필요");
    expect(lookup(en, "stages.s1.dataSourceRequired.title")).toBe("Market analysis data required");
    expect(lookup(ko, "stages.s1.dataSourceRequired.body")).toBe(
      "외부 근거가 있는 시장 분석 출처가 없어 분석을 진행하지 않았습니다. 아래 자료를 등록한 뒤 재분석하세요.",
    );
    expect(lookup(en, "stages.s1.dataSourceRequired.body")).toBe(
      "No externally grounded market source was found, so the analysis did not run. Provide the materials below and re-analyze.",
    );
    expect(lookup(ko, "stages.s1.dataSourceRequired.retainedBanner")).toBe(
      "시장 분석 자료 필요 — 최신 유효 버전 v{p1} 유지",
    );
    expect(lookup(en, "stages.s1.dataSourceRequired.retainedBanner")).toBe(
      "Market analysis data required — latest valid v{p1} is kept",
    );
    expect(lookup(ko, "stages.s1.dataSourceRequired.noVersionBumped")).toBe("자료가 없어 새 버전을 만들지 않았습니다.");
    expect(lookup(ko, "stages.s1.dataSourceRequired.guidance")).toBe(
      "아래 외부 참조 등록에서 시장 범위·기준연도·기준 시장규모·성장률(CAGR)·출처명·URL을 입력하면 됩니다.",
    );
    expect(lookup(en, "stages.s1.dataSourceRequired.guidance")).toBe(
      "Enter market scope, base year, base market size, growth rate (CAGR), source name and URL in the external reference form below.",
    );
    for (const removed of [
      "stages.s1.dataSourceRequired.checklistTitle",
      "stages.s1.dataSourceRequired.checklistScope",
      "stages.s1.dataSourceRequired.checklistBaseYear",
      "stages.s1.dataSourceRequired.checklistBaseSize",
      "stages.s1.dataSourceRequired.checklistCagr",
      "stages.s1.dataSourceRequired.checklistSourceLabel",
      "stages.s1.dataSourceRequired.checklistSourceUrl",
      "stages.s1.dataSourceRequired.checklistDefinition",
    ]) {
      expect(lookup(ko, removed)).toBeUndefined();
      expect(lookup(en, removed)).toBeUndefined();
    }
    expect(lookup(ko, "errors.codes.data_source_required")).toBe(
      "외부 근거가 있는 시장 분석 출처가 없습니다. 시장 범위·기준연도·기준 시장규모·CAGR·출처명/URL·시장 정의 근거를 등록한 뒤 재분석하세요.",
    );
    expect(lookup(en, "errors.codes.data_source_required")).toBe(
      "No externally grounded market source is available. Provide market scope, base year, base market size, CAGR, source name/URL and market definition evidence, then re-analyze.",
    );
    expect(lookup(ko, "stages.s1.industryTable.dataSourceRequiredChip")).toBe("시장 분석 자료 필요");
    expect(lookup(en, "stages.s1.industryTable.dataSourceRequiredChip")).toBe("Market analysis data required");
    expect(lookup(ko, "stages.s1.industryListSection.dataSourceRequired")).toBe("자료 필요");
    expect(lookup(en, "stages.s1.industryListSection.dataSourceRequired")).toBe("Data needed");
  });

  test("the dataSourceRequired namespace key trees match between ko and en", () => {
    const keys = (o: unknown, prefix = ""): string[] =>
      Object.entries(o as Record<string, unknown>).flatMap(([k, v]) =>
        v && typeof v === "object" ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
      );
    const nsOf = (c: Record<string, unknown>) =>
      (c.stages as { s1: { dataSourceRequired: Record<string, unknown> } }).s1.dataSourceRequired;
    const k = nsOf(ko);
    const e = nsOf(en);
    expect(keys(k).sort()).toEqual(keys(e).sort());
    for (const obj of [k, e]) for (const key of keys(obj)) expect(String(obj[key]).length).toBeGreaterThan(0);
  });
});

describe("IndustryTable — data_source_required chip/notice/filters", () => {
  const analysis = (over: Record<string, unknown> = {}) => ({
    id: "ana-1",
    status: "data_source_required",
    current_step: 0,
    latest_version: null,
    created_at: "2026-12-15T00:00:00.000Z",
    completed_at: null,
    error_message: dataSourceRequiredErrorMessage("global"),
    ...over,
  });
  const row = (id: string, name: string, over: Record<string, unknown> = {}) => ({
    id,
    name_ko: name,
    name_en: null,
    ksic_code: null,
    driver_count: 0,
    analysis: analysis(over),
  });
  const buildCtx = (rows: unknown[], over: Record<string, unknown> = {}) => ({
    overview: {
      industries: rows,
      drivers: [],
      stats: { value_chain_links: 0, proxy_links: 0, series_count: 0, observation_count: 0 },
    },
    editing: null,
    selectedIndustry: null,
    setEditing: () => {},
    canCurate: true,
    pinBusyId: null,
    togglePin: async () => {},
    loadDetail: () => {},
    savingEdit: false,
    visibleIndustries: rows,
    flatRows: rows.map((ind) => ({ ind, relation: null, childCount: 0, expanded: false, onToggle: null })),
    saveEdit: async () => {},
    deleteIndustry: () => {},
    STALE_DAYS: 90,
    relDate: () => "2026-12-15",
    rerunAnalysis: async () => {},
    legacyRefAction: emptyLegacyRefAction(),
    retireLegacyReferenceAndRerun: async () => {},
    ...over,
  });

  test("status=data_source_required shows the distinct chip (not generic failure), inline status notice and retains rerun", () => {
    const rows = [row("ind-1", "데이터센터 비상전원 시험서비스")];
    const ctx = buildCtx(rows);
    const html = render(createElement(IndustryTable, { ctx, rows: ctx.flatRows }));
    expect(html).toContain('data-testid="data-source-required-ana-1"');
    expect(html).toContain("시장 분석 자료 필요");
    expect(html).toContain("기준연도(base_year)");
    expect(html).not.toContain(">분석 실패</span>");
    expect(html).toContain('data-testid="data-source-required-notice-ana-1"');
    expect(html).toContain('role="status"');
    expect(html).toContain("리포트에서 외부 참조 등록");
    expect(html).toMatch(/<button[^>]*class="btn-ghost btn-sm sizing-rerun-btn"[^>]*>재분석<\/button>/);
  });

  test("completed + data_source_required error_message shows the retained chip and inline notice (not generic failed vN kept)", () => {
    const rows = [
      row("ind-1", "청정수소 발전사업", {
        status: "completed",
        latest_version: 10,
        completed_at: "2026-12-14T00:00:00.000Z",
      }),
    ];
    const ctx = buildCtx(rows);
    const html = render(createElement(IndustryTable, { ctx, rows: ctx.flatRows }));
    expect(html).toContain('data-testid="data-source-required-ana-1"');
    expect(html).toContain("시장 분석 자료 필요 · v10 유지");
    expect(html).not.toContain("재분석 실패 (v10 유지)");
    expect(html).toContain("최신 유효 버전 v10을 유지 중입니다");
  });

  test("a non-data-source completed error still renders the existing failed-vN-kept chip", () => {
    const rows = [
      row("ind-1", "산업", {
        status: "completed",
        latest_version: 4,
        completed_at: "2026-12-14T00:00:00.000Z",
        error_message: "analysis failed: timeout",
      }),
    ];
    const ctx = buildCtx(rows);
    const html = render(createElement(IndustryTable, { ctx, rows: ctx.flatRows }));
    expect(html).toContain("재분석 실패 (v4 유지)");
    expect(html).not.toContain('data-testid="data-source-required-ana-1"');
  });

  test("en locale chip parity", () => {
    const rows = [row("ind-1", "Industry")];
    const ctx = buildCtx(rows);
    const html = render(createElement(IndustryTable, { ctx, rows: ctx.flatRows }), "en");
    expect(html).toContain("Market analysis data required");
    expect(html).toContain("Register external reference in report");
  });
});

describe("source wiring — D-10/D-11", () => {
  const srcOf = (rel: string) => readFileSync(new URL(`${WEB}/${rel}`, import.meta.url), "utf8");

  test("DataSourceRequiredNotice mounts the existing external-reference PUT form and no direct /rerun POST", () => {
    const src = srcOf("components/stages/market/DataSourceRequiredNotice.tsx");
    expect(src).toContain("/api/market-overview/industry/");
    expect(src).toContain("/external-reference");
    expect(src).toContain("api.put(");
    expect(src).toContain("source_label");
    expect(src).toContain("source_url");
    expect(src).toContain("market_geography");
    expect(src).toContain("base_year");
    expect(src).toContain("base_size_b");
    expect(src).toContain("target_year");
    expect(src).toContain("external_cagr_pct");
    expect(src).toContain("external_size_b");
    expect(src).not.toContain("REQUIRED_MATERIAL_FIELDS");
    expect(src).not.toContain("sizing-note-list");
    expect(src).not.toContain("checklistTitle");
    expect(src).toContain('t("guidance")');
    expect(src).toContain('role="status"');
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain('type="button"');
    expect(src).toContain("onRerun");
    expect(src).toContain("reference_incoherent");
    expect(src).not.toMatch(/api\.post\([\s\S]{0,200}?\/rerun/);
  });

  test("MarketReport renders DataSourceRequiredNotice for empty/retained and suppresses the matrix/report when empty", () => {
    const src = srcOf("components/stages/market/MarketReport.tsx");
    expect(src).toContain("<DataSourceRequiredNotice");
    expect(src).toContain('mode="empty"');
    expect(src).toContain('mode="retained"');
    expect(src).toContain("data_state");
    expect(src).toContain("isDataSourceRequiredMessage");
    expect(src).toContain("has_grounded_versions");
    expect(src).toContain("latest_grounded_version_no");
    expect(src).toContain("analysisRefreshKey");
    expect(src).toContain("!dataSourceEmpty && matrix &&");
    expect(src).toContain("onRequestRerun(analysisId)");
    expect(src).not.toMatch(/api\.post\([\s\S]{0,200}?\/rerun/);
  });

  test("MarketAnalysisStage passes the overview revision token and the shared rerun modal callback", () => {
    const src = srcOf("components/stages/market/MarketAnalysisStage.tsx");
    expect(src).toContain("analysisRefreshKey={analysisRefreshKey}");
    expect(src).toContain("void openLinkModal(detail.industry.name_ko, rid");
  });

  test("types.ts carries data_source_required status and the data_state contract (no invalidated_at in versions)", () => {
    const src = srcOf("components/stages/market/types.ts");
    expect(src).toContain('"data_source_required"');
    expect(src).toContain("interface AnalysisDataState");
    expect(src).toContain("has_grounded_versions: boolean;");
    expect(src).toContain("latest_grounded_version_no: number | null;");
    expect(src).toContain("required_materials: readonly string[];");
    expect(src).toContain("data_state?: AnalysisDataState");
    expect(src).not.toContain("invalidated_at");
  });

  test("list status filter/counts include a data_source_required bucket", () => {
    const list = srcOf("components/stages/market/useMarketList.ts");
    expect(list).toContain("data_source_required");
    expect(list).toContain("isDataSourceRequiredMessage");
    const data = srcOf("components/stages/market/useMarketData.ts");
    expect(data).toContain('"data_source_required"');
    const section = srcOf("components/stages/market/IndustryListSection.tsx");
    expect(section).toContain('["data_source_required", t("dataSourceRequired")]');
  });

  test("IndustryTable imports the shared predicate and keeps the legacy alert before the data-needed notice", () => {
    const src = srcOf("components/stages/market/IndustryTable.tsx");
    expect(src).toContain("isDataSourceRequiredMessage");
    expect(src).toContain("dataSourceRequiredChip");
    expect(src).toContain("dataSourceRequiredRetainedChip");
    expect(src.indexOf("legacy-reference-error-")).toBeGreaterThan(-1);
    expect(src.indexOf("dataSourceRequiredOpenReport")).toBeGreaterThan(src.indexOf("legacyReferenceRetireAndRerun"));
    const report = srcOf("components/stages/market/MarketReport.tsx");
    expect(report).not.toContain("api.post(");
  });
});
