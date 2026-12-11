---
title: Anchor-source dedup — collapse duplicate source identities in S1 step-2 anchor triangulation before outlier exclusion and the consensus mean
status: draft
date: 2026-12-11
owner: quant-methodologist (design), backend-engineer (implementation), pm (dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/market-calibration.ts, docs/designs/2026-10-16-market-anchor-scope-compatibility-design.md, docs/designs/2026-09-18-s1-growth-gap-calibration-design.md, docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md
spec: 2026-12-11-anchor-source-dedup-design
---

# Design — Anchor-Source Dedup in Step-2 Anchor Triangulation

Korean appears only as UI strings in backticks. All prose is English. Code
paths are relative to `app/web-next/` unless stated.

## Problem (conclusion first)

Step 2 of the S1 market-sizing pipeline
(`lib/market-sizing-pipeline.ts` lines 1012–1083) builds the anchor pool by
concatenating two source populations and never checks whether any two of them
are the same source:

- Lines 1018–1030: three web-search queries feed `extractFromExcerpts`, whose
  validated items become `anchorWebEntries` — URL-bearing, excerpt-verified.
- Lines 1031–1049: a separate LLM call proposes up to 4 "sources" (label,
  estimate, status, methodology, optional `sourceUrl`), recalled from model
  knowledge and marked `LLM 추정, 검증 전`.
- Line 1063: `anchorSources.push(...anchorWebEntries)` appends the two pools
  with **no identity check** — not between the pools, not within either one.

One report can therefore enter the pool 2–4 times: the LLM naming it twice
under two labels, an LLM entry and a web entry describing the same report, or
the same URL surfacing under two of the three web queries. The downstream
steps then treat each row as independent evidence:

- Lines 1064–1077: the deterministic outlier rule (3x-median exclusion) runs
  on the concatenated, possibly duplicated pool — duplicates shift the
  median, so the threshold can miss a real outlier or eject a legitimate one.
- Lines 1078–1083: the anchor is the **arithmetic mean of consensus sources**
  — a duplicated report's estimate is summed multiple times, so the
  "multi-source triangulation" is decided by repeated citations of one
  report. This is the user-reported defect: the same report effectively votes
  more than once and its votes decide the anchor.

## Decision

**Dedup `anchorSources` by source identity, immediately after line 1063 and
BEFORE the outlier exclusion and the mean recomputation.** The order is not
cosmetic: a duplicated estimate distorts the median that the 3x rule keys on,
so dedup must precede the outlier pass, and it must precede the mean so each
report votes exactly once. Everything downstream keeps its existing shape:
dedup → 3x-median exclusion → mean of consensus → step-2 summary.

Dropped duplicates are not deleted from the rendered list. Each loser keeps
its array position, flips to `status: "excluded"`, and gains a merge note
(see Precedence below) — the UI already renders `status === "excluded"`
sources struck-through (`components/stages/market/SizingMarketTabs.tsx`
lines 226–234), so the merge is shown honestly with **no UI change**.

## Matching — reuse the calibration identity primitives

Source identity is matched with the matcher primitives already built for the
reference-retirement system in `lib/market-calibration.ts` (lines 128–199):
`normUrl` (scheme/www/query/trailing-slash-insensitive), `normLabel` (NFKC,
lowercase, punctuation stripped), `fuzzyUrl` (host+path with digits dropped —
catches re-dated editions, requires a real path), `fuzzyLabel` (years,
editions and generic report words dropped, ≥6-letter floor), all assembled by
the exported `isRetiredSource(retired, candidate)`.

**Chosen mechanism: call the exported
`isRetiredSource(keptList, candidate)` against the running kept-list.** Its
first parameter is documented as an arbitrary kept-list — nothing about it is
retirement-specific — so it doubles as a "matches anything already kept"
check. Justification over exporting a new `isSameSource(a, b)`:

- `isSameSource(a, b)` would be a one-line wrapper
  (`isRetiredSource([a], b)`): a new export with no new capability.
- The pipeline already imports `isRetiredSource` (it powers the `notRetired`
  closure at line 705), so the chosen mechanism adds **zero** API surface to
  `market-calibration.ts` and keeps matcher behavior, its generic-word floor,
  and its existing test coverage (`tests/unit/market-calibration.test.ts`)
  shared with the retirement system.

One type note for the implementer: the kept-list parameter is
`ReadonlyArray<{ label: string; url: string | null }>`; anchor sources always
carry a `label` (the LLM map installs the `소스 관점 #N (추정, 검증 전)`
fallback at line 1042) and `sourceUrl` is `string | undefined`, so entries
enter the kept-list as `{ label, url: sourceUrl ?? null }`.

## Precedence when duplicates collide

1. **Web-grounded beats LLM-recalled.** When a web entry (URL-verified,
   excerpt-backed) and an LLM entry share one identity, the web entry is
   kept. Because the pool is assembled LLM-first (line 1041) and web-second
   (line 1063), a naive in-order scan would keep the wrong side — the dedup
   pass therefore evaluates in precedence order: web-grounded entries first
   (original relative order), then LLM-recalled entries (original relative
   order), each tested against the running kept-list.
2. **Same tier: first occurrence wins.** Two LLM entries with one identity →
   the earlier LLM entry is kept; two web entries from different queries with
   one identity → the earlier web entry is kept.

The kept winner is the only row that participates in the median, the 3x
outlier pass, and the mean. Each dropped duplicate:

- keeps its original array position (display order does not change),
- flips `status` to `"excluded"`, and
- gains a note naming the merge: `동일 소스 중복 — 웹 접지 항목으로 통합`
  when the kept winner is the web-grounded entry; `동일 소스 중복 —
  ${kept.label}과(와) 통합` when the winner is a same-tier earlier entry.

The step-2 summary's source count (`소스 N개(제외 M개)`, line 1088) keeps
counting the rendered list as today — duplicates remain visible as
struck-through rows — but every count now corresponds to a row, not a
double-vote.

## Degenerate-case guard

Dedup can legitimately reveal that a "triangulation" was one source all
along. After dedup **and** the outlier pass, if fewer than 2 distinct
consensus sources remain, the step-2 summary string must say so instead of
presenting a mean as multi-source consensus: append `실질 단일 소스 — 교차
아님` (with the mean labeled as a single-source figure). The zero-consensus
fallback at line 1083 (`r2(median || 1.0)`) is unchanged; the guard covers
both the 1-source and 0-source outcomes. No UI change — the summary string
is already rendered as text.

## Scope

- Takes effect on the **next re-analysis**. Recorded completed analyses keep
  their recorded references and stored matrices unchanged — the same
  consistency rule as the reference-retirement amendment (2026-11-12c).
- No database schema change; no new LLM call; no new web query.

## Test plan

Extend `tests/unit/market-sizing-web-grounding.test.ts` (it already drives
the pipeline lib-level against scratch SQLite with the stubbed LLM JSON seam
and the extraction seam). Four required cases:

1. **Precedence**: stub the LLM seam to name the same report the extraction
   seam returns — assert the web entry stays `consensus`, the LLM twin is
   `excluded` with the `동일 소스 중복 — 웹 접지 항목으로 통합` note, and the
   anchor mean counts the estimate once.
2. **Same-URL dedup**: two web items with URLs equal under `normUrl` (scheme/
   www/query/trailing-slash variants) — one survives, the other is excluded
   with a merge note.
3. **Fuzzy re-dated-edition dedup**: LLM entries whose labels differ only by
   year/edition markers ("… 2030 (2025 ed.)" vs "… Outlook 2031") collapse
   via `fuzzyLabel` — first occurrence kept, later excluded; and a
   negative control where a genuinely different publisher label survives.
4. **Degenerate-case summary flag**: a stub run whose dedup + outlier pass
   leaves a single distinct consensus source — the stored step-2 summary
   contains `실질 단일 소스 — 교차 아님`; a companion case with ≥2 distinct
   consensus sources asserts the marker is absent.

## Explicitly unchanged

- The 3x-median outlier exclusion rule (threshold and semantics).
- The mean-of-consensus anchor formula and its zero-consensus fallback.
- The LLM prompt wording and the three web-search queries.
- The reference-retirement system itself (`isRetiredSource` semantics,
  `retiredExternalSources`, the `notRetired` filter) — dedup only *reads*
  the matcher; retirement behavior is untouched.
- The UI (`SizingMarketTabs.tsx`) — struck-through rendering of excluded
  sources already covers the merge display.

## Risks and limits

- `fuzzyLabel` collapses labels that share a ≥6-letter residual after
  generic-word stripping; two genuinely distinct reports from one publisher
  whose names differ only in generic words would merge (kept: the
  higher-precedence one). This risk is inherited from the retirement
  matcher, is already accepted there, and errs toward fewer votes — the safe
  direction for a mean that must not double-count.
- Dedup cannot catch identity the matchers cannot see: two different URLs
  hosting the same syndicated report text stay two sources. That residual is
  a data problem, not a logic defect, and is bounded by the "검증 전" label
  the step already carries.
