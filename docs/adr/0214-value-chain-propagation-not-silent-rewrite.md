---
lang: en
---

# ADR-0214: Value-chain propagation — a correction raises an item, a person starts the update

- Status: Accepted (2026-12-13, from the user's chat approval of the design of record on 2026-12-12); implementation complete in PR #1137 (review fixes in the same PR)
- Date: 2026-12-13
- Deciders: workspace owner (human decision, chat approval of the S1 consistency design, 2026-12-12); New Business Review Lead (PM, ADR approval)
- Reviewers: platform-lead (ADR, technical review); quant-methodologist (design); data-architect (table, keys and constraints); dba (migration and production check); backend-engineer, frontend-engineer (implementation); risk-officer (numeric and QA review, PR #1137)
- Design of record: `docs/designs/2026-12-12-s1-consistency-design.md` §6.3 (spec `2026-12-12-s1-consistency-design`); decision records `DEC-20261212-06` (design in full) and the §10.5/§10.6 rulings recorded with the implementation
- Related: ADR-0005 (run versioning), ADR-0012 (audit log append-only), ADR-0014 (migration discipline), ADR-0017 (automatic re-analysis and bidirectional notification — narrowed here for this surface), ADR-0025 (value-chain vs proxy coefficients), ADR-0053 (human gate decisions), ADR-0092 (S1 market-sizing schema), ADR-0126 (chain direction to the `proxy_link` bridge), ADR-0131 (rerun protects the prior version), ADR-0190 (notification delivery), ADR-0211 (generated `schema.prisma`), ADR-0212 (S1 consistency, decision 5 — the principle this record implements)
- ADR trigger: notification policy change — the record narrows ADR-0017's automatic re-analysis for the S1 value-chain surface, and adds one table (`market_sizing_propagation`)

## Context

An S1 market-sizing analysis stores a versioned matrix per industry. Two adjacent industries are linked in the value-chain graph (`proxy_link`), and one industry's stored numbers reach the other: when the origin industry is the analysed industry's **customer** (a forward link, `전방`/`전전방`), its anchor total and cell growth rates are read into that industry's step-2/3/4 prompt context and its structure-tab sensitivity — so a change at the origin makes the neighbour's stored conclusion out of date. When the origin is the analysed industry's **supplier** (a backward link, `후방`/`후후방`), no stored value flows between them at all.

ADR-0017 sets a general policy of automatic re-analysis on external change. Applied literally here, that policy would let industry A's correction silently rewrite industry B's stored version — B's owner would open a report that no longer matches the version a decision was recorded against (ADR-0005), with no record of who moved it or why. Applied the other way round — no signal at all — B's owner is left with a stale conclusion and no way to learn that the ground under it moved.

ADR-0212 decision 5 settled the principle: the update is started by a person. What it did not fix is the mechanism a person actually acts on — what is created, when, by whom, in which transaction, what the two directions mean, and what closes the loop. This record fixes that mechanism.

## Decision

1. **A correction never rewrites a neighbouring industry's stored version.** Industry A's correction writes a version of A's own analysis and raises items for the industries the change can reach. No other industry's matrix is written, re-derived or re-versioned by A's correction. The write boundary is per industry, and it is the same boundary a human owner already had.
2. **The reach is the value-chain graph, depth 1 and 2, read from `proxy_link` active links only.** The origin's active links are read both ways (a hop-1 row is depth 1; a direct `전전방`/`후후방` row is depth 2), then the depth-1 neighbours' hop-1 links for the neighbours-of-neighbours that **continue the chain direction** — when the origin is that neighbour's customer, the neighbour's suppliers; when it is the supplier, its customers. Two flat reads. No recursion. Same-direction siblings are not part of the origin's chain and receive no item. Depth caps at 2, which is the maximum hop distance the graph itself carries, so item creation always terminates. The origin industry never receives an item about itself, and one origin change creates at most "neighbours + neighbours' neighbours" items.
3. **Direction decides the item's character, and it is derived from the relation, not stored twice:**
   - origin is that industry's **customer** → the item is **action needed** (`반영 필요`): the numbers feed the industry's prompt context and sensitivity, so it should be re-analysed against the corrected origin.
   - origin is that industry's **supplier** → the item is a **reference** notice (`참고`): no value flows, so no re-analysis is recommended. It still exists, and it can still be dismissed — a notice with no dismiss path is not a notice.
4. **Item creation happens inside the correction's own transaction, with no model call.** The items and the new version commit together or not at all, and no LLM call sits in the path: the propagation decision is deterministic graph arithmetic. `summary_json` carries the three before → after values a person needs to judge the notice (anchor total, bottom-up CAGR, cell-weighted mean CAGR). One partial unique index enforces "one open item per industry per origin" in the database rather than in the writer's memory; two different origins are both legitimate and are tracked separately.
5. **A person starts the update; nothing is re-analysed automatically.** A re-analysis is started from the item's re-analysis action (the existing `/rerun` plus the item id) or from the batch reflection path. The item moves to `rerun_started` in the same transaction as the analysis state change. This record is the deliberate exception to ADR-0017 for this surface, in the same shape ADR-0212 already is: the scheduler does not decide that a neighbour's conclusion is stale.
6. **The chain closes on a successful re-analysis save, and records a failure.** When the neighbour's re-analysis stores a **new version**, the same transaction closes that industry's `rerun_started` items as `done` and — for depth-1 items only — creates the depth-2 items for that industry's neighbours, excluding the origin direction and skipping any industry that already holds an open item for the same root. A depth-2 industry has therefore already been notified when the origin was corrected; the intermediate re-analysis does not notify it twice. A failed re-analysis leaves the item at `rerun_started` with `last_error` recorded (ADR-0212 decision 2's stop path); it is never silently reopened and never silently closed.
7. **Dismissal is a person's act and carries a reason.** Dismissing an item requires a reason (`400` without one, `409` when it is already closed) and is audited. A closed item stays visible to its owner as applied or dismissed with that reason — a notice that vanishes on closure teaches nobody anything, and with no delete path a reader can still reconstruct why B's version moved or did not.
8. **The gap between the origin's change and the neighbour's re-analysis is shown as an estimate, not a claim.** Whether the change crosses the exclusion noise band for the neighbour can only be known after the neighbour is re-run, so the notice marks it as an estimate with the wording that says so. The system does not predict a number it cannot compute.

## Consequences

- **One additive table** (`market_sizing_propagation`, migration `0208`), with the design's column list, `depth`↔`relation` consistency CHECKs, dismissal/settlement CHECKs, four indexes and the partial unique index; `schema.prisma` is regenerated in the same change (ADR-0211). No existing table, column or version is altered — B's stored matrix is exactly what it was.
- **The notification surface is the product, not a side effect.** The S1 list gains a chip per analysis (amber action-needed, grey reference) whose tooltip carries the origin, depth and before → after values; the report gains a panel with the value owner, the changed values, relation and depth, the state, and the reflect/dismiss actions. A state the owner cannot see is a state the owner cannot act on.
- **Audit stays complete** (ADR-0012): item dismissal and the `/rerun` state change are audited, and the correction's own audit row is unchanged (`market_sizing_analysis.correct`).
- **The item is a pointer, never a copy of the verdict.** Closing means "the neighbour has a new stored version", not "the neighbour's conclusion now agrees with the origin's" — agreement is the neighbour's own analysis to reach.
- **The engine stays off the scheduler** (ADR-0017 narrowed): no propagation-driven job is created without a person's action. The batch reflection path is still a person's action, taken once for several items.
- **Out of scope and stated at implementation:** items for a linked industry that has no analysis row, `seed`-triggered items, batch reflection's job-status screen, handler conditional locking and idempotent retry, batch caps, and LLM 429 handling.

## Alternatives rejected

- **Cascade the re-analysis automatically from A's correction.** Rejects ADR-0005's version discipline and the human-ownership boundary: B's stored version would change without B's owner, and a downstream decision could be recorded against a version nobody chose.
- **Notify every industry within two hops regardless of direction.** Makes a supplier-direction notice indistinguishable from an action-needed one, so owners learn to ignore both — the reference notice has no value flowing and must be able to say so.
- **Notify only depth 1.** A depth-2 industry would learn about a change that reaches it only after the intermediate industry re-analyses, which may never happen; ADR-0212 decision 5 fixes the reach at two hops.
- **Create items in a follow-up job or model call.** A save that succeeds while its notices fail leaves the graph silently inconsistent, and a model in the path makes a deterministic graph read non-reproducible.
- **Store the direction on the item.** It is derivable from the relation; a second copy is a second thing to keep true.

## Acceptance record

The design of record was approved by the user by chat on **2026-12-12** (`DEC-20261212-06`, decisions 1–5 including the propagation decision). The mechanism in this record is the one implemented in **PR #1137**, which also carries the numeric and QA review fixes (§10.5 and §10.6 of the design record each ruling); this record follows the implementation rather than preceding it, and its status is taken from that approval — no separate human decision was required for the record itself.

## Decision log

- 2026-12-12: the user approved the S1 consistency design in full, including decision 5's propagation principle.
- 2026-12-13: propagation and segment-reference reporting landed (PR #1137, migration `0208`); the two reviews' rulings are recorded in design §10.5/§10.6.
- 2026-12-13: this record written, so the mechanism has an ADR of its own rather than living only inside ADR-0212 decision 5 and the design's §6.3.
