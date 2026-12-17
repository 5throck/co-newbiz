---
title: Match contract IRR goal comparisons to the cash-flow screen
author: SungHyuk
date: 2026-12-17
branch: main
id: l-91329623
scope: repo
status: active
src: agent
touches:
  - ".agents/skills/talent-pipeline-planning/SKILL.md"
  - ".agents/skills/wacc-input-session/SKILL.md"
  - ".gemini/skills/talent-pipeline-planning/SKILL.md"
  - ".gemini/skills/wacc-input-session/SKILL.md"
  - ".hermes/skills/talent-pipeline-planning/SKILL.md"
  - ".hermes/skills/wacc-input-session/SKILL.md"
  - "app/web-next/app/api/opportunities/[id]/target-scope/route.ts"
  - "app/web-next/app/api/projects/[id]/business-case/bep/route.ts"
  - "app/web-next/app/api/projects/[id]/business-case/params/route.ts"
  - "app/web-next/app/api/projects/[id]/business-case/route.ts"
---

## Decided
The S8 scenario comparison needs a goal result for each visible case. In Greenfield market-forward cases with an active contract schedule, evaluate the IRR goal with the same deterministic cash-flow IRR as the break-even screen and identify that basis.

## Tried and ruled out
Restoring only the lost per-case evaluator loop would use simulation p50 IRR, which can substantially differ from the contract break-even IRR shown for the same scenario.

## Watch out
In the code: `evaluateTargetsForCase` accepts the IRR from `deterministicCaseYearTable` for this comparison. The GET in `app/web-next/app/api/projects/[id]/business-case/route.ts` returned a goal count after its population loop disappeared, so an applied goal could appear with no attainment table. Preserve each scenario's own p50 for the other applicable comparisons and leave adoption and gate criteria on their existing basis.
