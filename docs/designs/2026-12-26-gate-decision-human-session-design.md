# Gate decisions are recorded from a human web session

- **Spec id**: `2026-12-26-gate-decision-human-session-design`
- **Date**: 2026-12-26
- **Status**: implemented

## Context

A gate verdict is a human act (boundary #2). The two routes that record it,
`POST /api/opportunities/[id]/gate-decisions` and `POST /api/projects/[id]/gate-decisions`, checked the
role of the caller but not how the caller was signed in.

## Decisions

1. Both routes apply `humanSessionDenied` (ADR-0186 design 3.14), as the countersign route does: a web
   session of a non-agent account is required. Any other caller gets `403 human_only` and nothing is
   written. The check does not depend on a gate-integrity flag.
2. Every decision value (go, hold, kill) is covered.
3. `GET` on both routes is unchanged, so read tools keep working with tokens.
4. Proposals are unchanged: an agent records a proposal, and the confirm page runs the decision route with
   the confirming person's own session.
5. Demo and training seeds call the library functions directly and are unaffected.

## Out of scope

Other human-owned records (route decision, closure, transition decision and similar) are not changed here.

## Compatibility

A script that recorded gate decisions with a personal API token must now propose them and have a person
confirm them.

## Verification

`tests/unit/gate-decisions-human-session.test.ts` covers both routes (token, delegated principal, web
session). Unit tests and audit.
