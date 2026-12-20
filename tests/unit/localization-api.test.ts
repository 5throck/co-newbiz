// Read path on S1 GET + POST /api/localization/requests (ADR-0230 / design
// §7.5, §9.2-§9.3, §12 row 8): overlay + `_localization` metadata, GET stays
// side-effect free, request validation/auth/idempotency/audit/rate limit.
import { testDataPath } from "../helpers/test-data-path.ts";
import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const PROJECT_ROOT = join(import.meta.dirname, "../..");
const TEST_DB_PATH = testDataPath("test-localization-api.sqlite");
const PREV_DB = process.env.CO_NEWBIZ_DB_PATH;
process.env.CO_NEWBIZ_DB_PATH = TEST_DB_PATH;
process.env.CO_NEWBIZ_QUEUE_NO_SPAWN = "1";
process.env.CO_NEWBIZ_LLM_PROVIDER = "none";
for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);

const { resetDb, getDb } = await import("../../db/client.ts");
const { runMigrations } = await import("../../db/migrate.ts");
const { nextRequest } = await import("./helpers/next-route-dispatch.ts");
const { createUser, approveUser } = await import("../../db/lib/accounts.ts");
const { insertLocalizedSourceRows } = await import("../../app/web-next/lib/localization/source-writes.ts");
const { resetLocalizationRequestRateLimits } = await import("../../app/web-next/lib/localization/enqueue.ts");
const { insertLocalizedRow } = await import("./helpers/localization-db.ts");

resetDb();
runMigrations(TEST_DB_PATH);
const db = getDb(TEST_DB_PATH);

const NOW = new Date().toISOString();
let analystCookie = "";
let viewerCookie = "";
let seq = 0;

async function login(userId: string, password: string): Promise<string> {
  const res = await nextRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ userId, password }) });
  return (res.headers.getSetCookie()[0] ?? "").split(";")[0];
}

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

function seedAnalysisVersion(): {
  analysisId: string;
  versionId: string;
  sourceHashes: Record<string, string>;
  payloadText: string;
} {
  const n = ++seq;
  const industryId = `ind-locapi-${n}`.padEnd(26, "x");
  db.run("INSERT INTO md_industry (id, name_ko, name_en, created_at) VALUES (?,?,?,?)", [
    industryId,
    "로컬라이즈 산업",
    "localization industry",
    NOW,
  ]);
  const analysisId = `ana-locapi-${n}`.padEnd(26, "x");
  db.run(
    `INSERT INTO market_sizing_analysis
       (id, industry_id, status, current_step, methodology_version, created_by, created_at, completed_at, market_geography, output_locale)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [analysisId, industryId, "completed", 8, "v1", "loc-api", NOW, NOW, "global", "ko"],
  );
  const versionId = `ver-locapi-${n}`.padEnd(26, "x");
  const payload = {
    methodology: "systematic-market-sizing v1.3.0",
    meta: { outputLocale: "ko" },
    stepSummaries: [
      {
        step: 1,
        summary: "시장 요약 12.5% [U1] [[needs_verification]] https://example.com/a",
        source: "llm",
        pendingInputs: [],
      },
    ],
    matrix: {
      primarySource: {
        label: "S",
        url: "https://example.com/a",
        origin: "pool",
        raw: { sourceType: "web_research" },
      },
      anchor: { sources: [], total: 1 },
      limitations: ["한계 설명"],
      chainDirection: { position: "midstream", note: "가치사슬 설명", relatedIndustries: [] },
      qualitative: { opportunityFactors: [], riskFactors: [] },
      competitive: { structure: "경쟁 구조", players: [] },
      consistency: {},
      crossValidation: [],
    },
  };
  const payloadText = JSON.stringify(payload);
  db.run(
    `INSERT INTO market_sizing_version
       (id, analysis_id, version_no, payload, changelog, created_by, created_at, data_confidence_grade, chain_hops, confidence_basis, invalidated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,NULL)`,
    [versionId, analysisId, 1, payloadText, "v1", "loc-api", NOW, "C", 0, "basis"],
  );
  insertLocalizedSourceRows(db, {
    entityType: "market_sizing_version",
    entityId: versionId,
    payload,
    locale: "ko",
    createdBy: "test-source",
    createdAt: NOW,
  });
  const sourceRows = db
    .query(
      "SELECT field_path, content_hash FROM localized_content WHERE entity_id = ? AND locale = 'ko' AND is_source = 1",
    )
    .all(versionId) as Array<{ field_path: string; content_hash: string }>;
  const sourceHashes = Object.fromEntries(sourceRows.map((r) => [r.field_path, r.content_hash]));
  return { analysisId, versionId, sourceHashes, payloadText };
}

const SUMMARY = "/stepSummaries/0/summary";
const LIMITATION = "/matrix/limitations/0";
const CHAIN = "/matrix/chainDirection/note";

beforeAll(async () => {
  await createUser(db, {
    userId: "loc-api-analyst",
    role: "analyst",
    password: "pw-loc-api-analyst-123",
    createdBy: "test",
    now: NOW,
  });
  approveUser(db, { userId: "loc-api-analyst", approvedBy: "test", now: NOW });
  await createUser(db, {
    userId: "loc-api-viewer",
    role: "viewer",
    password: "pw-loc-api-viewer-123",
    createdBy: "test",
    now: NOW,
  });
  approveUser(db, { userId: "loc-api-viewer", approvedBy: "test", now: NOW });
  db.run("UPDATE app_user SET must_change_password = 0");
  analystCookie = await login("loc-api-analyst", "pw-loc-api-analyst-123");
  viewerCookie = await login("loc-api-viewer", "pw-loc-api-viewer-123");
  resetLocalizationRequestRateLimits();
});

afterAll(async () => {
  resetDb();
  if (PREV_DB === undefined) delete process.env.CO_NEWBIZ_DB_PATH;
  else process.env.CO_NEWBIZ_DB_PATH = PREV_DB;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);
      return;
    } catch {
      await Bun.sleep(50 * (attempt + 1));
    }
  }
});

describe("GET /api/market-overview/analyses/:id — locale overlay (side-effect free)", () => {
  test("overlays en machine translation, keeps source fallbacks, attaches _localization and version id", async () => {
    const { analysisId, versionId, sourceHashes } = seedAnalysisVersion();
    insertLocalizedRow(db, {
      entityId: versionId,
      fieldPath: SUMMARY,
      locale: "en",
      content: "Market summary 12.5% [U1] [[needs_verification]] https://example.com/a",
      provenance: "machine_translated",
      status: "fresh",
      sourceHash: sourceHashes[SUMMARY]!,
      contentHash: hash("Market summary 12.5% [U1] [[needs_verification]] https://example.com/a"),
      llmCallId: "call-1",
    });
    const before = {
      jobs: (db.query("SELECT COUNT(*) AS n FROM execution_job").get() as { n: number }).n,
      audits: (db.query("SELECT COUNT(*) AS n FROM audit_log").get() as { n: number }).n,
      rows: (db.query("SELECT COUNT(*) AS n FROM localized_content").get() as { n: number }).n,
    };
    const res = await nextRequest(`/api/market-overview/analyses/${analysisId}?locale=en`, {
      headers: { cookie: analystCookie },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { versions: Array<any> } };
    const version = body.data.versions[0];
    expect(version.id).toBe(versionId);
    expect(version.payload.stepSummaries[0].summary).toBe(
      "Market summary 12.5% [U1] Needs verification https://example.com/a",
    );
    // The stored localized_content row keeps its raw token; only the API
    // projection renders marker tokens as localized labels.
    const stored = db
      .query("SELECT content FROM localized_content WHERE entity_id = ? AND field_path = ? AND locale = 'en'")
      .get(versionId, SUMMARY) as { content: string };
    expect(stored.content).toContain("[[needs_verification]]");
    expect(version.payload.matrix.limitations[0]).toBe("한계 설명");
    const meta = version.payload._localization;
    expect(meta.requested).toBe("en");
    expect(meta.served[SUMMARY]).toBe("en");
    expect(meta.served[LIMITATION]).toBe("ko");
    expect(meta.fallbacks).toContain(LIMITATION);
    expect(meta.fallbacks).not.toContain(SUMMARY);
    expect(meta.stale).toEqual([]);
    expect(meta.provenance[SUMMARY]).toBe("machine_translated");
    expect(meta.provenance[LIMITATION]).toBe("generated");
    const after = {
      jobs: (db.query("SELECT COUNT(*) AS n FROM execution_job").get() as { n: number }).n,
      audits: (db.query("SELECT COUNT(*) AS n FROM audit_log").get() as { n: number }).n,
      rows: (db.query("SELECT COUNT(*) AS n FROM localized_content").get() as { n: number }).n,
    };
    expect(after).toEqual(before);
  });

  test("ko request serves the source locale without fallback; stored payload stays byte-identical", async () => {
    const { analysisId, versionId, payloadText } = seedAnalysisVersion();
    const res = await nextRequest(`/api/market-overview/analyses/${analysisId}?locale=ko`, {
      headers: { cookie: analystCookie, "accept-language": "en-US,en;q=0.9" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { versions: Array<any> } };
    const version = body.data.versions[0];
    expect(version.payload._localization.requested).toBe("ko");
    expect(version.payload._localization.fallbacks).toEqual([]);
    expect(version.payload.matrix.chainDirection.note).toBe("가치사슬 설명");
    const stored = db.query("SELECT payload FROM market_sizing_version WHERE id = ?").get(versionId) as {
      payload: string;
    };
    expect(stored.payload).toBe(payloadText);
  });
});

describe("POST /api/localization/requests", () => {
  test("auth: unauthenticated 401, viewer 403", async () => {
    const unauth = await nextRequest("/api/localization/requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(unauth.status).toBe(401);
    const viewer = await nextRequest("/api/localization/requests", {
      method: "POST",
      headers: { cookie: viewerCookie, "content-type": "application/json" },
      body: JSON.stringify({ entity_type: "market_sizing_version", entity_id: "x", locale: "en" }),
    });
    expect(viewer.status).toBe(403);
    expect(((await viewer.json()) as { error: { code: string } }).error.code).toBe("role_required");
  });

  test("validation errors: invalid_json, invalid_entity_type, invalid_locale, invalid_fields, not_found, source_missing", async () => {
    const { versionId } = seedAnalysisVersion();
    const post = (body: unknown, raw = false) =>
      nextRequest("/api/localization/requests", {
        method: "POST",
        headers: { cookie: analystCookie, "content-type": "application/json" },
        body: raw ? (body as string) : JSON.stringify(body),
      });
    const badJson = await post("{nope", true);
    expect(badJson.status).toBe(400);
    expect(((await badJson.json()) as any).error.code).toBe("invalid_json");

    const badType = await post({ entity_type: "nope", entity_id: versionId, locale: "en" });
    expect(badType.status).toBe(400);
    expect(((await badType.json()) as any).error.code).toBe("invalid_entity_type");

    const badLocale = await post({ entity_type: "market_sizing_version", entity_id: versionId, locale: "xx" });
    expect(badLocale.status).toBe(400);
    expect(((await badLocale.json()) as any).error.code).toBe("invalid_locale");

    const badFields = await post({
      entity_type: "market_sizing_version",
      entity_id: versionId,
      locale: "en",
      fields: "nope",
    });
    expect(badFields.status).toBe(400);
    expect(((await badFields.json()) as any).error.code).toBe("invalid_fields");

    const unknownField = await post({
      entity_type: "market_sizing_version",
      entity_id: versionId,
      locale: "en",
      fields: ["/not/a/source/path"],
    });
    expect(unknownField.status).toBe(400);
    expect(((await unknownField.json()) as any).error.code).toBe("invalid_fields");

    const missing = await post({
      entity_type: "market_sizing_version",
      entity_id: "ver-does-not-exist",
      locale: "en",
    });
    expect(missing.status).toBe(404);

    const { analysisId } = seedAnalysisVersion();
    const noSourceId = `ver-nosrc-${++seq}`.padEnd(26, "x");
    db.run(
      `INSERT INTO market_sizing_version (id, analysis_id, version_no, payload, changelog, created_by, created_at)
       VALUES (?,?,?,?,?,?,?)`,
      [noSourceId, analysisId, 2, "{}", "v2", "loc-api", NOW],
    );
    const sourceMissing = await post({
      entity_type: "market_sizing_version",
      entity_id: noSourceId,
      locale: "en",
    });
    expect(sourceMissing.status).toBe(409);
    expect(((await sourceMissing.json()) as any).error.code).toBe("localization_source_missing");
  });

  test("enqueues an idempotent execution job, audits once, writes no localized row synchronously", async () => {
    const { versionId, sourceHashes } = seedAnalysisVersion();
    // one field already translated: pending fields are the remaining three
    insertLocalizedRow(db, {
      entityId: versionId,
      fieldPath: SUMMARY,
      locale: "en",
      content: "Market summary 12.5% [U1] [[needs_verification]] https://example.com/a",
      sourceHash: sourceHashes[SUMMARY]!,
    });
    const rowsBefore = (
      db.query("SELECT COUNT(*) AS n FROM localized_content WHERE entity_id = ?").get(versionId) as { n: number }
    ).n;
    const auditsBefore = (
      db.query("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'localization.request'").get() as { n: number }
    ).n;
    const res = await nextRequest("/api/localization/requests", {
      method: "POST",
      headers: { cookie: analystCookie, "content-type": "application/json" },
      body: JSON.stringify({
        entity_type: "market_sizing_version",
        entity_id: versionId,
        locale: "en",
        fields: [LIMITATION, CHAIN, "/matrix/competitive/structure"],
      }),
    });
    expect(res.status).toBe(202);
    const body = (await res.json()) as {
      data: { jobId: string; status: string; locale: string; reused: boolean; pendingFields: number; entityId: string };
    };
    expect(body.data.locale).toBe("en");
    expect(body.data.status).toBe("queued");
    expect(body.data.reused).toBe(false);
    expect(body.data.pendingFields).toBe(3);
    const job = db.query("SELECT * FROM execution_job WHERE id = ?").get(body.data.jobId) as {
      kind: string;
      resource_class: string;
      payload_json: string;
      status: string;
    };
    expect(job.kind).toBe("localize_artifact");
    expect(job.resource_class).toBe("llm");
    expect(job.status).toBe("queued");
    const payload = JSON.parse(job.payload_json) as Record<string, unknown>;
    expect(payload.entityType).toBe("market_sizing_version");
    expect(payload.entityId).toBe(versionId);
    expect(payload.targetLocale).toBe("en");
    expect(payload.fields).toEqual([LIMITATION, CHAIN, "/matrix/competitive/structure"]);
    expect(
      (db.query("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'localization.request'").get() as { n: number }).n,
    ).toBe(auditsBefore + 1);
    const rowsAfter = (
      db.query("SELECT COUNT(*) AS n FROM localized_content WHERE entity_id = ?").get(versionId) as { n: number }
    ).n;
    expect(rowsAfter).toBe(rowsBefore); // never synchronous writes

    const again = await nextRequest("/api/localization/requests", {
      method: "POST",
      headers: { cookie: analystCookie, "content-type": "application/json" },
      body: JSON.stringify({
        entity_type: "market_sizing_version",
        entity_id: versionId,
        locale: "en",
        fields: [LIMITATION, CHAIN, "/matrix/competitive/structure"],
      }),
    });
    expect(again.status).toBe(202);
    const againBody = (await again.json()) as { data: { jobId: string; reused: boolean } };
    expect(againBody.data.jobId).toBe(body.data.jobId);
    expect(againBody.data.reused).toBe(true);
    expect(
      (
        db
          .query(
            "SELECT COUNT(*) AS n FROM execution_job WHERE kind = 'localize_artifact' AND json_extract(payload_json,'$.entityId') = ?",
          )
          .get(versionId) as { n: number }
      ).n,
    ).toBe(1);
    expect(
      (db.query("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'localization.request'").get() as { n: number }).n,
    ).toBe(auditsBefore + 1);
  });

  test("returns 200 up_to_date when the target equals the source locale or all fields are fresh", async () => {
    const { versionId, sourceHashes } = seedAnalysisVersion();
    const sourceRes = await nextRequest("/api/localization/requests", {
      method: "POST",
      headers: { cookie: analystCookie, "content-type": "application/json" },
      body: JSON.stringify({ entity_type: "market_sizing_version", entity_id: versionId, locale: "ko" }),
    });
    expect(sourceRes.status).toBe(200);
    const sourceBody = (await sourceRes.json()) as { data: { status: string; jobId: string | null } };
    expect(sourceBody.data.status).toBe("up_to_date");
    expect(sourceBody.data.jobId).toBeNull();

    for (const [path, contentHash] of Object.entries(sourceHashes)) {
      insertLocalizedRow(db, {
        entityId: versionId,
        fieldPath: path,
        locale: "en",
        content:
          path === SUMMARY
            ? "Market summary 12.5% [U1] [[needs_verification]] https://example.com/a"
            : "Translated text",
        sourceHash: contentHash,
      });
    }
    const freshRes = await nextRequest("/api/localization/requests", {
      method: "POST",
      headers: { cookie: analystCookie, "content-type": "application/json" },
      body: JSON.stringify({ entity_type: "market_sizing_version", entity_id: versionId, locale: "en" }),
    });
    expect(freshRes.status).toBe(200);
    const freshBody = (await freshRes.json()) as { data: { status: string; jobId: string | null } };
    expect(freshBody.data.status).toBe("up_to_date");
    expect(freshBody.data.jobId).toBeNull();
  });

  test("per-user rate limit: 11th request in the window answers 429 rate_limited", async () => {
    resetLocalizationRequestRateLimits();
    const { versionId } = seedAnalysisVersion();
    for (let i = 0; i < 10; i++) {
      const res = await nextRequest("/api/localization/requests", {
        method: "POST",
        headers: { cookie: analystCookie, "content-type": "application/json" },
        body: JSON.stringify({ entity_type: "market_sizing_version", entity_id: versionId, locale: "en" }),
      });
      expect(res.status).toBe(202);
    }
    const limited = await nextRequest("/api/localization/requests", {
      method: "POST",
      headers: { cookie: analystCookie, "content-type": "application/json" },
      body: JSON.stringify({ entity_type: "market_sizing_version", entity_id: versionId, locale: "en" }),
    });
    expect(limited.status).toBe(429);
    const body = (await limited.json()) as { error: { code: string; details?: { retry_after_seconds: number } } };
    expect(body.error.code).toBe("rate_limited");
    expect(body.error.details?.retry_after_seconds).toBeGreaterThan(0);
    resetLocalizationRequestRateLimits();
  });
});
