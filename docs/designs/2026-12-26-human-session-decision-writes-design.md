# Human session for decisions, approvals and deletions

- **Spec id**: `2026-12-26-human-session-decision-writes-design`
- **Date**: 2026-12-26
- **Status**: implemented

## Context

Gate decisions already require a human web session (`2026-12-26-gate-decision-human-session-design`). Other
records a person owns were still writable with a personal API token. A probe of every listed human-only route
with a write-scoped token showed that many did not refuse it.

## Decisions

1. One dependency-free list, `lib/human-only-routes.ts`, shared by `authenticate()` and the MCP in-process port.
2. `authenticate()` answers `403 human_only` to any bearer credential on a listed route or on any `DELETE`.
3. In-handler checks for body- or state-dependent acts: four-axis completion, completing an establishment step,
   approving a proposed value-chain link, accepting calibration proposals, deciding a grade adjustment,
   recording an investment-review step, confirming committee minutes, excluding a Short List candidate.
4. Added to the list: opportunity status updates, driver links, checklist screening, committee positions,
   review acknowledgements and audit samples, screening judgements, proposal ignore, competitor exclusion and
   restore, financial-source identifier choice, profile overrides, group business targets, synergy shortlist
   verdicts and added areas, value-chain link decisions, sizing corrections and waivers, business-case line
   edits, S9 capability verdicts and DD-domain adoption, risk assessment, DD finding corrections, partner
   candidate updates, compensation package entry, share links, interpretations.
5. Open to tokens: proposals, drafts, analysis and collection runs, evidence records that an MCP tool writes,
   and filing a waiver request.
6. Admin writes need no entry: an admin API token never holds the write scope.

## Compatibility

Scripts that used a token for the acts above receive `403 human_only`. No schema change.

## Verification

`tests/unit/human-only-routes-token.test.ts` (every listed route, every `DELETE` handler, encoded path,
open machine paths), `tests/unit/human-only-conditional-token.test.ts`, `scripts/co-newbiz/mcp-coverage.ts`,
unit tests and audit.

## Owner decision: exclusion and deal-shape verdicts

Long List candidate exclusion and recording the S7 deal-shape verdict require
a human web session. Use the shared route list to refuse REST bearer tokens
and delegated MCP callers. Remove both write tools from discovery. Deal-shape
reads and proposals, competitor registration, and market value-chain link
registration retain their existing access.
