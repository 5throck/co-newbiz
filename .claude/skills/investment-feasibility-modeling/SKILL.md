---
name: investment-feasibility-modeling
scope: co-newbiz
description: >
  Assembles the confirmed WACC/hurdle IRR, normalized EBITDA, growth
  projection, and site/incentive costs into the project's investment
  feasibility model (NPV, IRR, payback) — the synthesis point for
  `wacc-input-session`, `quality-of-earnings`, `growth-projection-modeling`,
  and `regional-incentive-sourcing`'s outputs.

  Use when: "investment feasibility model", "NPV IRR calculation",
  "feasibility financial model".
version: 1.5.0
last_reviewed: 2026-12-17
status: active
owner: valuation-agent
prerequisites:
  - wacc-input-session
  - growth-projection-modeling
metadata:
  type: domain
  triggers:
    - investment feasibility model
    - NPV IRR calculation
    - feasibility financial model

  procedure_keys:
    - brownfield-fs
    - brownfield-fs-comparative
    - greenfield-fs
    - greenfield-capability-assessment
    - deal-structuring
    - greenfield-screening
    - brownfield-screening
relates_to:
  - skill: monte-carlo-simulation
    type: follows
  - skill: investment-vehicle-structuring
    type: composes_with
  - skill: scenario-planning
    type: composes_with
  - skill: peer-benchmarking
    type: composes_with
  - skill: proxy-industry-chain
    type: composes_with
  - skill: unit-conversion-calibration
    type: composes_with
  - skill: stage-gate-governance
    type: composes_with
  - skill: debt-and-contingent-liability-simulation
    type: composes_with
  - skill: financing-plan-review
    type: composes_with
  - skill: wacc-input-session
    type: composes_with
---

## Context

This is a synthesis skill, like `pmi-planning` — it does not re-derive its
inputs, it assembles already-produced, already-validated figures into one
model. Using an unconfirmed WACC, an un-normalized EBITDA, or an
un-anchored growth projection here defeats the point of each upstream
skill's own discipline.

**Role boundary (finance trio, owner decision 2026-10-28)**: `financial-analyst` owns historical analysis, quality-of-earnings, financial-ratio peer comparison and the growth-projection ASSUMPTIONS with their evidence; `valuation-agent` computes DCF/NPV/IRR/DSCR from those assumptions, value-multiple (EV/Revenue) bands and simulation; `financing-agent` owns the funding structure and an independent covenant-headroom check of valuation's plan under downside. None of the three recommends the investment decision.

## When to Use

- Building or updating the core financial feasibility model for one analysis
  subject — the project (greenfield) or each shortlisted target of a
  brownfield project (flow.spec S8 `subjectScope`, ADR-0143)
- FS gate, where a complete model is a mandatory deliverable

## Execution Steps

1. **Pull confirmed inputs**: WACC/hurdle IRR (`wacc-input-session`,
   `kind='user'`), normalized EBITDA (`quality-of-earnings`, Brown Field
   only), anchored growth projection (`growth-projection-modeling`),
   site/incentive costs (`regional-incentive-sourcing`, Green Field only)
2. **Build the cash-flow projection** from these inputs over the
   modeling horizon
3. **Compute NPV, IRR, and payback period** at the confirmed discount rate
4. **Sensitize the result** against the key uncertain inputs (feeds
   `scenario-planning` and `monte-carlo-simulation` rather than presenting
   a single point estimate as if it were certain)
5. **Confirm the model reflects any Kill-Criteria-adjacent finding**: a
   growth projection that required risk-officer sign-off, a covenant-breach
   result from `debt-and-contingent-liability-simulation` — the model
   should not silently use a rosier assumption than what actually cleared review

### S8 automation commands (read-only)

These commands are decision support; they never record adoption or a gate verdict.

- `bun scripts/co-newbiz/s8-compare.ts --project <id> --growth 0.094,0.128,0.179` — deterministic NPV/IRR/discounted payback by explicit growth, tax rows, working capital and S5 pin staleness.
- Add `--sensitivity` for common-seed p05 decomposition (base vs growth dispersion fixed vs FX fixed), `--breakeven` for p05=0 thresholds (growth mean, growth dispersion, capture rate, S5 opex reduction, Y5 utilization), `--reconcile` to compare the latest persisted scenario rows with a current-input recomputation, and `--iterations N` to re-check the same seed at another sample size (for example 2,000 and 100,000).
- `bun scripts/co-newbiz/wacc-tax-check.ts --project <id>` — checks WACC/hurdle confirmation, CAPM component re-derivation differences, Korean statutory tax-bracket agreement with the S8 model bands and the WACC tax-shield rate component.
- `bun scripts/co-newbiz/staleness-report.ts --project <id>` — reports S2 entry-market chain hash/mirror consistency, S5 pin staleness and S8 persisted-scenario reconciliation.
- `bun scripts/co-newbiz/execution-brief.ts --project <id>` — renders an explicitly-marked execution-brief draft from database facts; a person reviews and records any decision.

### Modeling discipline carried from comparable feasibility reviews

- **Units**: confirm every benchmark's unit before converting (area vs volume, monthly vs annual, gross vs net, currency). A volume-based quote read as an area-based one silently distorts CAPEX several-fold; never mix currency bases.
- **Periods**: the analysis or hold period is not the depreciation life or loan tenor. Use realistic depreciation, amortization and loan periods; where the case has an exit, add exit value at the end of the hold period and deduct outstanding debt in equity cash flow. Fully amortizing inside a short hold fabricates losses.
- **IRR and magnitude**: a cash-flow series with no sign change has no IRR — report `n/a`, never 0% or a fabricated number. Check CAPEX/revenue multiples, implied yield and leverage against the asset class; ratio-type risk formulas use relative change from the deal-time baseline, not an absolute ratio between differently scaled benchmarks.
- **Single source of truth**: model results, sensitivity/break-even output and report figures come from one exported snapshot/JSON. Keep the recompute command next to the deliverable and re-run `s8-compare.ts --reconcile` after any input change.
- **Materiality evidence**: a "not material" or "not applicable" risk verdict needs the same source-backed search as a material finding, written in this case's own terms; state what was checked. Never carry a prior engagement's findings, examples or vocabulary over as evidence, and treat national averages as context rather than a substitute for location/asset-specific evidence.
- **Alternatives**: compare at least two realistic variants, sites or targets when a meaningful alternative exists. If only one track is modelled, state why the alternative is not decision-relevant.

## Output Format

- Feasibility model: NPV, IRR, payback, with every input traceable back to
  its confirming skill

## Related Skills

- `wacc-input-session`, `quality-of-earnings`, `growth-projection-modeling` — the confirmed inputs
- `scenario-planning`, `monte-carlo-simulation` — the uncertainty analysis this model feeds
