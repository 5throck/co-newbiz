---
title: "S1 CAGR period guard — a one-year growth rate is never stored as a source's stated CAGR"
status: approved
spec: 2026-12-16-s1-cagr-period-guard
date: 2026-12-16
last_updated: 2026-12-16
related: docs/adr/0228-s1-external-cagr-null-and-precision.md, docs/designs/2026-12-15-s1-external-cagr-null-precision-design.md, docs/designs/2026-12-15-s1-web-anchor-cagr-carry-design.md, app/web-next/lib/cagr-period-guard.ts, app/web-next/lib/market-sizing-pipeline.ts, tests/unit/s1-cagr-period-guard.test.ts
---

# S1 CAGR period guard

- **Scope**: pipeline library only (one new pure module, one validation hook, three registry prompt sentences, one warning code). No schema change, no API change, no UI change, no new route.
- **Design Gate / ADR**: no ADR is required. The ADR triggers (DB schema, auth, MCP tool scope) are not touched, and ADR-0228 semantics (`stated` / `implied` / `none`) are reused unchanged. The new warning code extends the existing `ConsistencyWarning` union additively inside the already-versioned payload `consistency.warnings`.

## 1. Problem (drone analysis, version 16, verified on the dev DB)

The web anchor extraction took the quote "It will grow from $44.32 billion in 2025 to $53.45 billion in 2026 at a compound annual growth rate (CAGR) of 20.6%" from a Research and Markets report page. 20.6% is the one-year 2025-to-2026 growth, but it was stored as the source's CAGR (`selectedPrimary.raw.cagr = 0.206`) and shown as the top-down consensus "CAGR 20.6% (stated)". No future-year forecast was captured, so the bottom-up versus top-down comparison used a wrong stated rate. The user reports the report's forecast-period CAGR as 20.3%; this could not be verified (the report page was not fetchable and the web reader quota is exhausted), so the guard is built from the quote alone and does not depend on that number.

## 2. Decisions

| # | Decision | Summary |
|---|---|---|
| D-1 | Drop only what is provable | `guardCagrPeriod` locates the CAGR figure in the quote (or snippet) and judges the year range nearest to it (within 160 characters). A one-year span (`from X in 2025 to Y in 2026`) is dropped; a span of two or more years (`2026-2030`, `2026-30`, `between 2026 and 2031`, `from 2026 to 2030`) is kept; no located range is `unknown` and kept as extracted. The guard never invents a period or a value. |
| D-2 | Item-year fallback | When the text names no period and the item carries both `year` (base) and `target_year` exactly one year apart (forecast extraction), the CAGR is dropped with `source: "item_years"`. Text evidence always wins over the fallback. |
| D-3 | Drop the CAGR, keep the size | The item stays accepted with its size; `values.cagr` is omitted and `ExcerptGroundedItem.cagrPeriodDrop` records `{code, droppedCagrPct, fromYear, toYear, source}`. The hook runs after `cagrAsFraction`, so percent-notation values (20.6) are normalised first and guarded identically. |
| D-4 | Typed warning, no stated claim | The pipeline emits `ConsistencyWarning { code: "cagr_single_year_period", section: "consistency" }` for a dropped CAGR on the selected primary (anchor) and for dropped forecast items. With no stated CAGR the existing step-5 rule yields `topDownFrac = twoPointImplied` (basis `implied`) when a future size exists, otherwise `not_entered` (basis none), so the consensus never claims `stated` for a one-year rate (ADR-0228 semantics). |
| D-5 | Prompt alignment | The CAGR-period rules (prefer the multi-year forecast-period CAGR and a target-year size; never report a one-year growth as `cagr`; leave `cagr` out when its period is not stated) live in the prompt registry, not in code: the `# Task` section of `s1.search_excerpt_extract` in `app/web-next/prompts/prompts.json` (regenerated into `prompts.generated.ts` / `pm-catalog.generated.ts`). Both the anchor and the primary-forecast extraction calls use that registered system prompt (`extractFromExcerpts`, `promptKey: "s1.search_excerpt_extract"`), so the single entry covers them and no inline instruction text was added to `market-sizing-pipeline.ts` (no prompt text in code). The deterministic guard is the enforcement; the prompt only reduces how often it fires. |

## 3. Limits

- A one-year rate whose quote shows no year range stays `unknown` and is accepted; the guard cannot prove it. The registered prompt rules are the only defence there.
- The warning renders through the generic code fallback in the warning chips; a localised label is a follow-up UI catalog entry (not done here, to keep this change out of the UI).
- Existing stored versions are immutable (ADR-0005): the drone version 16 keeps its 20.6% until the analysis is rerun.

## 4. Tests

`tests/unit/s1-cagr-period-guard.test.ts`: the exact Research and Markets quote (CAGR dropped, size kept, drop recorded), percent notation through `cagrAsFraction`, a legitimate `CAGR of 20.3% from 2026 to 2030` still accepted, unknown period kept, item-year fallback, and the downstream `implied` / `none` basis from `effectiveReferenceCagr`.
