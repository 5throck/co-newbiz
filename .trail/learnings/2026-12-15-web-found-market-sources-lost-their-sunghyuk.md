---
title: Web-found market sources lost their CAGR because models return it as a percent while the bound expects a fraction
author: SungHyuk
date: 2026-12-15
branch: main
cost: { minutes: 3, tokens: 13791 }
id: l-75006d90
scope: repo
status: active
src: agent
touches:
  - app/web-next/lib/market-sizing-pipeline.ts
---

## Decided
S1 anchor runs ended all_ineligible although the fetched page stated size, year and CAGR. CAGR is an optional numeric field (optionalNumeric ["cagr"]) bounded as a fraction (max 0.99). Models copy "4.6% CAGR" as 4.6, so the value was silently dropped; a non-2026 candidate then cannot be projected and is skipped as reverse_projection_impossible. Fix: rescale values in (0.99, 99] to a fraction for the cagr field only, and tell the extractor to prefer an explicitly stated 2026 value and always include cagr.

## Tried and ruled out
- Adding "cagr" to numericFields: wrong, it would reject every item without a CAGR.
- Fetch/robots failure: pages fetch fine.
- The "market market size 2026" query bug: real, fixed earlier the same day, not the cause of later failures.

## Watch out
- A bare 0.5 meant as 0.5% reads as 50%.
- User-supplied URLs only enter selection as market_external_reference rows with captured_from=user; extra search queries are not fetched as sources.

In the code: app/web-next/lib/market-sizing-pipeline.ts (cagrAsFraction, EXCERPT_VALUE_BOUNDS, anchorExtraInstruction), lib/market-pinning.ts selectPrimarySource; tests/unit/s1-web-anchor-cagr-carry.test.ts.
