---
lang: en
---

# ADR-0211: `schema.prisma` is a generated, read-only projection of the migrations

- Status: Accepted (2026-12-09); accepted by the user (human decision); bundle A shipped in PR #1077
- Date: 2026-12-09
- Deciders: New Business Review Lead (PM, ADR approval); workspace owner (final human review)
- Reviewers: data-architect (author); release-engineer (drift check ownership); platform-lead (technical review); backend-engineer (migration-PR authors)
- Design of record: `docs/designs/2026-12-09-prisma-schema-drift-design.md` (spec `2026-12-09-prisma-schema-drift-design`, decisions D1, D2, D5, D6, D7, D8)
- Related: ADR-0002 (portability), ADR-0005 (run versioning), ADR-0014 (migration discipline), ADR-0069 (Next.js and Prisma stack), ADR-0071 (PK NOT NULL rebuild, introspection discipline), ADR-0111, ADR-0209
- ADR trigger: none strictly applies (no table, column, constraint, index or migration changes). Written per design D8 because it redefines an artifact named in ADR-0069 and adds a standing gate to every migration PR.

## Context

`app/web-next/prisma/schema.prisma` had not been re-pulled since roughly migrations 0033-0070. At migration 0205 it declared 106 of 211 tables, carried a table dropped by migration 0073 (`screening_longlist`), and had been hand-aligned in places (ADR-0111, ADR-0209). No runtime code imports `@prisma/client`; data access is `bun:sqlite` through `db/lib` and `db/repositories` (ADR-0069 as executed). The Docker build runs `prisma generate`, so an invalid file breaks the production image even though the client is unused. People and agents read the file as schema documentation, so a partial file misleads them.

## Decision

1. **Role**: `schema.prisma` is a generated, read-only, lossy projection of the schema that `db/migrations/*.sql` produce. It covers tables, columns, primary keys, unique, partial and plain indexes, and FK relations. `db/migrations/` plus `db/migrate.ts` remain the only schema source of truth. Views, triggers, CHECK constraints and expression indexes are not represented; the generated header says so.
2. **Generation**: `bun run db:prisma-sync` (`scripts/co-newbiz/prisma-schema-sync.ts --write`) builds a throwaway database from the migrations under the OS temp directory, runs `prisma db pull --print` against a skeleton schema, prepends the generated header, validates the result, and only then replaces the file and runs `prisma generate`. Hand edits are not allowed.
3. **Generator rule for nullable primary keys**: `db pull` emits `Type? @id` for nullable single-column primary keys on FK-target tables, which `prisma validate` rejects. The generator renders such fields as required and places a fixed doc comment ("Nullable primary key in the database ...") above them. This is deterministic script behavior, not a hand edit.
4. **Freshness check, two tiers**: Tier 1 (`tests/unit/prisma-schema-structure.test.ts`, in the unit suite, no Prisma binary) compares table, named index, and column sets in both directions and requires the generated header. Tier 2 (`bun run db:prisma-check`) requires the normalized pull to equal the file. It exits 2, "could not verify", when the Prisma engine is unavailable, and that is never treated as a pass. Both tiers set `DATABASE_URL` and `CO_NEWBIZ_DB_PATH` explicitly and refuse any database path outside the temp directory.
5. **Migration PRs**: a PR that adds a migration also runs `bun run db:prisma-sync` and commits the regenerated file. data-architect reviews that diff as part of the migration design review (ADR-0014).
6. **Nullable primary keys (design D7)**: the 42 tables without a NOT NULL primary key at migration 0205 (29 `@@ignore`, 13 annotated) are pinned in Tier 1. A new one fails the suite, and a fixed one must be removed from the pin, so the set can only shrink. The rebuild migration that fixes them is a DB schema change and needs its own design and ADR.
7. **Portability**: ADR-0002 portability verification stays with `db:export --dialect postgres` (`scripts/co-newbiz/db-export.ts`). `schema.prisma` (provider `sqlite`) is not a portability tool. This narrows ADR-0069's open question on the Prisma portability contract.

## Alternatives considered

- **One-off re-pull without a check**: it would drift again, because nothing changes the habit that caused the drift.
- **Keep the partial file with a scope statement**: the scope was accidental and the file would still mislead readers.
- **Retire Prisma** (design option D): this remains a legitimate later choice if Prisma Client will never be adopted. It would supersede ADR-0069's Prisma clause. The two-tier check carries over to a generated SQL snapshot.

## Consequences

- The file now mirrors all 211 tables. `screening_longlist` and its back-relation are gone. The ADR-0209 declarations (`ux_value_chain_link_edge`, `request_idempotency`) are reproduced by the pull from migrations 0203/0204.
- A migration PR that does not regenerate the file fails the unit suite.
- Wiring Tier 2 into `dev-sync` and `quality.yml`, pinning exact Prisma versions, and retiring `tests/unit/prisma-schema-alignment.test.ts` are follow-ups owned by release-engineer (design rollout step 3).
- Not affected: the database, migrations, runtime data access, ADR-0005 run versioning.
