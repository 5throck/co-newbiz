// 재무분석 탭 (BEP Analysis · 연도별 재무 명세, 2026-10-19 decider ask):
// deterministicCaseYearTable breaks the deterministic case into per-year
// 매출/운영비/설비투자/순현금흐름 matching the legacy FCF vector, respects the
// spending window (종료 이후 0), and the tab structure carries the new key.
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import {
  deterministicCaseYearTable,
  deterministicCashflows,
  resolveBusinessCaseParamsDefaults,
  type BusinessCaseParams,
  type CaseInputs,
} from "../../app/web-next/lib/business-case-generator.ts";

/** Synthetic s5_plan_full inputs — reading the live dev db here made this test
 *  depend on local state AND on suite order (business-case.test.ts re-points
 *  CO_NEWBIZ_DB_PATH for the rest of the process). */
function inputsFor(basis: BusinessCaseParams["investmentBasis"], overrides?: Partial<CaseInputs>): CaseInputs {
  return {
    projectId: "01TESTPROJECT0000000000",
    marketSizeKrwM: 100000,
    anchorGrowth: 0.03,
    wacc: {
      value: 0.08,
      source: "default",
      assumption_id: null,
      run_id: null,
      as_of: null,
      rationale: null,
      anchor_ref: null,
    },
    bcParams: { ...resolveBusinessCaseParamsDefaults(), investmentBasis: basis },
    s5Plan: {
      modelId: "model-1",
      horizonYears: 5,
      capexByYear: [2200, 2000, 0, 0, 0],
      laborOpexByYear: [6360, 6360, 6360, 6360, 6360],
      govRndByYear: [0, 0, 0, 0, 0],
      opexCovered: [true, true, true, true, true],
      skippedLines: 0,
      lineHash: "abc",
    },
    ...overrides,
  } as CaseInputs;
}

describe("deterministicCaseYearTable (재무분석 탭 데이터)", () => {
  test("per-year breakdown reconciles exactly with the legacy FCF vector", () => {
    const inputs = inputsFor("s5_plan_full");
    for (const scenario of ["base", "downside", "upside"] as const) {
      const legacy = deterministicCashflows(inputs, scenario);
      const t = deterministicCaseYearTable(inputs, scenario);
      expect(t.basis).toBe("s5_plan");
      expect(t.rows.map((r) => r.fcf)).toEqual(legacy);
      expect(t.rows[0].fcf).toBe(0); // plan-year aligned: no year-0 outflow without pre-launch
      expect(t.npv).not.toBeNaN();
    }
    const base = deterministicCaseYearTable(inputs, "base");
    // 2026-10-19 plan-year alignment: year n carries plan year n (same columns as the S5 table).
    expect(base.initialInvestment).toBe(0); // no pre-launch spend in this fixture
    expect(base.rows[1].capex).toBe(2200); // plan 연차 1
    expect(base.rows[2].capex).toBe(2000); // plan 연차 2
    expect(base.bepYear === null || base.bepYear > 0).toBe(true); // payback depends on the revenue anchor
  });
  test("손익분기 매출 fires on fixed-opex years and solves each branch's fcf structure", () => {
    const plan = inputsFor("s5_plan_full");
    const t = deterministicCaseYearTable(plan, "base");
    const y1 = t.rows[1];
    // s5_plan branch: fcf = (rev − opex)·util − capex → BEP rev = opex + capex/util
    expect(y1.breakEvenRevenue).toBeCloseTo(y1.opex + y1.capex / y1.utilization, 6);
    expect(t.rows.every((r) => r.year === 0 || r.breakEvenRevenue !== null)).toBe(true);
    // ratio basis: opex is revenue-proportional — no break-even revenue exists
    const ratio = deterministicCaseYearTable(inputsFor("ratio"), "base");
    expect(ratio.rows.every((r) => r.year === 0 || r.breakEvenRevenue === null)).toBe(true);
    // s5_plan (non-full): covered flag irrelevant — opex stays ratio-based
    const nonFull = deterministicCaseYearTable(inputsFor("s5_plan"), "base");
    expect(nonFull.rows.every((r) => r.year === 0 || r.breakEvenRevenue === null)).toBe(true);
  });
  test("brownfield: an acquisition-priced case books the EV at year 0 and exits at the entry multiple", () => {
    // 2026-10-19 decider question: the S5-linked build-out model is GREENFIELD only;
    // a brownfield case pays the acquisition price and recovers it through the exit.
    const inputs = {
      ...inputsFor("ratio"),
      revenueAnchor: { krwM: 40000, source: "대상 회사 최연 매출 (test)" },
      acquisition: { evRevenue: 3, source: "컴프 test" },
    } as CaseInputs;
    const t = deterministicCaseYearTable(inputs, "base");
    expect(t.initialInvestment).toBe(120000); // 40,000 × 3.0×
    expect(t.exitValue).toBeGreaterThan(0); // final-year revenue × the same multiple
    expect(t.basis).toBe("ratio"); // no S5 plan on an M&A case
    // no plan → no fixed-opex year → no revenue break-even (proportional costs)
    expect(t.rows.every((r) => r.year === 0 || r.breakEvenRevenue === null)).toBe(true);
  });

  test("exit split: 처분가 배수(bc.exit_ev_revenue) moves only the exit value; unpinned reuses the entry multiple (2026-10-19 decider direction)", () => {
    const mk = (exit: number | null) =>
      ({
        ...inputsFor("ratio"),
        revenueAnchor: { krwM: 40000, source: "대상 최연 매출 (test)" },
        acquisition: { evRevenue: 3, source: "밴드 기본 (test)" },
        bcParams: { ...inputsFor("ratio").bcParams, exitEvRevenue: exit },
      }) as CaseInputs;
    // unpinned: exit = entry multiple (멀티플 확대 없음)
    const same = deterministicCaseYearTable(mk(null), "base");
    expect(same.initialInvestment).toBe(120000); // 40,000 × 3.0 (band default)
    expect(same.exitValue).toBeCloseTo(same.rows[same.rows.length - 1].revenue * 3, 6);
    // pinned 4.5: only the exit moves; the price stays at the entry multiple
    const pinned = deterministicCaseYearTable(mk(4.5), "base");
    expect(pinned.initialInvestment).toBe(120000);
    expect(pinned.exitValue).toBeCloseTo(same.exitValue * 1.5, 6);
    expect(pinned.npv).not.toBe(same.npv);
  });

  test("s5_pnl keeps the utilization-into-revenue break-even form", () => {
    const pnl = inputsFor("s5_pnl");
    const t = deterministicCaseYearTable(pnl, "base");
    const y1 = t.rows[1];
    // fcf = rev·util − opex − capex → BEP rev = (opex + capex)/util
    expect(y1.breakEvenRevenue).toBeCloseTo((y1.opex + y1.capex) / y1.utilization, 6);
  });
});

describe("S8 tab restructure: 재무분석 → 대상회사 + 신규 재무분석(bep) 탭", () => {
  const read = (f: string) => readFileSync(f, "utf8");

  test("stage-tabs carries 대상회사 (renamed) and the new 재무분석(bep) sub-tab", () => {
    const src = read("app/web-next/lib/stage-tabs.ts");
    const koCatalog = JSON.parse(read("app/web-next/locales/ko.json")) as Record<string, any>;
    expect(src).toContain('seg: "/wacc", label: "WACC"'); // static acronym stays inline
    expect(src).toContain('query: "bep"');
    expect(src).toContain('labelKey: tabKey("bep")');
    expect(koCatalog.components.stageTabs.tab.bep).toBe("재무분석");
    expect(src).toContain('query: "financial-model"');
    expect(src).toContain('labelKey: tabKey("financialModel")');
    expect(koCatalog.components.stageTabs.tab.financialAnalysis).toBe("대상회사");
    const goals = read("app/web-next/lib/business-goals-view.ts");
    expect(goals).toContain('"bep"');
    expect(goals).toContain('"financial-analysis", "bep", "params"');
  });

  test("the stage renders the BEP panel; the old panel keeps its route", () => {
    const stage = read("app/web-next/components/stages/BusinessCaseStage.tsx");
    // 2026-11-17: pin updated — the bep site is now wrapped in an aria tabpanel div (tabpanel wiring, #906 follow-up).
    expect(stage).toContain('{tab === "bep" && (');
    expect(stage).toContain("<BepAnalysisPanel projectId={projectId} />");
    expect(stage).toContain('label: t("targetCompany")');
    expect(read("app/web-next/components/stages/BepAnalysisPanel.tsx")).toContain("BEP Analysis");
  });

  test("AI 밴드 추천: the route drafts (never writes) and degrades honestly without an LLM", () => {
    const route = read("app/web-next/app/api/projects/[id]/business-case/ev-band/recommend/route.ts");
    // boundary #2: recommendation only — the person's POST stays the only writer
    expect(route).toContain("THE ENDPOINT WRITES NOTHING");
    expect(route).not.toContain("recordEvRevenueBand");
    // strict validation reuses the band rules; one repair retry
    expect(route).toContain("validateEvBandInput");
    expect(route).toContain("repair");
    // without a brownfield subject it refuses honestly (no thin-air drafting)
    expect(route).toContain("no_subject");
    // panel: the button prefills, never confirms
    const panel = read("app/web-next/components/business-case/ParamsPanel.tsx");
    expect(panel).toContain("evband-ai-recommend");
    expect(panel).toContain("setBandMin(String(r.data.draft.min))");
  });

  test("brownfield: the route resolves a subject target and the panel labels the acquisition price", () => {
    const route = read("app/web-next/app/api/projects/[id]/business-case/bep/route.ts");
    expect(route).toContain("caseInputsForTarget");
    expect(route).toContain("listShortlistSubjects");
    expect(route).toContain("acquisition:");
    const panel = read("app/web-next/components/stages/BepAnalysisPanel.tsx");
    // i18n: labels moved to the catalog — pin the keys (stages.s8.bepAnalysis.*).
    expect(panel).toContain('t("acquisitionPriceEv")');
    expect(panel).toContain('t("thisIsAnMA")');
    // An M&A case splits the price from operating capex in the year table/chart
    // (2026-10-19 decider direction: `설비투자` is the wrong label for the price).
    expect(panel).toContain('[tc("acquisitionPrice"), (r: YearRow) => (r.year === 0 ? r.capex : 0)]');
    expect(panel).toContain('[tc("capexOperating"), (r: YearRow) => (r.year === 0 ? 0 : r.capex)]');
  });

  test("the panel reads the scenario tables off the route payload's `scenarios` key (regression: flat read stuck the tab on 불러오는 중)", () => {
    const panel = read("app/web-next/components/stages/BepAnalysisPanel.tsx");
    expect(panel).toContain("interface BepPayload");
    expect(panel).toContain("r.data?.scenarios ?? null");
    // and the route actually nests the tables under `scenarios`
    const route = read("app/web-next/app/api/projects/[id]/business-case/bep/route.ts");
    expect(route).toContain("scenarios: Object.fromEntries");
  });
});
