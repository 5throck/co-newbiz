# Admin row action button layout (design 2026-12-19)

- **Status**: implemented
- **Date**: 2026-12-19
- **Scope**: `/admin/source-domains` and `/admin/schedule` row actions (`SourceDomainsSection.tsx`, `ScheduleSection.tsx`, `app/styles.css`)

## Context

Owner requests: on `/admin/source-domains`, the row Edit and Deactivate buttons should sit side
by side; on `/admin/schedule`, the Deactivate/Activate toggle should sit after the History and
Edit buttons and side by side with them.

## Changes

1. **Source-domains actions.** `app/web-next/components/admin/SourceDomainsSection.tsx`:
   the actions span uses `className="actions-row actions-nowrap"`, and
   `SOURCE_DOMAIN_COL_PCT` is rebalanced to `[9, 12, 18, 10, 6, 8, 8, 7, 8, 14]` (sum 100;
   priority 8%, domains 18%, updated 8%, actions 14%).
2. **Schedule actions.** `app/web-next/components/admin/console/ScheduleSection.tsx`: the
   Deactivate/Activate toggle moves out of the status cell (the status cell keeps the chip and
   health chips only) into the actions row as the third `btn-ghost btn-sm` button after
   History and Edit, using its existing `onClick` and labels; the actions span uses
   `actions-row actions-nowrap`. `SCHEDULE_COL_PCT` is rebalanced to `[39, 12, 10, 10, 11, 18]`
   (sum 100; name remains widest at 39%, actions 18%).
3. **Style.** `app/web-next/app/styles.css` adds
   `.sizing-actions-cell > .actions-row.actions-nowrap { flex-wrap: nowrap; }` after the
   existing wrap rule; the higher specificity keeps the row buttons on one line.

## Accessibility and preview verification

- **Accessibility**: existing buttons keep their labels/`aria-label`s; the only order change is
  the toggle moving into the action group, and no keyboard behavior is lost. `nowrap`
  prevents visual wrapping/overlap.
- **Preview verification** (ADR-0065 / ADR-0070): `tests/unit/admin-source-domains-ui.test.ts`
  and `tests/unit/admin-schedule-panel.test.ts` pass (84 tests; column width sums/constraints,
  `actions-nowrap` assertions, toggle order and no status-cell toggle); Biome clean; web
  `tsc --noEmit` exit 0; checked via dev hot reload on `127.0.0.1:7748`.
