---
lang: en
date: 2026-12-09
status: approved
owner: data-architect (design), release-engineer (drift check ownership), automation-engineer (script and test implementation), backend-engineer (migration-PR authors), pm (dispatch)
related: docs/designs/2026-12-09-link-write-path-protection-design.md, docs/designs/2026-08-25-web-stack-migration-nextjs-prisma_ko.md, ADR-0001, ADR-0002, ADR-0005, ADR-0014, ADR-0069, ADR-0070, ADR-0071, ADR-0111
spec: 2026-12-09-prisma-schema-drift-design
---

# Design: Prisma Schema Drift (`app/web-next/prisma/schema.prisma`)

> **Scope**: Row 0 design only. No code, no migration, no change to `schema.prisma` in this document. Evidence read at `e82cb264`. The only database used was a throwaway SQLite file built from `db/migrations/` under `/tmp`. Neither `db/data/co-newbiz.sqlite` nor production was opened.

> **Approval**: status `approved` (2026-12-09, user decision; ADR-0211 Accepted). Decisions D2, D5, D7 and D8 were approved with it (see "Decisions needing user approval"). Bundle A merged as PR #1077.

## Problem and evidence

PR #1069 (value-chain cycle protection) ran a `prisma db pull --print` against a throwaway SQLite database built from the migrations. It showed a large amount of drift that already existed before that PR. #1069 added only two declarations: the `ux_value_chain_link_edge` unique and the `request_idempotency` model. This design re-ran the measurement at `e82cb264`. The throwaway database had every migration applied, through `0204_value_chain_link_unique_edge.sql`, `DATABASE_URL` was set explicitly to the `/tmp` file, and `CO_NEWBIZ_DB_PATH` pointed at the same file.

| # | Anchor | Finding |
|---|---|---|
| E1 | `prisma db pull --print` vs `app/web-next/prisma/schema.prisma` | The pull produced **210 models**. The checked-in file has **106**. **105** tables are missing from the file, along with their indexes, `@@id` and relations. **1** model exists only in the file (`screening_longlist`). Of the **105 shared models, 25 differ**. Examples: `api_token` is missing `audience`, `client_id` and two indexes. `app_user` is missing its partial email unique and later relations. `chain_node_sensitivity` is missing `region_code` and `segment_code`. |
| E2 | `db/migrations/0073_retire_dead_screening_tables.sql`, `tests/unit/migration-0073.test.ts:68-71`, CHANGELOG 2026-09-04 | **The `screening_longlist` question is resolved.** Migration 0073 deliberately dropped the table, together with `project_company`. Both were permanently empty pre-v2 screening surfaces, superseded by `brownfield_target`. The file still declares the table (`schema.prisma:1323`) plus a back-relation on `md_project` (`schema.prisma:789`), because nobody re-ran a pull after 0073. It is a leftover, not a renamed table. |
| E3 | Pull warnings | **29 tables come back as `@@ignore`** ("no valid unique identifier"). Examples: `brownfield_target`, `notification`, `site`, `synergy_analysis`, `llm_call_log`. Their DDL declares `id TEXT PRIMARY KEY` without `NOT NULL` (e.g. `0055_brownfield_target.sql`; `notification` was rebuilt again with a nullable PK in 0141 and 0185). This is the defect class ADR-0071 / migration 0033 fixed for 85 tables, and it has come back. The checked-in file shows `notification` as a usable model only because the file is older than those rebuilds. |
| E4 | Pull output; `schema.prisma:1-4` | Partial indexes come back as `@unique(..., where: raw("..."))` / `@@unique([...], map: "...", where: raw("..."))` under `previewFeatures = ["partialIndexes"]`. The pull has **28** such clauses and the checked-in file has **5** (e.g. `idx_dimension_input_live`, `idx_project_policy_pin_live`). The checked-in file already uses the raw form. |
| E5 | Throwaway DB `sqlite_master` | Things Prisma cannot represent at all: **1 view** (`v_comp_anonymized`; views need a separate preview feature, which is not enabled), **28 triggers**, about **148 table definitions that contain `CHECK`**, and DEFAULT expressions only partly. SQLite auto-index names (`sqlite_autoindex_<table>_<n>`) also vary with constraint order and with table rebuilds. |
| E6 | Repo-wide search for `@prisma/client` / `@prisma/*` imports in `app/`, `db/`, `scripts/`, `tests/`, `python/`, `mcp/` | **No runtime code imports `@prisma/client`.** The only `@prisma/*` import is `@prisma/adapter-better-sqlite3` in `app/web-next/prisma.config.ts:6`, and it is unused there. The other mention is the regex in `scripts/co-newbiz/lint-server-boundary.ts:59`, a guard that forbids such imports outside Route Handlers (ADR-0070). Data access is `bun:sqlite` through `db/client.ts` → `db/lib/*` → `db/repositories/*` (ADR-0069 as executed: "bun:sqlite reused as-is via db/lib, not rewritten in Prisma"). |
| E7 | `app/web-next/package.json:11-12`, `docker/Dockerfile:51-55`, `.github/workflows/*` | `prisma:pull` and `prisma:generate` are scripts. **The Docker build runs `prisma generate`** against a dummy `DATABASE_URL=file:/tmp/prisma-build.db` before `next build`, so a `schema.prisma` that fails validation breaks the production image build even though the generated client is never imported. **No CI workflow runs any Prisma command** (`validate`, `generate`, `studio` or `db pull`). No script uses `prisma studio`. |
| E8 | `tests/unit/prisma-schema-alignment.test.ts`, `tests/unit/dockerfile-next-config-imports.test.ts:192-200` | The only checks on the file are (a) static string assertions for the two #1069 declarations and (b) a test that keeps `schema.prisma` in the Docker build context. Nothing compares the file to the migrations. |
| E9 | ADR-0002, `scripts/co-newbiz/db-export.ts` | ADR-0002's portability check is `db:export --dialect postgres` (`db-export.ts`, which makes zero references to Prisma). `schema.prisma` has `provider = "sqlite"` and is **not** a Postgres dialect export or a portability tool. ADR-0069 §Decision lists the ADR-0002 / Prisma portability contract as an open question that is still unresolved. |
| E10 | ADR-0071 §Context, ADR-0111 §Consequences, design 2026-08-25 §7 | Intended discipline: the file is **introspected** (`db pull`) after migration changes and is not hand-authored. ADR-0071 rejected hand-patching after every pull because it "defeats the purpose of introspection as a trustworthy source". In practice the file has been hand-aligned (ADR-0111's `String?`, #1069's two declarations) and has not been re-pulled since roughly migration 0033–0070. |
| E11 | ADR-0185:158, design 2026-12-09 link-write-path E4 | People and agents **read** the file as schema documentation (ADR-0185 cites `model project_policy_pin` from it). Because half the tables are missing, this reading is misleading. An agent can wrongly conclude that a table or column does not exist, or that a dropped table still does. |

## Decisions

### D1. Role of `schema.prisma`: a derived, read-only, lossy projection of the migrations

Here is what the file actually does today:

| Candidate role | Holds? | Basis |
|---|---|---|
| Runtime data-access layer (Prisma Client) | **No** | E6: no imports. Repositories use `bun:sqlite`. |
| Schema source of truth | **No, and it must not become one** | `db/migrations/*.sql` + `db/migrate.ts` are the SSOT (ADR-0005 immutability, ADR-0014 reversible metadata). The file cannot hold views, triggers or CHECKs (E5). |
| Portability tooling / Postgres export | **No** | E9: `db-export.ts` owns ADR-0002 verification. The file's provider is SQLite. |
| Build input | **Incidentally** | E7: Docker runs `prisma generate`. Its output is unused, but a failure is fatal to the build. |
| Human and agent schema documentation (tables, columns, keys, indexes, FK relations in one readable file) | **Yes, de facto** | E11. This is the role that justifies keeping the file. |
| Future option to adopt Prisma Client per ADR-0069 | **Latent** | A complete, valid file keeps that option cheap. A partial one makes it impossible. |

**Decision**: `schema.prisma` is a **generated, read-only projection** of the migrated schema. It covers tables, columns, primary keys, unique and partial indexes, plain indexes and FK relations. It is never a source and is never hand-edited. Because its real job is documentation, a *partial* projection is worse than none. Any reader can draw wrong conclusions from it (E2, E3, E11). So the file must either be a **complete mirror of the table layer** or not exist. Views, triggers and CHECK constraints are out of reach by construction. The file header states this explicitly and points to `db/migrations/` for them.

### D2. Option choice: regenerate fully and keep it fresh with an automated check (recommended)

| Option | What it is | For | Against |
|---|---|---|---|
| **A. One-off full re-pull** | Commit the 210-model pull once | Cheapest. Fixes E1/E2 today | Drifts again within weeks. Nothing changes the habit that caused E10 |
| **B. Generated file + freshness check (recommended)** | A, plus a sync script (`--write` / `--check`) and a gate that fails when migrations and the file disagree | Makes D1 true and keeps it true. Non-destructive. Leaves ADR-0069 standing. Surfaces E3-class regressions on every migration PR | Adds a gate to migration PRs. The full pull needs the Prisma schema engine in the check environment. Diff noise from relation-name churn |
| **C. Keep partial with a scope statement** | Declare e.g. "covers the 106 Phase-1 tables only" | No work | The scope is accidental (a stale Phase-1 snapshot plus hand edits), not a principle. It still misleads readers (E11) and still carries a dropped table (E2). Rejected |
| **D. Retire Prisma** | Delete `schema.prisma`, `prisma.config.ts`, the Prisma deps, the Docker `prisma generate` step and the alignment test. Optionally replace them with a generated SQL snapshot of `sqlite_master` | Removes an unused dependency and a build failure point (E7). A SQL snapshot is *exact*: it includes views, triggers and CHECKs | Reverses the Prisma part of an Accepted ADR (ADR-0069), so a superseding ADR is required. Throws away the readable relation graph. Closes the cheap Prisma Client adoption path. The Docker and dependency removal crosses into release-engineer's and backend-engineer's areas |

**Recommendation: B.** It is the smallest change that makes the file truthful and keeps it truthful. It follows the introspection discipline ADR-0071 already chose. It also turns the file into a regression detector: E3 was found only because someone happened to pull. **D is a legitimate alternative** if the user decides Prisma will never become the access layer. In that case the generated SQL snapshot with the same two-tier check (D5) is the replacement, and an ADR superseding ADR-0069's Prisma clause is mandatory (D8). The checks in D5 work almost unchanged under either B or D, so choosing B now does not lock out D later.

### D3. `screening_longlist`: delete with the regeneration and investigate nothing further

E2 settles it. Migration 0073 dropped the table on purpose. A regenerated file has no `screening_longlist` model and no `md_project.screening_longlist` back-relation. ADR-0067 / ADR-0076 / ADR-0078 mention the table historically. Those ADRs are records and are not edited. No data action is needed, because the table was empty when dropped (0073 header).

### D4. Partial indexes: keep Prisma's raw form exactly as generated

- Keep `previewFeatures = ["partialIndexes"]` and the generated `where: raw("<predicate>")` form exactly as `db pull` emits it. Do not translate predicates into Prisma's object `where:` syntax by hand. That would be a hand edit (forbidden by D1), and it cannot express every SQLite predicate.
- SQLite stores the predicate text exactly as written in the migration DDL. A migration that rebuilds a table and reformats a predicate therefore produces a real diff in the file. That diff is a legitimate regeneration, not a false positive.
- The predicates the live-row pattern relies on (`superseded_by IS NULL`, `revoked_at IS NULL`, `... IS NOT NULL`) are the ADR-0005 / supersede-chain uniqueness rules. Seeing them in the projection is a documentation gain. They remain enforced by the migrations, never by Prisma.
- Risk: `partialIndexes` is a preview feature. If a Prisma upgrade renames or graduates it, the generated header changes. This is handled as a planned regeneration during the dependency upgrade (see D5 false positives).

### D5. Drift verification in two tiers (owner: release-engineer; implementer: automation-engineer)

**Shared safety rule (non-negotiable):** every check builds its own database in a fresh `mkdtemp` directory by calling `runMigrations(tmpPath)` from `db/migrate.ts`. The existing migration tests already use this path. The check sets **both** `DATABASE_URL=file:<tmp>` and `CO_NEWBIZ_DB_PATH=<tmp>` explicitly before any Prisma call. It **aborts** if the resolved path is not under the OS temp directory. Reason: `prisma.config.ts` falls back to loading `app/web-next/.env` and the repo-root `.env` when `DATABASE_URL` is unset. Without this rule a check could silently introspect `db/data/co-newbiz.sqlite`, or a production path, and compare against the wrong schema.

**Tier 1: structural unit test, no Prisma binary** (`tests/unit/prisma-schema-structure.test.ts`, runs in `bun run test:unit`, so in the `/sync` audit gate)

- From the temp database: table names (excluding `sqlite_%`), index names (excluding `sqlite_autoindex_%`), and column names per table (`PRAGMA table_info`).
- From `schema.prisma`: model names, every `map: "..."` index name, and the scalar field names per model (field lines whose type is a Prisma scalar or `Unsupported(...)`; relation fields are skipped).
- Assert set equality in both directions, so missing tables and leftover tables both fail. Also assert that every table without a `NOT NULL` primary key is exactly the set of `@@ignore` models (see D7).
- The failure message names the fix command (`bun run db:prisma-sync`).
- Why this tier: it is fast and deterministic, needs only `bun:sqlite`, and catches the E1/E2 classes. It does not depend on CI, which matters because CI is currently blocked by billing and jobs fail in about 3 seconds. The local unit suite is the gate that actually runs.

**Tier 2: full pull equality** (`scripts/co-newbiz/prisma-schema-sync.ts --check`; package script `db:prisma-sync` runs `--write`)

- Runs `prisma db pull --print` against the temp database, normalizes both sides, and requires exact equality. Normalization: CRLF→LF, trailing whitespace stripped, the generated header block excluded, `sqlite_autoindex_*` `map:` arguments dropped.
- `--write` replaces the file with the pull output under a fixed header ("GENERATED from db/migrations by db:prisma-sync — do not edit; views, triggers and CHECK constraints are not represented, see db/migrations/").
- `--write` also runs `prisma validate` and `prisma generate` against the temp URL. A file that would break the Docker build (E7) then fails in the PR, not at release time.
- Placement: run when `db/migrations/**`, `app/web-next/prisma/**` or `app/web-next/package.json` changed. Do this from a `dev-sync` pre-audit step and from `quality.yml` once CI is unblocked. It is not part of the default unit run, because it spawns the Prisma schema engine (a few seconds) and needs the engine binary.
- If the engine is unavailable (offline, missing binary), Tier 2 reports **"could not verify"** with the reason. It never reports a pass. This follows the review model rule that silence is not approval. Tier 1 still runs.

**False-positive and noise risks**

| Source | Tier | Handling |
|---|---|---|
| Prisma version bump changes formatting, relation naming or header | 2 | Pin `prisma` / `@prisma/client` to an exact version. The PR that bumps them (`update-bun-packages`) runs `--write` in the same PR. Tier 1 is immune |
| `sqlite_autoindex_*` names change after a table rebuild (seen: `chain_node_sensitivity`) | 1, 2 | Excluded or normalized away |
| Relation field names churn when a second FK to the same table is added (`decision_proposal_..._ToApp_user`) | 2 | Not a false positive: the generated output is deterministic for a given schema. Accept the diff in unrelated models as part of the migration PR |
| Predicate text reformatting in a rebuild migration | 2 | Real change. Regenerate (D4) |
| Wrong database introspected through `.env` fallback | 1, 2 | Shared safety rule above (explicit env plus tmp-path assertion) |
| Two open migration PRs both regenerate | 2 | Merge conflict in `schema.prisma`. Resolve by rebasing and re-running `--write`, never by hand-merging. The Sequential Branch Dependency Rule already applies |
| Tier 1 parser heuristics (multi-line attributes, `Unsupported`, `@@map`) | 1 | Parse only what `db pull` emits. Because the file is generated, its shape is fixed. A parser failure is itself a test failure |

### D6. Effect on PRs that add migrations

- **Who**: the author of the migration PR (normally backend-engineer, sometimes automation-engineer) runs `bun run db:prisma-sync` and commits the regenerated `schema.prisma` **in the same PR** as the migration. Tier 1 fails the unit suite otherwise.
- **When**: after the migration file is final and before `/sync`. The regenerated diff is part of the reviewable change set.
- **Review**: data-architect reviews the `schema.prisma` diff as part of the migration design review (ADR-0014). New `@@ignore` models or vanished indexes are visible there and become migration review findings. dba is not involved, because no database is touched.
- **Hand edits**: forbidden. Declarations like #1069's are now produced by regeneration from the migration itself. `tests/unit/prisma-schema-alignment.test.ts` keeps passing (the pull reproduces both declarations from migrations 0203/0204) and may be retired once Tier 1 lands, since Tier 1 subsumes it.
- Non-migration PRs are unaffected.

### D7. The nullable-primary-key regression (E3) is a separate track, out of scope here

The 29 `@@ignore` tables are a real schema defect. They reopen ADR-0071 and weaken ADR-0002 portability: Postgres treats a primary key as `NOT NULL`, so any row with a NULL key would fail `db:export --dialect postgres`. Under B the regenerated file commits them as `@@ignore`, which is accurate and visible. Fixing them takes a rebuild migration modeled on 0033, which is a DB schema change (ADR required, dba execution, backup-before / health-after), and a migration lint that rejects `TEXT PRIMARY KEY` without `NOT NULL` in new migrations, to stop the count growing. **Recommendation**: open that as its own design and ADR. Until then, Tier 1 pins the current set of 29 so that the count can only shrink.

### D8. ADR requirement

- The project's ADR trigger list (`docs/context.md` §Schema Governance plus the design-of-record trigger list) covers DB schema changes (tables, columns, constraints, indexes, migrations), auth and MCP tool scope. **Option B changes none of these.** Regenerating a derived projection is not a DB schema change, so **an ADR is not strictly required.**
- **Recommendation: write a short ADR anyway.** B redefines the role of an artifact named in an Accepted ADR (ADR-0069). It turns ADR-0071's "introspect, never hand-patch" from intent into an enforced rule, and it adds a mandatory gate on every migration PR. Those are standing process rules that a reader of ADR-0069 would otherwise not find. The ADR also records that ADR-0002 portability remains with `db-export.ts`, which narrows ADR-0069's open question.
- **Option D requires an ADR** that supersedes ADR-0069's Prisma clause.
- **The D7 track requires its own ADR** because it is a DB schema change.

## Rollout (PR-sized steps, all without database access beyond `/tmp`)

| Step | PR content | Owner | Verification |
|---|---|---|---|
| 0 | User decisions (below). If approved, the ADR for D8 (data-architect drafts) | pm / data-architect | ADR review |
| 1 | `scripts/co-newbiz/prisma-schema-sync.ts` (`--write` / `--check`, safety rule) + `db:prisma-sync` script + regenerated `schema.prisma` with the generated header (210 models, 29 `@@ignore`, `screening_longlist` gone) | automation-engineer | `prisma validate` and `prisma generate` pass against the tmp URL. `prisma-schema-alignment.test.ts` and `dockerfile-next-config-imports.test.ts` still pass. `--check` exits 0 |
| 2 | Tier 1 `prisma-schema-structure.test.ts`, including the pinned `@@ignore` set | automation-engineer | Mutation check: deleting one model or one `map:` name from a scratch copy must fail the test |
| 3 | Tier 2 wiring: path-conditional step in `dev-sync` and in `quality.yml` (inert while CI billing is blocked). Pin Prisma versions exactly. Retire or fold `prisma-schema-alignment.test.ts` | release-engineer | `--check` runs on a migration-touching sync. A "could not verify" path is exercised with the engine unavailable |
| 4 (separate track) | D7 design + ADR + PK `NOT NULL` lint + rebuild migration | data-architect → dba / release-engineer | Per ADR-0014 / ADR-0071 precedent |

Steps 1 and 2 can be one PR if the reviewer prefers. Step 1 must merge before any further migration PR so that the D6 rule has a clean baseline. Under the Sequential Branch Dependency Rule, in-flight migration PRs rebase onto step 1 and run `--write`.

## Decisions needing user approval

1. **D2: option B (generated file + freshness check) over A, C and D.** Recommendation: B. Choose D only if Prisma Client will never become the access layer.
2. **D5: Tier 1 in the unit suite (blocking) and Tier 2 path-conditional (blocking when it can run, "could not verify" otherwise).** Recommendation: approve as written. Alternative: Tier 2 in CI only, which is weaker while CI billing is blocked.
3. **D7: open a separate nullable-PK track (ADR + rebuild migration + lint).** Recommendation: yes. Start with the lint first, because it is cheap and stops growth, and do the rebuild after.
4. **D8: write a short ADR for option B although the trigger list does not strictly require one.** Recommendation: yes.

## Open risks

- **R1: Prisma engine availability.** Tier 2 and the Docker `prisma generate` step both depend on the schema engine binary. Offline or sandboxed runs fall back to "could not verify". The Docker build is unchanged by this design.
- **R2: Preview-feature churn.** `partialIndexes` may change shape in a Prisma release, and regeneration then touches every partial index. Mitigation: exact version pin and regeneration in the upgrade PR.
- **R3: Readers relying on the old file.** Documents that cite line numbers in `schema.prisma` (e.g. the link-write-path design's E4 `:1436-1458`) go stale after regeneration. Those are historical records and are not rewritten. New citations should name the model, not the line.
- **R4: `@@ignore` models are invisible to any future Prisma Client.** If ADR-0069's Prisma Client path is ever exercised, the 29 tables are unusable until D7 lands.
- **R5: Unused build dependency.** `prisma generate` in Docker and the unused `@prisma/adapter-better-sqlite3` import in `prisma.config.ts` remain a build failure point with no runtime value. D5's `--write` validation moves the failure earlier but does not remove it. Removal belongs to option D or a separate release-engineer cleanup.
- **R6: Hidden reliance on hand edits.** If any earlier hand edit (e.g. ADR-0111's `String?`) does not match the migrated DDL, regeneration silently "reverts" it to what the migrations say. That outcome is correct by D1, but step 1's diff must be read model by model for intentional-looking changes, especially in the 25 shared models that differ.
