/**
 * Value-chain propagation (design 2026-12-12-s1-consistency-design §6.3,
 * decision 5 slice 1 items ①–④; tests §8.5 5-1/5-2/5-3/5-9).
 *
 *  - ① A correction creates ONE item per neighbour direction at depth 1 and 2:
 *    the origin's customer direction is "action needed", the supplier direction
 *    is a reference notice; the origin itself never gets an item, and a
 *    same-direction sibling is not part of the chain.
 *  - duplicate rule: a second pass for the SAME root creates nothing (partial
 *    unique index + ON CONFLICT DO NOTHING); an industry with no analysis row is
 *    skipped (nothing to update).
 *  - ④ a re-analysis save closes the industry's rerun_started items and creates
 *    depth-2 items for the industry's neighbours, excluding the origin direction
 *    and skipping an industry that already holds an open item for the same root.
 *  - decision 2's stop path: a failed re-analysis leaves the item at
 *    rerun_started with last_error.
 *  - ③ `/rerun` accepts propagation_item_id and marks the item rerun_started;
 *    dismissing requires a reason.
 * The pipeline is never given an LLM here (env blanked), so a started run fails
 * at the start gate — which is exactly the failure path this file pins.
 */
import { test, expect, beforeAll, afterAll, describe, mock } from "bun:test";
import { existsSync, rmSync } from "node:fs";

const TEST_DB_PATH = "db/data/test-sizing-propagation.sqlite";
process.env.CO_NEWBIZ_DB_PATH = TEST_DB_PATH;
process.env.CO_NEWBIZ_QUEUE_NO_SPAWN = "1";
const LLM_ENV_KEYS = ["CO_NEWBIZ_LLM_PROVIDER", "CO_NEWBIZ_LLM_API_KEY", "CO_NEWBIZ_LLM_MODEL"] as const;
const LLM_ENV_ORIGINALS = LLM_ENV_KEYS.map((k) => [k, process.env[k]] as const);
for (const k of LLM_ENV_KEYS) process.env[k] = "";
for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);

// LLM 스텁 시임 — 성공 실행(사슬 전개) 한 테스트에서만 armed가 되고, 그 밖에는
// 원래 함수로 그대로 넘긴다(형제 스위트의 환경 기반 동작 불변, 마지막에 disarm).
const realLlm = await import("../../app/web-next/lib/llm.ts");
const realLlmSnapshot = { ...realLlm };
const llmStub: { armed: boolean; json: Record<string, unknown> } = { armed: false, json: {} };
mock.module("../../app/web-next/lib/llm.ts", () => ({
  ...realLlmSnapshot,
  isLlmConfigured: () => (llmStub.armed ? true : realLlmSnapshot.isLlmConfigured()),
  completeOrFallback: (messages: unknown, fallback: unknown, opts?: unknown) =>
    llmStub.armed
      ? Promise.resolve({ source: "llm" as const, text: JSON.stringify(llmStub.json) })
      : (
          realLlmSnapshot.completeOrFallback as unknown as (
            m: unknown,
            f: unknown,
            o?: unknown,
          ) => Promise<{ source: string; text: string }>
        )(messages, fallback, opts),
}));

const { resetDb, getDb } = await import("../../db/client.ts");
const { runMigrations } = await import("../../db/migrate.ts");
resetDb();
runMigrations(TEST_DB_PATH);
const db = getDb(TEST_DB_PATH);
const { ulid } = await import("../../db/lib/ulid.ts");
const { createUser, approveUser } = await import("../../db/lib/accounts.ts");
const { nextRequest } = await import("./helpers/next-route-dispatch.ts");
const { CHAIN_RELATION, createPropagationItems, completeAndChainPropagation, markPropagationRerunStarted } =
  await import("../../app/web-next/lib/sizing-propagation.ts");
const { runSizingPipeline } = await import("../../app/web-next/lib/market-sizing-pipeline.ts");
const { setWebResearchOverrideForTests } = await import("../../app/web-next/lib/web-research.ts");

const NOW = new Date().toISOString();
let cookie = "";

beforeAll(async () => {
  await createUser(db, {
    userId: "prop-analyst",
    role: "analyst",
    password: "pw-prop-analyst-123",
    createdBy: "test",
    now: NOW,
  });
  approveUser(db, { userId: "prop-analyst", approvedBy: "test", now: NOW });
  db.run("UPDATE app_user SET must_change_password = 0");
  const res = await nextRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ userId: "prop-analyst", password: "pw-prop-analyst-123" }),
  });
  cookie = (res.headers.getSetCookie()[0] ?? "").split(";")[0];
});

afterAll(() => {
  llmStub.armed = false;
  setWebResearchOverrideForTests(null);
  for (const [k, v] of LLM_ENV_ORIGINALS) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetDb();
  for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);
});

const call = (path: string, method: string, body?: unknown) =>
  nextRequest(path, {
    method,
    headers: { cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** 2 권역 × 2 세그먼트, 앵커 $4B, 가중치 50/50 — 결정 3 점검을 통과하는 최소 정합 매트릭스. */
const baseMatrix = (segmentCodes: [string, string] = ["seg_a", "seg_b"]): Record<string, unknown> => ({
  industryLabel: "propagation-base",
  provenance: "llm-estimate",
  segments: [
    { code: segmentCodes[0], label: "세그먼트A" },
    { code: segmentCodes[1], label: "세그먼트B" },
  ],
  anchor: { sources: [{ label: "기준 소스", estimate: 4, status: "consensus", note: "테스트 고정 앵커" }], total: 4 },
  regions: [
    {
      code: "china",
      label: "중국",
      weight: 50,
      mix: { [segmentCodes[0]]: 50, [segmentCodes[1]]: 50 },
      adjustment: "근거",
      valueOrigin: "llm",
    },
    {
      code: "apac_ex_china",
      label: "아시아(중국 제외)",
      weight: 50,
      mix: { [segmentCodes[0]]: 50, [segmentCodes[1]]: 50 },
      adjustment: "근거",
      valueOrigin: "llm",
    },
  ],
  baseline2026: {
    china: { [segmentCodes[0]]: 1, [segmentCodes[1]]: 1 },
    apac_ex_china: { [segmentCodes[0]]: 1, [segmentCodes[1]]: 1 },
  },
  cagrBase: {
    china: { [segmentCodes[0]]: 0.05, [segmentCodes[1]]: 0.05 },
    apac_ex_china: { [segmentCodes[0]]: 0.05, [segmentCodes[1]]: 0.05 },
  },
  chainGrade: { grade: "C", statisticalHops: 0, note: "테스트" },
  chainDirection: { position: "midstream", note: "테스트", relatedIndustries: [] },
  qualitative: { opportunityFactors: ["기회"], riskFactors: ["위험"] },
  consistency: { bottomUpCagr: 5, topDownCagr: 0, tolerance: "테스트" },
  crossValidation: [],
  limitations: [],
});

function industry(name: string): string {
  const id = ulid();
  db.run("INSERT INTO md_industry (id, name_ko, name_en, created_at) VALUES (?,?,?,?)", [id, name, name, NOW]);
  return id;
}

/** A completed analysis with one stored version — the correction route's precondition. */
function analysisWithVersion(industryId: string, matrix: Record<string, unknown> = baseMatrix()): string {
  const aid = ulid();
  db.run(
    "INSERT INTO market_sizing_analysis (id, industry_id, status, created_by, created_at, completed_at) VALUES (?,?,?,?,?,?)",
    [aid, industryId, "completed", "test", NOW, NOW],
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
          { step: 3, summary: "3단계", source: "llm", pendingInputs: [] },
          { step: 4, summary: "4단계", source: "llm", pendingInputs: [] },
          { step: 5, summary: "5단계", source: "llm", pendingInputs: [] },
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

function analysisOnly(industryId: string): string {
  const aid = ulid();
  db.run(
    "INSERT INTO market_sizing_analysis (id, industry_id, status, created_by, created_at, completed_at) VALUES (?,?,?,?,?,?)",
    [aid, industryId, "completed", "test", NOW, NOW],
  );
  return aid;
}

/** proxy_link 한 행 — relation 라벨이 곧 홉이다(전방/후방 = 1, 전전방/후후방 = 2). */
function link(from: string, to: string, relation: string): void {
  const hop = relation === CHAIN_RELATION.forward || relation === CHAIN_RELATION.backward ? 1 : 2;
  db.run(
    `INSERT INTO proxy_link (id, from_industry_id, to_industry_id, hop_type, evidence_ref, relation, hop_distance, source, status)
     VALUES (?,?,?,'structural',?,?,?,'user_added','active')`,
    [ulid(), from, to, "test-evidence", relation, hop],
  );
}

interface Item {
  id: string;
  industry_id: string;
  analysis_id: string;
  root_change_id: string;
  root_industry_id: string;
  relation: string;
  depth: number;
  summary_json: string;
  state: string;
  dismissed_by: string | null;
  dismissed_reason: string | null;
  last_error: string | null;
  settled_at: string | null;
}

const itemsFor = (rootIndustryId: string): Item[] =>
  db
    .query("SELECT * FROM market_sizing_propagation WHERE root_industry_id = ? ORDER BY depth, industry_id")
    .all(rootIndustryId) as Item[];

const itemsOfAnalysis = (analysisId: string): Item[] =>
  db.query("SELECT * FROM market_sizing_propagation WHERE analysis_id = ?").all(analysisId) as Item[];

const versionCount = (analysisId: string): number =>
  (
    db.query("SELECT COUNT(*) c FROM market_sizing_version WHERE analysis_id = ?").get(analysisId) as {
      c: number;
    }
  ).c;

const byIndustry = (items: Item[], industryId: string): Item | undefined =>
  items.find((i) => i.industry_id === industryId);

/**
 * 사슬: A(원점) ←B(공급자) ←C(공급자의 공급자). F는 A의 고객(원점이 F의 공급자),
 * G는 B의 다른 고객(A의 형제 — 사슬이 아니다), J는 A의 고객이지만 분석이 없다.
 */
function seedChain(): {
  a: { ind: string; aid: string };
  b: { ind: string; aid: string };
  c: { ind: string; aid: string };
  f: { ind: string; aid: string };
  g: { ind: string; aid: string };
  j: { ind: string };
} {
  const a = { ind: industry("산업A-원점"), aid: "" };
  a.aid = analysisWithVersion(a.ind);
  const b = { ind: industry("산업B-공급자"), aid: "" };
  b.aid = analysisWithVersion(b.ind);
  const c = { ind: industry("산업C-2홉"), aid: "" };
  c.aid = analysisWithVersion(c.ind);
  const f = { ind: industry("산업F-고객"), aid: "" };
  f.aid = analysisWithVersion(f.ind);
  const g = { ind: industry("산업G-형제"), aid: "" };
  g.aid = analysisWithVersion(g.ind);
  const j = { ind: industry("산업J-분석없음") };
  // B supplies A (후방 row: to = anchor A, from = supplier B).
  link(b.ind, a.ind, CHAIN_RELATION.backward);
  // C supplies B.
  link(c.ind, b.ind, CHAIN_RELATION.backward);
  // A supplies F (전방 row: from = anchor A, to = customer F).
  link(a.ind, f.ind, CHAIN_RELATION.forward);
  // B supplies G as well — a same-direction sibling of A, not part of A's chain.
  link(b.ind, g.ind, CHAIN_RELATION.forward);
  // A supplies J — reachable (reference direction) but J has no analysis row.
  link(a.ind, j.ind, CHAIN_RELATION.forward);
  return { a, b, c, f, g, j };
}

const correctA = (aid: string, change: Record<string, unknown> = { kind: "anchor", to: 8 }) =>
  call(`/api/market-overview/analyses/${aid}/corrections`, "POST", {
    base_version_no: 1,
    reason: "전파 테스트 — 앵커 조정",
    changes: [change],
  });

describe("① 보정이 만드는 항목 — 깊이·방향 (§6.3, 5-1/5-2)", () => {
  test("깊이 1·2 이웃마다 방향별 항목 1건, 원점·형제·분석없음은 제외", async () => {
    const { a, b, c, f, g, j } = seedChain();
    const res = await correctA(a.aid);
    expect(res.status).toBe(201);
    const items = itemsFor(a.ind);
    // A 자신은 항목을 받지 않는다(원점).
    expect(items.every((i) => i.industry_id !== a.ind)).toBe(true);
    // 형제 G는 사슬이 아니다 — 같은 방향(둘 다 B의 고객)이라 라벨이 정의되지 않는다.
    expect(byIndustry(items, g.ind)).toBeUndefined();
    // 분석이 없는 J는 갱신할 숫자가 없다 — 항목도 없다.
    expect(byIndustry(items, j.ind)).toBeUndefined();

    const itemB = byIndustry(items, b.ind);
    expect(itemB).toBeDefined();
    expect(itemB?.depth).toBe(1);
    // A는 B의 고객(전방) → 반영 필요.
    expect(itemB?.relation).toBe(CHAIN_RELATION.forward);
    expect(itemB?.analysis_id).toBe(b.aid);

    const itemC = byIndustry(items, c.ind);
    expect(itemC).toBeDefined();
    expect(itemC?.depth).toBe(2);
    // 2홉 사슬 — A는 C의 전전방.
    expect(itemC?.relation).toBe(CHAIN_RELATION.forward2);
    expect(itemC?.analysis_id).toBe(c.aid);

    const itemF = byIndustry(items, f.ind);
    expect(itemF).toBeDefined();
    expect(itemF?.depth).toBe(1);
    // A는 F의 공급자(후방) → 참고(회색 안내).
    expect(itemF?.relation).toBe(CHAIN_RELATION.backward);

    // 항목 수 = 이웃 수 + 이웃의 이웃 수 (사이클·폭발 없음).
    expect(items.length).toBe(3);

    // summary_json — 설계의 세 가지 앞뒤 값.
    const summary = JSON.parse(itemB!.summary_json) as {
      anchor: { from: number; to: number };
      bottomUpCagr: { from: number | null; to: number | null };
      weightedCagr: { from: number | null; to: number | null };
    };
    expect(summary.anchor).toEqual({ from: 4, to: 8 });
    expect(summary.bottomUpCagr.from).toBeCloseTo(5, 6);
    expect(summary.bottomUpCagr.to).toBeCloseTo(5, 6);
    expect(summary.weightedCagr.from).toBeCloseTo(0.05, 6);
    expect(summary.weightedCagr.to).toBeCloseTo(0.05, 6);

    // 같은 원점(root)으로 다시 만들면 중복이 생기지 않는다 — 부분 유니크 인덱스.
    const rootChangeId = itemB!.root_change_id;
    const again = createPropagationItems(db, {
      originIndustryId: a.ind,
      rootChangeId,
      summary: { anchor: { from: 4, to: 8 }, bottomUpCagr: { from: 5, to: 5 }, weightedCagr: { from: 0.05, to: 0.05 } },
      now: NOW,
    });
    expect(again).toBe(0);
    expect(itemsFor(a.ind).length).toBe(3);
  });
});

describe("④ 재분석 저장 — 사슬 전개 (§6.3, 5-3)", () => {
  test("깊이 1 항목은 done, 원점 방향 제외한 깊이 2 항목만 새로 생긴다", async () => {
    const { a, b, c } = seedChain();
    expect((await correctA(a.aid)).status).toBe(201);
    const before = itemsFor(a.ind);
    const itemB = byIndustry(before, b.ind)!;
    const itemC = byIndustry(before, c.ind)!;

    // B의 재분석이 시작됐다.
    expect(markPropagationRerunStarted(db, itemB.id, b.aid)).toBe(true);

    // 보정 시점에는 없던 B의 공급자 H — 지금은 분석이 있다.
    const h = { ind: industry("산업H-나중공급자"), aid: "" };
    h.aid = analysisOnly(h.ind);
    link(h.ind, b.ind, CHAIN_RELATION.backward);

    const result = completeAndChainPropagation(db, {
      changedIndustryId: b.ind,
      changedAnalysisId: b.aid,
      summary: { anchor: { from: 4, to: 6 }, bottomUpCagr: { from: 5, to: 6 }, weightedCagr: { from: 0.05, to: 0.06 } },
      now: NOW,
    });
    expect(result.done).toBe(1);
    expect(result.created).toBe(1);

    const after = itemsFor(a.ind);
    const doneB = after.find((i) => i.id === itemB.id)!;
    expect(doneB.state).toBe("done");
    expect(doneB.settled_at).not.toBeNull();

    // H는 깊이 2, 원점 A는 H의 전전방(사슬이 이어진다).
    const itemH = byIndustry(after, h.ind)!;
    expect(itemH).toBeDefined();
    expect(itemH.depth).toBe(2);
    expect(itemH.relation).toBe(CHAIN_RELATION.forward2);
    expect(itemH.root_change_id).toBe(itemB.root_change_id);
    expect(itemH.root_industry_id).toBe(a.ind);
    // H의 앞뒤 값은 B의 이번 변경을 말한다.
    expect((JSON.parse(itemH.summary_json) as { anchor: { to: number } }).anchor.to).toBe(6);
    // 같은 원점의 열린 항목이 이미 있는 C는 그대로 1건(중복 없음).
    expect(after.filter((i) => i.industry_id === c.ind).length).toBe(1);
    expect(after.find((i) => i.industry_id === c.ind)?.state).toBe("open");
    // 원점 방향(A)에는 새 항목이 없다.
    expect(after.some((i) => i.industry_id === a.ind)).toBe(false);
    expect(after.find((i) => i.industry_id === c.ind)?.id ?? null).toBe(itemC.id);
  });
});

describe("④ 파이프라인 성공 실행 — 저장 트랜잭션 안의 사슬 (§6.3 ④)", () => {
  // 한 번의 완성이 모든 단계 파서를 만족한다(형제 스위트와 같은 관례 — 정합 설계
  // 2026-12-12: 기준선 셀은 step 3 가중치×믹스에서 유도되므로 `baseline` 키 없음).
  const REGION_CODES = ["china", "apac_ex_china", "north_america", "europe", "mea", "latam_row"];
  const cleanWeights = [30, 20, 18, 14, 10, 8];
  const stubCompletion = () => ({
    position: "midstream",
    note: "스텁 — 가치사슬 위치 고정",
    relatedIndustries: [],
    segments: [
      { code: "seg_a", label: "세그먼트A" },
      { code: "seg_b", label: "세그먼트B" },
    ],
    sources: [{ label: "스텁 소스", estimate: 12, status: "consensus", methodology: "테스트 고정 앵커" }],
    regions: REGION_CODES.map((code, i) => ({
      code,
      weight: cleanWeights[i],
      mix: { seg_a: 60 - i * 4, seg_b: 40 + i * 4 },
      adjustment: "스텁 배분",
    })),
    cagr: Object.fromEntries(REGION_CODES.map((r) => [r, { seg_a: 0.05, seg_b: 0.05 }])),
    overrides: [],
  });

  test("B의 재분석이 저장되면 그 항목은 done, 이웃에는 깊이 2 항목이 생긴다", async () => {
    const { a, b, c } = seedChain();
    expect((await correctA(a.aid)).status).toBe(201);
    const itemB = byIndustry(itemsFor(a.ind), b.ind)!;
    expect(markPropagationRerunStarted(db, itemB.id, b.aid)).toBe(true);
    // 보정 시점에는 분석이 없던 B의 공급자 H — 지금은 분석이 있으므로 사슬이 알린다.
    const hInd = industry("산업H-성공사슬");
    analysisOnly(hInd);
    link(hInd, b.ind, CHAIN_RELATION.backward);

    llmStub.json = stubCompletion();
    llmStub.armed = true;
    setWebResearchOverrideForTests({ configured: false, sources: [] });
    try {
      await runSizingPipeline(db, b.aid);
    } finally {
      llmStub.armed = false;
      setWebResearchOverrideForTests(null);
    }

    // 새 버전이 저장됐다(트랜잭션 하나).
    expect(versionCount(b.aid)).toBe(2);
    const after = itemsFor(a.ind);
    expect(after.find((i) => i.id === itemB.id)?.state).toBe("done");
    expect(after.find((i) => i.id === itemB.id)?.settled_at).not.toBeNull();
    // 사슬이 이어지는 쪽(H = B의 공급자)은 깊이 2로 알림을 받는다.
    const itemH = after.find((i) => i.industry_id === hInd)!;
    expect(itemH.depth).toBe(2);
    expect(itemH.relation).toBe(CHAIN_RELATION.forward2);
    // 원점 방향(A)과 이미 열린 항목을 가진 C는 새 항목이 없다.
    expect(after.some((i) => i.industry_id === a.ind)).toBe(false);
    expect(after.filter((i) => i.industry_id === c.ind).length).toBe(1);
  });
});

describe("실패한 재분석 — rerun_started 유지 + last_error (§6.3, 5-9)", () => {
  test("LLM 미설정 실패는 항목을 열린 상태로 되돌리지 않고 사유만 남긴다", async () => {
    const { a, b } = seedChain();
    expect((await correctA(a.aid)).status).toBe(201);
    const itemB = byIndustry(itemsFor(a.ind), b.ind)!;
    expect(markPropagationRerunStarted(db, itemB.id, b.aid)).toBe(true);

    await expect(runSizingPipeline(db, b.aid)).rejects.toThrow();
    const after = itemsOfAnalysis(b.aid).find((i) => i.id === itemB.id)!;
    expect(after.state).toBe("rerun_started");
    expect(after.last_error).toContain("LLM");
  });
});

describe("③ /rerun + propagation_item_id (§6.3)", () => {
  test("재분석을 시작하고 항목을 rerun_started로 옮긴다(감사 행 포함)", async () => {
    const { a, b } = seedChain();
    expect((await correctA(a.aid)).status).toBe(201);
    const itemB = byIndustry(itemsFor(a.ind), b.ind)!;

    const res = await call(`/api/market-overview/analyses/${b.aid}/rerun`, "POST", {
      propagation_item_id: itemB.id,
    });
    expect(res.status).toBe(200);
    const row = db.query("SELECT state FROM market_sizing_propagation WHERE id = ?").get(itemB.id) as { state: string };
    expect(row.state).toBe("rerun_started");
    const audit = db
      .query("SELECT COUNT(*) c FROM audit_log WHERE action = 'market_sizing_propagation.rerun_started' AND target = ?")
      .get(itemB.id) as { c: number };
    expect(audit.c).toBe(1);
    // 백그라운드 실행이 실패해도 상태는 rerun_started(사유만 붙는다) — 잠깐 기다렸다 확인.
    await new Promise((r) => setTimeout(r, 50));
    expect(
      (db.query("SELECT state FROM market_sizing_propagation WHERE id = ?").get(itemB.id) as { state: string }).state,
    ).toBe("rerun_started");
  });

  test("닫힌 항목은 409, 없는 항목·남의 분석 항목은 404", async () => {
    const { a, b, c } = seedChain();
    expect((await correctA(a.aid)).status).toBe(201);
    const itemB = byIndustry(itemsFor(a.ind), b.ind)!;
    db.run(
      "UPDATE market_sizing_propagation SET state = 'dismissed', dismissed_by = 'x', dismissed_reason = 'x', settled_at = ? WHERE id = ?",
      [NOW, itemB.id],
    );
    const closed = await call(`/api/market-overview/analyses/${b.aid}/rerun`, "POST", {
      propagation_item_id: itemB.id,
    });
    expect(closed.status).toBe(409);

    const unknown = await call(`/api/market-overview/analyses/${b.aid}/rerun`, "POST", { propagation_item_id: "nope" });
    expect(unknown.status).toBe(404);

    // C의 항목을 B의 분석 경로로 시작할 수 없다.
    const itemC = byIndustry(itemsFor(a.ind), c.ind)!;
    const foreign = await call(`/api/market-overview/analyses/${b.aid}/rerun`, "POST", {
      propagation_item_id: itemC.id,
    });
    expect(foreign.status).toBe(404);
  });
});

describe("③ 무시 — 사유 필수(사유 있는 무시, §6.3)", () => {
  test("사유가 없으면 400, 있으면 닫히고 행·감사에 남는다", async () => {
    const { a, b } = seedChain();
    expect((await correctA(a.aid)).status).toBe(201);
    const itemB = byIndustry(itemsFor(a.ind), b.ind)!;

    const noReason = await call(`/api/market-overview/propagation/${itemB.id}`, "PATCH", {});
    expect(noReason.status).toBe(400);
    const blank = await call(`/api/market-overview/propagation/${itemB.id}`, "PATCH", { reason: "   " });
    expect(blank.status).toBe(400);
    expect(
      (db.query("SELECT state FROM market_sizing_propagation WHERE id = ?").get(itemB.id) as { state: string }).state,
    ).toBe("open");

    const ok = await call(`/api/market-overview/propagation/${itemB.id}`, "PATCH", {
      reason: "이 산업 수치에 영향 없음",
    });
    expect(ok.status).toBe(200);
    const row = db
      .query("SELECT state, dismissed_by, dismissed_reason, settled_at FROM market_sizing_propagation WHERE id = ?")
      .get(itemB.id) as {
      state: string;
      dismissed_by: string;
      dismissed_reason: string;
      settled_at: string;
    };
    expect(row.state).toBe("dismissed");
    expect(row.dismissed_by).toBe("prop-analyst");
    expect(row.dismissed_reason).toBe("이 산업 수치에 영향 없음");
    expect(row.settled_at).not.toBeNull();
    const audit = db
      .query("SELECT COUNT(*) c FROM audit_log WHERE action = 'market_sizing_propagation.dismiss' AND target = ?")
      .get(itemB.id) as { c: number };
    expect(audit.c).toBe(1);

    // 두 번째 무시는 409 — 이미 닫힌 항목.
    const again = await call(`/api/market-overview/propagation/${itemB.id}`, "PATCH", { reason: "또" });
    expect(again.status).toBe(409);
  });
});
