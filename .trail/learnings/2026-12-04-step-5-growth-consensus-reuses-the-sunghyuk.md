---
title: Step 5 growth consensus reuses the step 5-B external forecast so both cite one source; removing a reference retires every active row
author: SungHyuk
date: 2026-12-04
branch: pr/20261202-034716-docs-memory-fix-5-verify-memory-format-v
id: l-219ef72a
scope: repo
status: active
src: agent
touches:
  - app/web-next/components/stages/market/CalibrationPanel.tsx
  - app/web-next/lib/market-calibration.ts
  - app/web-next/lib/market-sizing-pipeline.ts
  - scripts/co-newbiz/i18n-lint.baseline.json
  - tests/unit/external-reference-supersede.test.ts
  - tests/unit/market-growth-staleness.test.ts
  - tests/unit/s1-quota-rescue.test.ts
---

## Decided
- The S1 growth tab's consistency check (step 5) and the 2030 external-forecast gap (step 5-B) must cite the same source. When 5-B has a forecast, the step-5 top-down CAGR comes from it. A size-only forecast becomes an implied CAGR vs our 2026 anchor. The separate web/LLM consensus search runs only when there is no forecast at all.
- One effective external reference per industry: saving a new one chains the old ones (superseded_by), and removing one retires every active row for that industry.

## Tried and ruled out
- Retiring only the displayed row: older active rows (legacy duplicates, pipeline web_research/llm_prior saves) resurfaced, so the 2030 value never changed even after a rerun.

## Watch out
- The implied CAGR compares an external market definition with our anchor. The tolerance note and pendingInputs flag this, so don't present it as independent confirmation.

In the code: resolveTopDownConsensus `forecast` input and forecastConsensus block in app/web-next/lib/market-sizing-pipeline.ts; appendExternalReference / supersedeExternalReference in app/web-next/lib/market-calibration.ts. Web query bound per run is now 8 when a forecast exists (tests/unit/s1-quota-rescue.test.ts).
