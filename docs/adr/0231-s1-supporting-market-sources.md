---
lang: en
status: Accepted
date: 2026-12-16
---

# ADR-0231: Store S1 supporting market sources separately

The existing external reference writer supersedes the active reference and affects sizing calibration. Supporting sources may use different market definitions and years.

Store supporting sources in a dedicated table, with a link to the industry and an optional link to an immutable sizing version. Use the same authenticated REST routes for both MCP transports. Deduplicate identical submissions and audit each first write. Preserve the existing reference selection and sizing behavior.

See [the design](../designs/2026-12-16-s1-supporting-market-sources-design.md).
