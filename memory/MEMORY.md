# Memory Index

## Sessions

| Date | Summary |
|------|---------|
| [2026-12-31](2026-12-31.md) | chore(deps): upgrade co-newbiz web-next to TypeScript 7 |
| [2026-12-29](2026-12-29.md) | chore(co-newbiz): upgrade template to 0.37.0 |
| [2026-12-27](2026-12-27.md) | chore(tests): bump two test version headers |
| [2026-12-26](2026-12-26.md) | fix(web): require a human session to record gate decisions |
| [2026-12-25](2026-12-25.md) | refactor: share text sanitizing and argument quoting helpers |
| [2026-12-24](2026-12-24.md) | chore(template): remove deployment and organization names from shipped files |
| [2026-12-23](2026-12-23.md) | fix(i18n): avoid locale literal comparison in date-time formatter |
| [2026-12-22](2026-12-22.md) | fix(security): complete audit follow-ups and tamper-evident audit chain |
| [2026-12-22](2026-12-22.md) | chore: merge origin/main into feat/training-remaining-phases |
| [2026-12-21](2026-12-21.md) | docs(docs): workspace sync (13 files) |
| [2026-12-21](2026-12-21.md) | feat(data): consolidate reference and isolate test databases |
| [2026-12-20](2026-12-20.md) | feat(i18n): localize S8 business-case and financial surfaces |
| [2026-12-20](2026-12-20.md) | feat(i18n): localize S5-S7 narratives, checklists and badges |
| [2026-12-20](2026-12-20.md) | fix(lint): resolve biome diagnostics in training provenance changes |
| [2026-12-20](2026-12-20.md) | fix(memory): restore session block separator in 2026-12-19 log |
| [2026-12-19](2026-12-19.md) | fix(security): exclude RSC prefetch from page limiter |
| [2026-12-18](2026-12-18.md) | test(tests): workspace sync (56 files) |
| [2026-12-17](2026-12-17.md) | feat(i18n): committee output locale, prompt registry and localized minutes rows (ADR-0230 PR 12) |
| [2026-12-17](2026-12-17.md) | fix(s2): preserve entry-market chain on fx-only updates |
| [2026-12-17](2026-12-17.md) | fix(s2): render attractiveness draft marker tokens as chips |
| [2026-12-16](2026-12-16.md) | fix(s1): align columns in region tables (demand pipeline, regulatory comparison, region allocation) |
| [2026-12-15](2026-12-15.md) | docs(design): S1 single-source pinning (ADR-0217) and overseas financial sourcing (ADR-0218) — design approved — implementation pending; spec planned (approved, awaiting execution); ADR Accepted (implementation pending) |
| [2026-12-14](2026-12-14.md) | fix(cagr): clear the CI lint errors and restore the merge-dropped memory blocks |
| [2026-12-13](2026-12-13.md) | fix(comp-parity): cost the full population with per-side headcounts |
| [2026-12-12](2026-12-12.md) | fix(ci): align i18n baseline and formatting |
| [2026-12-12](2026-12-12.md) | feat(ui): reveal truncated notes via cell-reason-toggle in S1/S4 competitive tables |
| [2026-12-11](2026-12-11.md) | feat(ui): single-row phone topbar with drawer utilities and topbar-height token |
| [2026-12-10](2026-12-10.md) | fix(ui): wrap all unwrapped tables in the accessible table-scroll region and add design-lint rule 10 |
| [2026-12-09](2026-12-09.md) | fix(ui): use the shared Button for undefined primary-button and outline-button classes |
| [2026-12-08](2026-12-08.md) | docs(docs): workspace sync (1 file) |
| 2026-12-07 | chore(delivery): add scripts/delegate.ts v1.2.0 and scripts/merge-gate.ts v1.1.0 with SCRIPTS.md rows (T-20261207-009) |
| 2026-12-06 | chore(trail): adopt trail learnings workflow + retain memory archive |
| 2026-12-05 | chore(codex): increase project instruction limit |
| 2026-12-05 | chore(upgrade): template upgrade wave 2026-12-04 (adopt-template dispositions) |
| 2026-12-04 | fix(s1): single external source for growth checks and full reference removal |
| 2026-12-03 | chore(toolchain): python key, setup-python read-step, bun image ARG |
| 2026-12-02 | fix(ci): raise docker publish job timeout to 45m for QEMU arm64 build |
| 2026-12-01 | ci(ci): workspace sync (8 files) |
| 2026-11-30 | chore(upstream): retire LOCAL-PATCH U-20261129-007/-008 — delivered v2.75.0 audit + v1.26.0 runner, axe-sweep budget moves to test-suites.json |
| 2026-11-29 | fix(docker): ship the scheduler import surface in the runtime image (prod tick dead since ~Nov 20) |
| 2026-11-28 | fix(admin-ui): stop `시/분` selects overflowing their labels in the schedule cron quick-picker |
| 2026-11-27 | test: stop web-research test seams leaking across files; drop unused WACC breakdown strings |
| 2026-11-26 | feat(s8): run KRX beta and ECOS rate collection from the WACC page |
| 2026-11-25 | feat(s8): hide excluded-target cases and block GO on stale target selection or adoption (ADR-0206) |
| 2026-11-24 | fix(ux): S8 entry lands on the overview tab without the financial-tab flash; rename financial sub-tab key to financial-model |
| 2026-11-23 | docs(records): review backfill — ADR index, spec registrations, lifecycle records, manuals, registry hygiene — ADR index +23; 22 spec entries (233/236); 65 lifecycle records; strategic-fit 1.2.0; Verification added. Co-Authored-By: ZCode <noreply@z.ai> |
| 2026-11-22 | fix(library): normalize source EOL before embedding the library projection U-20261121-002: JSON.stringify serializes a real CRLF as the escape sequence \r\n, so the file-level normalize() in --check never matched a CRLF working copy — 283 git-clean sources read as projection drift and blocked dev-sync. Sources are now LF-normalized at read time; the projection is identical for LF and CRLF checkouts. Adds a subprocess regression test that converts one source to CRLF and asserts --check stays green. |
| 2026-11-21 | fix(committee): minutes window, history rows, dialogue fallback, CLI minutes v2, docs (ADR-0204) |
| 2026-11-20 | chore: workspace sync (1 file) |
| 2026-11-19 | docs(docs): workspace sync (10 files) |
| 2026-11-19 | docs(wiki): apply reviewed Humanize KR polish proposals to 31 Korean wiki pages |
| 2026-11-17 | feat(s6): parallel per-candidate evaluation, criteria modal and coverage markers (ADR-0199) |
| 2026-11-16 | docs(designs): S6 bulk AI evaluation with draft versioning and incremental DART collection (ADR-0199) |
| 2026-11-18 | docs(docs): workspace sync (12 files) |
| 2026-11-15 | chore: workspace sync (1 file) |
| 2026-11-14 | s7 ignore suppression |
| 2026-11-13 | fix(s1): probe project-industry bindings only when a project row exists |
| 2026-11-12 | fix(brownfield): target identity resolution - canonical names, code-aware dedupe, unified PATCH, DART code authority, sync failure visibility |
| 2026-11-11 | fix(committee): pre-fs brief injection, minutes topic, convergence decision rule, degraded visibility, minutes timeout |
| 2026-11-10 | fix(web): globalThis-backed executor seams so bootstrap LLM registration reaches route bundles |
| 2026-11-09 | feat(committee): ADR-0196 phase B chair agenda and structured minutes |
| 2026-11-10 | fix(web): globalThis-backed executor seams so bootstrap LLM registration reaches route bundles |
| 2026-11-09 | feat(committee): ADR-0196 phase B chair agenda and structured minutes |
| 2026-11-08 | chore: workspace sync — session residue (Step 1 local-work) |
| 2026-11-07 | feat(review): localize AI review items via next-intl with legacy fallback |
| 2026-11-06 | docs(docs): workspace sync (10 files) |
| 2026-11-05 | docs(docs): workspace sync (spec 2026-10-09-ux-r2, 12 files) |
| 2026-11-04 | feat(web): cron day-of-week chips and dialog rhythm |
| 2026-11-03 | feat(scheduler): persist per-deal KRX stock series (owner decision option 1) |
| 2026-11-02 | fix(dart): parse streaming corp-code ZIPs via central directory |
| 2026-11-01 | feat(web): admin schedule management UI and token list restructure |
| 2026-10-31 | chore: workspace sync — session residue (Step 1 local-work) |
| 2026-10-30 | feat(web): glossary register UX, agreed terms, connected-apps token screen |
| 2026-10-29 | chore: workspace sync (0 files) |
| 2026-10-29 | feat(agents): canary install — registry + generator over the 41-mirror tree (platform-agent-mirror §6.4) |
| 2026-10-28 | feat(governance): ADR-0187 W3 P1 report-only process SSOT validators |
| 2026-10-28 | chore: workspace sync (0 files) |
| 2026-10-27 | feat(governance): gate integrity — ADR-0186 design and hook hardening |
| 2026-10-26 | docs(docs): workspace sync (136 files) |
| 2026-10-25 | docs(docs): workspace sync (11 files) |
| 2026-10-25 | chore(visual): commit aHash baselines, pin macos runner; record getDb migration analysis |
| 2026-10-24 | docs(wiki): close the five visual-enrichment follow-ups from the rebuild design V1 waiver |
| 2026-10-23 | test: refresh migration/library test contracts for bun 1.4 driver behavior and the 0013 schema extension |
| 2026-10-22 | docs: S1-S12 track project-review report with ticket wiring, ADR-0182 second addendum, memory open issues |
| 2026-10-21 | memory-log-and-decision-ref-fixes |
| 2026-10-20 | docs(docs): workspace sync (5 files) |
| 2026-10-19 | test(tests): workspace sync (spec 2026-10-18-synergy-4element, 10 files) |
| 2026-10-18 | docs(docs): workspace sync (55 files) |
| 2026-10-17 | feat(s8): ADR-0179 slice 3 unsourced share labelling and plausibility guard |
| 2026-10-16 | feat(s5): ADR-0178 slice 1 pre-launch (year-0) marking of S5 capex lines |
| 2026-10-15 | fix(s3): AI proposal without synergy analysis, holding check search chain and evidence quality, degraded profile flag |
| 2026-10-14 | feat(promotion): default Green Field project origin to internal (ADR-0166) |
| 2026-10-13 | chore(scripts): workspace sync (16 files) |
| 2026-10-12 | chore: workspace sync |
| 2026-10-11 | chore: update |
| 2026-10-10 | fix(s8): consume per-target WACC in brownfield business-case valuation (ADR-0156 amendment 2) |
| 2026-10-09 | fix(web-next): guard incomplete sizing matrix and register graft surfaces |
| 2026-10-08 | chore: upgrade template to 0.14.0 |
| 2026-10-07 | chore: upgrade template to 0.13.1 |
| 2026-10-05 | chore: upgrade template to 0.12.0 |
| 2026-10-03 | chore: upgrade template to 0.10.0 |
| 2026-10-03 | chore(upgrade): template sync v0.10.0 delivery (2026-10-03) |
| 2026-10-02 | chore(upgrade): template sync v0.9.0 fleet rollout (T-20261001-021) |
| 2026-10-01 | feat(web-next): hide business write controls from non-analysts on opportunity screens (ADR-0146 PR4) |
| 2026-09-30 | fix(review): project review 2026-09-30 remediations - validator gaps, agent frontmatter |
| 2026-09-29 | chore(upgrade): template sync v0.8.0 (auto-release 2026-09-29) |
| 2026-09-28 | docs(governance): backfill v0.7.0 upgrade design record + CHANGELOG entry (PRs #418-#420) |
| 2026-09-27 | chore(upgrade): template sync v0.7.0 (auto-release 2026-09-27) |
| 2026-09-26 | docs(agents): add/normalize §6 Skills section and §7 alignment (workspace audit remediation) |
| 2026-09-25 | chore(upgrade): template sync 2026-09-25 — deliver audit helper chain (Design Gate repair) |
| 2026-09-24 | docs(adr): add promotion naming rule (ADR-0144) and sync/engine mutual exclusion (ADR-0145) |
| 2026-09-23 | --help |
| 2026-09-22 | chore: upgrade template delivery — fleet resync wave 2 |
| 2026-09-21 | fix(skills): complete handbook v0.6.0 delivery — Korean reference files |
| 2026-09-20 | feat(process): add DEG stage-alignment adapter (ADR-0083) — process/stages.yaml + stage-aliases.yaml, _validate.ts SA-1..SA-4 (PR1 of 2) |
| 2026-09-20 | chore: update |
| 2026-09-19 | chore(upgrade): template upgrade — ADR-0080 policy delivery |
| 2026-09-18 | chore: update |
| 2026-09-19 | merge origin/main: resolve spec registry, ADR index and skill-review conflicts |
| 2026-09-18 | chore: update |
| 2026-09-18 | feat: standalone monte carlo simulation engine with GPU/CPU device layer and S8 generator bridge |
| 2026-09-17 | feat: S7 committee pre-check flow, granular verdict scale, DDG search fallback, and candidate evidence persistence |
| 2026-09-16 | feat(web-next): generalize brownfield candidate profile pipeline, fix S1 industry-name display |
| 2026-09-15 | feat(web-next): synergy score human confirmation, list-table standard, S4 advisory and chart fixes |
| 2026-09-14 | chore: update |
| 2026-09-13 | feat(restyle): stage linkage strip on every stage screen via StageFrame |
| 2026-09-12 | feat(web-next): stage-scoped LLM decision support across S1-S12 (ADR-0118) |
| 2026-09-11 | chore: update |
| 2026-09-11 | fix(web-next): WACC input rows no longer overlap on md–lg viewports |
| 2026-09-10 | fix(market): KSIC search falls back to the industry name when the code field is empty |
| 2026-09-04 | feat: standing functional-expert committee seats (ADR-0097 amendment) - financing, site-facility, IR, IP agents |
| 2026-09-03 | chore: update |
| 2026-09-02 | chore: update |
| 2026-09-01 | chore: update |
| 2026-08-31 | chore: update |
| 2026-08-30 | chore: update |
| 2026-08-29 | --spec-exempt=E2 chore(deps): update in-range packages and sync bun.lock |
| 2026-08-29 | fix(skills): translate remaining untranslated README_ko purpose sections |
| 2026-08-28 | feat(web): notifications threshold ADR-gate, glossary registration, all-revisions toggle + latent regression fix |
| [2026-08-27](archive/2026-08-27.md) | chore: update |
| 2026-08-26 | feat(web-stack): Next.js/Prisma migration Phase 0-3 - schema fix, REST API port, frontend port |
| 2026-08-25 | feat: value-chain simulation phase D - market-chain SPA tab, FS procedure dispatch, scenario-planning skill extension |
| 2026-08-24 | feat(kill-criteria): ADR-0060 executability classification + greenfield partner twin activation (R5 step 2) |
| 2026-08-23 | feat(procedures): PR-10 workflow gap closure - strategic fit, market/legal/financing/HR DD, entity establishment, ADR-0051 |
| 2026-08-22 | docs(design): RAG formalization + case classification design (Stage 0, ADR-0032) |
| 2026-08-21 | fix(co-newbiz): rag-engine overall-grade defect + investment-vehicle checklist enforcement |
| 2026-08-20 | Stage 1 — all 12 planning meetings run with the real 34-agent roster; Stage 1 closed |
| 2026-08-19 | Stage 0.1 — L3 scaffold created, variant context sections added to CLAUDE.md/GEMINI.md, PM agent written, variant.json completed |

## Meetings

| Date | Topic | File |
|------|-------|------|
| 2026-08-20 | M0: Domain Boundary Alignment | meeting-2026-08-20-m0-domain-boundary-alignment.md |
| 2026-08-20 | M1: New-Business Review Process Skeleton | [meeting-2026-08-20-m1-process-skeleton.md](archive/meeting-2026-08-20-m1-process-skeleton.md) |
| 2026-08-20 | M2: Entity ↔ Group Review Boundary | [meeting-2026-08-20-m2-entity-group-boundary.md](archive/meeting-2026-08-20-m2-entity-group-boundary.md) |
| 2026-08-20 | M3: RAG Scoring Criteria | meeting-2026-08-20-m3-rag-criteria.md |
| 2026-08-20 | M4: Data Confidence & Proxy Chain Methodology | meeting-2026-08-20-m4-proxy-chain-methodology.md |
| 2026-08-20 | M5: M&A Special-Topic Model Linkage | meeting-2026-08-20-m5-ma-model-linkage.md |
| 2026-08-20 | M6: Greenfield Site Selection Criteria | [meeting-2026-08-20-m6-site-selection-criteria.md](archive/meeting-2026-08-20-m6-site-selection-criteria.md) |
| 2026-08-20 | M7: System Architecture & Operating Model | meeting-2026-08-20-m7-system-architecture.md |
| 2026-08-20 | M7-1: Information Protection | meeting-2026-08-20-m7-1-information-protection.md |
| 2026-08-20 | M7-2: Certification & Regulatory Response Strategy | meeting-2026-08-20-m7-2-certification-strategy.md |
| 2026-08-20 | M7-3: Deal Review Execution Model (Axis C) | meeting-2026-08-20-m7-3-deal-execution-model.md |
| 2026-08-20 | M8: Integrated Review — Stage 1 Close-Out | meeting-2026-08-20-m8-integrated-review.md |
| 2026-08-22 | M9: RAG Formalization & Classification-Axis Redesign Review | meeting-2026-08-22-rag-formalization-review.md |
| 2026-08-24 | D-Round Residual Disposition | meeting-2026-08-24-residual-disposition.md |

## ADRs

| ID | Title | Status | File |
|----|-------|--------|------|
| ADR-0001 | Adopt SQLite as the database engine | Accepted | [0001-adopt-sqlite-as-the-database-engine.md](../docs/adr/0001-adopt-sqlite-as-the-database-engine.md) |
| ADR-0002 | Database portability regime | Accepted | [0002-database-portability-regime.md](../docs/adr/0002-database-portability-regime.md) |
| ADR-0003 | Master data scope and code systems | Accepted | [0003-master-data-scope-and-code-systems.md](../docs/adr/0003-master-data-scope-and-code-systems.md) |
| ADR-0004 | Cache-first fetch policy and revision-preserving updates | Accepted | [0004-cache-first-fetch-policy-and-revision-preserving-updates.md](../docs/adr/0004-cache-first-fetch-policy-and-revision-preserving-updates.md) |
| ADR-0005 | Run-based versioning and attribution | Accepted | [0005-run-based-versioning-and-attribution.md](../docs/adr/0005-run-based-versioning-and-attribution.md) |
| ADR-0006 | Proxy chain unit-conversion methodology | Accepted | [0006-proxy-chain-unit-conversion-methodology.md](../docs/adr/0006-proxy-chain-unit-conversion-methodology.md) |
| ADR-0007 | Document rendering stack is pure Python | Accepted | [0007-document-rendering-stack-is-pure-python.md](../docs/adr/0007-document-rendering-stack-is-pure-python.md) |
| ADR-0008 | Stage Gate and Kill Criteria model | Accepted | [0008-stage-gate-and-kill-criteria-model.md](../docs/adr/0008-stage-gate-and-kill-criteria-model.md) |
| ADR-0009 | Password hashing: PBKDF2-HMAC-SHA256 | Accepted | [0009-password-hashing-pbkdf2-hmac-sha256.md](../docs/adr/0009-password-hashing-pbkdf2-hmac-sha256.md) |
| ADR-0010 | Web stack: Hono + React/Vite + ECharts | Accepted | [0010-web-stack-hono-react-vite-echarts.md](../docs/adr/0010-web-stack-hono-react-vite-echarts.md) |
| ADR-0011 | MCP access is REST-only, never direct DB | Accepted | [0011-mcp-access-is-rest-only-never-direct-db.md](../docs/adr/0011-mcp-access-is-rest-only-never-direct-db.md) |
| ADR-0012 | Audit log is append-only | Accepted | [0012-audit-log-is-append-only.md](../docs/adr/0012-audit-log-is-append-only.md) |
| ADR-0013 | Four-domain team structure with PM Gateway coordination | Accepted | [0013-four-domain-team-structure-with-pm-gateway-coordination.md](../docs/adr/0013-four-domain-team-structure-with-pm-gateway-coordination.md) |
| ADR-0014 | Deployment and rollback discipline | Accepted | [0014-deployment-and-rollback-discipline.md](../docs/adr/0014-deployment-and-rollback-discipline.md) |
| ADR-0015 | Operating rhythm and SLOs | Accepted | [0015-operating-rhythm-and-slos.md](../docs/adr/0015-operating-rhythm-and-slos.md) |
| ADR-0016 | RAG scoring: rule-based, not weighted average, with a data-confidence cap | Accepted | [0016-rag-scoring-rule-based-not-weighted-average-with-a-data-conf.md](../docs/adr/0016-rag-scoring-rule-based-not-weighted-average-with-a-data-conf.md) |
| ADR-0017 | Automatic re-analysis and bidirectional notification policy | Accepted | [0017-automatic-re-analysis-and-bidirectional-notification-policy.md](../docs/adr/0017-automatic-re-analysis-and-bidirectional-notification-policy.md) |
| ADR-0018 | Growth projection anchoring | Accepted | [0018-growth-projection-anchoring.md](../docs/adr/0018-growth-projection-anchoring.md) |
| ADR-0019 | OS-level scheduler for periodic collection | Accepted | [0019-os-level-scheduler-for-periodic-collection.md](../docs/adr/0019-os-level-scheduler-for-periodic-collection.md) |
| ADR-0020 | Procedure references: + overrides model for shared/entity/region procedures | Accepted | [0020-procedure-references-overrides-model-for-shared-entity-region.md](../docs/adr/0020-procedure-references-overrides-model-for-shared-entity-region.md) |
| ADR-0021 | Policy-change-to-system pipeline and project_policy_pin | Accepted | [0021-policy-change-to-system-pipeline-and-project-policy-pin.md](../docs/adr/0021-policy-change-to-system-pipeline-and-project-policy-pin.md) |
| ADR-0022 | Glossary tooling integration across four surfaces | Accepted | [0022-glossary-tooling-integration-across-four-surfaces.md](../docs/adr/0022-glossary-tooling-integration-across-four-surfaces.md) |
| ADR-0023 | Region profile schema and mandatory review axes | Accepted | [0023-region-profile-schema-and-mandatory-review-axes.md](../docs/adr/0023-region-profile-schema-and-mandatory-review-axes.md) |
| ADR-0024 | Profile-first principle for industry and region, with agent-promotion threshold | Accepted | [0024-profile-first-principle-for-industry-and-region-with-agent-p.md](../docs/adr/0024-profile-first-principle-for-industry-and-region-with-agent-p.md) |
| ADR-0025 | Separate value-chain-linkage coefficients from proxy-chain coefficients | Accepted | [0025-separate-value-chain-linkage-coefficients-from-proxy-chain-c.md](../docs/adr/0025-separate-value-chain-linkage-coefficients-from-proxy-chain-c.md) |
| ADR-0026 | Contingent liability modeling: probability-weighted distribution, Monte Carlo integration | Accepted | [0026-contingent-liability-modeling-probability-weighted-distribut.md](../docs/adr/0026-contingent-liability-modeling-probability-weighted-distribut.md) |
| ADR-0027 | Compensation harmonization: upward-bias default | Accepted | [0027-compensation-harmonization-upward-bias-default.md](../docs/adr/0027-compensation-harmonization-upward-bias-default.md) |
| ADR-0028 | Orthogonal scope x level axes for procedures, with Entity IC gating Group IC | Accepted | [0028-orthogonal-scope-x-level-axes-for-procedures-with-entity-ic.md](../docs/adr/0028-orthogonal-scope-x-level-axes-for-procedures-with-entity-ic.md) |
| ADR-0029 | Group IC is a ranking decision, not a yes/no approval | Accepted | [0029-group-ic-is-a-ranking-decision-not-a-yes-no-approval.md](../docs/adr/0029-group-ic-is-a-ranking-decision-not-a-yes-no-approval.md) |
| ADR-0030 | Incentive acquisition and clawback managed in one table | Accepted | [0030-incentive-acquisition-and-clawback-managed-in-one-table.md](../docs/adr/0030-incentive-acquisition-and-clawback-managed-in-one-table.md) |
| ADR-0031 | Partner-sourcing failure modeled as deal termination, not delay | Accepted | [0031-partner-sourcing-failure-modeled-as-deal-termination-not-del.md](../docs/adr/0031-partner-sourcing-failure-modeled-as-deal-termination-not-del.md) |
| ADR-0032 | Documents before code — Stage 2/3 precede Stage 5 | Accepted | [0032-documents-before-code-stage-2-3-precede-stage-5.md](../docs/adr/0032-documents-before-code-stage-2-3-precede-stage-5.md) |
| ADR-0033 | Mandatory policy-clause-to-system-feature traceability matrix | Accepted | [0033-mandatory-policy-clause-to-system-feature-traceability-matri.md](../docs/adr/0033-mandatory-policy-clause-to-system-feature-traceability-matri.md) |
| ADR-0034 | Manual pilot precedes system development | Accepted | [0034-manual-pilot-precedes-system-development.md](../docs/adr/0034-manual-pilot-precedes-system-development.md) |
| ADR-0035 | Five-layer governance document hierarchy with differentiated enforceability | Accepted | [0035-five-layer-governance-document-hierarchy-with-differentiated.md](../docs/adr/0035-five-layer-governance-document-hierarchy-with-differentiated.md) |
| ADR-0036 | Waiver mandatory expiry and concentration-triggered amendment | Accepted | [0036-waiver-mandatory-expiry-and-concentration-triggered-amendmen.md](../docs/adr/0036-waiver-mandatory-expiry-and-concentration-triggered-amendmen.md) |
| ADR-0037 | Gate-blocking rule for missing mandatory deliverables or checklist items | Accepted | [0037-gate-blocking-rule-for-missing-mandatory-deliverables-or-che.md](../docs/adr/0037-gate-blocking-rule-for-missing-mandatory-deliverables-or-che.md) |
| ADR-0038 | Project-level need-to-know access control: role x membership, deny by default | Accepted | [0038-project-level-need-to-know-access-control-role-x-membership.md](../docs/adr/0038-project-level-need-to-know-access-control-role-x-membership.md) |
| ADR-0039 | Personal data minimization and aggregate-first principle | Accepted | [0039-personal-data-minimization-and-aggregate-first-principle.md](../docs/adr/0039-personal-data-minimization-and-aggregate-first-principle.md) |
| ADR-0040 | MNPI handling: insider list, access logging, MCP exposure restriction | Accepted | [0040-mnpi-handling-insider-list-access-logging-mcp-exposure-restr.md](../docs/adr/0040-mnpi-handling-insider-list-access-logging-mcp-exposure-restr.md) |
| ADR-0041 | FX rate application timing policy with run-level snapshot | Accepted | [0041-fx-rate-application-timing-policy-with-run-level-snapshot.md](../docs/adr/0041-fx-rate-application-timing-policy-with-run-level-snapshot.md) |
| ADR-0042 | MVP boundary and descope order | Accepted | [0042-mvp-boundary-and-descope-order.md](../docs/adr/0042-mvp-boundary-and-descope-order.md) |
| ADR-0043 | Four-domain structure (functional/technical/industry/region) with PM-lead coordination model | Accepted | [0043-four-domain-structure-functional-technical-industry-region.md](../docs/adr/0043-four-domain-structure-functional-technical-industry-region.md) |
| ADR-0044 | Industry and region scale via profile count, not agent count | Accepted | [0044-industry-and-region-scale-via-profile-count-not-agent-count.md](../docs/adr/0044-industry-and-region-scale-via-profile-count-not-agent-count.md) |
| ADR-0045 | Investment vehicle structuring as a mandatory deal-structure-hypothesis axis | Accepted | [0045-investment-vehicle-structuring-as-a-deal-structure-axis.md](../docs/adr/0045-investment-vehicle-structuring-as-a-deal-structure-axis.md) |
| ADR-0046 | Typed JSON predicate AST and an evidence-variable registry with run-scoped snapshots | Accepted | [0046-typed-json-predicate-ast-and-evidence-variable-registry.md](../docs/adr/0046-typed-json-predicate-ast-and-evidence-variable-registry.md) |
| ADR-0047 | Three-axis case classification model (case_type × origin × technology_track), retiring `case_subtype` | Accepted | [0047-three-axis-case-classification-model-retiring-case-subtype.md](../docs/adr/0047-three-axis-case-classification-model-retiring-case-subtype.md) |
| ADR-0048 | Amend ADR-0037 — no-waiver scope becomes "applicable validators", with an auditable `not_applicable` result | Accepted | [0048-amend-adr-0037-applicable-validators-and-not-applicable-result.md](../docs/adr/0048-amend-adr-0037-applicable-validators-and-not-applicable-result.md) |
| ADR-0049 | Amend ADR-0016 — UNASSESSED as a fourth grade state, and a Green cap on uncalibrated rules | Accepted | [0049-amend-adr-0016-unassessed-as-a-fourth-grade-state-and-green-cap.md](../docs/adr/0049-amend-adr-0016-unassessed-as-a-fourth-grade-state-and-green-cap.md) |
| ADR-0050 | Errata to ADR-0045 — dangling reference to a nonexistent ADR | Proposed | [0050-errata-adr-0045-dangling-reference-to-a-nonexistent-adr.md](../docs/adr/0050-errata-adr-0045-dangling-reference-to-a-nonexistent-adr.md) |
| ADR-0051 | Workflow gap closure — fifteen-step chain concretization | Accepted | [0051-workflow-gap-closure-fifteen-step-chain-concretization.md](../docs/adr/0051-workflow-gap-closure-fifteen-step-chain-concretization.md) |
| ADR-0052 | Track coverage extension — deal-shape chain, PMI, JV lifecycle, R&BD gating, portfolio monitoring | Accepted (2026-08-23; Sections A–E landed as PR-12a–PR-12e; residual register at `docs/audits/2026-08-23-readiness-audit.md`) | [0052-track-coverage-extension.md](../docs/adr/0052-track-coverage-extension.md) |
| ADR-0053 | Human decision-step marking (`decision_authority: human`) and the human-role registry | Accepted | [0053-human-decision-step-marking-and-the-human-role-registry.md](../docs/adr/0053-human-decision-step-marking-and-the-human-role-registry.md) |
| ADR-0054 | Project-industry binding (`project_industry`) — append-only target-market binding | Accepted | [0054-project-industry-binding-for-fact-industry-resolution.md](../docs/adr/0054-project-industry-binding-for-fact-industry-resolution.md) |
| ADR-0055 | brownfield-dd kill-criteria additions per risk-thresholds AI-1 | Accepted | [0055-brownfield-dd-kill-criteria-additions-per-risk-thresholds-ai-1.md](../docs/adr/0055-brownfield-dd-kill-criteria-additions-per-risk-thresholds-ai-1.md) |
| ADR-0056 | project_industry repository write path and the retire convention | Accepted | [0056-project-industry-repository-write-path-and-retire-convention.md](../docs/adr/0056-project-industry-repository-write-path-and-retire-convention.md) |
| ADR-0057 | Kill-criteria evaluator and the first registry activation | Accepted | [0057-kill-criteria-evaluator-and-first-activation.md](../docs/adr/0057-kill-criteria-evaluator-and-first-activation.md) |
| ADR-0058 | Kill-criteria evaluation record and the evidence_ref citation vocabulary | Accepted | [0058-kill-criteria-evaluation-record-and-evidence-ref-vocabulary.md](../docs/adr/0058-kill-criteria-evaluation-record-and-evidence-ref-vocabulary.md) |
| ADR-0059 | Venture/JV Scorecard Storage Schema (design-stage) | Accepted (design stage; E.4 chain implemented end to end as of 2026-08-24 — see ADR file for the full update trail) | [0059-venture-scorecard-storage-schema.md](../docs/adr/0059-venture-scorecard-storage-schema.md) |
| ADR-0060 | Kill-criteria executability classification (29 entries), greenfield twin activation, and the registry-extension backlog | Accepted (2026-08-24) | [0060-kill-criteria-executability-classification.md](../docs/adr/0060-kill-criteria-executability-classification.md) |
| ADR-0061 | Correct REAL money columns to integer minor units (schema debt F-3) | Accepted (executed 2026-08-24) | [0061-correct-real-money-columns-to-integer-minor-units-schema-deb.md](../docs/adr/0061-correct-real-money-columns-to-integer-minor-units-schema-deb.md) |
| ADR-0062 | Reverse migration-0018 Decision 4 — antitrust early-screen var + kill-criteria #13 activation | Accepted (2026-08-24) | [0062-antitrust-premise-reversal-early-screen-var.md](../docs/adr/0062-antitrust-premise-reversal-early-screen-var.md) |
| ADR-0063 | Class C evidence-plane extension — PMI/deal-shape/incentive-deadline vars; #4/#14/#28/#29 armed; baseline 4→8 | Accepted (2026-08-24) | [0063-class-c-evidence-extension.md](../docs/adr/0063-class-c-evidence-extension.md) |
| ADR-0064 | Kill-criteria extension round 2 — six vars over existing tables; #5-#10/#17/#19 armed; baseline 8→16 | Accepted (2026-08-24) | [0064-kill-criteria-extension-round-2.md](../docs/adr/0064-kill-criteria-extension-round-2.md) |
| ADR-0065 | Kill-criteria extension round 3 — two asserted completeness facts (#18/#25); baseline 16→18 | Accepted (2026-08-24) | [0065-kill-criteria-extension-round-3.md](../docs/adr/0065-kill-criteria-extension-round-3.md) |
| ADR-0066 | Value-chain driver/scenario schema + structure-simulation plane (Phase B) | Accepted (2026-08-24) | [0066-value-chain-driver-scenario-schema.md](../docs/adr/0066-value-chain-driver-scenario-schema.md) |
| ADR-0067 | Kill-criteria extension round 4 — screening longlist + partner DD finding surfaces; #12/#15/#16 armed; baseline 18→21 | Accepted (2026-08-25) | [0067-kill-criteria-extension-round-4.md](../docs/adr/0067-kill-criteria-extension-round-4.md) |
| ADR-0068 | Kill-criteria extension round 5 — site infrastructure + analysis_task review plane; #20/#23/#26 armed; baseline 21→24 | Accepted (2026-08-25) | [0068-kill-criteria-extension-round-5.md](../docs/adr/0068-kill-criteria-extension-round-5.md) |
| ADR-0075 | Pipeline execution environment discipline — per-shell secret loading, CRLF normalization, evidence-based failure verification | Accepted (2026-08-31) | [0075-pipeline-execution-environment-discipline.md](../docs/adr/0075-pipeline-execution-environment-discipline.md) |
| ADR-0217 | S1 single-source pinning — one nearest source sets the anchor, region axis, segments, growth rates and external forecast; country values preserved for reuse; one market geography per run | Accepted (2026-12-14, implementation pending) | [0217-s1-single-source-pinning.md](../docs/adr/0217-s1-single-source-pinning.md) |
| ADR-0218 | Overseas company financial-statement sourcing — official filings only, search locates the entity and the filing, provenance on every number | Accepted (2026-12-15, implementation pending) | [0218-overseas-financial-sourcing.md](../docs/adr/0218-overseas-financial-sourcing.md) |

> Index generated from `docs/adr/*.md` front matter on 2026-08-24. Long
> statuses are abbreviated here; the ADR file is authoritative.
- Autonomous execution until done (recorded 2026-11-08; session file removed) — user said 진행해줘 without per-step approvals; proceed through ADR-0196 phases A–E merging each PR, no approval requests until all done or blocked
