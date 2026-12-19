# Source-domain registry table and modal polish (design 2026-12-19)

- **Status**: implemented
- **Date**: 2026-12-19
- **Scope**: `/admin/source-domains` registry table and add/edit form (`app/web-next/components/admin/SourceDomainsSection.tsx`, `SourceDomainForm.tsx`)
- **Follows**: `2026-12-18-source-domain-id-cell-plain-design.md` (plain ID cell kept intact)

## Context

Owner feedback on the `/admin/source-domains` screen: the priority column was squeezed and
cramped; domains-cell content overlapped adjacent columns; the last-updated column was too
large; registry add should be handled in a popup rather than an inline card; and the priority
and status columns should be center-aligned.

## Changes

- **Modal popup form.** `SourceDomainForm` now renders inside `.modal-backdrop` +
  `.modal-panel` with `role="dialog"`, `aria-modal="true"` and `aria-labelledby` pointing at
  the heading id, using the shared `useModalFocus(onCancel)` for initial focus, Tab focus
  trap, Escape close and focus return. The backdrop closes on click and the panel stops click
  propagation. Form fields, names, validation, error, saving and candidate-note behavior are
  unchanged. The top add button (`openCreate`), row edit (`openEdit`) and candidate row add
  (`prefillFromCandidate`) all open the modal; cancel and submit close it as before. The
  earlier plain ID cell from `2026-12-18-source-domain-id-cell-plain-design.md` stays intact.
- **Registry table widths.** Final
  `SOURCE_DOMAIN_COL_PCT = [9, 13, 19, 11, 6, 8, 8, 7, 9, 10]` (sum 100):
  - **Priority** (8%, index 5): header and cell use `whitespace-nowrap text-center` and
    `tabular-nums whitespace-nowrap text-center` plain text respectively; no interactive
    control is added.
  - **Domains** (19%, index 2): `<td className="min-w-0">` with a
    `flex min-w-0 flex-wrap` container; each domain `<code>` carries
    `min-w-0 max-w-full break-all whitespace-normal` so long domains wrap inside their own
    column and never overlap neighboring columns.
  - **Last updated** (9%, index 8): `<td className="min-w-0">`; the date line uses
    `min-w-0 break-words [overflow-wrap:anywhere]` and the `updated_by` line uses
    `min-w-0 break-all`, keeping both lines and the existing `formatDateTime` formatting.
- **Centered priority and status columns.** The Priority (`colPriority`) header/cell and the
  Status (`colActive`) header/cell carry `text-center`: priority is
  `whitespace-nowrap text-center` (header) and `tabular-nums whitespace-nowrap text-center`
  (cell), still plain non-interactive text; Status uses `text-center` around the unchanged
  status chip.

## Accessibility and preview verification

- **Accessibility**: the modal follows the existing `.modal-backdrop`/`.modal-panel` +
  `useModalFocus` pattern (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus
  trap, Escape, focus restoration). Table columns remain non-interactive text apart from the
  existing action buttons; the whitespace/wrapping and center-alignment changes improve
  readability without removing information, and the status chip is unchanged.
- **Preview verification** (ADR-0065 / ADR-0070): source-text and unit tests in
  `tests/unit/admin-source-domains-ui.test.ts` (30 pass) cover the modal shell for
  create/edit/candidate paths, column width sum and constraints (priority >= 8, domains >= 18,
  updated <= 9), wrapping classes, center alignment for priority and status headers/cells, and
  the non-interactive priority cell; plus
  `tsc --noEmit` in `app/web-next` (`bun run typecheck:web`). The page was checked via live
  hot-reload on dev `127.0.0.1:7748` (no screenshot attached).
