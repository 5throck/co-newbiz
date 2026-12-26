# Favicon and two wording follow-ups

- **Spec id**: `2026-12-26-ui-followups-design`
- **Date**: 2026-12-26
- **Status**: implemented

## Context

`/favicon.ico` returned 404 on every page. A skill line and a code comment carried project history
that says nothing to a new reader.

## Decision

1. Add `app/web-next/app/favicon.ico` (a plain mark, no brand asset).
2. Drop the version-lineage note from the `systematic-market-sizing` skill (1.9.4).
3. State only the design reason in the `marketBriefExample` comment.

## Not changed

Administrator screens call only administrator APIs. The 403 answers seen before come from business
pages that an administrator opens by URL, which is the intended role separation.
