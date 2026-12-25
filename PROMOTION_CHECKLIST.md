# PROMOTION_CHECKLIST.md — Phase B Promotion Conditions

> ## Promotion hold lifted (2026-12-23)
>
> The user approved promoting this project to `templates/co-newbiz/` in chat on
> 2026-12-23. This lifts the standing directive of 2026-08-29, which required
> that permission. The approved plan is the workspace design
> `2026-12-23-co-newbiz-variant-template-design` (open decisions O1-O4; O3 was
> changed: this project stays an upgrade target once the template is finished).
>
> The template is finished (design §9.3, 2026-12-25): the temporary
> `template_role` field is removed and the delivery baseline at the export
> commit is recorded, so this project is an ordinary upgrade target of
> `templates/co-newbiz`. Run an upgrade dry run and review it before applying.
> The readiness gate verifies technical readiness only.

| # | Condition | Verification | Status |
|---|-----------|--------------|--------|
| 1 | All agents defined with 3-Section structure | bun run agent:verify | Pending |
| 2 | All domain SKILL.md files completed | bun scripts/validate-skills.ts | Pending |
| 3 | Domain workflows completed with legal_basis field (if applicable) | bun scripts/audit.ts | Pending |
| 4 | Audit script passes with 0 errors | bun scripts/audit.ts | Pending |
| 5 | AGENTS.md updated with variant agent roster | bun run agent:verify | Pending |
| 6 | Platform parity validated (CLAUDE.md ↔ GEMINI.md) | From workspace root: run template parity check (L0-only script) | Pending |
| 7 | _ORIGIN.md Phase B manual steps reviewed | Human review | Pending |
