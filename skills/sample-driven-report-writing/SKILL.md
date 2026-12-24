---
lang: ko
lang_reason: proper-noun
catalog-parity: skip  # variant-maintained fork — excluded from the root Variant-Exclusive catalog
name: sample-driven-report-writing
capability: newbiz-sample-driven-report-writing
scope: co-newbiz
owner: process-governance-manager
lifecycle:
  phase: production
status: active
version: "1.2.1"
last_reviewed: 2026-12-24
description: >
  Implements the ic-preparation activity (S11) report drafting: shaping an IC report from an approved sample structure so that sections, evidence references and the verified / could not verify / needs judgement split stay consistent. Does not author analysis content or build the deck (executive-presentation).
  Use when: "report writing", "sample report", "report drafting", "IC report structure", "feasibility report", "investment report", "사업성 보고서", "타당성 보고서".
metadata:
  triggers:
    - report writing
    - sample report
    - report drafting
    - IC report structure
    - feasibility report
    - investment report
    - 사업성 보고서
    - 타당성 보고서
---

# sample-driven-report-writing

Owned by `process-governance-manager`. Referenced from: ic-preparation activity in `process/flow.spec.yaml` (S11).

The owning procedure is authoritative for what happens and when; this skill carries only how to do the work and never restates procedure steps.

## Artifact

report draft following the sample structure, with each section citing its source artifact.

## Feasibility report structure and decision gates

When the report is a feasibility or investment review, use this section order (drop a section only when the user explicitly says so, never as a silent aside): executive summary (decision context, headline numbers, dominant risk); opportunity definition (site or asset, variants, decision to be made); comparable-case analysis (table plus conflicting-source ranges); risk-category table with one verdict and its search evidence per category and a callout for the 1–3 dominant factors; business-model/deal-structure options and what each shifts; detailed material-risk sections; financial model (method, assumptions, scenario results, breakeven and sensitivity); conclusion restating the scenario numbers explicitly; gated recommendation (go / conditional go / no-go per variant with conditions to meet before committing capital and kill criteria that reverse the decision); sources.

Pull every number from one exported model/result snapshot so the body, tables and conclusion cannot drift. State what remains unverified, including estimates that are benchmark-based rather than quoted. Apply the isolation rule: no content from another engagement. The recommendation is the report's advice; the final verdict is recorded by a named human with rationale and gate conditions, never treated as recorded by the agent.

## Boundaries

- Output is a proposal; only a person records a decision, gate verdict or waiver.
- State explicitly what could not be verified; silence is never read as approval.
