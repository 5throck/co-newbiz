# Design: Approved UI Spec Queue Triage and table-column-sizing-system Status Drift Reconciliation (PM Triage + Design Gate)

- **Spec ID**: 2026-12-01-ui-spec-queue-triage-and-drift-reconciliation-design
- **Date**: 2026-12-01
- **Status**: implemented (Orders 1–2 executed 2026-12-01 — Order 1 registry sweep T-20261201-020 PR #1014, 19 specs promoted, 0 spec-check WARNs; Order 2 Q12/FU-6 adjudication T-20261201-021, DEC-20261201-01)
- **Source**: manual (fleet dispatch `T-20261129-005`; context `Projects/co-design/memory/2026-11-28.md`)
- **Related**: ADR-0074 (Universal Design Gate), ADR-0185 (agent/skill placement realignment), `docs/specs/registry.json`, `docs/designs/2026-10-11-table-column-sizing-system-design.md`, `docs/designs/2026-10-26-axe-sweep-remediation-design.md`, `docs/designs/2026-10-26-placement-realignment-design.md`, `docs/designs/2026-11-18-humanize-polish-integration-design.md`, `docs/designs/2026-11-21-humanize-server-migration-design.md`, `docs/planning/product-backlog-roadmap.md` (FU-6)

## 1. Problem (measured 2026-12-01)

The 2026-11-28 fleet design scan (`Projects/co-design/memory/2026-11-28.md`) flagged two governance defects in `co-newbiz` that triggered `T-20261129-005`:

1. Three specs appearing as `status: "approved"` (unimplemented) in `docs/specs/registry.json`:
   - `2026-10-26-axe-sweep-remediation-design`
   - `2026-10-26-placement-realignment-design`
   - `2026-11-18-humanize-polish-integration-design`
2. One registry-vs-document status drift:
   - `2026-10-11-table-column-sizing-system-design` showed `status: "draft"` in `docs/specs/registry.json` while its design document frontmatter declared `status: approved`.

Direct verification on 2026-12-01 against git history, merged PRs, unit/scenario tests, `CHANGELOG.md`, `docs/specs/entries/*.json`, `docs/specs/registry.json`, and `bun scripts/audit.ts --spec-check` established two facts:

### 1.1 All four targeted specs were already shipped or superseded, and reconciled on 2026-11-29

| Spec ID | Pre-PR #1003 registry | Doc header (original) | Verified implementation / decision evidence | Current registry (`last_updated`) |
|---|---|---|---|---|
| `2026-10-11-table-column-sizing-system-design` | `draft` (drift) | YAML `status: approved`, `date: 2026-10-11` | PR #510 (`7acfb96b`, `2026-10-12 02:50:32 +0900`, batch 1 + `ColGroup` + `.table-fixed-pct` + `tests/unit/table-sizing.test.ts`), PR #513 (`136ac00a`, `2026-10-12 20:50:16 +0900`, batch 2), PR #514 (`f35ab935`, `2026-10-12 21:24:01 +0900`, full rollout + design-lint R10), PR #556 (`8ab839bc`, `2026-10-15`, S3 table sizing) | `implemented` (`2026-11-28`, PR #1003) |
| `2026-10-26-axe-sweep-remediation-design` | `approved` | YAML `status: approved`, `date: 2026-10-26` | PR #740 (`8145edec` / `8cf2f396`, `2026-10-26 19:32:08 +0900`): findings F-1..F-4 fixed, `tests/scenarios/axe-sweep.test.ts` 4/4 pass (light/dark/390px/h1-title), `design-tokens.md` updated; deferred optional lint F-2(b) also shipped upstream (`design-lint.ts` v2.4.0 `token-role-misuse`) | `implemented` (`2026-11-28`, PR #1003) |
| `2026-10-26-placement-realignment-design` | `approved` | YAML `status: approved`, `date: 2026-10-26` | PR #737 (`b96c6b7e`, `2026-10-26 18:38:02 +0900`, 246 files, ADR-0185 accepted) + PR #742 (`0014850c`, `2026-10-26 23:39:02 +0900`); both PR #1003 residuals closed 2026-11-29: S-10 k-data connectors deployed in PR #1004 (`70b8ca20`, `2026-11-29 09:54:35 +0900`), Q12 trigger-overlap review filed as backlog **FU-6** (`docs/planning/product-backlog-roadmap.md`) in PR #1006 (`6fb542b8`, `2026-11-29 10:19:14 +0900`) | `implemented` (`2026-11-28`, PR #1003) |
| `2026-11-18-humanize-polish-integration-design` | `approved` | YAML `status: approved` + `SUPERSEDED (2026-11-21)` banner | Owner decision `2026-11-21` replaced `epoko77-ai/im-not-ai` with `5throck/Humanize` server HTTP pipeline; successor `2026-11-21-humanize-server-migration-design` implemented in PR #949 (`8a374f8e`, `2026-11-21 11:29:49 +0900`) and bumped to v1.0.2 in PR #1004 | `superseded` (`superseded_by: 2026-11-21-humanize-server-migration-design`, `2026-11-28`, PR #1003) |

### 1.2 Second-wave registry status debt persists across remaining specs

Although PR #1003 (`dec339e1`, merged `2026-11-29 16:18:20 +0900`) closed the four originally named specs, audit of `docs/specs/registry.json` (239 registered entries) and `bun scripts/audit.ts --spec-check` reveals systemic staleness of the exact same class:

1. **Four remaining UI specs from the 2026-11-28 scan remain non-implemented in `registry.json`**, three of which already show merged implementation evidence:
   - `2026-11-08-route-label-localization-design`: registry=`draft`, doc line 7 reads `Status: Implemented`, commit `5e0821b4` + `tests/unit/route-label-localization.test.ts` present in tree.
   - `2026-10-11-deal-overview-ui-refinement-design`: registry=`proposed`, `CHANGELOG.md` (`2026-10-11`, line 705) records full delivery.
   - `2026-10-11-our-company-ui-refinement-design`: registry=`draft` vs doc YAML `status: proposed` (secondary status drift), `CHANGELOG.md` (`2026-10-11`, line 705) records full delivery.
   - `2026-09-12-deal-workspace-ui-redesign-design`: registry=`proposed`, doc `- **Status**: proposed (implementation gated on mockup approval)` while its governing ADRs (`0119`, `0120`, `0121`) are `Accepted` — requires explicit PM closure verdict (implemented vs partially superseded).
2. **Fifteen other specs remain `status: "approved"` in `registry.json`**, 10 of which actively fire `audit.ts --spec-check` `[WARN] ... has been approved for >14 days without implementation`. At least 8 already have merged PR or CHANGELOG evidence (`2026-10-23-wiki-handbook-standard-rebuild-design`, `2026-10-26-followup-batch-design` PR #964, `2026-10-26-review-w1-quick-fixes-design` PR #742, `2026-10-29-glossary-register-and-connected-apps-design` PR #777, `2026-10-29-scheduled-jobs-design` PR #773, `2026-11-06-ai-review-stage-scope-fit-i18n`, `2026-11-26-wacc-credit-rating-spread-design` PR #982/#984/#985, `2026-11-26-wacc-erp-published-reference-design` PR #981); the remaining 7 require the same artifact check (`2026-10-26-ledger-daily-buckets-design`, `2026-10-27-process-ssot-decision-evidence-design`, `2026-11-16-s6-bulk-ai-eval-versioning-design`, `2026-11-17-s6-direct-ai-verdict`, `2026-11-17-s6-universe-direction-review-design`, `2026-11-18-mcp-guides-design`, `2026-11-24-s8-excluded-target-handling-design`).
3. **Structural cause of silent drift**: `scripts/helpers/spec-header-consistency.ts` (`extractStatusHeaderValue`) parses only markdown bullet `- **Status**: ...` lines and ignores YAML frontmatter `status:` fields. Consequently, 202 legacy design docs (including all four T-20261129-005 docs) pass Check 6 as legacy WARNs while PRs merge without running `bun scripts/spec-register.ts --update <id> --status implemented`.

## 2. Decision (PM Triage + Design Gate Rulings)

### 2.1 Drift reconciliation ruling — `2026-10-11-table-column-sizing-system-design`

- **Ground truth**: **`implemented`** (PR #510 / #513 / #514 merged `2026-10-12`, verified by `tests/unit/table-sizing.test.ts` and Onyx `design-lint` R10 rule; S3 extension PR #556 merged `2026-10-15`). Both the pre-reconciliation registry value (`draft`) and the design-time doc frontmatter (`approved`) were stale relative to `main`.
- **Winning timestamp & authority**: **Registry SSOT wins — `last_updated: "2026-11-28"` UTC (commit `dec339e1` authored `2026-11-29 07:52:28 +0900`, merged in PR #1003 `2026-11-29 16:18:20 +0900`, anchored to completion merge PR #514 `2026-10-12 21:24:01 +0900`) beats the doc YAML frontmatter (`date: 2026-10-11`, `status: approved`).**
  - `docs/specs/entries/<id>.json` -> `docs/specs/registry.json` is the authoritative machine-readable lifecycle SSOT.
  - The doc's YAML frontmatter (`2026-10-11`) predates both implementation completion (`2026-10-12`) and the evidence-backed registry promotion (`2026-11-28`/`29`).
- **Action**: Retain registry status `implemented` (`last_updated: "2026-11-28"`). Do not downgrade the registry to `approved`, and do not churn historical YAML frontmatter solely to mirror a status already authoritative in `docs/specs/registry.json` (Check 6 passes cleanly; add a canonical `- **Status**: implemented` bullet only when a legacy doc is next edited for substance).

### 2.2 Approved UI spec queue ordering ruling

**Targeted T-20261129-005 queue (3 specs): EMPTY — zero implementation work remains.**

1. `2026-10-26-axe-sweep-remediation-design` — **CLOSED (`implemented`, PR #740)**. No follow-on implementation.
2. `2026-10-26-placement-realignment-design` — **CLOSED (`implemented`, PR #737 + #742 + #1004 S-10 + #1006 FU-6)**. Only its explicitly deferred backlog item **FU-6** (Q12 trigger-overlap review) remains open, ordered below.
3. `2026-11-18-humanize-polish-integration-design` — **CLOSED (`superseded` by `2026-11-21-humanize-server-migration-design`, PR #949)**. Explicitly blocked from implementation; the `im-not-ai` path is retired.

**Ordered follow-on execution queue (2 crisp tickets, strict sequence)**:

| Order | Work item | Scope | Why this order |
|---:|---|---|---|
| **1** | **Second-wave registry status reconciliation sweep** (docs-only) | Verify merged-PR / test evidence for the 4 remaining UI specs (`route-label-localization`, `deal-overview-ui-refinement`, `our-company-ui-refinement`, `deal-workspace-ui-redesign`) and the 15 still-`approved` specs; update shipped entries via `spec-register.ts --update <id> --status implemented` (or `superseded --superseded-by`), clearing the 10 active `audit.ts --spec-check` `>14 days` WARNs; split any genuinely unimplemented approved spec into an explicit implementation ticket | Zero runtime/UI risk; eliminates false-positive `>14 days` audit noise; prevents future fleet scans from re-queuing already-shipped specs (the exact root cause of T-20261129-005) |
| **2** | **Placement-realignment Q12 / backlog FU-6 trigger-overlap review** (`skill-lifecycle-manager`) | Execute `docs/planning/product-backlog-roadmap.md` FU-6: produce body-level trigger-overlap matrices for process-support candidates (`evidence-ledger`, `decision-record`, `research-analysis`, `meeting-facilitation` vs `stage-gate-governance` / `two-tier-approval-chain`) and redundancy candidates (`source-command-commit-push-pr` vs `sync`, `documentation-writing` vs `sample-driven-report-writing`, `explain-me`), recording attach/merge/drop rulings | Sole genuine open deliverable remaining from the originally targeted `placement-realignment` spec; requires deliberate PM skill-lifecycle judgment once the governance registry baseline is noise-free |

## 3. Accessibility & Preview Verification (ADR-0070)

**Exempt (docs-only governance/triage record; zero UI, CSS, token, schema, or runtime files modified).** Existing accessibility and table-sizing gates remain green (`tests/unit/table-sizing.test.ts`, `tests/scenarios/axe-sweep.test.ts`, Onyx `design-lint`, and WCAG AA `contrast-check`).

## 4. Consequences

- Permanently closes the T-20261129-005 dispatch with an audited Design Gate record anchored to git commit SHAs and timestamps, preventing duplicate implementation of already-shipped or superseded specs.
- Establishes an unambiguous precedence rule for legacy YAML-frontmatter design docs (`registry.json` + merged PR evidence wins over creation-time YAML `status:` when the registry timestamp is newer).
- Surfaces and sequences the remaining 19 stale-status specs (4 UI + 15 approved) and backlog FU-6 into two bounded, reviewable follow-on tickets without bloating this Design Gate PR.

## 5. Non-Goals

- No code, UI, token, schema, or skill edits in this Design Gate PR.
- No re-execution of PR #1003's already-merged registry promotions for the four T-20261129-005 specs.
- No speculative promotion of the 15 still-`approved` or 4 remaining UI specs inside this PR — each entry receives per-spec merged-artifact verification in Follow-on Ticket 1.
- No modification to `scripts/helpers/spec-header-consistency.ts` (template-delivered core helper; any YAML frontmatter parsing enhancement belongs to an upstream L0/L1 request if needed).

## 6. Follow-On Implementation Tickets

1. **Follow-on 1 (Order 1 — Registry Sweep)**: `co-newbiz: Second-wave spec registry status reconciliation (4 remaining UI specs + 15 approved specs; clear 10 >14d spec-check WARNs)` — verify each spec against git/PR/test artifacts, run `spec-register.ts --update` for shipped/superseded entries, and open explicit implementation tickets only for any spec proven unimplemented.
2. **Follow-on 2 (Order 2 — FU-6 / Q12)**: `co-newbiz: Execute placement-realignment Q12 trigger-overlap review (backlog FU-6 via skill-lifecycle-manager)` — audit trigger matrices for the 4 process-support candidates and 3 redundancy pairs in `docs/planning/product-backlog-roadmap.md` FU-6 and record PM attach/merge/drop decisions.
