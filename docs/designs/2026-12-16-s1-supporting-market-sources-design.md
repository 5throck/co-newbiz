---
title: S1 supporting external market sources
status: implemented
spec: 2026-12-16-s1-supporting-market-sources
date: 2026-12-16
---

# S1 supporting external market sources

Record external evidence with a distinct geography, market scope or reporting year as an independent industry record. A source may link to a specific analysis version for provenance. Reject a linked version from another industry.

Add a supporting-source table and industry-scoped GET and POST routes. The MCP read and write tools share those routes in local and hosted transports. Viewers can list sources. Analysts can add sources. Validate and record the source URL, reporting year, geography, market scope, each metric's unit and stated or derived basis, and source limitations. Require an explanation for calculated figures.

Persist the canonical validated payload with a SHA-256 fingerprint scoped to the industry. An exact retry returns the existing row. Record the authenticated actor and call path on creation in the same transaction. Keep the supporting records separate from the active calibration reference and immutable analysis versions. Source registration does not trigger recomputation.

Verify authorization, retries, coexistence, and preservation of the active reference and linked analysis payload. Roll back the feature by removing its routes and tools. Retain the records unless removal is separately authorized.
