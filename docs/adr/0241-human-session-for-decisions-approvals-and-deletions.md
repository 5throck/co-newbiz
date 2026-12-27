# ADR-0241: Decisions, approvals and deletions require a human web session

**Status**: Accepted (2026-12-26, implemented; owner-requested)
**Date**: 2026-12-26
**Design of record**: `docs/designs/2026-12-26-human-session-decision-writes-design.md`
**Related**: ADR-0154 (MCP, proposals and the human-only list), ADR-0186 (gate integrity, human-role grants), ADR-0199/0200 (origin of verdicts)

## Context

The list of human-only routes was enforced for the delegated MCP principal by the in-process port. A personal API token calling REST was refused only where a handler checked for it, so several routes that record a human decision or approval accepted a token.

## Decision

1. `app/web-next/lib/human-only-routes.ts` is the single list of human-only routes.
2. `authenticate()` refuses every bearer credential on a listed route and every bearer `DELETE` with `403 human_only`, before any handler logic. The refusal does not depend on a gate-integrity flag.
3. Where only some bodies or row states are a human act, the handler applies `humanOnlyDenied` itself.
4. Proposals, drafts and analysis runs stay open to tokens.

## Consequences

- A script that decided, approved or deleted with a token now has to leave a proposal or be done by a person.
- A new route that records a human decision must be added to the list; a new `DELETE` route is covered without any change.
- MCP tools are unaffected: none of them declares a listed route (`scripts/co-newbiz/mcp-coverage.ts`).

## Open

Long List exclusions and S7 deal-shape verdicts require a human web session. Competitor registration and market value-chain link registration retain their existing token access.
