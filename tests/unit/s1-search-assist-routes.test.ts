// @version 1.0.0
/**
 * WP5a — S1 search-assist route + rerun extra_queries tests (design
 * 2026-12-15-s1-search-source-acquisition D-9/D-10, §7.3):
 *  - auth required, viewer 403 (write), unknown analysis 404;
 *  - URL/keywords validation 400/422, SSRF-blocked 422;
 *  - response envelope {candidates, reference_prefill, quotes, warnings};
 *  - exactly one audit summary row, no raw URL/keywords, no DB writes except audit;
 *  - rate limit 429;
 *  - rerun extra_queries validation (max 3 / <=120 / control strip / dedupe),
 *    persistence into market_sizing_analysis.extra_search_queries, summary-only audit.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const PROJECT_ROOT = join(import.meta.dirname, "../..");
const TEST_DB_PATH = join(PROJECT_ROOT, "db/data/test-s1-search-assist-routes.sqlite");
process.env.CO_NEWBIZ_DB_PATH = TEST_DB_PATH;
process.env.CO_NEWBIZ_QUEUE_NO_SPAWN = "1";
const LLM_ENV_KEYS = [
  "CO_NEWBIZ_LLM_PROVIDER",
  "CO_NEWBIZ_LLM_API_KEY",
  "CO_NEWBIZ_LLM_MODEL",
  "TAVILY_API_KEY",
  "BRAVE_SEARCH_API_KEY",
  "SERPER_API_KEY",
] as const;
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
const { clearActiveRunsForTests } = await import("../../app/web-next/lib/market-sizing-active-runs.ts");
const { resetSearchAssistStateForTests, setSearchAssistDepsForTests } = await import(
  "../../app/web-next/lib/s1-search-assist.ts"
);

const NOW = new Date().toISOString();
const QUOTE =
  "The domestic fuel cell market was valued at 12.5 billion USD in 2026 and is expected to grow 7% annually.";
let analystCookie = "";
let viewerCookie = "";
let currentAnalysisId = "";

async function login(userId: string, password: string): Promise<string> {
  const res = await nextRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ userId, password }) });
  return (res.headers.getSetCookie()[0] ?? "").split(";")[0];
}

beforeAll(async () => {
  for (const [userId, role] of [
    ["s1asst", "analyst"],
    ["s1asstv", "viewer"],
  ] as const) {
    await createUser(db, { userId, role, password: "pw-s1-asst-123456", createdBy: "test", now: NOW });
    approveUser(db, { userId, approvedBy: "test", now: NOW });
  }
  db.run("UPDATE app_user SET must_change_password = 0");
  analystCookie = await login("s1asst", "pw-s1-asst-123456");
  viewerCookie = await login("s1asstv", "pw-s1-asst-123456");
});

function newAnalysis(geography: "domestic" | "global"): string {
  const id = ulid();
  const ind = ulid();
  db.run("INSERT INTO md_industry (id, ksic_code, name_ko, name_en, created_at) VALUES (?,?,?,?,?)", [
    ind,
    `K${ind.slice(-8)}`,
    "수소 연료전지",
    "fuel cell",
    NOW,
  ]);
  db.run(
    "INSERT INTO market_sizing_analysis (id, industry_id, status, created_by, created_at, market_geography) VALUES (?,?,?,?,?,?)",
    [id, ind, "data_source_required", "test", NOW, geography],
  );
  return id;
}

afterEach(() => {
  resetSearchAssistStateForTests();
  clearActiveRunsForTests();
});

afterAll(() => {
  resetSearchAssistStateForTests();
  clearActiveRunsForTests();
  for (const [k, v] of LLM_ENV_ORIGINALS) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetDb();
  for (const s of ["", "-wal", "-shm"]) if (existsSync(TEST_DB_PATH + s)) rmSync(TEST_DB_PATH + s);
});

function post(path: string, body: unknown, cookie: string | null = analystCookie) {
  return nextRequest(path, {
    method: "POST",
    headers: cookie ? { cookie } : undefined,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const jsonOf = async (res: Response) =>
  (await res
    .clone()
    .json()
    .catch(() => ({}))) as {
    data?: any;
    meta?: any;
    error?: { code?: string; message?: string; details?: any };
  };

const assistAudits = (id: string) =>
  db
    .query(
      "SELECT actor_user_id AS actor, action, target FROM audit_log WHERE action = 'market_sizing_analysis.search_assist' AND target LIKE ?",
    )
    .all(`${id}%`) as Array<{ actor: string; action: string; target: string }>;

const countRows = (sql: string): number => (db.query(sql).get() as { n: number }).n;

describe("POST /analyses/[id]/search-assist", () => {
  beforeEach(() => {
    resetSearchAssistStateForTests();
    currentAnalysisId = newAnalysis("domestic");
  });

  test("requires authentication (401) and analyst+ write role (viewer 403)", async () => {
    const noAuth = await post(
      `/api/market-overview/analyses/${currentAnalysisId}/search-assist`,
      { mode: "keywords", keywords: ["fuel cell"] },
      null,
    );
    expect(noAuth.status).toBe(401);
    const viewer = await post(
      `/api/market-overview/analyses/${currentAnalysisId}/search-assist`,
      { mode: "keywords", keywords: ["fuel cell"] },
      viewerCookie,
    );
    expect(viewer.status).toBe(403);
    const body = await jsonOf(viewer);
    expect(body.error?.code).toBe("role_required");
  });

  test("unknown analysis returns 404", async () => {
    setSearchAssistDepsForTests({ fetch: async (url) => okFetch(url, QUOTE) });
    const res = await post("/api/market-overview/analyses/no-such-analysis/search-assist", {
      mode: "url",
      url: "https://example.com/report",
    });
    expect(res.status).toBe(404);
  });

  test("validates request mode/url/keywords (400/422) without audit", async () => {
    const badBody = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, { mode: "other" });
    expect(badBody.status).toBe(400);
    const badUrl = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, {
      mode: "url",
      url: "ftp://example.com/x",
    });
    expect(badUrl.status).toBe(400);
    const badKeywords = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, {
      mode: "keywords",
      keywords: ["a", "b", "c", "d"],
    });
    expect(badKeywords.status).toBe(422);
    expect(assistAudits(currentAnalysisId)).toHaveLength(0);
  });

  test("SSRF-blocked URL returns 422 envelope", async () => {
    setSearchAssistDepsForTests({
      fetch: async (url) => ({
        url,
        finalUrl: url,
        status: "failed",
        kind: "html",
        text: "",
        tablesText: "",
        links: [],
        fetchedAt: NOW,
        charCount: 0,
        reason: "ssrf_blocked",
        untrusted: true,
      }),
    });
    const res = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, {
      mode: "url",
      url: "https://169.254.169.254/latest/meta-data",
    });
    expect(res.status).toBe(422);
    const body = await jsonOf(res);
    expect(body.error?.code).toBe("ssrf_blocked");
    expect(body.data).toBeNull();
  });

  test("URL mode returns candidates/prefill/quotes/warnings and writes only one summary audit", async () => {
    setSearchAssistDepsForTests({
      fetch: async (url) => okFetch(url, `${QUOTE} Published by Example Research.`),
      askExtract: async () => ({
        items: [
          {
            excerpt_index: 0,
            url: "https://example.com/report?token=secret#frag",
            quote: QUOTE,
            size_b: 12.5,
            year: 2026,
            cagr: 0.07,
            market_geography: "domestic",
            market_geography_evidence: "domestic fuel cell market",
            publisher: "Example Research",
            published_at: "2026-11-01",
          },
        ],
      }),
    });
    const beforeRefs = countRows("SELECT COUNT(*) AS n FROM market_external_reference");
    const beforeVersions = countRows("SELECT COUNT(*) AS n FROM market_sizing_version");
    const beforeStatus = (
      db.query("SELECT status FROM market_sizing_analysis WHERE id = ?").get(currentAnalysisId) as { status: string }
    ).status;

    const res = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, {
      mode: "url",
      url: "https://example.com/report?token=secret#frag",
    });
    expect(res.status).toBe(200);
    const body = await jsonOf(res);
    expect(body.error).toBeNull();
    expect(Object.keys(body.data).sort()).toEqual(["candidates", "quotes", "reference_prefill", "warnings"]);
    expect(body.data.candidates[0]).toMatchObject({
      url: "https://example.com/report?token=secret#frag",
      quoteVerified: true,
    });
    expect(body.data.reference_prefill).toMatchObject({
      source_url: "https://example.com/report?token=secret#frag",
      market_geography: "domestic",
      base_size_b: 12.5,
      base_year: 2026,
      external_cagr_pct: 7,
    });
    expect(body.data.quotes).toHaveLength(1);
    expect(Array.isArray(body.data.warnings)).toBe(true);

    // No DB writes other than the audit row; analysis status/versions unchanged.
    expect(countRows("SELECT COUNT(*) AS n FROM market_external_reference")).toBe(beforeRefs);
    expect(countRows("SELECT COUNT(*) AS n FROM market_sizing_version")).toBe(beforeVersions);
    expect(
      (db.query("SELECT status FROM market_sizing_analysis WHERE id = ?").get(currentAnalysisId) as { status: string })
        .status,
    ).toBe(beforeStatus);
    const audits = assistAudits(currentAnalysisId);
    expect(audits).toHaveLength(1);
    expect(audits[0].actor).toBe("s1asst");
    expect(audits[0].action).toBe("market_sizing_analysis.search_assist");
    expect(audits[0].target).not.toContain("token=secret");
    expect(audits[0].target).not.toContain("example.com");
    expect(audits[0].target).toContain("#search-assist:url:n1:");
  });

  test("keywords mode returns candidates and audits only keyword count/hash (no raw keywords)", async () => {
    setSearchAssistDepsForTests({
      research: async () => ({
        sources: [{ title: "Report", url: "https://example.org/report", snippet: QUOTE.slice(0, 100) }],
        quotaExceeded: false,
        providers: [{ name: "tavily", status: "ok", resultCount: 1 }],
        queryDiags: [],
      }),
      fetch: async (url) => okFetch(url, `${QUOTE} Additional context.`),
      askExtract: async () => ({
        items: [
          {
            excerpt_index: 0,
            url: "https://example.org/report",
            quote: QUOTE,
            size_b: 12.5,
            year: 2026,
            market_geography: "domestic",
          },
        ],
      }),
    });
    const res = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, {
      mode: "keywords",
      keywords: ["  sensitive\u0000keyword  ", "second query"],
    });
    expect(res.status).toBe(200);
    const body = await jsonOf(res);
    expect(body.data.candidates).toHaveLength(1);
    expect(body.data.reference_prefill.base_size_b).toBe(12.5);
    const audits = assistAudits(currentAnalysisId);
    expect(audits).toHaveLength(1);
    expect(audits[0].target).not.toContain("sensitive");
    expect(audits[0].target).not.toContain("second query");
    expect(audits[0].target).toContain("#search-assist:keywords:n2:");
  });

  test("rate limit returns 429 after 10 requests from one user", async () => {
    setSearchAssistDepsForTests({
      fetch: async (url) => ({
        url,
        finalUrl: url,
        status: "failed",
        kind: "html",
        text: "",
        tablesText: "",
        links: [],
        fetchedAt: NOW,
        charCount: 0,
        reason: "inaccessible",
        untrusted: true,
      }),
    });
    for (let i = 0; i < 10; i++) {
      const res = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, {
        mode: "url",
        url: `https://example.com/r${i}`,
      });
      expect(res.status).toBe(200);
    }
    const blocked = await post(`/api/market-overview/analyses/${currentAnalysisId}/search-assist`, {
      mode: "url",
      url: "https://example.com/r11",
    });
    expect(blocked.status).toBe(429);
    const body = await jsonOf(blocked);
    expect(body.error?.code).toBe("rate_limited");
  });
});

function okFetch(url: string, text: string) {
  return {
    url,
    finalUrl: url,
    status: "ok" as const,
    httpStatus: 200,
    kind: "html" as const,
    title: "Fuel cell market report",
    text,
    tablesText: "",
    links: [],
    fetchedAt: NOW,
    charCount: text.length,
    untrusted: true as const,
  };
}

describe("POST /analyses/[id]/rerun extra_queries", () => {
  test("validates extra_queries shape (max 3, <=120 chars, control chars, dedupe) -> 400", async () => {
    const aid = newAnalysis("domestic");
    for (const extra_queries of [["a", "b", "c", "d"], ["x".repeat(121)], "not-array", [123], ["<<<bad>>>"]]) {
      const res = await post(`/api/market-overview/analyses/${aid}/rerun`, { extra_queries });
      expect(res.status).toBe(400);
      const body = await jsonOf(res);
      expect(body.error?.code).toBe("invalid_extra_queries");
    }
    const row = db.query("SELECT status, extra_search_queries FROM market_sizing_analysis WHERE id = ?").get(aid) as {
      status: string;
      extra_search_queries: string | null;
    };
    expect(row).toEqual({ status: "data_source_required", extra_search_queries: null });
    const rerunAudits = db
      .query("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'market_sizing_analysis.rerun' AND target = ?")
      .get(aid) as { n: number };
    expect(rerunAudits.n).toBe(0);
  });

  test("persists stripped/deduped extra_queries as JSON and audits a count+hash summary only", async () => {
    const aid = newAnalysis("domestic");
    const res = await post(`/api/market-overview/analyses/${aid}/rerun`, {
      extra_queries: ["  수소\u0000연료전지  시장  ", "수소 연료전지 시장", "fuel cell market"],
    });
    expect(res.status).toBe(200);
    const body = await jsonOf(res);
    expect(body.meta.rerun).toBe(true);
    expect(body.data.analysis_id).toBe(aid);
    const row = db.query("SELECT status, extra_search_queries FROM market_sizing_analysis WHERE id = ?").get(aid) as {
      status: string;
      extra_search_queries: string | null;
    };
    expect(row.status).toBe("in_progress");
    expect(JSON.parse(row.extra_search_queries ?? "null")).toEqual(["수소 연료전지 시장", "fuel cell market"]);
    const audits = db
      .query(
        "SELECT target, actor_user_id AS actor FROM audit_log WHERE action = 'market_sizing_analysis.extra_queries' AND target LIKE ?",
      )
      .all(`${aid}%`) as Array<{ target: string; actor: string }>;
    expect(audits).toHaveLength(1);
    expect(audits[0].actor).toBe("s1asst");
    expect(audits[0].target).toContain("#extra_queries:n2:");
    expect(audits[0].target).not.toContain("수소");
    expect(audits[0].target).not.toContain("fuel cell");
    // existing rerun audit row is preserved
    const rerunCount = db
      .query("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'market_sizing_analysis.rerun' AND target = ?")
      .get(aid) as { n: number };
    expect(rerunCount.n).toBe(1);
    // wait for background pipeline failure (LLM unconfigured) to settle; keywords stay for retry.
    await new Promise((r) => setTimeout(r, 50));
    const after = db.query("SELECT extra_search_queries FROM market_sizing_analysis WHERE id = ?").get(aid) as {
      extra_search_queries: string | null;
    };
    expect(JSON.parse(after.extra_search_queries ?? "null")).toEqual(["수소 연료전지 시장", "fuel cell market"]);
  });

  test("omitting extra_queries preserves existing stored value; [] clears it", async () => {
    const aid = newAnalysis("domestic");
    db.run("UPDATE market_sizing_analysis SET extra_search_queries = ? WHERE id = ?", [
      JSON.stringify(["stored keyword"]),
      aid,
    ]);
    const res = await post(`/api/market-overview/analyses/${aid}/rerun`, {});
    expect(res.status).toBe(200);
    const row = db.query("SELECT extra_search_queries FROM market_sizing_analysis WHERE id = ?").get(aid) as {
      extra_search_queries: string | null;
    };
    expect(JSON.parse(row.extra_search_queries ?? "null")).toEqual(["stored keyword"]);

    const aid2 = newAnalysis("domestic");
    db.run("UPDATE market_sizing_analysis SET extra_search_queries = ? WHERE id = ?", [
      JSON.stringify(["to clear"]),
      aid2,
    ]);
    const res2 = await post(`/api/market-overview/analyses/${aid2}/rerun`, { extra_queries: [] });
    expect(res2.status).toBe(200);
    const row2 = db.query("SELECT extra_search_queries FROM market_sizing_analysis WHERE id = ?").get(aid2) as {
      extra_search_queries: string | null;
    };
    expect(row2.extra_search_queries).toBeNull();
  });

  test("viewer cannot set extra_queries on rerun (403 preserved)", async () => {
    const aid = newAnalysis("domestic");
    const res = await post(`/api/market-overview/analyses/${aid}/rerun`, { extra_queries: ["kw"] }, viewerCookie);
    expect(res.status).toBe(403);
  });
});
