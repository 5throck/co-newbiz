---
title: "Localized user-manual captures — per-locale wiki screenshots, locale-aware image serving and pending-capture notice"
status: implemented
lang: en
date: 2026-12-21
last_updated: 2026-12-21
owner: frontend-engineer; backend-engineer; docs-writer; i18n-specialist
domain: technical/app
spec: 2026-12-21-wiki-localized-captures-design
related: docs/designs/2026-12-19-multilingual-coverage-design.md, docs/designs/2026-10-13-user-manual-wiki-design.md, docs/designs/2026-10-23-wiki-in-app-viewer-design.md, docs/reports/2026-12-21-multilingual-coverage-acceptance.md
---

# Localized user-manual captures — per-locale wiki screenshots, locale-aware image serving and pending-capture notice

- **Status**: implemented (2026-12-21). Extends the multilingual wiki coverage design §9 and supersedes only its §9.3 deferral of localized screenshot captures: the user manual now stores and serves per-locale captures for `en` and `ja` alongside the Korean master set.
- **Problem**: Every wiki page in `docs/wiki/{en,ja}` referenced the shared Korean-UI PNGs under `docs/wiki/ko/images/`, and the image route served a single directory. Non-Korean pages carried the "Screenshots show the Korean UI — localized captures are pending" notice even when a localized capture could be produced.
- **Decisions**:
  1. **Per-locale capture trees.** The manual capture pipeline writes matching capture filenames to `docs/wiki/<locale>/images/` (`en`, `ja`) using the same capture IDs and image filenames as the Korean master. The shared allowlist stays the union of PNG names across locale trees, so existing pages, baseline capture IDs and manual links are unchanged.
  2. **Locale operation overrides in the capture manifest.** `docs/wiki/ko/capture-manifest.json` gains additive `locales.<en|ja>.captures.<id>` overrides for localized UI selectors (tab labels, aria labels, summary labels, scroll targets, and the localized demo rationale filled in the baseline confirmation dialog). `scripts/co-newbiz/capture-training.ts` extends `CaptureLocaleMetadata` with optional `steps`/`waitFor`/`scrollTo`/`crop` and exports `resolveCaptureOperations` (entry-level override first, then manifest-level, else base). `scripts/co-newbiz/manual-capture.ts` resolves operations for the requested locale and pins the `NEXT_LOCALE` cookie in every browser context (`ko`/`en`/`ja`), so each capture renders the exact requested UI language rather than relying on browser negotiation.
  3. **Locale-aware image links and serving.** `rewriteWikiLinks` appends `?locale=<locale>` to image URLs for non-default locales (Korean stays `/api/wiki/images/<file>`). `GET /api/wiki/images/[file]` resolves the requested `locale` query value (default `ko`) and walks the registry fallback chain (`ja → en → ko`, `en → ko`) for that file, serving the first existing localized PNG and returning the existing 404 otherwise. Filename basename normalization and the shared allowlist remain the security boundary.
  4. **Honest pending notice.** `sync-wiki-projection.ts` computes `captures_pending: true` on a non-master page only when it references an image that is absent from its own locale images directory. The wiki viewer shows the `components.wiki.capturePending` notice only for pages with `captures_pending` (index Home and detail page), so pages with complete localized captures render without the notice, while a missing localized image falls back to the Korean capture with the notice intact.
  5. **Scope**: this change adds localized static screenshot assets and serving/rendering logic only. It does not change runtime application locales, screenshot capture of live user data, auth rules, or the wiki page content structure. Capture runs use the existing isolated E2E harness and throwaway database; no shared dev/production DB or training instance is touched.
- **Verification**:
  - `bun scripts/co-newbiz/manual-capture.ts --locale en --out-dir docs/wiki/en --manifest docs/wiki/ko/capture-manifest.json` and the `ja` counterpart each produced 89 localized PNGs with 0 failures and 2 documented skips; all 89 filenames match the ko master and none is byte-identical to its ko counterpart.
  - `bun scripts/co-newbiz/sync-wiki-projection.ts --check` — fresh; 0 `captures_pending` pages across en/ja.
  - `bun test tests/unit/capture-training.test.ts tests/unit/wiki-viewer.test.ts tests/unit/wiki-locale-parity.test.ts tests/unit/wiki-projection-sync.test.ts tests/unit/wiki-api-auth.test.ts tests/unit/dockerfile-next-config-imports.test.ts` — pass.
  - `bun run typecheck:web`, `bun run lint:i18n`, `bun scripts/audit.ts --spec-evidence-enforce` and `bun scripts/validate-md-language.ts` — pass.
- **Known residual**: wiki translation pages remain AI-authored drafts pending human final review; `ja.eagerLocalization` remains off pending the OD-1 budget decision; training scenario localized content seeding remains a later training phase; the Korean deterministic-code baseline stays shrink-only.
