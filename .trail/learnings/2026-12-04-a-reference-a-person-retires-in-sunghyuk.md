---
title: A reference a person retires in the calibration loop is never auto-picked again by web search or the LLM prior
author: SungHyuk
date: 2026-12-04
branch: main
id: l-8473b731
scope: repo
status: active
src: agent
touches:
  - app/web-next/lib/market-calibration.ts
  - app/web-next/lib/market-sizing-pipeline.ts
  - scripts/co-newbiz/i18n-lint.baseline.json
  - tests/unit/market-growth-staleness.test.ts
---

## Decided
- Plain-retired references (superseded_at set, superseded_by NULL) are a per-industry blocklist. The pipeline skips any matching web-extracted forecast or consensus and any LLM-prior answer, and the LLM prompts name the retired sources. Rows replaced by a newer reference (superseded_by set) are updates, not rejections, so they are not blocked.
- Only a person can bring a retired source back, by recording it again in the panel.

## Watch out
- Matching is by normalized URL (scheme, www, query and trailing slash ignored) or normalized label (case, spacing and punctuation ignored). A retired report that reappears under a different label and URL is not caught.

In the code: retiredExternalSources / isRetiredSource in app/web-next/lib/market-calibration.ts; notRetired and retiredPromptNote in app/web-next/lib/market-sizing-pipeline.ts.
