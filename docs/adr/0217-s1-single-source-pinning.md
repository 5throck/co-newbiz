---
lang: en
---

# ADR-0217: S1 single-source pinning — one nearest source sets the anchor, the region axis, the segments, the growth rates and the external forecast; country values are preserved for reuse; one market geography per run

- Status: Accepted (2026-12-14, design approved by the user; implemented 2026-12-15)
- Date: 2026-12-14
- Deciders: workspace owner (human decision, design approval); New Business Review Lead (PM, ADR approval)
- Reviewers: quant-methodologist (numeric rulings); risk-officer (tolerances, failure policy); data-architect (storage, taxonomy, bridge); region-lead (region taxonomy ownership)
- Design of record: `docs/designs/2026-12-14-s1-single-source-pinning-design.md` (spec `2026-12-14-s1-single-source-pinning-design`, status `implemented (2026-12-15)`); decision record `DEC-20261214-09` (26 rulings)
- Related: ADR-0005 (run versioning, immutable snapshots), ADR-0012 (audit append-only), ADR-0014 (migration discipline), ADR-0092 (S1 market-sizing schema), ADR-0179 and its 2026-10-17 amendment (scope compatibility, one-way S1 to S2), ADR-0180 (entry-market S2 promotion), ADR-0181 (entry market as the subject market), ADR-0212 (S1 consistency — this ADR builds on its store-refusal and recompute-on-correction rules and, as revised 2026-12-15, **amends/narrows ADR-0212 decisions 1 and 4**: segment CAGR authority is the external segment source, not the step 4 cell proposal, and anchor correction is restricted by `PIN_ANCHOR_MISMATCH`/explicit unpin), ADR-0211 (generated `schema.prisma`), ADR-0041 (FX rate-application policy: `fx_rate_snapshot`/`fx_policy`)
- ADR trigger: DB schema change — `market_geography` columns on `market_sizing_analysis` and `market_external_reference`, a country observation store, a country label unresolved table, an append-only run-failure store, an append-only waiver store, `target_scope_country` storage, `md_country` seed expansion and admin write validation, `md_unit` extension, `entry_market_step.country_tags_json`, and a `target_scope.countries` payload field

## Amendment (2026-12-15)

This ADR is amended in place for design review findings R-1–R-20 (design revision 2026-12-15). It now
**amends and narrows ADR-0212 decisions 1 and 4**: ADR-0212's "one source" derivation remains for share
structure, but segment CAGR authority is the **external segment source's published rate** (the step 4 LLM
cell cannot replace it without an explicit recorded correction), and ADR-0212's "correction recomputes
everything" is narrowed for a pinned matrix to two explicit modes — keep pinning under
`anchor.total == primarySource.toAnchor2026.anchorTotal` (refusal code `PIN_ANCHOR_MISMATCH`) or an explicit
unpin with a mandatory reason, `sourcePinning.state = "unpinned"`, coherence `not_applicable`, never
`pass`. Status stays Accepted; implementation was completed on 2026-12-15 (migrations 0211–0217,
unit suite 9230/9230 pass). No code, test, migration or config was written for this amendment itself.

## Context

The S1 market-sizing pipeline says two things at once. In analysis v13 (2026-12-14) the bottom-up growth
rate (10.0%) and the top-down growth rate (11.0%) looked coherent, while the external forecast's size
($14.73B at 2035) and our own extrapolation from a $1.20B anchor ($2.88B) differed by +411.6%. The
anchor was the average of the two consensus sources; the forecast came from a separately acquired source;
that source's own 2026 base is roughly $5.76B at its 11% growth rate. Nothing in the code asked whether
the forecast's base and the anchor described the same market. A $5.19B source was removed mechanically by
a median rule.

The same pipeline also loses data and vocabulary it needs downstream. A source that publishes country
figures ("North America $4.2B, of which the US $3.1B") keeps only the region value, so country-level
numbers have to be re-acquired and cannot be reproduced. `md_country` is a 24-row ISO seed with no
MENA/APAC structure of its own. S2 `target_scope` validates region codes in two different places (a PUT
route inline set and a library parser) and its 11 fixed codes cannot express an S1 source's own
taxonomy, so an S1-only region code passes the write and is rejected on read. And S1 has no record of
whether an analysis is about the domestic market (Korea) or the global market, so a global reference can
be compared with a domestic anchor — the same class of definitional defect as v13.

Three opportunities follow from that: pin one source and make every number descend from it; keep the
country values the source publishes so S2 can read them; and make the market geography an explicit axis
that gates eligibility, the external reference, the qualitative sections and S2.

## Decision

The design holds the detail and `DEC-20261214-09` records the 26 rulings with their owners. This record
states the decisions at ADR level.

1. **One primary source per run (weight contract revised 2026-12-15, R-6).** Step 2 adopts the single
   nearest eligible source as `primarySource`. The 2026 anchor is that source's own published size
   reverse-projected with that source's own CAGR (or back-cast when `y_P > 2026`). `topDownCagr`, the
   step 5-B external forecast and the matrix's region/segment structure descend from it; a decomposition
   fallback may lend shares and segment growth rates, never its total. When the adopted source provides a
   split its shares are adopted directly as `w_r` (deterministic); the step-3 LLM weight proposal is
   demoted to narrative/constraint and only the explicit `no_split_anywhere` degradation may use it.
   `regionAxis.sourceLabel` is recorded. No average anchor, no source ladder, no separate forecast source.
2. **Eligibility is a filter; ranking is deterministic (R-7).** Hard fields (market geography, revenue
   basis, size metric, nominal USD) are eligibility. A soft definition distance `|size2026(c) − m|/m` is
   ranked against a peer median `m` of the same-scope, hard-field-matching, dedup-collapsed,
   2026-expressible pool taken before H-P4 — never against the anchor. `n < 3` records
   `unassessable_small_pool`, omits R3 and does not reject on H-P4. Rank order is recorded reference, then
   period distance, then definition distance, then publication tier, then consensus tier (0/1/2, 2 = 3×
   median outlier), then identity, then label; `compareCandidates` implements exactly that order under
   test. R0/D-7 hard-block applies only to `captured_from='user'` references; pipeline-generated
   `web_research`/`llm_prior` rows join the pool and go to `skipped` with a reason.
3. **The region axis comes from the adopted source's taxonomy.** A source that publishes EMEA as one
   region is adopted as one region; the six legacy codes survive only as a read-only fallback. The
   taxonomy is one versioned pure module (`app/web-next/lib/region-taxonomy.ts`), seeded with the six
   legacy codes plus `KR`, owned by `region-lead`; the three existing label sources are retired so it is
   not a fourth. The segment taxonomy is `app/web-next/lib/segment-taxonomy.ts` (`SEGMENT_TAXONOMY_VERSION`)
   and the bridge vocabulary (`GEO_BUCKETS`, authored `AXIS_CODE_COVERAGE`, `GEO_BRIDGE_VERSION`) lives in
   `app/web-next/lib/geo-bridge.ts` (R-8).
4. **Country-level values are captured, stored and reused (R-9/R-17).** The existing extraction call gains
   optional country fields; values carry unit (via the `md_unit` FK, seven seeded rows, `md_unit.currency`
   is the single currency source), year, basis and a stated/derived flag, and are keyed by ISO 3166-1
   alpha-2 against an expanded `md_country` seed (`seed_cty_<ISO>` ids). `value` is always REAL with the
   FK (`value_real` dropped). A country label is mapped only through a versioned taxonomy whose matched
   rule id is recorded; unmapped and ambiguous labels are recorded, never guessed. A country sum that
   disagrees with the source's own total blocks the save. No FX at capture; cross-currency comparison
   requires a recorded rate from existing `fx_policy`/`fx_rate_snapshot`/`entry_market_fx` and otherwise
   refuses with 422 `fx_rate_required`.
5. **S1's adopted region axis is S2's canonical region vocabulary (R-4/R-16).** One validator serves the
   PUT route, `parseTargetScopeJson`, `normalizeTargetScopeInput`, `writeTargetScope`, `readTargetScope`,
   `resolveTargetScopeForAxis` and the FK read path; storage is the 0151 tables plus a new
   `target_scope_country` table and `target_scope_json` is the frozen fallback. Allowed regions are always
   the S1 adopted axis ∪ the 11 legacy `TARGET_SCOPE_REGIONS` codes (backward compatibility), `regions`
   may be empty only when `countries` is non-empty, and KR region/country namespace collisions and
   region-country cross-checks are validated. The country-to-region vocabulary is a two-layer bridge
   (country to `GEO_BUCKETS` geo bucket; axis code to covered buckets with an
   exact/contained_in/superset_of/overlap relation) resolved per pinned version; only exact and
   contained_in resolve automatically.
6. **One market geography per run.** A run is domestic (Korea, `HOME_MARKET_ISO`) or global, never both.
   The geography is required on a new analysis and inherited by a rerun. It gates source eligibility,
   the external reference, the region axis (domestic is a single `KR` axis with no region prior), the
   growth model (domestic simplifies to one national growth mode, chosen by data availability, never by a
   model prior) and the qualitative sections.
7. **The qualitative sections follow the geography.** Competitive structure, demand pipeline and
   regulatory comparison record the scope they were produced for. A declared field that contradicts the
   geography blocks the save (422 `matrix_inconsistent`); a competitive judgement that cannot be verified
   warns and is recorded. Player inclusion uses a typed evidence ladder, and regulatory classification is
   territorial (Korea-enforced obligations plus a narrow, fully recorded supranational carve-in), decided
   by people and fail-closed on ambiguity.
8. **Coherence measures the composition before save, in growth-rate space, and fails loudly
   (R-1/R-2/R-3).** `T(Y) = Σ_s A·ŝ_s·(1+g_s)^(Y−2026)` and `g_comp(Y) = (T(Y)/A)^(1/(Y−2026))−1` are
   compared with the primary's own growth rate `c_P` (`|g_comp − c_P| ≤ 1.5 pp/yr`; `|g_comp − g_implied|`
   recorded alongside). The display level band is c_P-dependent and asymmetric
   (`((1+c_P±0.015)/(1+c_P))^(Y−2026)−1`, floor −100%; `(1.015)^n−1` is withdrawn). Gate inputs follow
   the design's decision table (two-point implied CAGR when only `y_P=2026` and future `S_P(T)` exist;
   `not_applicable` `cagr_only` when only `c_P` exists; largest `T`/reference `targetYear` for multiple
   years; back-cast for `y_P>2026` within four years). A failure blocks the save when the composition
   came from the primary itself (`F=P`); when a different segment source supplied it (`F≠P`), the run is
   stored as degraded with a visible label and a recorded human waiver is an optional record, not a save
   precondition. State unions are `pinned|degraded|unpinned|failed` and
   `legacy_default|primary|fallback|domestic_kr`. Zero eligible sources is a hard block with no version.
   Failure detail goes to a new append-only store (with `version_attempt = MAX(version_no)+1`, route and
   FKs), because `audit_log` has no metadata column and `error_message` is overwritten.
9. **Correction keeps pinning or explicitly unpins (R-13/R-15).** Keeping the pin enforces
   `anchor.total == primarySource.toAnchor2026.anchorTotal` and refuses with `PIN_ANCHOR_MISMATCH` in a 422
   `violations[]`; unpinning is a deliberate confirm with a mandatory reason (400
   `unpin_reason_required` when missing), stores `sourcePinning.state = "unpinned"`, records coherence as
   `not_applicable` with its reason, and never reads as a pass. Preview stays 200 with `consistency[]`,
   `warnings[]`, `sections[]` and `meta.consistent`; save returns the route-specific 422 envelope.
10. **Nothing stored is rewritten (R-10/R-14).** No backfill, no retroactive gating, no country-row
    creation for existing versions (ADR-0005). Legacy payloads read with an explicit
    `legacy_default_global` notice and a one-time recorded scope declaration on the analysis row
    (`market_geography_declared_at/by` + audit `market_sizing_analysis.scope_declared`). A rerun inherits
    the scope; an explicit scope change requires `confirm_scope_change: true` and a reason and writes audit
    `market_sizing_analysis.scope_changed`. New analyses require `market_geography` (400
    `market_geography_required`; `both`/arrays 400 `invalid_market_geography`).
11. **Implementation is complete (2026-12-15).** The twelve pre-implementation requirements (F-1–F-12,
    design §14) were satisfied by the implementation shipped on 2026-12-15. Two items are deferred rather
    than undecided: the combined domestic+global report, and the detailed domestic design (source inventory,
    KRW display/conversion, domestic-only reports).

## Alternatives considered

- **Average the admissible sources into the anchor.** Rejected: averaging sources with different scope,
  period and definition manufactures precision and cannot be audited back to a publication — it is what
  produced the v13 defect.
- **Keep a source ladder that independently picks a top-down or forecast source.** Rejected: the ladder
  is the structural violation of "same source only".
- **Keep the six fixed regions as the axis.** Rejected: splitting an EMEA publication into Europe and the
  Middle East invents numbers the source never stated.
- **Put the region and country taxonomies in database tables.** Rejected: the taxonomy is a reviewed,
  versioned artefact; a table lets deployment and taxonomy version diverge, and it would become one more
  drifting label source.
- **Keep the design's flat country→region bridge record.** Rejected: it cannot express an eleven-code-to-
  axis mapping or a containment relation, so overlap would have to be guessed.
- **Judge the coherence gate on a relative size tolerance.** Rejected: a size tolerance strangles long
  horizons and passes short ones, while one annual growth error has the same meaning at every horizon.
- **Block every coherence failure.** Rejected: when the primary publishes no split, a different segment
  source is the sanctioned path, and a blanket block deadlocks it.
- **Report a size gap as a growth gap.** Rejected: presenting two differently-based sizes as "growth is
  higher" is the defect under repair.
- **Offer a combined domestic+global report in one version.** Rejected for now (deferred): one version
  states one market.
- **Backfill country rows or add model calls to fill geography.** Rejected: stored versions are immutable,
  honest absence is the record, and new model calls break the cost ceiling.

## Consequences

- **A saved S1 version now answers one question.** Every figure in it traces to one named source (or a
  named decomposition source whose total is unused), and the screen can show which. The +411.6% class of
  gap cannot be produced by a base mismatch any more; the residual is a growth-rate difference within the
  recorded tolerance or a labelled degraded state.
- **Fewer versions are stored, and that is the point.** A run with no eligible source, an incoherent
  composition from the primary itself, or a conflicting recorded reference ends without a version. The
  user sees a rejection table and a remedy instead of a plausible number.
- **Country data becomes a first-class store.** S2 can offer country options only where stored data
  exists, with stated/derived and provenance shown. Where data does not exist, the option does not appear
  and the region-level behaviour is unchanged.
- **One vocabulary for regions.** S1's adopted axis governs S2 target scope and derivation; the 11 legacy
  codes remain readable through an explicit bridge, with unresolved codes preserved rather than dropped or
  guessed. The write/read/FK split that let an S1-only code pass on write and fail on read is closed by a
  single validator.
- **A new explicit axis on analyses.** New analyses must state domestic or global; legacy analyses read as
  global with a recorded declaration. Domestic runs need Korea-specific sources and stop honestly when
  none qualify rather than scaling a global number down.
- **Qualitative sections can block or warn.** Regulatory and demand leakage blocks with 422; competitive
  judgement warns and is recorded. New violation codes are additive and never join the legacy code set.
- **Schema consequences (all additive, ADR-0014; ordered 0211–0217).** `target_scope_country` (0211),
  `market_sizing_analysis.market_geography` + `country_iso` + `market_geography_declared_at/by`,
  `market_external_reference.market_geography`/`base_year`/`base_size_b`, `entry_market_step.market_geography`
  (0212), `market_sizing_run_failure` (0213, append-only, FKs to `analysis_id`, `version_attempt`, `route`),
  `market_sizing_waiver` (0214, append-only), `md_unit` (`currency`, `scale`, seven
  `seed_unit_*` registrations, `fx_policy` `market_sizing` row; 0215), `md_country` full ISO seed (0216,
  `seed_cty_<ISO>`), `fact_market_country_observation` (ISO key, `unit_code` FK to `md_unit`, FKs to
  `analysis_id` and `matrix_version_id`, no `value_real`, coverage indexes; 0217),
  `market_country_label_unresolved`, `entry_market_step.country_tags_json`, and `target_scope.countries`
  in the payload. `schema.prisma` is regenerated in the same PR (ADR-0211).
- **No FX at capture.** Currency and unit are stored as published; conversion is a display/compare concern
  with its own recorded basis. A REAL money value is stored only through the `md_unit` FK.
- **Operational surface.** The admin master-data API rejects a non-ISO country code (the free-text write
  hole is closed), and unmapped country labels land in the existing `staging_unmapped` queue so operators
  see them where they already work.
- **Cost.** No new model call and no new search query is added; the extraction schema is extended and the
  growth mode falls back to `none` rather than a model prior.
- **No UI for country data yet.** Data flow, validation and the read contract are in scope; a dedicated
  country screen, chart or admin console is deferred with the detailed domestic design.

## Acceptance record

- Approver: the workspace owner (user), 2026-12-14, accepting each panel recommendation as written for
  D-1–D-26. Recorded in `DEC-20261214-09`.
- Basis: owner acceptance of the panel recommendations on the design of record. This record does not claim
  that the approver reviewed this ADR text separately.
- Wording: the agent drafted this record from the approved design and the decision record. The decisions
  and consequences restate them; the Alternatives section is the agent's wording.
- Implementation status: **implemented (2026-12-15).** Migrations 0211–0217, the S1/S2 modules, API routes
  and UI were implemented and verified: unit suite 682/682 files and 9230/9230 tests pass, typecheck
  (core/web) passes, design-lint passes. Spec `2026-12-14-s1-single-source-pinning-design` is registered as
  `implemented` (review notes `ADR-0217; DEC-20261214-09`). Design §14 lists the twelve pre-implementation
  requirements, all satisfied.
- Amendment record: design review findings R-1–R-20 were resolved in the design body on 2026-12-15 and
  this ADR was revised in place the same day. The amendment explicitly narrows ADR-0212 decisions 1 and 4;
  ADR-0212 itself is not rewritten (a cross-reference note was added).
- Implementation record: design §1.1, §2–§10, §14; migrations `0211_target_scope_country` through
  `0217_country_market_observations`; tests in `tests/unit/` for pinning, market geography, taxonomy,
  country observations, target scope and correction modes; CHANGELOG entry 2026-12-15.
