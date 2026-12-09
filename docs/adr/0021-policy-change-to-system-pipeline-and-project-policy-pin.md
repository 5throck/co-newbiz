# ADR-0021: Policy-change-to-system pipeline and project_policy_pin

**Status**: Accepted
**Date**: 2026-08-20
**Deciders**: process-governance-manager, compliance-officer

## Context

Without a pinning mechanism, a regulation amendment would retroactively change the grading of every in-flight project the moment it takes effect, with no record of why a project changed from Green to Red overnight.

## Decision

Every project pins the policy version in effect at its start (`project_policy_pin`). Regulation changes flow through impact analysis -> change plan -> system reflection -> an explicit retroactivity decision (`policy_change`) -> notification. Silent application to in-flight projects is never allowed.

## Consequences

This is the single mechanism protecting against the design's problem #9 (regulation changes without system reflection) recurring in the other direction — a system reflection without controlled rollout.

## Implementation note (2026-12-09) — recording surface landed

The `policy_change` / `policy_impact` tables (migration 0011) now have their
writer (ticket T-20261209-003):

- `db/lib/policy-change.ts` records one `policy_change` plus N
  `policy_impact` rows in ONE transaction, inserts the
  `regulation_change` notification row in the same transaction (the
  notify.deliver tick expands it), and writes one `policy_change_recorded`
  audit entry.
- `POST /api/admin/policy-changes` is the HTTP surface (analyst or higher;
  the ADR's compliance-officer is an agent role, not a login role, so
  analyst+ is the faithful mapping).
- Retroactivity remains a HUMAN decision and is deliberately not automated:
  the route never touches `project_policy_pin`, so in-flight projects stay
  on their pinned version until a person records the re-pin and stamps
  `policy_change.applied_at`.
