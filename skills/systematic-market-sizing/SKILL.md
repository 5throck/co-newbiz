---
name: systematic-market-sizing
scope: co-newbiz
description: >
  Eight-step systematic market sizing and validation method, distilled from
  the hydraulic-breaker region×segment×scenario engagement (2026-08) and
  applied to every new market sizing task. Covers axis definition, anchor
  triangulation, region×segment allocation, scenario bands, bottom-up vs
  top-down consistency checking, first-party (company filing)
  cross-validation, a limitations register, and formal registration into the
  assumption registry.

  Use when: "market sizing", "TAM/SAM/SOM", "market matrix", "region×segment
  demand estimate", "market cross-validation against filings", "scenario
  bands for market size".
version: 1.6.0
last_reviewed: 2026-12-12
status: active
owner: market-intelligence-agent
prerequisites:
  - proxy-industry-chain
  - scenario-planning
metadata:
  procedure_keys:
    - brownfield-fs
    - greenfield-fs
  type: domain
  triggers:
    - market sizing
    - TAM SAM SOM
    - market matrix
    - region segment demand estimate
    - market cross-validation
    - scenario bands
relates_to:
  - skill: proxy-industry-chain
    type: follows
  - skill: scenario-planning
    type: composes_with
  - skill: evidence-ledger
    type: enables
---

## Context

This skill fixes the PROCEDURE that produced the co-newbiz hydraulic-breaker
market matrix so future sizings follow the same discipline instead of being
re-derived ad hoc. The deliverable of the procedure is always a frozen
research document (`docs/research/<topic>-<year>-<descriptor>.md`) whose
final tables are registered into the assumption registry — a sizing that
never reaches the registry is not finished.

## The Eight Steps (apply in order; document each in the research doc)

### Step 1 — Define the axes and the proxy structure
Fix the three axes up front: **region × end-use segment × scenario**. Choose
region groupings that match how data actually disaggregates (e.g. China
separated from APAC when China dominates unit volume). Identify the proxy
chain (per `proxy-industry-chain`) and note which hops are statistical vs
analytical — the statistical-hop count caps the chain grade (A/B/C) and that
grade caps every downstream conclusion.

**Chain-direction rule**: determine WHERE the industry sits in the value
chain — that decides which adjacent industries to analyze.
- Downstream / end-product industries analyze FORWARD industries (the
  direct customers and the customers' customers) to understand demand
  structure.
- Upstream (raw-material / components) industries analyze BACKWARD
  industries (the direct suppliers and the suppliers' suppliers) to
  understand supply and cost structure.
  Korean relation labels (jeonbang/jeonjeonbang vs hubang/huhubang) live in
  the matrix data and the glossary — not in this English file.
Record the position (upstream/midstream/downstream) and 3–5 adjacent
industries with relation labels; the qualitative opportunity/risk factors
must stay consistent with that direction.

### Step 2 — Anchor the total with triangulation, not a single source
Collect at least 2–3 independent vendor/analyst estimates of the baseline-year
total. Pick a rounded consensus anchor; **explicitly exclude outliers** and
record the exclusion. The anchor total is the one number all later
allocations must reconcile to.

**Deterministic outlier rule**: outlier exclusion MUST NOT rest on analyst or
LLM judgement alone. Compute the median of the source estimates; any source
deviating beyond 3× (or below ⅓ of) the median is mechanically excluded, with
the reason recorded on the source entry. The anchor total is then recomputed
as the mean of the REMAINING consensus sources — a total quoted by the
estimating party is never trusted, because it cannot be guaranteed to exclude
the outlier. Each source entry carries its methodology, source URL (when
known), and as-of date so a reviewer can re-check the exclusion decision.

**Same-source rule.** Two entries are one source when they share a URL, share a
label, or share a URL path or a label once years, editions and generic words
are dropped. The pipeline merges them before the median and the mean are
computed: a web-extracted entry wins over a model-recalled one, and within one
kind the earlier entry wins. The merged-out entry stays in the list as
excluded, with a note naming the entry it was merged into, so it casts no vote
in either calculation. Count sources after merging and outlier exclusion. When
fewer than two consensus sources remain, the step-2 summary carries a
single-source label meaning "one source in effect — not a cross-check": the
mean rests on one number (or on the fallback) and the anchor must not be
presented as multi-source. Read the merge notes before trusting a source
count — a merged-out entry can be a different report that shares a label or a
URL path, and that is a merge to reverse by hand in the research doc.

**Web grounding of the quantitative steps (v1.6.0).** Before it asks the model,
the pipeline searches the web in steps 2, 3, 4, 5 and 5-B. The priority for a
value is an analyst-recorded reference > a value extracted from an excerpt and
validated item by item against that excerpt > the model's prior knowledge > not
entered. A value that cannot be traced to an excerpt is discarded item by item.
By step:
- Step 2: validated size estimates (at most 3) join the model-recalled sources
  (at most 4) in one pool. Only the web-extracted entries carry a URL.
- Steps 3 and 4: excerpts are context for the prompt only (step 3: regional
  share; step 4: growth outlook). No value is taken from them and the cells
  carry no excerpt provenance.
- Steps 5 and 5-B: web extraction is tried only when no recorded reference
  applies. With no excerpts the model prior is used; when that is also
  unavailable, the consensus stays "not entered".
An unconfigured, failed or empty search yields no excerpts and the step runs on
the model prior as before — so a missing web trail is not evidence of absence.
What the analyst still checks: open the URL behind every web-extracted entry
before citing it; record the reference yourself when it must survive re-runs
(step 5-B); and treat an `llm-estimate` matrix as capped at Amber (step 7-A).

### Step 2-A — Demand pipeline tiering (when project-level demand is visible)
Where discrete future orders/projects can be identified (plant construction,
fleet procurement, licensing rounds), list them as a DEMAND PIPELINE with a
per-project confidence tier: Tier 1 = contracted/under construction, Tier 2 =
final approval/early contracting, Tier 3 = bidding/proposal, Tier 4 =
non-binding MOU/early review. Each entry names its source (URL); tier-N
(N>1) demand may only be treated as UPSIDE evidence, never folded into the
baseline anchor.

### Step 2-B — Regulatory environment comparison (when regulation gates demand)
Compare permitting/certification status across the jurisdictions that gate
demand (e.g. KR/US/EU/JP/CN). Mark each item `confirmedDirectly` ONLY when a
primary legal source was read; unconfirmed items are labelled indirect and
cannot be cited as legal conclusions (boundary: inference is disallowed for
regulatory conclusions — confirm against source texts).

### Step 3 — Allocate region weights and segment mix
Regional weights are model (LLM) estimates, not sourced data. The pipeline
offers web-search excerpts on regional share as background only and instructs
the model not to copy weights or mixes from them; no mechanical check enforces
that instruction, and when the search returns nothing the step runs without
that context. The nearest adjacent market with real disclosure (e.g.
construction-equipment regional splits for an attachments category) is the
comparison an analyst uses to verify the weights afterwards — it is not where
the weights come from.
Segment mix per region is a **qualitative allocation calibrated to the global
cross-check**, not a bottom-up sum — say so in the doc; do not present it as
sourced data. The "key adjustment applied" entry of each region must name its
basis in one sentence: which forward-demand industry's geography, which
calibration driver, or which excerpt it leans on. When the model returns no
rationale, the cell is labelled "rationale not provided" and the weight stays
flagged as unverified — record that fact as it is; do not substitute a
placeholder that reads like a basis. Only a missing rationale is detected: a
rationale that is present is a claim to check, not a source. Never present
such a weight as disclosed-market evidence.

### Step 4 — Differentiate CAGRs by region×segment; set scenario bands
One CAGR per region×segment cell, not one global rate. Scenario bands
(down/base/up) follow one documented band shape around base unless specific
cells have **documented disagreement between source classes** — those get an
explicit wider override band, and the disagreement is the first item to
resolve if better data arrives.

Scenarios are applied REGION-RESOLVED, never as a single global CAGR: each
region's down/base/up 2030 projection compounds its own cell CAGRs (4-year
compound from the baseline), and the global roll-up per scenario is the sum
of those regional projections. A global-rate shortcut would erase the
regional character the matrix exists to capture.

**Degenerate-tie and fallback check.** After the cells are computed, the
pipeline flags two kinds of region and records them without repairing them:
regions whose stored baselines and CAGRs are identical in every cell (a
degenerate tie — the rows carry no regional information), and regions where
the model left any cell out and the uniform-baseline or default 0.05 CAGR
fallback filled it. The step-4 summary names the flagged regions and adds a
pending input for them. The values are never spread or jittered to break a
tie; the marker reports a fact, it does not fix it. Check before the matrix is
frozen: enter real estimates for every flagged region, and record the entry in
the limitations list (step 7). A flagged region is a mandatory pending input,
not a cosmetic marker.

### Step 4-A — Track year-by-year market share (separate report section)
Between growth rates (step 4) and verification (step 5), present the market
structure's evolution OVER TIME as its own report section: compound each
cell's base CAGR year by year and show region shares and sizes for every
year of the horizon (stacked area of shares, stacked bars of sizes, and a
per-year share table with the global total row). This makes structural
shifts (which region gains / loses share, and when) visible instead of
collapsing the horizon to a single end-year delta.

### Step 5 — Run the bottom-up vs top-down consistency check
Roll the matrix up to an implied global CAGR and compare against the top-down
consensus rate. Retrieve the consensus rate from public market-research
outlook; if none is obtainable, record the comparison as NOT AVAILABLE rather
than defaulting to zero. Within tolerance → it is an **internal consistency
check only**; both sides ultimately trace to the same class of vendor reports, so
it must NOT be described as independent confirmation. Outside tolerance →
stop and reconcile the allocation before proceeding.

### Step 5-B — External forecast gap analysis (when a future estimate exists)
Our projections are CAGR extrapolations of historical drivers. When a PUBLIC
future estimate for the industry can be obtained (vendor forecast for a
target year), compare it against our extrapolation for the same year:
record the external source, target-year size, and implied CAGR; compute our
size and the gap %. If the two diverge, the historical drivers alone do not
explain the future — analyze WHICH factors close the gap (new or
strengthened drivers: demand triggers, regulation, technology shifts,
substitutes) and record them as `newDrivers` alongside the gap analysis.
If no external forecast is obtainable, keep the CAGR extrapolation as-is —
never invent one. The gap analysis feeds S2 (opportunity discovery) as market insight:
opportunity growth-rate and attractiveness scoring should use the
gap-aware driver view, not the naive extrapolation.

**Recorded reference preference (v1.2.0).** An analyst-recorded external
reference (source label + external CAGR %) takes precedence over the model's
prior knowledge and is reused verbatim on every re-run; a prior-based forecast
is persisted once (`llm_prior`) so later runs stop re-rolling it.

**Calibration trigger (≥20% relative CAGR gap).** When
`|our CAGR − external CAGR| / external CAGR ≥ 20%`, run Step 5-C: attribute
the gap to 2–5 named drivers with a numeric estimated CAGR contribution
(percentage points) and rationale, and store them as PROPOSALS. A person
accepts or dismisses each proposal; accepted drivers plus the recorded
reference and the previous gap are injected as constraints into the next
re-run's anchor/CAGR steps, so successive versions converge instead of
repeating. The version payload records `calibration {gapPct, previousGapPct,
appliedDrivers}` — report the gap trend across versions. Acceptance is a
person's action; the pipeline never applies a driver adjustment by itself.

### Re-analysis and versioning
An analysis is a versioned artifact, never a one-shot. Re-run the pipeline
(a new append-only version) when: the previous run FAILED mid-pipeline, the
analysis date goes stale (default guidance: >90 days), or a better source
arrives. Every re-run lands `version N+1` with a changelog line; prior
versions are preserved so decisions can cite the exact version they relied
on. Freezing + registry registration (step 8) applies to the version an
analyst has confirmed — unconfirmed pipeline output stays flagged as
`llm-estimate` and must not be cited as verified.

### Step 6 — Cross-validate against first-party company sources
Go to the actual annual reports / interim reports / filings of listed players
in the category. Validate each matrix claim that CAN be validated
(direction of segment growth, regional market rankings, M&A signaling segment
importance) with quoted language. Then **explicitly list what could NOT be
validated** — when a category is bundled inside larger reporting units
(attachments within a tools division, a brand within a parent's equipment
revenue), region×segment revenue is structurally unavailable from public
filings; record this as a structural disclosure limit, not a search gap, and
name the paid sources (e.g. Off-Highway Research, KHL Yellow Table) that
would close it.

### Step 7 — Register the limitations
The research doc carries a numbered "Known Limitations" section. Each
judgmental calibration, source disagreement, and non-extrapolatable signal
(e.g. a low-base rebound) gets its own numbered entry. Re-state the chain
grade cap so no consumer of the matrix presents it above its confidence.

### Step 7-A — Confidence and risk attachments (always)
Every sizing carries four structured attachments so consumers can see how much
of the matrix is verified:
- **Verification ledger** — each matrix claim mapped to confirmed /
  needs-judgement / could-NOT-verify. Silence is never read as approval:
  unverified claims stay explicitly labelled, and the "could not verify"
  entries must be declared, not dropped.
- **Kill criteria proposals** — the assumptions whose collapse invalidates
  the analysis (with numeric thresholds and severity). These are PROPOSALS
  for analyst review, not automatic verdicts.
- **Per-section confidence grades** (A/B/B-/C/C-/D) — one grade per section,
  not one for the whole matrix; the grade basis (LLM estimate vs web-research
  vs primary source) is stated in the note.
- **RAG cap recommendation** — data confidence caps the overall grade
  (boundary 4): an `llm-estimate` matrix is capped at Amber until the anchor
  triangulation (step 2) and filing cross-validation (step 6) are done and
  the matrix is frozen.

### Step 8 — Formally register into the assumption registry
Per the registry-backed evidence plane (`docs/evidence/README.md`) and the
research doc's "Next Steps for Formal Registration" section, once a project
run exists:
- one row per combination (`kind='assumed'`), key naming
  `<product>.<metric>.<scenario>.<region>.<segment>`
- every row carries `rationale` (including the adjustment basis) and
  `anchor_ref` pointing at the source doc's section
- rows get a `ttl_days` appropriate to the data's freshness horizon
- write through `recordAssumption` (the FR-DATA-07 enforcement path) —
  see `scripts/co-newbiz/register-hydraulic-breaker-assumptions.ts` as the
  reference implementation
- the registry is append-only: corrections land as new rows under the
  supersede discipline, never as edits

## Output Contract

A sizing is complete when ALL of the following exist:
1. `docs/research/<topic>-<year>-<descriptor>.md` with the eight steps
   documented, frozen tables, full source list, and limitations register.
2. A registration script (or direct `recordAssumption` calls) that lands the
   matrix rows in the assumption registry, committed alongside the doc.
3. A CHANGELOG entry recording the sizing and its registration.
4. A /market report page section set covering all steps — including the
   region-resolved scenario projections (step 4) and the year-by-year
   market-share section (step 4-A) — with a live step-8 registry status view.

## Terminology (use these labels consistently)

This skill file is English-only per the workspace language policy; the
approved Korean UI labels for each step live in the `STEPS` constant of
`app/web-next/lib/market-sizing.ts` — that constant is the single source of
truth for step labels in UI and Korean deliverables. When writing or
referring to steps, use the concepts below (not the deprecated jargon):

| Step | Concept | Deprecated jargon (do not use) |
|---|---|---|
| 1 | Axis and proxy-structure definition | — |
| 2 | Baseline market sizing via multi-source cross-estimation | "anchor triangulation" |
| 2-A | Demand-pipeline confidence tiering | — |
| 2-B | Regulatory environment comparison | — |
| 3 | Region and segment allocation | — |
| 4 | Per-cell CAGRs and scenario bands | — |
| 4-A | Year-by-year market-share trend | — |
| 5 | Growth-rate consistency check (bottom-up vs top-down) | bare "consistency check" |
| 6 | Cross-validation against company filings | "first-party source cross-validation" |
| 7 | Known-limitations list | "limitations register" |
| 7-A | Confidence and risk attachments (verification ledger, kill criteria, section grades, RAG cap) | — |
| 8 | Assumption-registry registration | bare "registry registration" |

## Anti-patterns (refuse these)

- A single-source total presented as the market size.
- An anchor total quoted by the estimating party trusted as-is, or outlier
  exclusion left to judgement alone without the deterministic median rule
  (step 2).
- Region×segment tables presented as bottom-up sums when they are calibrated
  allocations.
- A source count that includes merged duplicates, or a single-source anchor
  presented as multi-source (step 2).
- A region weight presented as disclosed-market evidence, or a region whose
  rationale is "rationale not provided" cited with a basis (step 3).
- A degenerate-tie or fallback region frozen as estimated, or values spread by
  hand to make tied rows look different (step 4).
- Scenarios applied as one global CAGR instead of region-resolved cell CAGRs
  (step 4) — this erases the regional differentiation the matrix exists to
  capture.
- Collapsing the projection horizon to a single end-year delta with no
  year-by-year share view (step 4-A).
- Cross-validation against vendor reports described as independent
  confirmation.
- A finished matrix left unregistered because "no project run exists yet" —
  write the registration script anyway (Step 8), so registration is one
  command once the run appears.

## Route branches after this skill (meta-model v2)

This skill produces the market insight that feeds S2 opportunities. What
happens AFTER an opportunity is selected depends on the ROUTE DECISION —
and the two branches are structurally different:

- **Brownfield ≠ M&A.** Brownfield means ANY entry that leverages existing
  companies/assets: M&A, JV, strategic investment, minority investment,
  partnership, R&BD combination, corporate venture. M&A is one route among
  seven. The promote/project flow must ask which Brownfield route is intended.
- **Brownfield core object = the Target Company.** After route decision:
  Target Universe → Target Company Long List → screening (strategic fit,
  capability fit, financial, ownership/availability, regulatory) → Target
  Company Short List → DD → Deal/Investment → Project. The Long List →
  Short List narrowing is an independent, repeatable process stage (not a
  loose artifact): candidate universe defined, minimum coverage, attributes
  populated, sources attached; screening evidence, ranking, and exclusion
  reasons recorded. In the product this is the S5 Target Screening panel
  (project_company rows: candidate → target) and /synergy (S3).
- **Greenfield has no Target Company object.** Its questions are "can we
  enter this opportunity with our own capabilities?" and "what must we
  build?": Internal Capability Assessment → Capability Gap → Build / Partner
  / Hire / Invest → Entry Strategy → Business Case → Project. Its S6 gate is
  feasibility/capability-gap verification, NOT due diligence. CDD/TDD must
  never appear before the Brownfield Short List.
- **Project is the shared execution unit** of both branches; only the path
  from Route Decision to Project differs.
