---
lang: en
---

# ADR-0210: Supersede path for judged value-chain links

- Status: Accepted (2026-12-09, approved by the user: decisions D1-D12 of the design); implementation is complete (PRs #1092 migration and repository, #1093 routes, #1094 UI; docs closure #1095)
- Date: 2026-12-09
- Deciders: New Business Review Lead (PM, ADR approval); workspace owner (final human review)
- Reviewers: platform-lead (author, technical review); data-architect (schema, key and trigger); dba (migration and production check); security-engineer (revise and retire authorization); quant-methodologist (reader semantics); backend-engineer, frontend-engineer (implementation)
- Design of record: `docs/designs/2026-12-09-value-chain-link-supersede-design.md` (spec `2026-12-09-value-chain-link-supersede-design`)
- Related: ADR-0002 (portability, text timestamps), ADR-0005 (run versioning), ADR-0011/ADR-0070 (MCP relays through REST), ADR-0012 (audit log append-only), ADR-0014 (migration discipline), ADR-0025 (value-chain vs proxy coefficients), ADR-0054/ADR-0056 (supersede pattern and retire convention), ADR-0058 (evidence reference form), ADR-0069 (route handlers and envelope), ADR-0209 (unique edge key and idempotency keys)
- ADR trigger: DB schema change (new columns, index replacement, new trigger), per `docs/context.md` schema-governance baseline and `docs/adr/README.md` trigger list
- Depends on: the data-architect and quant-methodologist review of ADR-0209 open question 1 (`direction` in the edge key), running in parallel

## Context

ADR-0209 made `(project_id, from_industry_id, to_industry_id)` unique on `value_chain_link` (application check plus `ux_value_chain_link_edge`, migration `0204`). It stated that a later ADR would add a supersede path and turn the index into a partial live index. Until then an analyst cannot revise an edge: `POST /api/projects/[id]/value-chain-links` returns `409 duplicate_link`, and no edit, retire or delete route or UI exists. Before ADR-0209 a revision was appended and readers took the worst or maximum value, so the old row won silently.

- The repo's supersede pattern is a `superseded_by` self-reference with a partial unique index on live rows (migration `0021`, ADR-0054), a three-step supersede order and a self-reference retire signature (ADR-0056), and additive `superseded_at`/`superseded_by` columns (migration `0191`).
- `value_chain_link` has no `assessed_by` column; the author of a link exists only in `audit_log`.
- `audit_log` holds `(actor_user_id, action, target, created_at)` only and cannot store old or new values.
- Readers that must see one row per edge: the topology resolver, the structure simulation (and `python/structure_sim.py`, which raises on a repeated pair), the RAG snapshot filler, the S9 proxy-chain route, the market-overview summary count, and the repository's own duplicate check and replay lookup. No MCP tool, export or IC-package code reads the table.
- The table had no rows in dev or production on 2026-12-09.

## Decision

1. **Supersede pattern**: add `superseded_by TEXT REFERENCES value_chain_link(id)` and `superseded_at TEXT`. Live = `superseded_by IS NULL`. A successor id means revised; the row's own id means retired without successor (ADR-0056 signature). Replace `ux_value_chain_link_edge` with `ux_value_chain_link_edge_live ... WHERE superseded_by IS NULL`. No row is ever deleted by this path.
2. **Provenance columns**: add `superseded_actor`, `supersede_reason` and `assessed_by` (all `TEXT`, nullable at schema level; the repository always fills them for new writes and the API requires a non-empty reason).
3. **Immutability trigger**: a BEFORE UPDATE trigger rejects any change to value columns and any update of a row whose `superseded_at` is already set. Only the lifecycle transitions of decision 5 remain possible.
4. **Routes**: `POST /api/projects/[id]/value-chain-links/[linkId]/revisions` (creates the successor, `201`, `meta.superseded_link_id`) and `POST /api/projects/[id]/value-chain-links/[linkId]/retire` (`200`). `GET .../value-chain-links` returns live rows by default and all versions with `?history=1`. No PUT and no DELETE. The `linkId` in the path is the optimistic-concurrency token.
5. **Write rules**: one immediate transaction per request. The revise body fully replaces the value fields; endpoints are immutable (`400 edge_immutable`); `reason` is required (`400 supersede_reason_required`); an unchanged revision is refused (`422 revision_unchanged`); a non-live target returns `409 link_superseded` with `details.current_link_id`; an id outside the project returns `404 link_not_found`. Order: successor born non-live, predecessor superseded, successor goes live (ADR-0056). If the parallel review adds `direction` to the key, `direction` also becomes immutable on revise.
6. **Authorization**: same gate as create (authentication, CSRF, bearer `write` scope, analyst role or higher, project visible and not closed). Any eligible project member may revise or retire any live link. Agents act only with the calling user's permissions.
7. **Idempotency**: optional `Idempotency-Key` on both routes, exactly as ADR-0209 (operations `value_chain_link.revise` and `value_chain_link.retire`; hash over project, `linkId` and normalized body). Replays resolve the stored resource regardless of liveness, so a replay of a create whose row was later revised returns that row with `200`.
8. **Audit**: `value_chain_link_revise` (target `<project>:<old>-><new>`) and `value_chain_link_retire` (target `<project>:<old>`) in the same transaction. Old and new values are preserved by the two immutable rows; `audit_log` keeps its schema.
9. **Readers**: every reader listed in Context filters to live rows through one shared predicate. Completed RAG snapshots and structure simulation results are not recomputed; a revision affects the next run only.
10. **Migration** (ADR-0014): one additive migration (next free number, `0205` at authoring) with a named CHECK-guarded pre-check (no two live rows per edge), the column additions, the index replacement and the trigger. It deletes and backfills nothing. Rollback SQL restores the 0204 index and drops the trigger and columns, and is valid only while no superseded row exists; after that, rollback is a pre-deploy backup restore with user approval. The pre-hook records the superseded-row count read-only.
11. **Out of scope**: an MCP tool for revise/retire (separate ADR-triggering change); automatic staleness markers on past results; the industry DELETE cascade that hard-deletes link rows (existing behaviour, referred to PM).

## Alternatives considered

- **PUT `/value-chain-links/[linkId]` updating the row in place**: loses the previous judgement and breaks the append-only reading of judged claims that ADR-0054/0056 established.
- **PUT that creates a successor**: the resource id changes on every revision, which PUT semantics do not describe; a sub-resource POST states the intent.
- **`supersedes_link_id` field on the existing create POST**: mixes two intents in one route and makes an accidental supersede one field away; it also weakens the explicit `duplicate_link` refusal.
- **Retire through a born-dead marker row (ADR-0056 exactly)**: needs a full dummy row with endpoints and null values in a table every reader scans; setting the target's own `superseded_by` to its id gives the same signature without a dummy row.
- **Live predicate on `superseded_at IS NULL` (0191 style)**: diverges from ADR-0054's reader contract and from ADR-0209's stated future index.
- **Old/new values in `audit_log`**: needs a new column on an ADR-0012 table and duplicates what the immutable rows already hold.
- **Deferred foreign keys for a two-step supersede**: shorter, but depends on a pragma inside the transaction and departs from the ADR-0056 order already proven in this repo.
- **Minimal columns (`superseded_by`, `superseded_at` only)**: the reason for a revision would be lost, since `audit_log` cannot hold it.

## Consequences

- Analysts can revise or retire an edge with a recorded reason; every earlier version stays readable as history.
- Readers see exactly one row per edge again, now by construction; the structure simulation no longer meets a repeated pair from revisions.
- After the first revision in an environment, the schema rollback is closed; only a backup restore can return to the ADR-0209 index.
- Any future reader of `value_chain_link` must apply the live predicate; missing it double-counts. Tests cover every current reader.
- Past simulations and RAG snapshots keep the values they were computed with (ADR-0005); analysts re-run after a revision.
- MCP behaviour is unchanged (no MCP tool touches this table).
- Not affected: ADR-0012 (no audit row is updated or deleted, schema unchanged); ADR-0025 (no coefficient is shared with `proxy_link`); the market-overview relation map (reads `proxy_link`; documentation-only follow-up in the design).

## Open questions for PM

1. Outcome of the `direction` review (key and revise rule), needed before the schema PR merges.
2. Approve the column set (decision 2) or the minimal alternative.
3. Approve that any analyst-or-higher project member may revise any live link (decision 6), or restrict it to the original assessor and leads.
4. Approve the production read-only checks and, separately, the production deploy of the migration.
5. Whether the industry DELETE cascade that hard-deletes judged link history needs its own governance decision.
