# Variant-template source preparation (phase P2)

- **Spec id**: `2026-12-23-variant-template-source-preparation-design`
- **Date**: 2026-12-23
- **Status**: implemented
- **Design of record**: workspace design `2026-12-23-co-newbiz-variant-template-design`, sections 7, 8, 9.2 and 13 (rows 4-8). Approved by the user on 2026-12-23.

## Context

This project becomes the source of the `co-newbiz` variant template. The export does not rewrite text, so
names and organization-specific content must be generic here first. The running production deployment must
not change and must need no new setting.

## Decisions

1. **Deployment names.** `image` and `container_name` move to the tracked `docker-compose.override.yml`.
   The host port is `CO_NEWBIZ_HOST_PORT` (default 7749). The volume is unchanged.
   `scripts/co-newbiz/lib/deployment-identity.ts` derives the names for deploy, scheduler and port probe.
2. **Scheduler and dev port.** `CO_NEWBIZ_INSTANCE_SLUG` (default `co-newbiz`) and `CO_NEWBIZ_DEV_PORT`
   (default 7748). The `org.bizknights.` label prefix stays, because installed LaunchAgents carry it.
3. **Image publishing** runs only when the override file deploys this repository's ghcr image or the
   repository variable `CO_NEWBIZ_PUBLISH_IMAGE` is `true`.
4. **Text.** Company-name examples are fictitious; documentation uses `newbiz.example.org`; the runbook for
   one project is generalized to `legacy-record-reconfirmation`.
5. **ssrf.** The training-profile guard moves to `db/lib/guarded-fetch.ts`; `scripts/lib/ssrf.ts` is the
   common copy again.
6. **Hold and role.** The promotion hold is lifted; `template_role: "source"` is set until the finishing step.

## Not changed

- The default host list in `app/web-next/lib/dev-origins.ts` (and its comment in `next.config.ts`):
  removing it would require a new setting on the running deployment. The template export must handle it.
- Project history under `docs/`, test fixtures, and `CO_NEWBIZ_*` identifiers.

## Verification

`docker compose config` before and after differs only by the `CO_NEWBIZ_IMAGE_SOURCE` build argument, which
carries the same image label value as before. Unit tests, type check and audit.

## Follow-up (2026-12-24): label prefix and leftover deployment names

Decision 2 kept the organization label prefix in code. The export does not rewrite text, so the prefix is now
a setting: `CO_NEWBIZ_LABEL_PREFIX`, else the prefix of the installed LaunchAgents of the same instance slug,
else `local`. The running host needs no new setting and keeps its labels. An install that would register a job
already present under another prefix is refused. The same change replaces the remaining real host and company
names in shipped files, builds test passwords at run time and repoints references to one-off scripts.

## Follow-up 2 (2026-12-24): skill capability keys, lifecycle records, pilot-case references

Seven skills whose names also exist in other variants declare a `newbiz-*` capability key and
`catalog-parity: skip`. Two skill lifecycle records are brought in line with the template lifecycle check.
Shipped text refers to pilot cases by number only and names no real companies. Functional data, lookup
probes, applied migrations, industry profiles and evaluation fixtures stay unchanged. No behavior change.

## Addendum (2026-12-24): stale content found by the first template export

The first export of `templates/co-newbiz` found stale content that the template validators reject. The source fixes it, because the export does not rewrite content.

- Runbooks and `ui-spec.md` cited `SKILL.md` paths of registry-only skills. They now cite the registry row.
- `docs/co-newbiz.context.md` no longer states a skill count, and lists the common platform agents in a table.
- `agents/docs-writer.md` no longer extends a body in the workspace root. Its own body is complete.
- Not changed: the `owner_agent` of gate G8 in `process/stages.yaml` names a human role. The `post_close` slot spans several agents, so the owner is a decision for the process owner.
