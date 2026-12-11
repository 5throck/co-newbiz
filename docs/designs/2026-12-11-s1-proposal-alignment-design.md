# S1 value-chain proposal alignment

## Problem and scope

The market structure report renders the first version of the selected analysis. The industry-detail API independently derives pending proposals by sorting version numbers across all completed analyses of the industry. Version numbers are scoped to an analysis; a higher number from an older analysis can therefore be unrelated to the displayed matrix. Its first substring match can also map different candidate names to the same master industry. Both defects can make proposals disagree with the visible report.

The target industry's position (upstream, midstream or downstream) and each candidate's relative relationship (upstream or downstream, including two-hop relationships) describe different things. Do not force these values to match. Each pending proposal must instead correspond to the exact candidate name and relationship in the matrix shown to the user.

## Requirements

1. Derive pending proposals from the same explicit analysis and version whose matrix is rendered. Bind the proposal response to immutable version identity and industry; reject mismatched or missing identity without silently falling back to another analysis. Preserve existing industry-detail consumers by separating version-specific proposal retrieval from unrelated industry data or by an explicit backward-compatible contract.
2. Clear or suppress old proposals while the selected version changes or a request is pending or fails. A late response for a previous selection must not populate the current view. A version update must refresh its candidates before approval is offered.
3. Match industry names deterministically: unique normalized exact match takes priority; use a substring match only if exactly one eligible master matches. Ambiguous, empty, unmatched or conflicting candidates remain visible as unresolved with their original name and relationship, and cannot be approved as a guessed master. Never hide an opposing relationship or substitute a master label for the source candidate without showing the source and match.
4. If multiple source candidates resolve to the same master, retain their original names and relationship in review. Do not render duplicate actionable approvals for the same master or silently merge conflicting relationships; route the conflict to unresolved manual review. Preserve active-link filtering and retired-link re-registration semantics. Use stable per-candidate keys.
5. Keep approval a human action. Do not mutate existing active or retired links, stored analyses, historical versions, or past approvals during regeneration. New candidates are derived on request, not persisted; submitting an approval uses the current verified candidate and normal authorization, validation and audit controls. Guard stale client submissions against changed selection or version; manual registration remains available under its existing rules.

## Acceptance and validation

- Two analyses for one industry, with an older analysis at v9 and a selected newer analysis at v1, show v1 candidates and relations in both the structure report and pending proposals. Test rerun, selection change, in-flight response ordering and failure.
- An exact normalized master match wins over a shorter substring candidate regardless of database row order. Multiple exact or partial matches, duplicate master mappings and contradictory relations are unresolved and cannot approve a guessed or stale target. Show original names and relationships.
- Existing links, retirement/re-registration, authorization and manual actions retain their behavior. Malformed payload and no selected version fail closed; tests verify no writes occur from reading or regenerating proposals.
- Exercise the specific report route and API together with meaningful unit and scenario tests, including keyboard access and locale parity for new visible strings. No live customer data or actual investment decision is modified.

## Evidence and limits

The production report showed repeated proposal names, but the locally inspected record did not reproduce that specific symptom. Synthetic inputs reproduce both cross-analysis version selection and fuzzy first-match collision. The implementation must establish the selected version contract before claiming the live cause is fixed.
