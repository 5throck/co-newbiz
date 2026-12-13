/**
 * Segment references (design 2026-12-12-s1-consistency-design §6.4 (나)·§6.5,
 * 결정 5 조각 1 ⑥; tests §8.5 5-4/5-5/5-6).
 *
 * `checkSegmentReferences(stored, axis)` — stored codes ⊆ the pinned version's
 * axis. It is a READ-TIME notice: it never blocks a save. The route-level tests
 * pin both halves:
 *  - the target-scope PUT still accepts a code outside the pinned axis (segment
 *    validation is the deferred slice, §9.2 item 1 — deliberately NOT built here),
 *  - the entry-market-derivation GET reports the stale code with the pinned
 *    version and the earlier version it was last valid in (auto-link moved the
 *    opportunity to a newer version whose axis renamed the code).
 */
import { test, expect, beforeAll, afterAll, describe } from "bun:test";
import { existsSync, rmSync } from "node:fs";

const TEST_DB_PATH = "db/data/test-sizing-segment-refs.sqlite";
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
const { checkSegmentReferences } = await import("../../app/web-next/lib/market-sizing.ts");

const NOW = new Date().toISOString();
let cookie = "";

beforeAll(async () => {
  await createUser(db, {
    userId: "segref-analyst",
    role: "analyst",
    password: "pw-segref-analyst-123",
    createdBy: "test",
    now: NOW,
  });
  approveUser(db, { userId: "segref-analyst", approvedBy: "test", now: NOW });
  db.run("UPDATE app_user SET must_change_password = 0");
  const res = await nextRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ userId: "segref-analyst", password: "pw-segref-analyst-123" }),
  });
  cookie = (res.headers.getSetCookie()[0] ?? "").split(";")[0];
});

afterAll(() => {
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

const AXIS = [
  { code: "seg_a", label: "세그먼트A" },
  { code: "seg_b", label: "세그먼트B" },
];

describe("checkSegmentReferences — 순수 점검 (§6.4 (나))", () => {
  test("축에 없는 코드만 위반으로 보고한다 — 저장을 막지 않는 형제 점검", () => {
    const stale = checkSegmentReferences(["seg_a", "construction"], AXIS);
    expect(stale).toHaveLength(1);
    expect(stale[0].code).toBe("construction");
  });

  test("5-6 음성 대조: 모든 코드가 축에 있으면 위반 없음", () => {
    expect(checkSegmentReferences(["seg_a", "seg_b"], AXIS)).toEqual([]);
    expect(checkSegmentReferences([], AXIS)).toEqual([]);
  });

  test("공백·중복은 한 번만, 비문자열은 건너뛴다", () => {
    const stale = checkSegmentReferences([" old_seg ", "old_seg", "", "  "], AXIS);
    expect(stale).toHaveLength(1);
    expect(stale[0].code).toBe("old_seg");
  });

  test("축이 비어 있으면 알 수 없음이 아니라 전부 축 밖이다 — 호출자가 축 유무를 먼저 본다", () => {
    expect(checkSegmentReferences(["seg_a"], [])).toHaveLength(1);
  });
});

describe("읽기 때 표시 — 저장을 막지 않는다 (§6.4 (나), 5-4)", () => {
  /**
   * v1 축: legacy_seg / seg_a. v2 축: seg_a / seg_b (재분석이 코드 이름을 바꿨다).
   * 기회는 자동 연결로 v2에 고정돼 있고, 대상 범위에는 legacy_seg가 남아 있다.
   */
  function seedOpportunity(): { oppId: string; analysisId: string } {
    const indId = ulid();
    db.run("INSERT INTO md_industry (id, name_ko, name_en, created_at) VALUES (?,?,?,?)", [
      indId,
      "세그먼트참조산업",
      "segment-ref-industry",
      NOW,
    ]);
    const aid = ulid();
    db.run(
      "INSERT INTO market_sizing_analysis (id, industry_id, status, created_by, created_at, completed_at) VALUES (?,?,?,?,?,?)",
      [aid, indId, "completed", "test", NOW, NOW],
    );
    const matrix = (segments: Array<{ code: string; label: string }>) => ({
      provenance: "llm-estimate",
      segments,
      anchor: { total: 4, sources: [] },
      regions: [
        {
          code: "china",
          label: "중국",
          weight: 50,
          mix: Object.fromEntries(segments.map((s) => [s.code, 50])),
          valueOrigin: "llm",
        },
        {
          code: "apac_ex_china",
          label: "아시아(중국 제외)",
          weight: 50,
          mix: Object.fromEntries(segments.map((s) => [s.code, 50])),
          valueOrigin: "llm",
        },
      ],
      baseline2026: Object.fromEntries(
        ["china", "apac_ex_china"].map((r) => [r, Object.fromEntries(segments.map((s) => [s.code, 1]))]),
      ),
      cagrBase: Object.fromEntries(
        ["china", "apac_ex_china"].map((r) => [r, Object.fromEntries(segments.map((s) => [s.code, 0.05]))]),
      ),
      consistency: { bottomUpCagr: 5 },
    });
    const versions: Array<{ no: number; segments: Array<{ code: string; label: string }> }> = [
      {
        no: 1,
        segments: [
          { code: "legacy_seg", label: "옛 세그먼트" },
          { code: "seg_a", label: "세그먼트A" },
        ],
      },
      {
        no: 2,
        segments: [
          { code: "seg_a", label: "세그먼트A" },
          { code: "seg_b", label: "세그먼트B" },
        ],
      },
    ];
    let v2Id = "";
    for (const v of versions) {
      const vid = ulid();
      if (v.no === 2) v2Id = vid;
      db.run(
        "INSERT INTO market_sizing_version (id, analysis_id, version_no, payload, changelog, created_by, created_at) VALUES (?,?,?,?,?,?,?)",
        [
          vid,
          aid,
          v.no,
          JSON.stringify({
            methodology: "systematic-market-sizing v1.3.0",
            matrix: matrix(v.segments),
            stepSummaries: [{ step: 3, summary: "3단계", source: "llm", pendingInputs: [] }],
            scope: {
              regions: ["china", "apac_ex_china"],
              segments: v.segments.map((s) => s.code),
              unit_basis: "usd_b_year",
            },
          }),
          `v${v.no}`,
          "test",
          NOW,
        ],
      );
    }
    const oppId = ulid();
    db.run(
      `INSERT INTO opportunity (id, name, created_by, created_at, sizing_analysis_id, sizing_version_id)
       VALUES (?,?,?,?,?,?)`,
      [oppId, "세그먼트 참조 기회", "test", NOW, aid, v2Id],
    );
    return { oppId, analysisId: aid };
  }

  test("5-4 대상 범위 저장은 막지 않고, 읽기 경로가 이전 버전과 함께 알린다", async () => {
    const { oppId } = seedOpportunity();
    // 축 밖 코드(legacy_seg)를 담은 대상 범위 저장 — 세그먼트 코드 검증은 지연 조각이므로
    // 지금은 400이 아니다(§9.2 항목 1). 이것이 "저장을 막지 않는다"의 실행 증거다.
    const saved = await call(`/api/opportunities/${oppId}/target-scope`, "PUT", {
      regions: ["china"],
      segments: ["legacy_seg"],
    });
    expect(saved.status).toBe(200);

    const res = await call(`/api/opportunities/${oppId}/entry-market-derivation`, "GET");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: {
        segment_references: {
          pinned_version_no: number | null;
          stale: string[];
          last_valid_version_no: number | null;
        } | null;
        matrix_segments: Array<{ code: string; label: string }>;
      };
    };
    expect(body.data.segment_references).not.toBeNull();
    expect(body.data.segment_references?.pinned_version_no).toBe(2);
    expect(body.data.segment_references?.stale).toEqual(["legacy_seg"]);
    // 자동 연결이 옮겨간 뒤 깨진 참조 — 마지막으로 유효했던 이전 버전.
    expect(body.data.segment_references?.last_valid_version_no).toBe(1);
    expect(body.data.matrix_segments.map((s) => s.code)).toEqual(["seg_a", "seg_b"]);
  });
});
