/**
 * Correction write path (design 2026-12-12-s1-consistency §5, 결정 4, tests §8.4).
 *
 *  - 4-10 preview is side-effect free and hands the save path the same numbers.
 *  - 4-1/4-2/4-3/4-4 a correction re-derives every cell and every stored derived
 *    number from the inputs, using the SAME pure derivation the pipeline uses —
 *    the stored result equals a fresh `deriveMatrix` on the same inputs.
 *  - 4-5 the change record + changelog line + audit row land on the new version,
 *    and the base version is never mutated.
 *  - 4-6/4-7/4-8/4-9/4-11 the refusal conditions.
 *  - §5.6 the region note carries the correction and the region's valueOrigin
 *    becomes "user".
 *  - a corrected matrix passes the very gate the pipeline applies.
 * The pipeline itself never runs here (LLM env blanked, no LLM configured).
 */
import { test, expect, beforeAll, afterAll, describe } from "bun:test";
import { existsSync, rmSync } from "node:fs";

const TEST_DB_PATH = "db/data/test-sizing-correction.sqlite";
process.env.CO_NEWBIZ_DB_PATH = TEST_DB_PATH;
process.env.CO_NEWBIZ_QUEUE_NO_SPAWN = "1";
const LLM_ENV_KEYS = ["CO_NEWBIZ_LLM_PROVIDER", "CO_NEWBIZ_LLM_API_KEY", "CO_NEWBIZ_LLM_MODEL"] as const;
const LLM_ENV_ORIGINALS = LLM_ENV_KEYS.map((k) => [k, process.env[k]] as const);
for (const k of LLM_ENV_KEYS) process.env[k] = "";
for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);

const { resetDb, getDb } = await import("../../db/client.ts");
const { runMigrations } = await import("../../db/migrate.ts");
resetDb();
runMigrations(TEST_DB_PATH);
const db = getDb(TEST_DB_PATH);
const { ulid } = await import("../../db/lib/ulid.ts");
const { createUser, approveUser } = await import("../../db/lib/accounts.ts");
const { nextRequest } = await import("./helpers/next-route-dispatch.ts");
const { checkMatrixConsistency, checkSegmentAxis } = await import("../../app/web-next/lib/market-sizing.ts");
const { deriveMatrix, rollupCagr, toCagrPct } = await import("../../app/web-next/lib/market-sizing-derivation.ts");

const NOW = new Date().toISOString();
let cookie = "";
let viewerCookie = "";

beforeAll(async () => {
  await createUser(db, {
    userId: "corr-analyst",
    role: "analyst",
    password: "pw-corr-analyst-123",
    createdBy: "test",
    now: NOW,
  });
  approveUser(db, { userId: "corr-analyst", approvedBy: "test", now: NOW });
  await createUser(db, {
    userId: "corr-viewer",
    role: "viewer",
    password: "pw-corr-viewer-123",
    createdBy: "test",
    now: NOW,
  });
  approveUser(db, { userId: "corr-viewer", approvedBy: "test", now: NOW });
  db.run("UPDATE app_user SET must_change_password = 0");
  const res = await nextRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ userId: "corr-analyst", password: "pw-corr-analyst-123" }),
  });
  cookie = (res.headers.getSetCookie()[0] ?? "").split(";")[0];
  const resViewer = await nextRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ userId: "corr-viewer", password: "pw-corr-viewer-123" }),
  });
  viewerCookie = (resViewer.headers.getSetCookie()[0] ?? "").split(";")[0];
});

afterAll(() => {
  for (const [k, v] of LLM_ENV_ORIGINALS) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetDb();
  for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);
});

const call = (path: string, method: string, body?: unknown, as: "analyst" | "viewer" = "analyst") =>
  nextRequest(path, {
    method,
    headers: { cookie: as === "analyst" ? cookie : viewerCookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** 2 권역 × 2 세그먼트, 앵커 $4B, 가중치 50/50 — 결정 3 점검을 정확히 통과하는 최소 정합 매트릭스. */
const baseMatrix = (): Record<string, unknown> => ({
  industryLabel: "correction-base",
  provenance: "llm-estimate",
  segments: [
    { code: "seg_a", label: "세그먼트A" },
    { code: "seg_b", label: "세그먼트B" },
  ],
  anchor: {
    sources: [{ label: "기준 소스", estimate: 4, status: "consensus", note: "테스트 고정 앵커" }],
    total: 4,
  },
  regions: [
    {
      code: "china",
      label: "중국",
      weight: 50,
      mix: { seg_a: 50, seg_b: 50 },
      adjustment: "LLM 근거 문장 — 보정 전 숫자를 설명한다",
      valueOrigin: "llm",
    },
    {
      code: "apac_ex_china",
      label: "아시아(중국 제외)",
      weight: 50,
      mix: { seg_a: 50, seg_b: 50 },
      adjustment: "LLM 근거 문장",
      valueOrigin: "llm",
    },
  ],
  baseline2026: {
    china: { seg_a: 1, seg_b: 1 },
    apac_ex_china: { seg_a: 1, seg_b: 1 },
  },
  cagrBase: {
    china: { seg_a: 0.05, seg_b: 0.05 },
    apac_ex_china: { seg_a: 0.05, seg_b: 0.05 },
  },
  chainGrade: { grade: "C", statisticalHops: 0, note: "테스트 매트릭스" },
  chainDirection: { position: "midstream", note: "테스트", relatedIndustries: [] },
  qualitative: { opportunityFactors: ["기회 요인"], riskFactors: ["위험 요인"] },
  consistency: { bottomUpCagr: 5, topDownCagr: 0, tolerance: "테스트" },
  crossValidation: [],
  limitations: [],
});

/** 기준 버전 1을 직접 넣는다(seed 라우트는 정합 점검을 거치므로 "어긋난 레거시"를 못 만든다). */
function seedBase(matrix: Record<string, unknown> = baseMatrix()): string {
  const indId = ulid();
  db.run("INSERT INTO md_industry (id, name_ko, name_en, created_at) VALUES (?,?,?,?)", [
    indId,
    `산업-${indId.slice(0, 6)}`,
    "industry",
    NOW,
  ]);
  const aid = ulid();
  db.run(
    "INSERT INTO market_sizing_analysis (id, industry_id, status, created_by, created_at, completed_at) VALUES (?,?,?,?,?,?)",
    [aid, indId, "completed", "test", NOW, NOW],
  );
  db.run(
    "INSERT INTO market_sizing_version (id, analysis_id, version_no, payload, changelog, created_by, created_at) VALUES (?,?,?,?,?,?,?)",
    [
      ulid(),
      aid,
      1,
      JSON.stringify({
        methodology: "systematic-market-sizing v1.3.0",
        matrix,
        stepSummaries: [
          { step: 3, summary: "3단계 요약", source: "llm", pendingInputs: [] },
          { step: 4, summary: "4단계 요약", source: "llm", pendingInputs: [] },
          { step: 5, summary: "5단계 요약", source: "llm", pendingInputs: [] },
        ],
        scope: { regions: ["china", "apac_ex_china"], segments: ["seg_a", "seg_b"], unit_basis: "usd_b_year" },
      }),
      "v1 — 최초 분석",
      "test",
      NOW,
    ],
  );
  return aid;
}

const versionCount = (aid: string): number =>
  (db.query("SELECT COUNT(*) c FROM market_sizing_version WHERE analysis_id = ?").get(aid) as { c: number }).c;

const correctAuditCount = (aid: string): number =>
  (
    db
      .query("SELECT COUNT(*) c FROM audit_log WHERE action = 'market_sizing_analysis.correct' AND target LIKE ?")
      .get(`${aid}%`) as { c: number }
  ).c;

const latestPayload = (aid: string): { matrix: Record<string, any>; stepSummaries: any[]; scope?: any } =>
  JSON.parse(
    (
      db
        .query("SELECT payload FROM market_sizing_version WHERE analysis_id = ? ORDER BY version_no DESC LIMIT 1")
        .get(aid) as { payload: string }
    ).payload,
  );

const weightCorrection = {
  base_version_no: 1,
  reason: "중국 실제 점유율이 배분 표보다 높다는 리서치 확인",
  changes: [{ kind: "weight", region: "china", to: 60 }],
};

describe("미리보기 — 쓰기 없음 (§5.5, 4-10)", () => {
  test("preview는 버전도 감사 행도 만들지 않고, 저장 경로와 같은 수를 보여준다", async () => {
    const aid = seedBase();
    const before = versionCount(aid);
    const res = await call(`/api/market-overview/analyses/${aid}/corrections/preview`, "POST", weightCorrection);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: {
        anchor: { from: number; to: number };
        regions: Array<{ code: string; weightFrom: number; weightTo: number; renormalized: boolean }>;
        cells: Array<{ region: string; segment: string; from: number; to: number }>;
        summary: { total2026To: number; bottomUpCagrTo: number };
        consistency: unknown[];
        changes: Array<{ kind: string; from: number; to: number }>;
      };
      meta: { consistent: boolean };
    };
    // 부작용 없음 — 버전·감사 행 불변.
    expect(versionCount(aid)).toBe(before);
    expect(correctAuditCount(aid)).toBe(0);
    expect(body.meta.consistent).toBe(true);
    expect(body.data.consistency).toEqual([]);
    const china = body.data.regions.find((r) => r.code === "china");
    const apac = body.data.regions.find((r) => r.code === "apac_ex_china");
    expect(china?.weightFrom).toBe(50);
    expect(china?.weightTo).toBe(60);
    // 나머지 권역은 비례 재정규화되고, 그 사실이 미리보기에 보인다(조용한 재스케일 금지).
    expect(apac?.weightTo).toBe(40);
    expect(apac?.renormalized).toBe(true);
    expect(body.data.changes[0]).toMatchObject({ kind: "weight", from: 50, to: 60 });
    // 셀도 다시 유도됐다 — china 셀 합 1+1 → 앵커 4 × 60% = 2.4.
    const chinaCells = body.data.cells.filter((c) => c.region === "china");
    expect(chinaCells.reduce((a, c) => a + c.to, 0)).toBeCloseTo(2.4, 6);
    expect(body.data.summary.total2026To).toBeCloseTo(4, 6);

    // 저장하고 나면 같은 요청이 미리보기와 같은 매트릭스를 만든다(미리보기 ≠ 저장 불가).
    const save = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection);
    expect(save.status).toBe(201);
    const stored = latestPayload(aid).matrix;
    for (const row of body.data.cells) {
      expect(stored.baseline2026[row.region][row.segment]).toBe(row.to);
    }
  });
});

describe("저장 — 새 버전·변경 기록·재계산 (§5.1·§5.4, 4-1/4-4/4-5)", () => {
  test("가중치 보정은 모든 셀을 재유도하고 새 버전 N+1과 변경 기록을 남긴다", async () => {
    const aid = seedBase();
    const beforePayload = latestPayload(aid);
    const res = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection);
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      data: { analysis_id: string; version_no: number; consistency: unknown[]; changelog: string };
    };
    expect(body.data.version_no).toBe(2);
    expect(body.data.consistency).toEqual([]);
    expect(versionCount(aid)).toBe(2);
    expect(correctAuditCount(aid)).toBe(1);

    const payload = latestPayload(aid);
    const m = payload.matrix;
    // 새 버전 페이로드 — 가중치·셀·요약이 모두 재계산됐다.
    expect(m.regions.find((r: any) => r.code === "china").weight).toBe(60);
    expect(m.regions.find((r: any) => r.code === "apac_ex_china").weight).toBe(40);
    expect(m.baseline2026.china.seg_a + m.baseline2026.china.seg_b).toBeCloseTo(2.4, 6);
    expect(m.baseline2026.apac_ex_china.seg_a + m.baseline2026.apac_ex_china.seg_b).toBeCloseTo(1.6, 6);
    // scope의 양수 가중치 필터도 다시 계산됐다(§5.3a).
    expect(payload.scope.regions).toEqual(["china", "apac_ex_china"]);
    // 4-5 변경 기록 — from/to/by/reason/재정규화 목록.
    expect(m.corrections).toHaveLength(1);
    const rec = m.corrections[0];
    expect(rec.seq).toBe(1);
    expect(rec.version_no).toBe(2);
    expect(rec.by).toBe("corr-analyst");
    expect(rec.reason).toBe(weightCorrection.reason);
    expect(rec.changes).toHaveLength(1);
    expect(rec.changes[0]).toMatchObject({ kind: "weight", region: "china", from: 50, to: 60 });
    expect(rec.changes[0].renormalized).toEqual([{ region: "apac_ex_china", from: 50, to: 40 }]);
    expect(body.data.changelog).toContain("사람 보정 1건");
    expect(body.data.changelog).toContain("china 가중치 50 → 60");
    // 기계 사실 문구가 저장 요약에 덧붙는다(§5.3b) — LLM 서술은 지우지 않는다.
    const step3 = payload.stepSummaries.find((s: any) => s.step === 3);
    expect(step3.summary).toContain("3단계 요약");
    expect(step3.summary).toContain("사람 보정 v2");

    // 기준 버전은 변이되지 않는다(ADR-0005 — 버전은 추가 전용).
    const v1 = db
      .query("SELECT payload FROM market_sizing_version WHERE analysis_id = ? AND version_no = 1")
      .get(aid) as { payload: string };
    expect(JSON.parse(v1.payload)).toEqual(beforePayload);
  });

  test("4-4/4-10 — 저장된 수치는 같은 입력으로 다시 계산한 파이프라인 도출값과 정확히 같다", async () => {
    const aid = seedBase();
    await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
      base_version_no: 1,
      reason: "성장률 가정 조정",
      changes: [
        { kind: "cagr", region: "china", segment: "seg_a", to: 0.08 },
        { kind: "anchor", to: 5 },
      ],
    });
    const m = latestPayload(aid).matrix;
    const segCodes = ["seg_a", "seg_b"];
    const regionCodes = ["china", "apac_ex_china"];
    // 같은 입력(저장된 가중치·믹스·CAGR)으로 순수 도출을 다시 돌린다.
    const derived = deriveMatrix({
      anchorTotal: m.anchor.total,
      regions: m.regions.map((r: any) => ({ code: r.code, weight: r.weight, mix: r.mix })),
      segmentCodes: segCodes,
      cagrInput: m.cagrBase,
    });
    expect(derived.baseline2026).toEqual(m.baseline2026);
    expect(derived.cagrBase).toEqual(m.cagrBase);
    // 바텀업 CAGR도 같은 산술 — 저장값(1자리 %)과 일치.
    const bottomUp = toCagrPct(rollupCagr(m.anchor.total, m.baseline2026, m.cagrBase, regionCodes, segCodes));
    expect(m.consistency.bottomUpCagr).toBe(bottomUp);
    // 앵커 변경은 셀 전체를 같은 비율로 움직인다(4-2) — 구조(점유율)는 불변.
    const chinaShare = (m.baseline2026.china.seg_a + m.baseline2026.china.seg_b) / 5;
    expect(chinaShare).toBeCloseTo(0.5, 6);
  });

  test("보정된 매트릭스는 파이프라인이 쓰는 게이트를 그대로 통과한다", async () => {
    const aid = seedBase();
    await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection);
    const m = latestPayload(aid).matrix;
    expect(checkMatrixConsistency(m as never)).toEqual([]);
    expect(checkSegmentAxis(m as never)).toEqual([]);
  });

  test("§5.6 — 권역 근거 열에 기계 노트가 붙고 사람이 넣은 권역은 valueOrigin='user'", async () => {
    const aid = seedBase();
    await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection);
    const m = latestPayload(aid).matrix;
    const china = m.regions.find((r: any) => r.code === "china");
    expect(china.valueOrigin).toBe("user");
    expect(china.adjustment).toContain("사람 보정: 가중치 50 → 60");
    expect(china.adjustment).toContain(weightCorrection.reason);
    expect(china.adjustment).toContain("보정 전 숫자를 설명한다"); // 기존 문장은 지우지 않는다
    // 재정규화만 된 권역은 사람이 수치를 넣은 것이 아니다 — 기원을 바꾸지 않는다.
    const apac = m.regions.find((r: any) => r.code === "apac_ex_china");
    expect(apac.valueOrigin).toBe("llm");
    expect(apac.adjustment).toBe("LLM 근거 문장");
  });
});

describe("저장 거부 — 정합 위반 (§4.4.1 모양, 4-x)", () => {
  test("유도로 고칠 수 없는 기준 버전은 422 + 위반 목록으로 거부되고 쓰기가 없다", async () => {
    const broken = baseMatrix() as { anchor: { total: number } };
    broken.anchor.total = 0; // 앵커 0 — 점유율이 정의되지 않는다(§4.2 마지막 줄)
    const aid = seedBase(broken as unknown as Record<string, unknown>);
    const res = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
      base_version_no: 1,
      reason: "앵커가 0인 레거시 버전",
      changes: [{ kind: "weight", region: "china", to: 60 }],
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as {
      error: {
        code: string;
        details?: {
          violations: Array<{ code: string; detail: string }>;
          anchor_total: number;
          cell_total: number;
          tolerances: Record<string, number>;
        };
      };
    };
    expect(body.error.code).toBe("matrix_inconsistent");
    const d = body.error.details;
    if (!d) throw new Error("422 must carry details.violations");
    expect(d.violations.some((v) => v.code === "CELL_SUM")).toBe(true);
    expect(d.anchor_total).toBe(0);
    expect(d.tolerances).toEqual({ weight_sum: 0.001, mix_sum: 0.001, cell_sum: 0.002 });
    expect(versionCount(aid)).toBe(1);
    expect(correctAuditCount(aid)).toBe(0);
  });

  test("4-6 낡은 base_version_no → 409, 쓰기 없음", async () => {
    const aid = seedBase();
    await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection); // v2
    const res = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection); // still v1
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("base_version_stale");
    expect(versionCount(aid)).toBe(2);
  });

  test("4-7 reason 없음 → 400 · 4-11 변경 없음 → 400 · 범위 밖 CAGR → 400", async () => {
    const aid = seedBase();
    const noReason = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
      base_version_no: 1,
      reason: "   ",
      changes: [{ kind: "weight", region: "china", to: 60 }],
    });
    expect(noReason.status).toBe(400);
    const noChanges = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
      base_version_no: 1,
      reason: "변경 없음",
      changes: [],
    });
    expect(noChanges.status).toBe(400);
    const badCagr = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
      base_version_no: 1,
      reason: "범위 밖",
      changes: [{ kind: "cagr", region: "china", segment: "seg_a", to: 0.31 }],
    });
    expect(badCagr.status).toBe(400);
    const badRegion = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
      base_version_no: 1,
      reason: "축 밖",
      changes: [{ kind: "weight", region: "mars", to: 10 }],
    });
    expect(badRegion.status).toBe(400);
    expect(versionCount(aid)).toBe(1);
  });

  test("4-8 viewer 권한 거부 · 4-9 재분석 중 → 409", async () => {
    const aid = seedBase();
    const viewer = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection, "viewer");
    expect(viewer.status).toBe(403);
    db.run("UPDATE market_sizing_analysis SET rerun_in_progress = 1 WHERE id = ?", [aid]);
    const busy = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection);
    expect(busy.status).toBe(409);
    expect(versionCount(aid)).toBe(1);
  });
});

describe("두 번째 보정 — 누적 기록 (§5.4)", () => {
  test("직전 버전의 corrections를 이어받아 seq가 2가 되고 버전 이력이 남는다", async () => {
    const aid = seedBase();
    await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", weightCorrection);
    const second = await call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
      base_version_no: 2,
      reason: "믹스 보정",
      changes: [{ kind: "mix", region: "china", segment: "seg_a", to: 70 }],
    });
    expect(second.status).toBe(201);
    const m = latestPayload(aid).matrix;
    expect(m.corrections).toHaveLength(2);
    expect(m.corrections.map((c: any) => c.seq)).toEqual([1, 2]);
    expect(m.corrections[0].changes[0]).toMatchObject({ kind: "weight", region: "china", from: 50, to: 60 });
    expect(m.corrections[1].changes[0]).toMatchObject({
      kind: "mix",
      region: "china",
      segment: "seg_a",
      from: 50,
      to: 70,
    });
    // 같은 권역의 나머지 세그먼트는 비례 재정규화된다(50 → 30).
    expect(m.regions.find((r: any) => r.code === "china").mix.seg_b).toBe(30);
    // 믹스 변경은 그 권역 셀만 재유도한다(4-3) — 다른 권역 셀은 불변.
    expect(m.baseline2026.apac_ex_china).toEqual({ seg_a: 0.8, seg_b: 0.8 });
  });
});
