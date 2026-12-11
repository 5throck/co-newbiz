// biome-ignore-all lint/suspicious/noExplicitAny: test-only payload reads — the
// assertions pin exact field values deep inside the stored matrix, so a typed
// envelope would restate every literal twice; the anys never cross a trust boundary.
/**
 * Quantitative web grounding for the S1 sizing pipeline (design
 * 2026-11-06-s1-quantitative-web-grounding): item-level extraction validation
 * (value + excerpt index range + URL match + sanity bounds), the consensus
 * precedence chain (recorded reference > web extraction > LLM prior > unset),
 * the step 5-B `captured_from='web_research'` single persist, anchor URL
 * grounding for validated entries only, honest one-notch grade upgrades with
 * fallback grades intact, and the ~10-query/launch cost bound — lib-level
 * against scratch SQLite, driven by the same stubbed LLM seam and the
 * network-free web-research override as sizing-matrix-guard.test.ts.
 */
import { test, expect, describe, afterAll, beforeEach, mock } from "bun:test";
import { existsSync, rmSync } from "node:fs";
// type-only fixture annotation (below) — import type is erased at runtime
import type { TopDownConsensusSource } from "../../app/web-next/lib/market-sizing-pipeline.ts";
// 순수 스키마·헬퍼 (llm.ts 의존 없음 — 정적 임포트 안전): 권역 퇴화 감지 설계의
// 헬퍼(design 2026-12-11-region-degeneracy-detection)와 하위 호환 가드.
import {
  isCompleteSizingMatrix,
  markDegenerateRegions,
  type MatrixRegion,
} from "../../app/web-next/lib/market-sizing.ts";

const TEST_DB_PATH = "db/data/test-sizing-web-grounding.sqlite";
process.env.CO_NEWBIZ_DB_PATH = TEST_DB_PATH;
process.env.CO_NEWBIZ_QUEUE_NO_SPAWN = "1";
for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);

// LLM seam — same mock.module discipline as sizing-matrix-guard.test.ts: the
// originals are snapshotted BY VALUE before the patch, the wrapper is armed
// only inside the pipeline describe, and disarmed it forwards to the
// pre-patch originals (sibling suites keep their env-driven behavior).
// Extraction calls (R2 protocol, identified by the marker in the instruction)
// are dispatched to their own JSON stub so one run can serve the step parsers
// and the extraction contract independently.
const realLlm = await import("../../app/web-next/lib/llm.ts");
const realLlmSnapshot = { ...realLlm };
const realIsLlmConfigured = realLlmSnapshot.isLlmConfigured;
const realCompleteOrFallback = realLlmSnapshot.completeOrFallback;
const EXTRACTION_MARKER = "웹 발췌 정량 추출";
const llmStub: {
  armed: boolean;
  json: Record<string, unknown>;
  extractJson: Record<string, unknown>;
  prompts: string[];
  /** 권역 퇴화 감지 전용 — 이 표식이 들어있는 프롬프트에는 JSON 파싱이 실패하는
   *  원문을 돌려 cagrJson === null(오프라인 스켈레톤) 경로를 재현한다. 미설정이면
   *  기존 동작 그대로라 기존 테스트와 무영향. */
  notJsonMarkers?: string[];
} = {
  armed: false,
  json: {},
  extractJson: { items: [] },
  prompts: [],
};
mock.module("../../app/web-next/lib/llm.ts", () => ({
  ...realLlmSnapshot,
  isLlmConfigured: () => (llmStub.armed ? true : realIsLlmConfigured()),
  completeOrFallback: (messages: unknown, fallback: unknown, opts?: { maxTokens?: number }) => {
    if (!llmStub.armed) {
      return realCompleteOrFallback(
        messages as Parameters<typeof realCompleteOrFallback>[0],
        fallback as Parameters<typeof realCompleteOrFallback>[1],
        opts as Parameters<typeof realCompleteOrFallback>[2],
      );
    }
    const text = JSON.stringify(messages);
    llmStub.prompts.push(text);
    if (text.includes(EXTRACTION_MARKER)) {
      return Promise.resolve({ source: "llm" as const, text: JSON.stringify(llmStub.extractJson) });
    }
    if (llmStub.notJsonMarkers?.some((m) => text.includes(m))) {
      return Promise.resolve({ source: "llm" as const, text: "스텁 원문 — JSON 아님" });
    }
    return Promise.resolve({
      source: "llm" as const,
      text: opts?.maxTokens === 400 ? "스텁 단계 요약 — 테스트 고정문" : JSON.stringify(llmStub.json),
    });
  },
}));

const { resetDb, getDb } = await import("../../db/client.ts");
const { runMigrations } = await import("../../db/migrate.ts");
resetDb();
runMigrations(TEST_DB_PATH);
const db = getDb(TEST_DB_PATH);
const { appendExternalReference, resolveExternalReference, supersedeExternalReference } = await import(
  "../../app/web-next/lib/market-calibration.ts"
);
const {
  EXCERPT_VALUE_BOUNDS,
  extractFromExcerpts,
  getQuantSearchQueryCountForTests,
  resetQuantSearchQueryCountForTests,
  resolveTopDownConsensus,
  runSizingPipeline,
  validateExcerptItems,
} = await import("../../app/web-next/lib/market-sizing-pipeline.ts");
const { setWebResearchOverrideForTests } = await import("../../app/web-next/lib/web-research.ts");
const { ulid } = await import("../../db/lib/ulid.ts");

const NOW = new Date().toISOString();
// Canned search excerpts — the override hands this list to EVERY search call,
// so each quantitative search segment sees the same excerpts. Validated
// extraction items must quote excerpt[0]'s URL back.
const SOURCES = [
  {
    title: "글로벌 리서치 전망 리포트",
    url: "https://example.com/report-1",
    snippet: "2026년 글로벌 시장 규모는 12.8B 달러이며 2030년 42.5B 달러 전망, 연평균 성장률은 8.0%이다.",
  },
  {
    title: "국내 산업 보고서",
    url: "https://example.com/report-2",
    snippet: "국내 시장은 연평균 6.5% 성장이 전망된다.",
  },
];
// design 2026-12-11 동일-URL 중복 스텁 — 문자열로는 다르지만 normUrl 동등(scheme/
// www/query/trailing-slash 변형)한 두 발췌 URL. 발췌 검증(URL 정확 일치)은 통과하므로
// 두 항목 모두 웹 접지 앵커 소스로 진입해 중복 통합의 대상이 된다.
const VARIANT_URL_SOURCES = [
  {
    title: "www·쿼리 변형 발췌",
    url: "https://www.example.com/report-1?utm_source=t",
    snippet: "2026년 글로벌 시장 규모는 12.8B 달러이며 2030년 42.5B 달러 전망, 연평균 성장률은 8.0%이다.",
  },
  {
    title: "http·슬래시 변형 발췌",
    url: "http://example.com/report-1/",
    snippet: "국내 시장은 연평균 6.5% 성장이 전망된다.",
  },
];

afterAll(async () => {
  resetDb();
  setWebResearchOverrideForTests(null);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);
      return;
    } catch {
      await Bun.sleep(50 * (attempt + 1));
    }
  }
});

// ── R2: 항목 단위 검증 규칙 ──
describe("validateExcerptItems — 항목 단위 검증 규칙 (R2)", () => {
  const fields = ["cagr"];

  test("값 존재 + 인덱스 범위 + URL 일치를 모두 충족한 항목만 provenance와 함께 통과", () => {
    const items = validateExcerptItems(
      [{ source_label: "리서치 기관", url: SOURCES[0].url, excerpt_index: 0, cagr: 0.08 }],
      SOURCES,
      fields,
      EXCERPT_VALUE_BOUNDS,
    );
    expect(items).toEqual([{ excerptIndex: 0, label: "리서치 기관", url: SOURCES[0].url, values: { cagr: 0.08 } }]);
  });

  test("범위 밖 발췌 인덱스는 그 항목만 폐기한다(전체 폐기 아님 — 항목 단위 폴백)", () => {
    const items = validateExcerptItems(
      [
        { source_label: "x", url: SOURCES[0].url, excerpt_index: 99, cagr: 0.08 },
        { source_label: "y", url: SOURCES[1].url, excerpt_index: 1, cagr: 0.065 },
      ],
      SOURCES,
      fields,
      EXCERPT_VALUE_BOUNDS,
    );
    expect(items.map((i) => i.excerptIndex)).toEqual([1]);
  });

  test("URL이 해당 발췌와 불일치하면 폐기한다(발췌에 없는 출처의 값 차단)", () => {
    const items = validateExcerptItems(
      [
        { source_label: "위조 출처", url: "https://fabricated.example.com/x", excerpt_index: 0, cagr: 0.08 },
        { source_label: "정합 출처", url: SOURCES[0].url, excerpt_index: 0, cagr: 0.08 },
      ],
      SOURCES,
      fields,
      EXCERPT_VALUE_BOUNDS,
    );
    expect(items.map((i) => i.label)).toEqual(["정합 출처"]);
  });

  test("값 누락과 상식 경계 밖 값(cagr ≥ 1, 음수)은 폐기한다", () => {
    const items = validateExcerptItems(
      [
        { source_label: "a", url: SOURCES[0].url, excerpt_index: 0 },
        { source_label: "b", url: SOURCES[0].url, excerpt_index: 0, cagr: 1.2 },
        { source_label: "c", url: SOURCES[0].url, excerpt_index: 0, cagr: -0.05 },
        { source_label: "d", url: SOURCES[0].url, excerpt_index: 0, cagr: 0.08 },
      ],
      SOURCES,
      fields,
      EXCERPT_VALUE_BOUNDS,
    );
    expect(items.map((i) => i.label)).toEqual(["d"]);
  });

  test("extractFromExcerpts — 발췌가 비면 추출 호출을 아예 발사하지 않는다(검색 공백 날조 금지)", async () => {
    let called = 0;
    const out = await extractFromExcerpts({
      ask: async () => {
        called++;
        return {};
      },
      industry: "테스트 산업",
      purpose: "단위 테스트",
      excerpts: [],
      schemaHint: `{"source_label":"x","url":"y","excerpt_index":0,"cagr":0.08}`,
      numericFields: ["cagr"],
    });
    expect(out).toEqual([]);
    expect(called).toBe(0);
  });
});

// ── R4/R9: 컨센서스 우선순위 해석 (순수 경로) ──
describe("resolveTopDownConsensus — 우선순위(기록 참조 > 웹 추출 > LLM 선험 > 미입력)", () => {
  // Type-only fix: without the annotation the fixture's captured_from widens to
  // string and fails TopDownConsensusSource assignability (runtime unchanged).
  const ref: TopDownConsensusSource = {
    source_label: "Gartner 전망",
    source_url: "https://example.com/gartner",
    captured_from: "user",
    external_cagr_pct: 8.74,
  };

  test("기록 참조가 웹 추출·LLM 선험보다 우선하고 origin user(원문 URL 포함)를 표기한다", () => {
    const td = resolveTopDownConsensus({
      externalReference: ref,
      llmCagrFrac: 0.09,
      webExtraction: { cagrPct: 7.2, sourceLabel: "웹 출처", sourceUrl: "https://example.com/w" },
    });
    expect(td.topDownCagr).toBe(8.7);
    // design 2026-11-13 §3.3c — the note leads with the per-captured_from
    // phrase (no raw captured_from interpolation); origin follows captured_from.
    expect(td.toleranceNote).toContain("사람이 기록한 외부 참조(Gartner 전망)");
    expect(td.toleranceNote).toContain("원문 출처 확인됨");
    expect(td.source).toEqual({ label: "Gartner 전망", url: "https://example.com/gartner", origin: "user" });
  });

  test("llm_prior 기록 참조는 '파이프라인이 저장한 LLM 선험 참조(검증 필요)'로 표기되고 origin이 captured_from을 따른다 (design 2026-11-13 §3.3c)", () => {
    const td = resolveTopDownConsensus({
      externalReference: { ...ref, captured_from: "llm_prior" as const },
      llmCagrFrac: null,
    });
    expect(td.topDownCagr).toBe(8.7);
    expect(td.toleranceNote).toContain("파이프라인이 저장한 LLM 선험 참조(검증 필요)(Gartner 전망)");
    expect(td.toleranceNote).toContain("원문 출처 미확인");
    expect(td.toleranceNote).toContain("내부 정합성 확인으로만 사용(독립 검증 아님)");
    expect(td.toleranceNote).not.toContain("사람이 기록한");
    expect(td.summaryLabel).toBe("8.7% (기록된 외부 참조)");
    expect(td.source).toEqual({ label: "Gartner 전망", url: "https://example.com/gartner", origin: "llm_prior" });
  });

  test("web_research 기록 참조는 '웹 검색으로 입수한 참조'로 표기된다 (design 2026-11-13 §3.3c)", () => {
    const td = resolveTopDownConsensus({
      externalReference: { ...ref, captured_from: "web_research" as const, source_url: null },
      llmCagrFrac: null,
    });
    expect(td.toleranceNote).toContain("웹 검색으로 입수한 참조(Gartner 전망)");
    expect(td.toleranceNote).toContain("원문 출처 확인됨");
    expect(td.source).toEqual({ label: "Gartner 전망", origin: "web_research" });
  });

  test("웹 추출 성공분이 LLM 선험보다 우선하고 origin web_research + 출처 {label, url}을 표기한다", () => {
    const td = resolveTopDownConsensus({
      externalReference: null,
      llmCagrFrac: 0.09,
      webExtraction: { cagrPct: 7.26, sourceLabel: "웹 출처", sourceUrl: "https://example.com/w" },
    });
    expect(td.topDownCagr).toBe(7.3);
    expect(td.summaryLabel).toBe("7.3% (웹 검색 추출)");
    expect(td.toleranceNote).toContain("웹 검색 발췌에서 추출한 값(웹 출처)");
    expect(td.toleranceNote).toContain("원문 확인 전");
    expect(td.source).toEqual({ label: "웹 출처", url: "https://example.com/w", origin: "web_research" });
  });

  test("웹 추출이 없으면 기존 LLM 선험 경로(문구 불변) — origin llm_prior", () => {
    const td = resolveTopDownConsensus({
      externalReference: null,
      llmCagrFrac: 0.08,
      llmSourceLabel: "글로벌 기관 전망 평균",
    });
    expect(td.topDownCagr).toBe(8);
    expect(td.summaryLabel).toBe("8.0%");
    expect(td.toleranceNote).toBe(
      "탑다운 컨센서스는 LLM 지식 기반 추정 — 원문 출처 확인 전. 내부 정합성 확인으로만 사용(독립 검증 아님).",
    );
    expect(td.source).toEqual({ label: "글로벌 기관 전망 평균", origin: "llm_prior" });
  });

  test("미입력은 source를 실지 않는다(0 — 절대 날조하지 않는다)", () => {
    const td = resolveTopDownConsensus({ externalReference: null, llmCagrFrac: null, webExtraction: null });
    expect(td.topDownCagr).toBe(0);
    expect(td.source).toBeUndefined();
  });
});

// ── 파이프라인 수준: 단계별 흐름·열화·저장·등급·비용 상한 ──
describe("runSizingPipeline — 웹 접지 단계별 흐름", () => {
  beforeEach(() => {
    llmStub.armed = true;
    llmStub.prompts.length = 0;
    llmStub.json = {};
    llmStub.extractJson = { items: [] };
    llmStub.notJsonMarkers = undefined;
    resetQuantSearchQueryCountForTests();
    setWebResearchOverrideForTests({ configured: false, sources: [] });
  });
  afterAll(() => {
    llmStub.armed = false;
    setWebResearchOverrideForTests(null);
    resetQuantSearchQueryCountForTests();
  });

  const REGION_CODES = ["china", "apac_ex_china", "north_america", "europe", "mea", "latam_row"];
  // One completion object satisfies every step parser (same convention as
  // sizing-matrix-guard.test.ts): 6 regions × 2 cells × $1.0B = the stub anchor.
  const stubCompletion = (baseline?: Record<string, Record<string, number>>) => ({
    position: "midstream",
    note: "스텁 — 가치사슬 위치 고정",
    relatedIndustries: [],
    segments: [
      { code: "seg_a", label: "세그먼트A" },
      { code: "seg_b", label: "세그먼트B" },
    ],
    sources: [{ label: "스텁 소스", estimate: 12, status: "consensus", methodology: "테스트 고정 앵커" }],
    regions: [{ code: "china", weight: 100, mix: { seg_a: 50, seg_b: 50 }, adjustment: "스텁 배분" }],
    ...(baseline === undefined ? {} : { baseline }),
    cagr: Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 0.05, seg_b: 0.05 }])),
    overrides: [],
  });

  // ── 권역 퇴화 감지 스텁 재료 (design 2026-12-11-region-degeneracy-detection) ──
  // 기준 stubCompletion은 모든 권역의 baseline·CAGR 행이 동일하다 — 그 자체가
  // 퇴화 사례다. 음성 대조에는 권역별 서로 다른 행이 필요하므로, 정합 스케일·
  // 3자리 라운딩 후에도 시그니처가 서로 붙지 않을 만큼 충분히 떨어뜨린다.
  const distinctBaseline = Object.fromEntries(
    REGION_CODES.map((r, i) => [r, { seg_a: 1.0 + i * 0.3, seg_b: 0.7 + i * 0.2 }]),
  );
  const distinctCagr = Object.fromEntries(
    REGION_CODES.map((r, i) => [r, { seg_a: 0.03 + i * 0.012, seg_b: 0.06 + i * 0.008 }]),
  );
  // LLM 복제(메커니즘 2) 행 — 균일 폴백 값과도 정확히 일치시킬 수 있는 값.
  const twinBaselineRow = { seg_a: 1.0, seg_b: 1.0 };
  const twinCagrRow = { seg_a: 0.05, seg_b: 0.05 };
  const omitRegion = (
    rows: Record<string, Record<string, number>>,
    code: string,
  ): Record<string, Record<string, number>> => Object.fromEntries(Object.entries(rows).filter(([k]) => k !== code));
  const stubWithRows = (
    baseline: Record<string, Record<string, number>>,
    cagr: Record<string, Record<string, number>>,
  ) => ({ ...stubCompletion(baseline), baseline, cagr });

  const insertAnalysis = (nameKo: string): { aid: string; industryId: string } => {
    const indId = ulid();
    db.run("INSERT INTO md_industry (id, name_ko, name_en, created_at) VALUES (?,?,?,?)", [indId, nameKo, nameKo, NOW]);
    const aid = ulid();
    db.run("INSERT INTO market_sizing_analysis (id, industry_id, status, created_by, created_at) VALUES (?,?,?,?,?)", [
      aid,
      indId,
      "in_progress",
      "test",
      NOW,
    ]);
    return { aid, industryId: indId };
  };

  const payloadOf = (aid: string): { matrix: Record<string, any>; stepSummaries: Array<Record<string, any>> } => {
    const stored = db
      .query("SELECT payload FROM market_sizing_version WHERE analysis_id = ? ORDER BY version_no DESC LIMIT 1")
      .get(aid) as { payload: string };
    return JSON.parse(stored.payload) as { matrix: Record<string, any>; stepSummaries: Array<Record<string, any>> };
  };

  const matrixOf = (aid: string): Record<string, any> => payloadOf(aid).matrix;

  const referenceRows = (industryId: string): Array<Record<string, any>> =>
    db
      .query("SELECT * FROM market_external_reference WHERE industry_id = ? ORDER BY version_no DESC")
      .all(industryId) as Array<Record<string, any>>;

  const extractionPrompts = (): string[] => llmStub.prompts.filter((p) => p.includes(EXTRACTION_MARKER));

  test("R1 우선 — 기록 참조가 있으면 컨센서스·전망의 검색/추출/LLM 질의가 모두 생략되고 참조값·user 기원이 유지된다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES }); // 검색이 "가능"해도 참조가 이긴다
    const { aid, industryId } = insertAnalysis("참조 우선 접지 스텁 산업");
    appendExternalReference(db, {
      industry_id: industryId,
      source_label: "분석가 기록 전망",
      source_url: "https://example.com/recorded",
      target_year: 2030,
      external_cagr_pct: 8.7,
      captured_from: "user",
      created_by: "test",
    });
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    expect(matrix.consistency.topDownCagr).toBe(8.7);
    expect(matrix.consistency.source).toEqual({
      label: "분석가 기록 전망",
      url: "https://example.com/recorded",
      origin: "user",
    });
    // 컨센서스 추출(cagr 스키마)·전망 추출(target_year 스키마)·LLM 선험 질의 전부 없음.
    const ext = extractionPrompts();
    expect(ext.some((p) => p.includes("cagr"))).toBe(false);
    expect(ext.some((p) => p.includes("target_year"))).toBe(false);
    expect(llmStub.prompts.join("\n")).not.toContain("공개된 시장 성장률 컨센서스");
    expect(llmStub.prompts.join("\n")).not.toContain("미래 시장 전망치");
    // 재검색 노이즈 없음 — 기록 참조 외 추가 저장 없음(1건 = 시드).
    expect(referenceRows(industryId)).toHaveLength(1);
    // R7 — 참조가 있는 단계(step 5·5-B)의 검색 질의는 발사되지 않는다(앵커 3 + 권역 배분 2 + 성장 맥락 2).
    expect(getQuantSearchQueryCountForTests()).toBe(7);
  });

  test("R4 — 기록 참조가 없고 검색이 성공하면 웹 발췌 추출 CAGR이 컨센서스가 되고 출처 {label, url, origin}을 실는다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    llmStub.extractJson = {
      items: [{ source_label: "글로벌 리서치 전망 리포트", url: SOURCES[0].url, excerpt_index: 0, cagr: 0.08 }],
    };
    const { aid, industryId } = insertAnalysis("웹 컨센서스 접지 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    expect(matrix.consistency.topDownCagr).toBe(8.0);
    expect(matrix.consistency.source).toEqual({
      label: "글로벌 리서치 전망 리포트",
      url: SOURCES[0].url,
      origin: "web_research",
    });
    expect(matrix.consistency.tolerance).toContain("원문 확인 전");
    // 웹 추출이 성공했으므로 LLM 선험 컨센서스 질의는 발사되지 않는다.
    expect(llmStub.prompts.join("\n")).not.toContain("공개된 시장 성장률 컨센서스");
    // 컨센서스는 consistency.source로만 표기되고 별도 저장하지 않는다(설계: R9 표기 중복 방지).
    expect(referenceRows(industryId)).toHaveLength(0);
    // R7 — 5단계 모두 검색: 3+2(권역 배분)+2+2+3 = 12회 상한.
    expect(getQuantSearchQueryCountForTests()).toBe(12);
  });

  test("R7 열화 — 검색이 공백(또는 쿼터 초과)이면 추출 호출 0회, 기존 LLM 선험 경로·등급이 그대로다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: [] }); // 검색 가능하지만 결과 0건
    const { aid, industryId } = insertAnalysis("검색 공백 열화 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    // 발췌가 없으므로 추출 호출이 아예 없다(날조 금지).
    expect(extractionPrompts()).toHaveLength(0);
    // 기존 LLM 선험 경로 그대로: 컨센서스·전망 질의 모두 발사, 스텁에 값이 없어 미입수.
    expect(llmStub.prompts.join("\n")).toContain("공개된 시장 성장률 컨센서스");
    expect(llmStub.prompts.join("\n")).toContain("미래 시장 전망치");
    expect(matrix.consistency.topDownCagr).toBe(0);
    expect(matrix.consistency.source).toBeUndefined();
    // 폴백 등급 유지 (R8).
    const anchor = (matrix.sectionConfidence ?? []).find(
      (s: { section: string }) => s.section === "기준 시장규모 (앵커)",
    );
    const cagr = (matrix.sectionConfidence ?? []).find((s: { section: string }) => s.section === "셀별 CAGR");
    expect(anchor.grade).toBe("C");
    expect(anchor.note).toBe("LLM 추정 다중 소스 — 벤더 리포트 원문 대조 전");
    expect(cagr.grade).toBe("C-");
    // 저장 없음 — 전망도 컨센서스도 web_research/llm_prior 참조를 남기지 않는다.
    expect(referenceRows(industryId)).toHaveLength(0);
  });

  test("R2 계약 위반 — 추출 출력의 발췌 인덱스가 범위 밖이면 항목이 폐기되고 LLM 선험으로 폴백한다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    llmStub.extractJson = { items: [{ source_label: "x", url: SOURCES[0].url, excerpt_index: 99, cagr: 0.08 }] };
    const { aid } = insertAnalysis("계약 위반 폴백 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    // 추출 호출은 발사됐지만 통과 항목이 없어 컨센서스는 기존 LLM 선험 경로로 폴백.
    expect(extractionPrompts().some((p) => p.includes("cagr"))).toBe(true);
    expect(llmStub.prompts.join("\n")).toContain("공개된 시장 성장률 컨센서스");
    expect(matrix.consistency.topDownCagr).toBe(0);
    expect(matrix.consistency.source).toBeUndefined();
  });

  test("R9 — step 5-B 웹 추출 전망은 captured_from='web_research'로 1회 저장되고 sourceUrl을 실는다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    llmStub.extractJson = {
      items: [
        {
          source_label: "글로벌 리서치 전망 리포트",
          url: SOURCES[0].url,
          excerpt_index: 0,
          target_year: 2030,
          size_b: 42.5,
        },
      ],
    };
    const { aid, industryId } = insertAnalysis("웹 전망 저장 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    const rows = referenceRows(industryId);
    expect(rows).toHaveLength(1); // 1회 저장 — 중복 없음
    expect(rows[0].captured_from).toBe("web_research");
    expect(rows[0].source_url).toBe(SOURCES[0].url);
    expect(rows[0].target_year).toBe(2030);
    expect(rows[0].external_size_b).toBeCloseTo(42.5, 5);
    expect(matrix.externalForecast.sourceLabel).toBe("글로벌 리서치 전망 리포트");
    expect(matrix.externalForecast.sourceUrl).toBe(SOURCES[0].url);
    expect(matrix.externalForecast.targetYear).toBe(2030);
    expect(matrix.externalForecast.marketSize).toBeCloseTo(42.5, 5);
    expect(matrix.externalForecast.note).toContain("웹 검색 발췌");
    // 웹 추출이 성공했으므로 LLM 선험 전망 질의는 발사되지 않는다.
    expect(llmStub.prompts.join("\n")).not.toContain("미래 시장 전망치");
  });

  test("R3 — 앵커 URL 접지는 추출 검증을 통과한 항목에만 붙고, 등급은 한 계단 상승한다(R8)", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    // 검증 통과 1건(인덱스 0·URL 일치) + 위반 2건(범위 밖 인덱스·URL 불일치) — 통과분만 반영된다.
    llmStub.extractJson = {
      items: [
        { source_label: "글로벌 리서치 전망 리포트", url: SOURCES[0].url, excerpt_index: 0, size_b: 12.8, year: 2026 },
        { source_label: "범위 밖", url: SOURCES[1].url, excerpt_index: 7, size_b: 3.0, year: 2026 },
        {
          source_label: "URL 불일치",
          url: "https://fabricated.example.com/x",
          excerpt_index: 1,
          size_b: 4.0,
          year: 2026,
        },
      ],
    };
    const { aid } = insertAnalysis("앵커 접지 등급 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    const withUrl = (matrix.anchor.sources as Array<{ sourceUrl?: string; label: string; note: string }>).filter(
      (s) => s.sourceUrl,
    );
    expect(withUrl).toHaveLength(1);
    expect(withUrl[0].sourceUrl).toBe(SOURCES[0].url);
    expect(withUrl[0].label).toBe("글로벌 리서치 전망 리포트");
    expect(withUrl[0].note).toContain("원문 확인 전");
    const anchor = (matrix.sectionConfidence ?? []).find(
      (s: { section: string }) => s.section === "기준 시장규모 (앵커)",
    );
    expect(anchor.grade).toBe("B-");
    expect(anchor.note).toBe("웹 검색 1건 기반 — 원문 확인 전");
    // R6 — 성장 전망 발췌(2건)가 맥락으로 주입된 단계: 셀별 CAGR은 C-→C 한 계단.
    const cagr = (matrix.sectionConfidence ?? []).find((s: { section: string }) => s.section === "셀별 CAGR");
    expect(cagr.grade).toBe("C");
    expect(cagr.note).toBe("웹 검색 2건 기반 — 원문 확인 전");
    // R6 — 셀 값은 여전히 LLM+보정 제약 산출(셀 값에 provenance 없음), 발췌는 맥락 블록으로만 존재.
    expect(llmStub.prompts.join("\n")).toContain("[산업 성장 전망 발췌 — 참고 맥락 전용]");
    expect(llmStub.prompts.join("\n")).toContain("셀별 CAGR 값을 이 발췌에서 그대로 배정하지 말 것");
  });

  test("R7 비용 상한 — 정량 단계 검색 질의는 런당 최대 ~12회(단계별 2~3개)", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    const { aid } = insertAnalysis("비용 상한 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    // step 2(3) + step 3(2) + step 4(2) + step 5(2) + step 5-B(3) = 12 — 상한 준수.
    expect(getQuantSearchQueryCountForTests()).toBe(12);
    // 추출 호출은 단계당 1회 상한 — 4단계 중 추출이 발사되는 step 2/5/5-B의 3회.
    expect(extractionPrompts()).toHaveLength(3);
  });

  test("Amendment 2026-11-12c — 폐기된 CAGR 참조는 컨센서스에 고정되지 않는다(폴백 사다리 재개)", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    llmStub.extractJson = {
      items: [{ source_label: "글로벌 리서치 전망 리포트", url: SOURCES[0].url, excerpt_index: 0, cagr: 0.08 }],
    };
    const { aid, industryId } = insertAnalysis("폐기 참조 폴백 스텁 산업");
    appendExternalReference(db, {
      industry_id: industryId,
      source_label: "폐기 예정 사용자 전망",
      source_url: "https://example.com/recorded",
      target_year: 2030,
      external_cagr_pct: 8.7,
      captured_from: "user",
      created_by: "test",
    });
    const retiredId = resolveExternalReference(db, industryId)!.id;
    expect(supersedeExternalReference(db, industryId, retiredId, "test")!.superseded_at).toBeTruthy();
    expect(resolveExternalReference(db, industryId)).toBeNull(); // resolver skips superseded rows
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    // 컨센서스가 폐기 참조(8.7%)에 고정되지 않고 웹 발췌 추출(8.0%)에서 재개한다.
    expect(matrix.consistency.topDownCagr).toBe(8.0);
    expect(matrix.consistency.source).toEqual({
      label: "글로벌 리서치 전망 리포트",
      url: SOURCES[0].url,
      origin: "web_research",
    });
    // 폐기 행은 그대로 보존되며 이번 실행이 새 참조를 덧붙이지 않는다(컨센서스는 저장하지 않음).
    expect(referenceRows(industryId)).toHaveLength(1);
    expect(
      (
        db.query("SELECT superseded_at FROM market_external_reference WHERE id = ?").get(retiredId) as {
          superseded_at: string;
        }
      ).superseded_at,
    ).toBeTruthy();
  });

  test("앵커 인용 (amendment 2026-11-12) — 참조 규모가 ±20% 안에 들어오면 match 기록 + synthetic 소스", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid, industryId } = insertAnalysis("앵커 인용 일치 스텁 산업");
    appendExternalReference(db, {
      industry_id: industryId,
      source_label: "기록 전망 보고서",
      source_url: "https://example.com/recorded",
      target_year: 2030,
      external_cagr_pct: 5.8, // 바텀업 ≈5.0 → CAGR 격차 ≈13.8% < 목표선 15% — 미수렴 아님
      external_size_b: 14.0, // ourSize(≈14.59B)와 약 −4% — 허용 편차 내
      captured_from: "user",
      created_by: "test",
    });
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    const match = matrix.anchor.externalReferenceMatch;
    expect(match).toBeTruthy();
    expect(match.referenceId).toBe(resolveExternalReference(db, industryId)?.id);
    expect(match.sizeB).toBeCloseTo(14.0, 5);
    expect(match.deviationPct).toBeCloseTo(matrix.externalForecast.gapPct, 5);
    expect(Math.abs(match.deviationPct)).toBeLessThanOrEqual(20);
    expect(match.sourceUrl).toBe("https://example.com/recorded");
    const synthetic = (matrix.anchor.sources as Array<{ methodology?: string; label: string; estimate: number }>).at(
      -1,
    ) as { methodology?: string; label: string; estimate: number };
    expect(synthetic.methodology?.startsWith("external_reference")).toBe(true);
    expect(synthetic.label).toBe("기록 전망 보고서");
    expect(synthetic.estimate).toBeCloseTo(14.0, 5);
    // 앵커 합계·사다리 행위는 그대로 — 인용은 기록일 뿐 산출을 바꾸지 않는다.
    expect(matrix.anchor.total).toBeCloseTo(12, 5);
    expect(matrix.consistency.topDownCagr).toBe(5.8);
    // 수렴 목표선 통일(design 2026-11-13 §3.1) — CAGR 격차(≈13.8%)가 목표선
    // 미만이면 루프는 수렴으로 끝난다(트리거 = 미수렴).
    expect(matrix.calibration.triggered).toBe(false);
  });

  test("앵커 인용 — 격차 ±20% 밖(≈+27%)이면 match·synthetic 소스 모두 없다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid, industryId } = insertAnalysis("앵커 인용 벗어남 스텁 산업");
    appendExternalReference(db, {
      industry_id: industryId,
      source_label: "크게 벗어난 전망",
      target_year: 2030,
      external_cagr_pct: 6,
      external_size_b: 18.5, // ourSize 대비 약 +27% — 밖
      captured_from: "user",
      created_by: "test",
    });
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    expect(matrix.anchor.externalReferenceMatch).toBeUndefined();
    expect(
      (matrix.anchor.sources as Array<{ methodology?: string }>).some((s) =>
        s.methodology?.startsWith("external_reference"),
      ),
    ).toBe(false);
    expect(matrix.externalForecast.gapPct).toBeGreaterThan(20);
  });

  test("앵커 인용 — 규모 없는 CAGR-only 참조는 match 없이 조용히 통과한다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid, industryId } = insertAnalysis("앵커 인용 CAGR전용 스텁 산업");
    appendExternalReference(db, {
      industry_id: industryId,
      source_label: "CAGR 전용 참조",
      target_year: 2030,
      external_cagr_pct: 6,
      external_size_b: null,
      captured_from: "user",
      created_by: "test",
    });
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const matrix = matrixOf(aid);
    expect(matrix.anchor.externalReferenceMatch).toBeUndefined();
    expect(
      (matrix.anchor.sources as Array<{ methodology?: string }>).some((s) =>
        s.methodology?.startsWith("external_reference"),
      ),
    ).toBe(false);
    expect(matrix.externalForecast.cagrBasis).toBe(true); // 크기 격차 없음 — CAGR 기준 격차만
  });

  // ── 앵커 소스 중복 통합 (design 2026-12-11-anchor-source-dedup) ──
  test("앵커 소스 중복 통합 — 웹 접지 항목이 동일 LLM 출처를 이기고 평균은 추정치를 1회만 반영한다", async () => {
    // 웹 발췌 추출이 검증한 보고서를 LLM 선험이 같은 라벨로 다시 제시한다 —
    // 풀은 LLM 먼저·웹 나중으로 합쳐지므로 배열 순서 그대로 두면 LLM 쌍둥이가
    // 이기는 잘못된 우선순위가 된다. 우선순위 순서 평가(웹 먼저)로 웹 접지
    // 항목이 이기고, 탈락 항목은 제자리에서 excluded로 뒤집힌다.
    llmStub.json = {
      ...stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }]))),
      sources: [
        {
          label: "글로벌 리서치 전망 리포트",
          estimate: 12.8,
          status: "consensus",
          methodology: "LLM이 기억한 동일 보고서",
        },
        { label: "다른 기관 전망", estimate: 10.0, status: "consensus", methodology: "별개의 추정" },
      ],
    };
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    llmStub.extractJson = {
      items: [
        { source_label: "글로벌 리서치 전망 리포트", url: SOURCES[0].url, excerpt_index: 0, size_b: 12.8, year: 2026 },
      ],
    };
    const { aid } = insertAnalysis("앵커 중복 웹우선 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const sources = payloadOf(aid).matrix.anchor.sources as Array<{
      label: string;
      status: string;
      note: string;
      sourceUrl?: string;
    }>;
    // 배열 위치 보존 — LLM 2개가 앞서고(원래 위치), 웹 항목이 뒤따른다.
    expect(sources).toHaveLength(3);
    expect(sources[0].label).toBe("글로벌 리서치 전망 리포트"); // LLM 쌍둥이 — 제자리에서 탈락
    expect(sources[0].sourceUrl).toBeUndefined();
    expect(sources[0].status).toBe("excluded");
    expect(sources[0].note).toContain("동일 소스 중복 — 웹 접지 항목으로 통합");
    expect(sources[1].label).toBe("다른 기관 전망"); // 별개 출처 — 생존
    expect(sources[1].status).toBe("consensus");
    expect(sources[2].sourceUrl).toBe(SOURCES[0].url); // 웹 접지 항목 — 승자
    expect(sources[2].status).toBe("consensus");
    // 합의 평균은 웹 추정치(12.8)를 정확히 1회 반영 — (12.8 + 10.0) / 2 = 11.4
    expect(payloadOf(aid).matrix.anchor.total).toBeCloseTo(11.4, 5);
    // 합의 소스 2개 — 단일 소스 가드 문구 없음.
    expect(payloadOf(aid).stepSummaries.find((s) => s.step === 2)?.summary).not.toContain("실질 단일 소스");
  });

  test("앵커 소스 중복 통합 — normUrl 동등한 두 웹 항목은 하나로 통합된다", async () => {
    // scheme/www/query/trailing-slash만 다른 두 발췌 URL — 발췌 검증(URL 정확
    // 일치)은 각각 통과하지만 같은 출처다. 같은 계층(웹)끼리는 먼저 온 항목이
    // 이기고, 나중 항목은 승자 라벨을 명시한 통합 문구와 함께 excluded가 된다.
    llmStub.json = {
      ...stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }]))),
      sources: [],
    };
    setWebResearchOverrideForTests({ configured: true, sources: VARIANT_URL_SOURCES });
    llmStub.extractJson = {
      items: [
        { source_label: "알파 웹 출처", url: VARIANT_URL_SOURCES[0].url, excerpt_index: 0, size_b: 12.8, year: 2026 },
        { source_label: "베타 웹 출처", url: VARIANT_URL_SOURCES[1].url, excerpt_index: 1, size_b: 12.8, year: 2026 },
      ],
    };
    const { aid } = insertAnalysis("앵커 중복 동일URL 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const payload = payloadOf(aid);
    const sources = payload.matrix.anchor.sources as Array<{
      label: string;
      status: string;
      note: string;
      sourceUrl?: string;
    }>;
    expect(sources).toHaveLength(2);
    expect(sources[0].label).toBe("알파 웹 출처"); // 먼저 온 웹 항목 — 승자
    expect(sources[0].status).toBe("consensus");
    expect(sources[0].sourceUrl).toBe(VARIANT_URL_SOURCES[0].url);
    expect(sources[1].label).toBe("베타 웹 출처"); // normUrl 동등 — 통합 탈락
    expect(sources[1].status).toBe("excluded");
    expect(sources[1].note).toContain("동일 소스 중복 — 알파 웹 출처과(와) 통합");
    // 단일 합의 소스 — 평균 12.8이고 요약은 교차가 아님을 명시한다.
    expect(payload.matrix.anchor.total).toBeCloseTo(12.8, 5);
    expect(payload.stepSummaries.find((s) => s.step === 2)?.summary).toContain("실질 단일 소스 — 교차 아님");
  });

  test("앵커 소스 중복 통합 — 재발간판은 fuzzyLabel로 통합, 별개 출처는 생존한다", async () => {
    // 같은 보고서의 연도·판 표기만 다른 두 LLM 라벨("… 시장 전망 2030 (2025 ed.)"
    // vs "… Outlook 2031")은 generic-word·연도 제거 후 같은 잔여 식별자로
    // 통합된다(동일 계층 — 먼저 온 항목 승). 진짜 다른 출처는 그대로 남는다(음성 대조).
    llmStub.json = {
      ...stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }]))),
      sources: [
        {
          label: "Acme 배터리 시장 전망 2030 (2025 ed.)",
          estimate: 8.0,
          status: "consensus",
          methodology: "2030년 전망판",
        },
        { label: "Acme 배터리 Outlook 2031", estimate: 8.4, status: "consensus", methodology: "재발간판" },
        { label: "Bosch 파워셀 연구", estimate: 9.0, status: "consensus", methodology: "별개 출처" },
      ],
    };
    setWebResearchOverrideForTests({ configured: false, sources: [] }); // 웹 접지 없음 — LLM 풀만
    const { aid } = insertAnalysis("앵커 중복 재발간판 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const sources = payloadOf(aid).matrix.anchor.sources as Array<{ label: string; status: string; note: string }>;
    expect(sources).toHaveLength(3);
    expect(sources[0].status).toBe("consensus"); // 먼저 온 항목 — 승자
    expect(sources[1].label).toBe("Acme 배터리 Outlook 2031");
    expect(sources[1].status).toBe("excluded");
    expect(sources[1].note).toContain("동일 소스 중복 — Acme 배터리 시장 전망 2030 (2025 ed.)과(와) 통합");
    expect(sources[2].label).toBe("Bosch 파워셀 연구"); // 음성 대조 — 생존
    expect(sources[2].status).toBe("consensus");
    // 통합 후 2개 합의 소스 — (8.0 + 9.0) / 2 = 8.5, 탈락 추정치(8.4)는 미반영
    expect(payloadOf(aid).matrix.anchor.total).toBeCloseTo(8.5, 5);
  });

  test("앵커 실질 단일 소스 가드 — 통합 후 합의 소스 1개면 요약에 교차 아님을 명시한다", async () => {
    // 같은 출처가 두 라벨로 제시되어 하나로 통합되면 남는 합의 소스는 1개 —
    // 평균이 다중 소스 교차처럼 보이지 않도록 요약에 가드 문구를 덧붙인다.
    llmStub.json = {
      ...stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }]))),
      sources: [
        { label: "유일 출처 리포트", estimate: 12.0, status: "consensus", methodology: "원판" },
        { label: "유일 출처 리포트", estimate: 12.5, status: "consensus", methodology: "같은 출처의 다른 표기" },
      ],
    };
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid } = insertAnalysis("앵커 단일소스 가드 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const single = payloadOf(aid);
    expect((single.matrix.anchor.sources as Array<{ status: string }>).map((s) => s.status)).toEqual([
      "consensus",
      "excluded",
    ]);
    expect(single.matrix.anchor.total).toBeCloseTo(12.0, 5); // 승자 추정치만 반영
    expect(single.stepSummaries.find((s) => s.step === 2)?.summary).toContain("실질 단일 소스 — 교차 아님");

    // 대조 — 2개 이상의 서로 다른 합의 소스가 남으면 가드 문구가 없다.
    llmStub.json = {
      ...stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }]))),
      sources: [
        { label: "갑 출처", estimate: 12.0, status: "consensus", methodology: "첫 출처" },
        { label: "을 출처", estimate: 13.0, status: "consensus", methodology: "둘째 출처" },
      ],
    };
    const { aid: aid2 } = insertAnalysis("앵커 다중소스 대조 스텁 산업");
    await expect(runSizingPipeline(db, aid2)).resolves.toBeUndefined();
    const multi = payloadOf(aid2);
    expect(multi.matrix.anchor.total).toBeCloseTo(12.5, 5);
    expect(multi.stepSummaries.find((s) => s.step === 2)?.summary).not.toContain("실질 단일 소스");
  });

  // ── Amendment 2026-12-11 — step 3 권역 배분 접지(맥락 전용)·솔직한 폴백 ──
  test("step 3 접지 — 발췌가 있으면 권역 배분 프롬프트에 참고 맥락 전용 블록과 수요·보정 제약이 함께 주입된다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: SOURCES });
    const { aid, industryId } = insertAnalysis("권역 배분 접지 스텁 산업");
    // demandLine 재료 — 완료된 전방(수요처) 산업 분석 1건 + 큐레이션 엣지.
    const demandInd = ulid();
    db.run("INSERT INTO md_industry (id, name_ko, name_en, created_at) VALUES (?,?,?,?)", [
      demandInd,
      "수요처 스텁 산업",
      "수요처 스텁 산업",
      NOW,
    ]);
    const demandAid = ulid();
    db.run("INSERT INTO market_sizing_analysis (id, industry_id, status, created_by, created_at) VALUES (?,?,?,?,?)", [
      demandAid,
      demandInd,
      "completed",
      "test",
      NOW,
    ]);
    db.run(
      "INSERT INTO market_sizing_version (id, analysis_id, version_no, payload, created_by, created_at) VALUES (?,?,?,?,?,?)",
      [
        ulid(),
        demandAid,
        1,
        JSON.stringify({ matrix: { anchor: { total: 5.5 }, cagrBase: { china: { seg_a: 0.08, seg_b: 0.06 } } } }),
        "test",
        NOW,
      ],
    );
    db.run(
      "INSERT INTO proxy_link (id, from_industry_id, to_industry_id, hop_type, coefficient, evidence_ref, relation, hop_distance, status) VALUES (?,?,?,?,?,?,?,?,?)",
      [ulid(), industryId, demandInd, "engineering", 1.0, "test", "전방", 1, "active"],
    );
    // calibrationConstraints 재료 — 사람이 기록한 외부 참조.
    appendExternalReference(db, {
      industry_id: industryId,
      source_label: "권역 접지 참조 전망",
      source_url: "https://example.com/recorded",
      target_year: 2030,
      external_cagr_pct: 8.7,
      captured_from: "user",
      created_by: "test",
    });
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const step3 = llmStub.prompts.filter((p) => p.includes("권역별 가중치와 세그먼트 믹스를 추정하세요"));
    expect(step3).toHaveLength(1);
    const prompt = step3[0];
    // R6 — 권역 배분 발췌는 맥락 블록으로만: 참고 맥락 전용 라벨 + 값 배정 금지 문구 + 발췌 렌더링.
    expect(prompt).toContain("[권역 배분 발췌 — 참고 맥락 전용]");
    expect(prompt).toContain("가중치·믹스 값을 이 발췌에서 그대로 배정하지 말 것");
    expect(prompt).toContain(`[1] ${SOURCES[0].title} (${SOURCES[0].url})`);
    // amendment 결정 1 — step 4가 이미 받던 재료(demandLine·calibrationConstraints)를 동일하게 받는다.
    expect(prompt).toContain("[수요 측 근거");
    expect(prompt).toContain("수요처 스텁 산업");
    expect(prompt).toContain("[보정 제약 — v2 루프]");
    expect(prompt).toContain("외부 참조 성장률: 연평균 8.7%");
    // 프롬프트 계약 — adjustment는 실제 근거(수요처 지리·보정 드라이버·발췌 [n])를 요구한다.
    expect(prompt).toContain("어느 수요처(전방) 산업의 지리, 어느 보정 드라이버, 또는 어느 발췌 [n]에 기댔지");
    expect(prompt).toContain("계약 위반");
  });

  test("step 3 열화 — 검색이 공백이면 권역 배분 발췌 블록이 생략되고 기존 맥락 없는 프롬프트로 간다", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: true, sources: [] }); // 검색 가능하지만 결과 0건
    const { aid } = insertAnalysis("권역 배분 열화 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const step3 = llmStub.prompts.filter((p) => p.includes("권역별 가중치와 세그먼트 믹스를 추정하세요"));
    expect(step3).toHaveLength(1);
    const prompt = step3[0];
    expect(prompt).not.toContain("[권역 배분 발췌 — 참고 맥락 전용]");
    expect(prompt).not.toContain("가중치·믹스 값을 이 발췌에서 그대로 배정하지 말 것");
  });

  test("step 3 솔직한 폴백 — adjustment 누락 권역은 근거 미제공 노트, 제공 권역은 원문 + 검증 전 접미", async () => {
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid } = insertAnalysis("권역 폴백 노트 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const regions = payloadOf(aid).matrix.regions as Array<{ code: string; adjustment: string }>;
    // 스텁은 china에만 adjustment("스텁 배분")를 실는다 — 나머지 5개 권역은 누락.
    expect(regions.find((r) => r.code === "china")?.adjustment).toBe("스텁 배분 — 검증 전");
    for (const r of regions.filter((x) => x.code !== "china")) {
      expect(r.adjustment).toBe("근거 미제공 — LLM 추정 가중치, 인접 공시 프록시 검증 필요 — 검증 전");
    }
    // 근거처럼 읽히는 구 자리표시자("LLM 추정 배분")는 adjustment 필드에 더 이상 없다.
    expect(regions.every((r) => !r.adjustment.includes("LLM 추정 배분"))).toBe(true);
  });

  // ── 권역 퇴화 감지 (design 2026-12-11-region-degeneracy-detection) ──
  test("퇴화 감지 1 — 권역 누락 시 그 권역만 valueOrigin 'fallback', 온전히 응답한 권역은 'llm'", async () => {
    llmStub.json = stubWithRows(omitRegion(distinctBaseline, "mea"), omitRegion(distinctCagr, "mea"));
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid } = insertAnalysis("권역 누락 기원 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const regions = payloadOf(aid).matrix.regions as Array<{
      code: string;
      valueOrigin?: string;
      degenerateWith?: string[];
    }>;
    // 누락 권역(mea)의 모든 셀은 균일 기준선·0.05 폴백 — fallback.
    expect(regions.find((r) => r.code === "mea")?.valueOrigin).toBe("fallback");
    for (const code of REGION_CODES.filter((c) => c !== "mea")) {
      expect(regions.find((r) => r.code === code)?.valueOrigin).toBe("llm");
    }
    // 폴백 값이 다른 권역과 정확히 일치하지 않으므로 퇴화 그룹은 없다(음성 대조).
    expect(regions.every((r) => r.degenerateWith === undefined)).toBe(true);
    // 폴백 권역은 퇴화와 무관하게 요약·pendingInputs에 이름으로 남는다.
    const s4 = payloadOf(aid).stepSummaries.find((s) => s.step === 4);
    expect(s4?.summary).toContain("폴백 값 권역: mea — 검증 필요");
    expect(s4?.summary).not.toContain("동일 값(퇴화)");
    expect(s4?.pendingInputs).toContain("퇴화·폴백 권역 실제 수치 입력(mea)");
  });

  test("퇴화 감지 2 — LLM 복제 권역 3개는 서로의 코드로 그룹핑되고 상이 권역은 무영향이다", async () => {
    // 메커니즘 2: LLM이 소수 권역의 행 전체를 복제 — origin은 llm이지만 퇴화다.
    llmStub.json = stubWithRows(
      { ...distinctBaseline, apac_ex_china: twinBaselineRow, mea: twinBaselineRow, latam_row: twinBaselineRow },
      { ...distinctCagr, apac_ex_china: twinCagrRow, mea: twinCagrRow, latam_row: twinCagrRow },
    );
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid } = insertAnalysis("LLM 복제 퇴화 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const regions = payloadOf(aid).matrix.regions as Array<{
      code: string;
      valueOrigin?: string;
      degenerateWith?: string[];
    }>;
    expect(regions.find((r) => r.code === "apac_ex_china")?.degenerateWith).toEqual(["mea", "latam_row"]);
    expect(regions.find((r) => r.code === "mea")?.degenerateWith).toEqual(["apac_ex_china", "latam_row"]);
    expect(regions.find((r) => r.code === "latam_row")?.degenerateWith).toEqual(["apac_ex_china", "mea"]);
    // 음성 대조 — 상이한 세 권역은 마커 없이 그대로다.
    for (const code of ["china", "north_america", "europe"]) {
      expect(regions.find((r) => r.code === code)?.degenerateWith).toBeUndefined();
      expect(regions.find((r) => r.code === code)?.valueOrigin).toBe("llm");
    }
    // 복제 멤버 전원 origin llm — 그룹핑은 origin과 무관(두 필드가 서로를 함의하지 않는다).
    expect(
      ["apac_ex_china", "mea", "latam_row"].every((c) => regions.find((r) => r.code === c)?.valueOrigin === "llm"),
    ).toBe(true);
  });

  test("퇴화 감지 2b — 혼합 기원: 누락(fallback) 권역도 저장 값이 정확히 같으면 같은 그룹에 들어간다", async () => {
    // latam_row만 누락(균일 폴백 + 0.05), apac_ex_china·mea는 균일 폴백과 동일한
    // 값(1.0/1.0, CAGR 0.05)을 LLM이 제시 — 정합 후 셋이 정확히 같은 시그니처.
    llmStub.json = stubWithRows(
      { ...omitRegion(distinctBaseline, "latam_row"), apac_ex_china: twinBaselineRow, mea: twinBaselineRow },
      { ...omitRegion(distinctCagr, "latam_row"), apac_ex_china: twinCagrRow, mea: twinCagrRow },
    );
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid } = insertAnalysis("혼합 기원 퇴화 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const regions = payloadOf(aid).matrix.regions as Array<{
      code: string;
      valueOrigin?: string;
      degenerateWith?: string[];
    }>;
    const latam = regions.find((r) => r.code === "latam_row");
    const apac = regions.find((r) => r.code === "apac_ex_china");
    const mea = regions.find((r) => r.code === "mea");
    expect(latam?.valueOrigin).toBe("fallback"); // 메커니즘 1
    expect(apac?.valueOrigin).toBe("llm"); // 메커니즘 2
    expect(mea?.valueOrigin).toBe("llm");
    // origin이 갈려도 그룹핑은 된다 — 세 멤버 모두 나머지 둘을 기록.
    expect(latam?.degenerateWith).toEqual(["apac_ex_china", "mea"]);
    expect(apac?.degenerateWith).toEqual(["mea", "latam_row"]);
    expect(mea?.degenerateWith).toEqual(["apac_ex_china", "latam_row"]);
  });

  test("퇴화 감지 3 — 퇴화 런의 step-4 요약·pendingInputs에 검증 마커가 있고 깨끗한 런에는 없다", async () => {
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    // 깨끗한 런 — 권역별 상이한 행, 전원 온전히 응답.
    llmStub.json = stubWithRows(distinctBaseline, distinctCagr);
    const { aid } = insertAnalysis("퇴화 없는 깨끗한 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const clean = payloadOf(aid);
    const cleanS4 = clean.stepSummaries.find((s) => s.step === 4);
    expect(cleanS4?.summary).not.toContain("동일 값(퇴화)");
    expect(cleanS4?.summary).not.toContain("폴백 값 권역");
    expect(cleanS4?.pendingInputs.some((p: string) => p.includes("실제 수치 입력"))).toBe(false);
    const cleanRegions = clean.matrix.regions as Array<{ valueOrigin?: string; degenerateWith?: string[] }>;
    expect(cleanRegions.every((r) => r.valueOrigin === "llm" && r.degenerateWith === undefined)).toBe(true);

    // 퇴화 런 — 3개 권역 LLM 복제.
    llmStub.json = stubWithRows(
      { ...distinctBaseline, apac_ex_china: twinBaselineRow, mea: twinBaselineRow, latam_row: twinBaselineRow },
      { ...distinctCagr, apac_ex_china: twinCagrRow, mea: twinCagrRow, latam_row: twinCagrRow },
    );
    const { aid: aid2 } = insertAnalysis("퇴화 마커 스텁 산업");
    await expect(runSizingPipeline(db, aid2)).resolves.toBeUndefined();
    const s4 = payloadOf(aid2).stepSummaries.find((s) => s.step === 4);
    expect(s4?.summary).toContain(" 권역 3개 동일 값(퇴화): apac_ex_china, mea, latam_row — 검증 필요");
    expect(s4?.pendingInputs).toContain("퇴화·폴백 권역 실제 수치 입력(apac_ex_china, mea, latam_row)");
  });

  test("퇴화 감지 3b — 오프라인 스켈레톤(cagrJson null): 전 권역 폴백·단일 퇴화 그룹, 요약에 마커", async () => {
    // step-4 프롬프트만 JSON 파싱 실패로 떨어뜨려 cagrJson === null 스켈레톤 경로를
    // 재현한다 — 특별 케이스 없이 같은 감지·표기가 적용되는 것(설계)이 단정이다.
    llmStub.json = stubCompletion(Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 1.0, seg_b: 1.0 }])));
    llmStub.notJsonMarkers = ["권역×세그먼트별 2026 기준 시장규모"];
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    const { aid } = insertAnalysis("스켈레톤 퇴화 스텁 산업");
    await expect(runSizingPipeline(db, aid)).resolves.toBeUndefined();
    const payload = payloadOf(aid);
    const regions = payload.matrix.regions as Array<{
      code: string;
      valueOrigin?: string;
      degenerateWith?: string[];
    }>;
    expect(regions).toHaveLength(6);
    for (const r of regions) {
      expect(r.valueOrigin).toBe("fallback"); // 균일 폴백 + 0.05 — 정직한 판독
      expect(r.degenerateWith).toHaveLength(5); // 6권역 전체가 하나의 퇴화 그룹
    }
    expect(regions.find((r) => r.code === "china")?.degenerateWith).toEqual([
      "apac_ex_china",
      "north_america",
      "europe",
      "mea",
      "latam_row",
    ]);
    const s4 = payload.stepSummaries.find((s) => s.step === 4);
    expect(s4?.summary).toContain(
      " 권역 6개 동일 값(퇴화): china, apac_ex_china, north_america, europe, mea, latam_row — 검증 필요",
    );
    expect(s4?.pendingInputs).toContain(
      "퇴화·폴백 권역 실제 수치 입력(china, apac_ex_china, north_america, europe, mea, latam_row)",
    );
  });
});

// ── markDegenerateRegions — 순수 헬퍼·저장 매트릭스 하위 호환 (설계 사례 4) ──
describe("markDegenerateRegions — 정확 동등 그룹핑과 하위 호환", () => {
  const SEGS = ["seg_a", "seg_b"];
  const region = (code: string): MatrixRegion => ({ code, label: code, weight: 0, mix: {}, adjustment: "" });

  test("정확히 동일한 baseline+CAGR 시그니처 권역끼리 묶고 서로의 코드를 기록한다", () => {
    const regions = [region("a"), region("b"), region("c")];
    const baseline = { a: { seg_a: 1.5, seg_b: 1.2 }, b: { seg_a: 1.5, seg_b: 1.2 }, c: { seg_a: 2.0, seg_b: 1.0 } };
    const cagr = { a: { seg_a: 0.05, seg_b: 0.05 }, b: { seg_a: 0.05, seg_b: 0.05 }, c: { seg_a: 0.07, seg_b: 0.03 } };
    markDegenerateRegions(regions, baseline, cagr, SEGS);
    expect(regions[0].degenerateWith).toEqual(["b"]);
    expect(regions[1].degenerateWith).toEqual(["a"]);
    expect(regions[2].degenerateWith).toBeUndefined(); // 음성 대조 — 상이 권역 무영향
  });

  test("근접값(라운딩 지터)은 묶지 않는다 — 정확 동등만 플래그(설계 §Risks)", () => {
    const regions = [region("a"), region("b")];
    const baseline = { a: { seg_a: 1.001, seg_b: 1.0 }, b: { seg_a: 1.002, seg_b: 1.0 } };
    const cagr = { a: { seg_a: 0.05, seg_b: 0.05 }, b: { seg_a: 0.05, seg_b: 0.05 } };
    markDegenerateRegions(regions, baseline, cagr, SEGS);
    expect(regions[0].degenerateWith).toBeUndefined();
    expect(regions[1].degenerateWith).toBeUndefined();
  });

  test("단일 권역·전원 상이 — 마커 없이 no-op이고 재호출에 멱등이다", () => {
    const single = [region("a")];
    markDegenerateRegions(single, { a: { seg_a: 1, seg_b: 1 } }, { a: { seg_a: 0.05, seg_b: 0.05 } }, SEGS);
    expect(single[0].degenerateWith).toBeUndefined();
    const trio = [region("a"), region("b"), region("c")];
    const row = { seg_a: 1, seg_b: 1 };
    const cagrRow = { seg_a: 0.05, seg_b: 0.05 };
    const baseline = { a: row, b: row, c: row };
    const cagr = { a: cagrRow, b: cagrRow, c: cagrRow };
    markDegenerateRegions(trio, baseline, cagr, SEGS);
    expect(trio.map((r) => r.degenerateWith)).toEqual([
      ["b", "c"],
      ["a", "c"],
      ["a", "b"],
    ]);
    markDegenerateRegions(trio, baseline, cagr, SEGS); // 멱등 — 기존 마커를 지우고 재설정
    expect(trio.map((r) => r.degenerateWith)).toEqual([
      ["b", "c"],
      ["a", "c"],
      ["a", "b"],
    ]);
  });

  test("하위 호환 — 새 필드 없는 저장 매트릭스도 가드를 통과하고 헬퍼가 안전하게 no-op다", () => {
    // regions를 MatrixRegion[]로 명시 타이핑한다 — 리터럴 추론형에는 새 선택 필드가
    // 없어 아래 valueOrigin·degenerateWith 접근이 TS2339로 뜬다(기각 래칫 회귀).
    const legacyRegions: MatrixRegion[] = [
      { code: "china", label: "중국", weight: 100, mix: { seg_a: 100 }, adjustment: "—" },
    ];
    const legacyMatrix = {
      industryLabel: "레거시",
      provenance: "llm-estimate" as const,
      anchor: { sources: [], total: 1 },
      regions: legacyRegions,
      baseline2026: { china: { seg_a: 1 } },
      cagrBase: { china: { seg_a: 0.05 } },
      chainGrade: { grade: "C", statisticalHops: 0, note: "" },
      chainDirection: { position: "downstream" as const, note: "", relatedIndustries: [] },
      qualitative: { opportunityFactors: [], riskFactors: [] },
      consistency: { bottomUpCagr: 5, topDownCagr: 5, tolerance: "t" },
      crossValidation: [],
      limitations: [],
    };
    // 새 필드가 없어도(선택 필드) 가드는 그대로 통과 — 구버전 매트릭스 렌더링 불변.
    expect(isCompleteSizingMatrix(legacyMatrix)).toBe(true);
    expect(() =>
      markDegenerateRegions(legacyMatrix.regions, legacyMatrix.baseline2026, legacyMatrix.cagrBase, ["seg_a"]),
    ).not.toThrow();
    expect(legacyMatrix.regions[0].valueOrigin).toBeUndefined();
    expect(legacyMatrix.regions[0].degenerateWith).toBeUndefined();
    // 새 필드를 실은 매트릭스도 같은 가드를 통과한다(선택 필드 추가는 계약 확장).
    const withFields = {
      ...legacyMatrix,
      regions: [{ ...legacyMatrix.regions[0], valueOrigin: "fallback" as const, degenerateWith: ["mea"] }],
    };
    expect(isCompleteSizingMatrix(withFields)).toBe(true);
  });
});
