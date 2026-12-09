---
lang: en
date: 2026-12-09
status: approved
owner: platform-lead (design), backend-engineer (fix and tests), data-architect and quant-methodologist (judgement on the meaning of `direction`), pm (dispatch)
related: docs/designs/2026-12-09-server-side-idempotency-design.md, docs/designs/2026-08-24-value-chain-scenario-simulation-design_ko.md, docs/adr/0066-value-chain-driver-scenario-schema.md, ADR-0011, ADR-0025, ADR-0069, ADR-0070
spec: 2026-12-09-value-chain-topology-edge-direction-design
---

# Design — Value-Chain Topology: Count In-Degree on the Right End of Each Edge

> **Approval**: The user asked on 2026-12-09 to fix the topology problem. That request is taken as approval of the recommended decisions D1, D3 and D4; D2, D5 and D6 follow from the approved fix. Implementation in progress; status stays `approved` until merge.

> **Status**: Approved. The reproduction below was taken before implementation. The user approved fixing this bug in principle; the decisions below carry a recommendation each. No project database was opened: the reproduction ran against throwaway in-memory SQLite databases only. All anchors were read at `f041385d`.

## Problem

`resolveChainTopology` (`db/lib/value-chain-topology.ts:29-87`) is meant to layer a project's `value_chain_link` rows from the pure origin industries (layer 0) to the end market, and to reject a cyclic chain. It counts each edge on the wrong end, so **every project with at least one link gets `400 topology_failed` ("cycle detected")** from `GET /api/projects/[id]/value-chain/topology`. Only a project with zero links gets a 200.

The bug was found while writing the server-side idempotency design (`2026-12-09-server-side-idempotency-design.md`, "Finding outside this scope"). That design hands the fix to a separate change; this is that change.

## Reproduction

Method: a scratch script outside the repository creates `new Database(":memory:")` (bun:sqlite) with the six columns the resolver reads, inserts rows for project `P1`, and calls the real `resolveChainTopology` imported from the repository. No project DB, dev DB or production DB was touched.

Result at `f041385d`:

| Case | Input rows (`from -> to`) | Result |
|---|---|---|
| empty | none | OK, `layers: []`, `nodeCount: 0` |
| single edge | `A -> B` (downstream) | throws `value-chain topology: cycle detected among industries (1 unresolved nodes) — fix value_chain_link rows.` |
| single edge, `direction = upstream` | `A -> B` | same throw, `(1 unresolved nodes)` |
| chain | `A -> B`, `B -> C` | throws, `(2 unresolved nodes)` |
| diamond | `A -> B`, `A -> C`, `B -> D`, `C -> D` | throws, `(3 unresolved nodes)` |
| duplicate edge | `A -> B` twice | throws, `(1 unresolved nodes)` |
| true 2-cycle | `A -> B`, `B -> A` | throws, `(2 unresolved nodes)` |
| true 3-cycle | `A -> B`, `B -> C`, `C -> A` | throws, `(3 unresolved nodes)` |

The route maps the throw to `400 { error: "topology_failed", message: <the text above> }` (`app/web-next/app/api/projects/[id]/value-chain/topology/route.ts:16-21`).

### A second defect hidden behind the first

Correcting only the counting line (to `to_industry_id`) makes every acyclic case above pass, but exposes a second defect: the cycle check compares `layerOf.size` with `nodes.size` (`:71`), and `layerOf` gets a provisional entry for a node as soon as **any** predecessor is processed (`:61-62`), before its in-degree reaches zero. A cycle whose every member is fed by an acyclic predecessor therefore passes silently. Probed with the one-line fix applied to a scratch copy:

| Case | Input rows | One-line fix only | Full fix (D3) |
|---|---|---|---|
| fed cycle | `A -> B`, `A -> C`, `B -> C`, `C -> B` | **OK**, `layers: [[A], [B, C]]` (cycle accepted) | throws, `(2 unresolved nodes)` |
| cycle hanging off a chain | `X -> Y`, `A -> B`, `B -> C`, `C -> B` | throws, but `(1 unresolved nodes)` (B counted as resolved) | throws, `(2 unresolved nodes)` |

Accepting a cycle contradicts the resolver's own header (`:7-8`, "Cycles are an error") and the scenario simulation design §3.1 (the section states that detecting a cycle is an error). The minimal fix must cover both defects.

## Evidence

| # | Anchor | Finding |
|---|---|---|
| E1 | `db/lib/value-chain-topology.ts:46-50` | `successors` is keyed `from -> to` (`:47`), but the in-degree map is incremented on `from_industry_id` (`:50`). `outDegreeTarget` (`:43,45`) and the `layer` counter (`:56,68`) are dead code. |
| E2 | `db/lib/value-chain-topology.ts:53-74` | Frontier = nodes with "in-degree" 0, which after E1 are the **sinks**. Sinks have no successors, so nothing propagates and every non-sink stays unlayered; the throw fires for any non-empty link set. The cycle check counts layered nodes, not resolved nodes (second defect). |
| E3 | `db/migrations/0011_dd_finding_and_remaining_tables.sql:39-57`, `0033_pk_not_null_rebuild.sql:1374-1395` | `from_industry_id`, `to_industry_id`, `direction IN ('upstream','downstream')`. The schema gives the edge a stored orientation (`from`, `to`) and a separate label (`direction`). No comment defines `direction`. |
| E4 | `python/structure_sim.py:117-153` | The propagation engine, the other reader of the same rows, counts `indeg[t] += 1` on `to`, propagates demand `from -> to`, ignores `direction`, and detects a cycle by the count of **resolved** nodes (`len(topo) != len(node_ids)`). This is the reference behaviour the resolver should match. |
| E5 | `python/structure_sim.py:126-131` | The engine **rejects** a duplicate ordered pair `(from, to)` regardless of `direction` with `duplicate value_chain_link rows for A -> B`. |
| E6 | `app/web-next/app/api/market-overview/value-chain-graph/route.ts:41-70` | The cross-project proxy graph does the same Kahn layering with `inDeg` on `to` (`:48`). It deliberately tolerates cycles (stuck nodes go to a last layer). |
| E7 | `docs/designs/2026-08-24-value-chain-scenario-simulation-design_ko.md` §3.1; `docs/architecture/api-spec.md:189` | Output is "upstream→end-market layers"; the topology lives on directed edges; a cycle is an error. api-spec documents the cycle error as `400 topology_cycle`; the route returns `400 topology_failed` (and `locales/{ko,en}.json:3663` carry `topology_failed`). |
| E8 | `app/web-next/app/projects/[id]/proxy-chain/page.tsx:56, 239-240, 263-272`; `locales/en.json` `pages.projects.proxyChain` | The link form asks for `from industry id`, `to industry id`, and a direction radio labelled "Downstream propagation" (default) / "Upstream propagation". The table shows `from → to` with a direction chip. |
| E9 | `skills/value-chain-linkage-analysis/SKILL.md:61-71` | `direction` describes whether the linked industry is the target's upstream (supplier) or downstream (customer) side; the coefficient is stored as `value_chain_link`. |
| E10 | `trail callers resolveChainTopology --depth all` | Exactly one caller: the topology route (`route.ts:17`). No UI page and no MCP tool calls the topology route (`grep` over `app/web-next` and `mcp/`; the MCP `get_value_chain_graph` tool targets `/api/market-overview/value-chain-graph`, `mcp/co-newbiz/tools/stage-tools.ts:106`). Other references: `scripts/co-newbiz/shadow-compare.ts:72` (GET parity check), `docs/architecture/openapi.yaml:10993`, `skills/value-chain-stage-financials` and the linkage skill lifecycle doc. |
| E11 | `tests/` | No test imports `value-chain-topology.ts` or calls the topology route. `tests/unit/value-chain-link.test.ts` covers the writer only. |

### Why nothing caught it

1. **No test exists** for the resolver or the route (E11). The resolver landed in commit `05093848` (ADR-0066 Phase A) without one.
2. **The only input that passes is "no links"**, and that is exactly what every exercise of the route had: the dev DB has no `value_chain_link` rows (checked read-only by the idempotency design's earlier step), and `shadow-compare.ts` only diffs two stacks' responses, so two identical `400`s or two identical empty `200`s both count as parity.
3. **No screen calls the route** (E10), so a failing project never surfaced in the UI. The scenario simulation does not use the resolver; it has its own correct Kahn pass in Python (E4).
4. The second defect (layered vs resolved) is invisible until the first is fixed, because no acyclic input ever reached the check.

## Intended semantics (decided here)

- **Edge orientation**: each row is the directed edge `from_industry_id -> to_industry_id`. Layer 0 holds the pure origin nodes (no incoming edge); a node's layer is the length of the longest path from any origin. This is the resolver's own header (`:5-6`), the simulation engine (E4), the proxy graph (E6) and the design of record (E7).
- **`direction` is not read by the topology** (D1). It stays in each returned `links[]` row as stored.
- **In-degree** counts edges **into** a node (`to_industry_id`). The internal name `dependents` is replaced by `inDeg`; nothing outside the function sees it.
- **Cycle detection**: a node is resolved only when all its incoming edges were consumed. If any node is unresolved, throw the existing error with the count of unresolved nodes (cycle members plus anything only reachable through them).
- **Duplicates**: tolerated by the resolver (D4).

## Scope

In scope: `db/lib/value-chain-topology.ts` (lines 42-74 only), a new unit test file, and a one-line doc alignment in `docs/architecture/api-spec.md`.

Out of scope: the response shape, the route file, the UI, MCP, the schema, the simulation engine, the proxy graph route, any rule about duplicates on the write path (that is the idempotency design's D1), and any change to what `direction` means (open judgement, see D1).

## Decisions

### D1 — The topology ignores `direction`; `from -> to` is the edge (recommended)

Options:

- **(a) Ignore `direction`** (recommended). Matches the simulation engine (E4), the proxy graph (E6) and the resolver's header. Layers are then the propagation order the simulation actually uses, so the two never disagree about which node is upstream.
- (b) Flip the edge when `direction = 'upstream'`. Rejected: it would make the topology disagree with the simulation engine on the same rows, and it would turn a stored pair `(A, B, downstream)` plus `(A, B, upstream)` into a 2-cycle, so one extra row would fail the whole route. No code or decision record defines `direction` as an orientation flag.

Caveat recorded, not resolved here: the UI labels `direction` as "Downstream / Upstream **propagation**" (E8) while the linkage skill reads it as "which side of the target the counterpart sits on" (E9). Under either reading the stored `from -> to` is the direction in which the shock is propagated, which is what (a) layers. If `direction` is later given an orientation meaning, that is a semantic change for `data-architect` and `quant-methodologist` (the same open judgement as the idempotency design's D1) and needs its own design; this fix does not pre-empt it.

### D2 — Count in-degree on `to_industry_id` (recommended)

Replace the `dependents` map (`:49-50`) with an `inDeg` map incremented on `to_industry_id`, built in the same loop that fills `successors`. Remove the dead `outDegreeTarget` map and the unused `layer` counter in the same lines. Rejected: changing only `:50` and leaving the dead code; it is the same lines and the dead `outDegreeTarget` name is what made the wrong end look plausible.

### D3 — Detect cycles by resolved nodes, not layered nodes (recommended)

Keep a `resolved` set: the initial frontier plus every node whose in-degree reaches zero. Throw when `resolved.size !== nodes.size`; `stuck` = nodes not in `resolved`. The error text is unchanged (`value-chain topology: cycle detected among industries (N unresolved nodes) — fix value_chain_link rows.`). Layers are built only after the check, so every returned layer is final.

The scratch copy of D2 + D3 was run against every case in this document: all acyclic cases return the expected layers, every cycle case throws (including the fed cycle), and a link row of another project is ignored.

Not done (kept minimal): listing the stuck industry ids in the message, as the Python engine does. Optional follow-up; it would help an analyst find the row to fix.

### D4 — Duplicate edges: tolerated by the resolver (recommended)

Expected result for `A -> B` stored twice (two rows, two ids): `layers = [{0: [A]}, {1: [B]}]`, `nodeCount = 2`, `links` returns **both rows** as stored. Kahn's algorithm stays balanced (counted twice, consumed twice).

- Why not reject like the simulation engine (E5)? The topology is a read-only view of stored judgements. There is no delete or supersede path for `value_chain_link` today, so a project that already holds a duplicate would have no way back to a working topology. Rejecting duplicates belongs on the write path.
- Why not de-duplicate `links`? Two rows can carry different coefficients and evidence; collapsing them in a view would silently hide one judgement (ADR-0049's no-silent-pass spirit). Showing both lets a person see the duplicate.
- **Interaction with the idempotency design D1**: once its unique key `(project_id, from_industry_id, to_industry_id)` (without `direction`) and migration `0204` land, no new duplicate can be written, so this case only covers legacy rows. The test therefore builds its own minimal in-memory table (D5) and does not depend on the migration chain; it keeps passing after `0204`. If the idempotency D1 is instead decided **with** `direction`, the pair `(A, B, downstream)` + `(A, B, upstream)` stays writable; under D1(a) of this design the topology still layers it correctly (it is a duplicate edge, not a cycle), but the simulation engine will reject it (E5). That consequence belongs to the idempotency D1 judgement.

Correction for the idempotency design, reported only: its E7 says a duplicate row "is a second propagation path" in the simulation. The engine actually raises `duplicate value_chain_link rows for A -> B` (E5), so a duplicate makes the simulation **fail** rather than double the effect. This strengthens that design's D1; its owner should correct the wording. Not edited here.

### D5 — Regression tests (recommended)

New file `tests/unit/value-chain-topology.test.ts`. Fixture: `new Database(":memory:")` with a `value_chain_link` table carrying `id, project_id, from_industry_id, to_industry_id, direction (CHECK upstream|downstream), elasticity, pass_through_rate`, no FKs, so the test needs no migrations, no `md_industry` rows and no file DB under `db/data/`. Industry ids are plain strings.

| Test | Input | Expected |
|---|---|---|
| empty project | none | `layers: []`, `links: []`, `nodeCount: 0` |
| single edge | `A -> B` | `[{layer 0, [A]}, {layer 1, [B]}]`, `links.length 1`, `nodeCount 2` |
| `direction` ignored | `A -> B` with `upstream` | same layers as the single edge; `links[0].direction === "upstream"` |
| chain | `A -> B`, `B -> C` | layers `[A]`, `[B]`, `[C]` |
| diamond | `A -> B`, `A -> C`, `B -> D`, `C -> D` | layers `[A]`, `[B, C]` (sorted), `[D]` |
| longest path wins | `A -> B`, `B -> C`, `A -> C` | `C` in layer 2, not 1 |
| duplicate edge | `A -> B` twice (ids `L1`, `L2`) | layers `[A]`, `[B]`; `links.length 2`; `nodeCount 2` |
| true 2-cycle | `A -> B`, `B -> A` | throws `/cycle detected .*\(2 unresolved nodes\)/` |
| true 3-cycle | `A -> B`, `B -> C`, `C -> A` | throws, `(3 unresolved nodes)` |
| fed cycle (second defect) | `A -> B`, `A -> C`, `B -> C`, `C -> B` | throws, `(2 unresolved nodes)` |
| project isolation | `P1: A -> B`, `P2: B -> A` | `P1` resolves to `[A]`, `[B]` (P2's reverse edge is not a cycle for P1) |
| links order | rows inserted out of id order | `links` sorted by `id` (current `ORDER BY id`) |

The first five acyclic rows and the fed cycle fail on `f041385d` and pass with D2 + D3, which proves the tests guard both defects. No route-level test is added: the route is unchanged and has no logic beyond the try/catch.

### D6 — The API and UI contract does not change (recommended)

- Success: `200 { data: { layers: [{ layer, industryIds[] }], links: ChainLinkRow[], nodeCount }, meta: { layer_count } }`: same shape, now actually returned for projects with links.
- Failure: `400 topology_failed` with the same message text, now only for real cycles.
- `ChainTopology` and `ChainLinkRow` types are unchanged; `openapi.yaml` needs no change.
- UI: no screen consumes the route (E10); nothing to change.
- Doc drift, fixed in the same change (doc only, one line): `docs/architecture/api-spec.md:189` says the cycle error is `400 topology_cycle`; the code and both locale files say `topology_failed`. Recommended: the doc follows the code. Rejected: renaming the code to `topology_cycle`, which would be a contract change for any client and would need a locale migration.

## Accessibility

Workspace ADR-0065 Accessibility section (cited from `docs/governance/agents/execution-plan-templates.md` §5.1; the project's own `docs/adr/0065` is a different ADR).

No UI change is expected. No component, label, focus order, live region or colour changes; no screen calls the topology route. The only user-visible effect is indirect: a future consumer of the route receives layers instead of an error. Verification: none needed beyond confirming the proxy-chain screen is unchanged (Preview Verification step 5).

## Preview Verification

Workspace ADR-0070 (Preview Verification note; the project's own `docs/adr/0070`, MCP enforcement point, is a different ADR).

The change has no rendered surface, so verification means calling the real route in a real browser session against **throwaway data**. No production data, no dev DB writes, and port 7749 is never touched.

- **Instance**: a separate dev server on a free port (for example 7758, so a running dev server on 7748 is left alone), started with `CO_NEWBIZ_DB_PATH=<tmp>/co-newbiz-topology-preview.sqlite` and `CO_NEWBIZ_BOOTSTRAP_MIGRATIONS=auto` so the throwaway file is migrated at boot. Seed one analyst user, one project and three `md_industry` rows (A, B, C) with a short script against that path, using the same helpers as `tests/unit/value-chain-link.test.ts` (`createUser`, `promoteOpportunity`). Delete the file afterwards.
- **Driver**: Playwright browser tools (openchrome if unavailable); log in as the seeded analyst.

Steps:

1. **One link.** Register `A -> B` (Downstream propagation) through the proxy-chain screen's link form. Then `browser_evaluate`: `fetch('/api/projects/<id>/value-chain/topology').then(r => r.json())`. Expected: HTTP 200, `data.layers = [{layer:0, industryIds:[A]}, {layer:1, industryIds:[B]}]`, `data.nodeCount = 2`, `meta.layer_count = 2`. Before the fix the same call returns 400 `topology_failed`; record both for the PR.
2. **Chain.** Register `B -> C`. Expected: three layers `[A]`, `[B]`, `[C]`.
3. **Upstream label.** Register `A -> C` with "Upstream propagation". Expected: still three layers, `C` stays in layer 2 (longest path), `links` shows the `upstream` row as stored.
4. **True cycle.** Register `C -> A`. Expected: HTTP 400, `error: "topology_failed"`, message `... cycle detected among industries (3 unresolved nodes) ...`.
5. **No UI regression.** Reload `/projects/<id>/proxy-chain` at 1280x800 and 375x812: the link table lists the four rows; the browser console shows no new errors.

A fetch-stubbed browser run is not useful here: no screen renders the topology, so stubbing the response would only test the stub. Calling the route handler directly with a fabricated request is also not recommended, because it skips authentication and membership. The throwaway instance is the verification path; the D5 unit tests are the second line.

Evidence for the PR body: the JSON excerpts of steps 1-4 (before and after for step 1), the two screenshots of step 5, and the unit test output.

## Human-decision boundary

No decision surface is touched. The topology is a read-only view of human-judged links; this fix changes no stored data, no grade and no recommendation. A cycle stays an error a person must resolve.

## Acceptance criteria

1. Every D5 test passes; the acyclic tests and the fed-cycle test fail on `f041385d` (shown in the PR).
2. `GET /api/projects/[id]/value-chain/topology` returns 200 with correct layers for a project with an acyclic chain (Preview Verification steps 1-3) and 400 `topology_failed` for a cycle (step 4).
3. Response shape, types, route file and `openapi.yaml` unchanged; `api-spec.md:189` says `topology_failed`.
4. `bun scripts/audit.ts` and the unit suite pass.

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Real projects hold cyclic link sets that were hidden because every project failed anyway; after the fix they still fail, now correctly | Unknown (production not checked) | Expected behaviour; the message tells the analyst to fix the rows. Optional follow-up: name the stuck industries (D3). |
| `direction` later gets an orientation meaning, and layers built from raw `from -> to` are then wrong for `upstream` rows | Low (no reader uses it today) | D1 caveat; same judgement as the idempotency D1, owners `data-architect` and `quant-methodologist`. |
| A future screen relies on duplicates being collapsed | Low | D4 documents the as-stored behaviour; the write path (idempotency D1) prevents new duplicates. |
| Branch conflict with the idempotency PR (both touch `value_chain_link` code paths) | Low | Disjoint files: this change touches only the resolver, a new test file and one api-spec line. Sequential branch rule still applies at `/sync`. |

## What needs explicit user approval

1. **D1** — the topology ignores `direction` (recommended), with the caveat that the meaning of `direction` is an open judgement shared with the idempotency design's D1.
2. **D4** — duplicate edges tolerated and shown as stored (recommended) rather than rejected.
3. **Scope add from the second defect (D3)** — the approved bug fix grows by the cycle-check correction, without which the fix would accept some cycles. Recommended to include.

D2, D5 and D6 follow directly from the approved fix and need no separate choice.

## Files touched (implementation, not this design)

- `db/lib/value-chain-topology.ts` (lines 42-74; D2, D3)
- `tests/unit/value-chain-topology.test.ts` (new; D5)
- `docs/architecture/api-spec.md` (line 189; D6)
- `CHANGELOG.md` via `/sync`

## Review notes (platform-lead)

- **Verified**: both defects reproduced against throwaway in-memory DBs; the D2 + D3 patch run against every case in this document in a scratch copy; the single caller (trail, depth all); no UI or MCP consumer; no existing test; the Python engine's direction-free, resolved-count Kahn pass and its duplicate rejection; the schema columns in 0011 and 0033; the route's error mapping and the api-spec drift.
- **Could not verify**: whether any production or dev project currently holds links or cycles (no DB opened, by instruction); the intended meaning of `direction` beyond the UI labels and the skill text.
- **Needs judgement**: D1 caveat (`data-architect`, `quant-methodologist`); D4 (user).
- **Surfaces examined**: DB (migrations 0011, 0033; the resolver), API (topology route, envelope use, api-spec, openapi), UI (proxy-chain page and its locale labels), engine (`python/structure_sim.py`, `db/lib/structure-simulation.ts:203-206`), MCP (`stage-tools.ts`). **Not examined**: ops (`docker-compose.yml`, deploy scripts), which this change does not touch; `db/lib/snapshot-filler.ts` beyond the link query it runs, since it does not use the topology.
- Noticed, out of scope: the cross-project proxy graph (`value-chain-graph/route.ts:56-70`) has the same "layered before resolved" pattern. It tolerates cycles by design, so its effect is only that a fed cycle's nodes get a provisional layer instead of the last layer; cosmetic, not fixed here.
