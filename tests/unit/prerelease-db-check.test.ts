// @version 1.0.0
// prerelease-db-check: scratch temp-file fixtures only, never a production DB.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  backupAgeHours,
  exitCodeFor,
  runChecks,
  verifyEvidence,
  main,
  type CheckOptions,
} from "../../scripts/co-newbiz/prerelease-db-check.ts";

let dir: string;
let migDir: string;
const MIGS = ["0201_a.sql", "0202_b.sql", "0203_request_idempotency.sql", "0204_unique.sql"];
const ID = "01HZZZZZZZZZZZZZZZZZZZZZZZ";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "prc-test-"));
  migDir = join(dir, "migrations");
  Bun.spawnSync(["mkdir", migDir]);
  for (const f of MIGS) writeFileSync(join(migDir, f), "-- fixture\n");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

interface Fx {
  applied?: string[];
  links?: [string, string, string, string?][]; // project, from, to, direction
  skipLink?: boolean;
  idem?: boolean;
  ux?: boolean;
}
function fixture(f: Fx = {}): Database {
  const db = new Database(":memory:");
  db.run(
    "CREATE TABLE schema_migrations (id TEXT PRIMARY KEY, filename TEXT NOT NULL UNIQUE, applied_at TEXT NOT NULL)",
  );
  for (const [i, m] of (f.applied ?? MIGS.slice(0, 2)).entries())
    db.run("INSERT INTO schema_migrations VALUES (?,?,?)", [`i${i}`, m, "t"]);
  if (!f.skipLink) {
    db.run(
      "CREATE TABLE value_chain_link (id TEXT PRIMARY KEY, project_id TEXT, from_industry_id TEXT, to_industry_id TEXT, direction TEXT)",
    );
    for (const [i, [p, a, b, d]] of (f.links ?? []).entries()) {
      db.run("INSERT INTO value_chain_link VALUES (?,?,?,?,?)", [`l${i}`, p, a, b, d ?? "upstream"]);
    }
  }
  if (f.idem) db.run("CREATE TABLE request_idempotency (id TEXT)");
  if (f.ux && !f.skipLink)
    db.run(
      "CREATE UNIQUE INDEX ux_value_chain_link_edge ON value_chain_link(project_id, from_industry_id, to_industry_id)",
    );
  return db;
}
const opts = (o: Partial<CheckOptions> = {}): CheckOptions => ({
  migrationsDir: migDir,
  expectTarget: "0204",
  source: "backup-copy",
  sourceAgeHours: 1,
  maxBackupAgeHours: 72,
  postDeploy: false,
  prisma: "pass",
  ...o,
});

describe("runChecks", () => {
  test("clean: go, exit 0, pending lists 0203 and 0204", () => {
    const r = runChecks(fixture(), opts());
    expect(r.verdicts.ship_0204).toBe("go");
    expect(exitCodeFor(r)).toBe(0);
    expect(r.migrations.pending).toEqual(["0203", "0204"]);
    expect(r.migrations.highest_applied).toBe("0202");
    expect(r.counts.value_chain_link).toBe(0);
  });
  test("duplicate edge holds 0204 and prints no ids", () => {
    const r = runChecks(
      fixture({
        links: [
          ["P1", "A", "B"],
          ["P1", "A", "B"],
        ],
      }),
      opts(),
    );
    expect(r.duplicate_edges.by_ordered_pair).toEqual({ groups: 1, rows: 2 });
    expect(r.verdicts.ship_0204).toBe("hold");
    expect(exitCodeFor(r)).toBe(1);
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/\b[0-9A-HJKMNP-TV-Z]{26}\b/);
    expect(json).not.toContain("P1");
    expect(json).not.toContain('"l0"');
  });
  test("duplicate differing only by direction", () => {
    const r = runChecks(
      fixture({
        links: [
          ["P1", "A", "B", "upstream"],
          ["P1", "A", "B", "downstream"],
        ],
      }),
      opts(),
    );
    expect(r.duplicate_edges.by_ordered_pair.groups).toBe(1);
    expect(r.duplicate_edges.with_direction.groups).toBe(0);
  });
  test("reverse pair is a cycle but flag-only (not a hold)", () => {
    const r = runChecks(
      fixture({
        links: [
          ["P1", "A", "B"],
          ["P1", "B", "A"],
        ],
      }),
      opts(),
    );
    expect(r.reverse_pairs).toBe(1);
    expect(r.cycles).toEqual({ projects_with_cycle: 1, edges_on_cycle: 2 });
    expect(r.verdicts.ship_0204).toBe("go");
    expect(r.verdicts.reasons).toContain("existing_cycles_flagged");
  });
  test("3-cycle plus acyclic project", () => {
    const r = runChecks(
      fixture({
        links: [
          ["P1", "A", "B"],
          ["P1", "B", "C"],
          ["P1", "C", "A"],
          ["P2", "A", "B"],
          ["P2", "B", "C"],
        ],
      }),
      opts(),
    );
    expect(r.cycles).toEqual({ projects_with_cycle: 1, edges_on_cycle: 3 });
  });
  test("self-loop counts as a cycle", () => {
    const r = runChecks(fixture({ links: [["P1", "A", "A"]] }), opts());
    expect(r.cycles.edges_on_cycle).toBe(1);
  });
  test("missing value_chain_link: unknown, exit 2, never go", () => {
    const r = runChecks(fixture({ skipLink: true }), opts());
    expect(r.tables_missing).toEqual(["value_chain_link"]);
    expect(r.verdicts.ship_0204).toBe("unknown");
    expect(exitCodeFor(r)).toBe(2);
  });
  test("migration gap below highest holds", () => {
    const r = runChecks(fixture({ applied: [MIGS[0]!, MIGS[2]!] }), opts());
    expect(r.migrations.gap_below_highest).toBe(1);
    expect(r.verdicts.ship_0204).toBe("hold");
  });
  test("objects already present hold", () => {
    expect(runChecks(fixture({ idem: true }), opts()).verdicts.reasons).toContain(
      "request_idempotency_already_present",
    );
    expect(runChecks(fixture({ ux: true }), opts()).verdicts.reasons).toContain("unique_edge_index_already_present");
  });
  test("prisma drift holds; prisma unknown is unknown (exit 2)", () => {
    expect(exitCodeFor(runChecks(fixture(), opts({ prisma: "drift" })))).toBe(1);
    expect(exitCodeFor(runChecks(fixture(), opts({ prisma: "unknown" })))).toBe(2);
  });
  test("stale backup copy is unknown; unparseable age is unknown", () => {
    expect(runChecks(fixture(), opts({ sourceAgeHours: 73 })).verdicts.reasons).toContain("backup_copy_stale");
    expect(exitCodeFor(runChecks(fixture(), opts({ sourceAgeHours: null })))).toBe(2);
  });
  test("live source needs no age", () => {
    expect(exitCodeFor(runChecks(fixture(), opts({ source: "live", sourceAgeHours: null })))).toBe(0);
  });
  test("post-deploy: applied target passes, pending 0204 fails", () => {
    const ok = fixture({ applied: MIGS, idem: true, ux: true });
    expect(exitCodeFor(runChecks(ok, opts({ postDeploy: true })))).toBe(0);
    const bad = fixture({ applied: MIGS.slice(0, 3), idem: true });
    const r = runChecks(bad, opts({ postDeploy: true }));
    expect(r.verdicts.reasons).toEqual(
      expect.arrayContaining([
        "pending_migrations_after_deploy",
        "target_migration_not_applied",
        "unique_edge_index_missing_after_deploy",
      ]),
    );
    expect(exitCodeFor(r)).toBe(1);
  });
  test("output key set is fixed (no free-form fields)", () => {
    const r = runChecks(fixture(), opts());
    expect(Object.keys(r).sort()).toEqual(
      [
        "counts",
        "cycles",
        "duplicate_edges",
        "indexes",
        "meta",
        "migrations",
        "prisma_drift",
        "reverse_pairs",
        "tables",
        "tables_missing",
        "target_costing",
        "verdicts",
      ].sort(),
    );
  });
});

describe("read-only and reuse guards", () => {
  test("a read-only handle refuses writes", () => {
    const p = join(dir, "ro.db");
    const w = new Database(p);
    w.run("CREATE TABLE t (a)");
    w.close();
    const ro = new Database(p, { readonly: true });
    expect(() => ro.run("INSERT INTO t VALUES (1)")).toThrow();
    ro.close();
  });
  const src = readFileSync(join(import.meta.dir, "../../scripts/co-newbiz/prerelease-db-check.ts"), "utf-8");
  test("source contains no write keywords or checkpoint", () => {
    expect(src).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|VACUUM)\b|wal_checkpoint/);
  });
  test("reuses the shared cycle helper", () => {
    expect(src).toContain('from "../../db/lib/value-chain-cycle.ts"');
    expect(src).not.toMatch(/function\s+\w*(cycle|closing)\w*/i);
  });
});

describe("main (CLI)", () => {
  function file(name: string, build: (db: Database) => void): string {
    const p = join(dir, name);
    const db = new Database(p);
    db.run(
      "CREATE TABLE schema_migrations (id TEXT PRIMARY KEY, filename TEXT NOT NULL UNIQUE, applied_at TEXT NOT NULL)",
    );
    db.run(
      "CREATE TABLE value_chain_link (id TEXT PRIMARY KEY, project_id TEXT, from_industry_id TEXT, to_industry_id TEXT, direction TEXT)",
    );
    build(db);
    db.close();
    return p;
  }
  test("bad arguments exit 64; missing db exits 2", () => {
    expect(main([])).toBe(64);
    expect(main(["--db", "x", "--source", "bogus"])).toBe(64);
    expect(main(["--db", join(dir, "nope.db"), "--source", "live"])).toBe(2);
  });
  test("original file is untouched by a run", () => {
    const p = file("orig.db", (db) => db.run("INSERT INTO schema_migrations VALUES ('a','0201_a.sql','t')"));
    const before = [statSync(p).mtimeMs, statSync(p).size];
    const log = console.log;
    console.log = () => {};
    try {
      // Prisma check inside main is real and may be slow/unavailable; exit is 0, 1 or 2, never 64.
      expect([0, 1, 2]).toContain(main(["--db", p, "--source", "live", "--migrations-dir", migDir, "--summary"]));
    } finally {
      console.log = log;
    }
    expect([statSync(p).mtimeMs, statSync(p).size]).toEqual(before);
  }, 240_000);
});

describe("backup age and evidence", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  test("backup stamp age", () => {
    expect(backupAgeHours("/b/pre-deploy-20261210-060000.db", now)).toBe(6);
    expect(backupAgeHours("/b/other.db", now)).toBeNull();
  });
  const rep = (over: object) =>
    JSON.stringify({
      meta: { checked_at: "2026-12-10T00:00:00Z", db_opened_readonly: true },
      verdicts: { ship_0204: "go" },
      ...over,
    });
  test("fresh go passes", () => expect(verifyEvidence(rep({}), 72, now).code).toBe(0));
  test("stale beyond 72h fails", () =>
    expect(
      verifyEvidence(rep({ meta: { checked_at: "2026-12-06T00:00:00Z", db_opened_readonly: true } }), 72, now),
    ).toEqual({ code: 1, reason: "evidence_stale" }));
  test("hold or unknown report fails", () => {
    expect(verifyEvidence(rep({ verdicts: { ship_0204: "hold" } }), 72, now).code).toBe(1);
    expect(verifyEvidence(rep({ verdicts: { ship_0204: "unknown" } }), 72, now).code).toBe(1);
  });
  test("future-dated, malformed, unreadable", () => {
    expect(
      verifyEvidence(rep({ meta: { checked_at: "2027-01-01T00:00:00Z", db_opened_readonly: true } }), 72, now).code,
    ).toBe(1);
    expect(verifyEvidence("{}", 72, now).code).toBe(2);
    expect(verifyEvidence("not json", 72, now).code).toBe(2);
  });
});

describe("runChecks after 0206 (ADR-0210 live rows only)", () => {
  function supersedeFixture(rows: [id: string, from: string, to: string, supersededBy: string | null][], liveIndex = true): Database {
    const db = fixture({ skipLink: true, applied: MIGS, idem: true });
    db.run(
      "CREATE TABLE value_chain_link (id TEXT PRIMARY KEY, project_id TEXT, from_industry_id TEXT, to_industry_id TEXT, direction TEXT, superseded_by TEXT)",
    );
    for (const [id, a, b, s] of rows) db.run("INSERT INTO value_chain_link VALUES (?,?,?,?,?,?)", [id, "P1", a, b, "upstream", s]);
    if (liveIndex)
      db.run(
        "CREATE UNIQUE INDEX ux_value_chain_link_edge_live ON value_chain_link(project_id, from_industry_id, to_industry_id) WHERE superseded_by IS NULL",
      );
    return db;
  }
  test("a superseded version on the edge is not a duplicate; a retired reverse edge is not a cycle", () => {
    const r = runChecks(
      supersedeFixture([
        ["v1", "A", "B", "v2"],
        ["v2", "A", "B", null],
        ["r1", "B", "A", "r1"],
      ]),
      opts({ postDeploy: true }),
    );
    expect(r.duplicate_edges.by_ordered_pair).toEqual({ groups: 0, rows: 0 });
    expect(r.reverse_pairs).toBe(0);
    expect(r.cycles).toEqual({ projects_with_cycle: 0, edges_on_cycle: 0 });
    expect(r.counts.value_chain_link).toBe(3);
    expect(r.indexes).toEqual({ ux_value_chain_link_edge_present: false, ux_value_chain_link_edge_live_present: true });
    expect(r.verdicts.reasons).not.toContain("unique_edge_index_missing_after_deploy");
  });
  test("a live reverse pair is still flagged", () => {
    const r = runChecks(
      supersedeFixture([
        ["v1", "A", "B", null],
        ["v2", "B", "A", null],
      ]),
      opts({ postDeploy: true }),
    );
    expect(r.reverse_pairs).toBe(1);
    expect(r.cycles.projects_with_cycle).toBe(1);
  });
  test("post-deploy without either edge index holds", () => {
    const r = runChecks(supersedeFixture([], false), opts({ postDeploy: true }));
    expect(r.verdicts.reasons).toContain("unique_edge_index_missing_after_deploy");
  });
});
