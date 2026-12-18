// @version 1.0.0
// Proxy-level public page sliding-window limiter — FIND-0015 SSR limb
// (design 2026-12-18-web-assessment-residual-remediation-design §3).
//
// Bounds unauthenticated public document/page requests that can render the
// Next.js SSR shell for one trusted client identity. Keyed by
// resolveClientIdentity().key: the edge secret authenticates CF-Connecting-IP;
// without it every caller shares the single `untrusted-direct` bucket, so a
// forged forwarding header cannot mint a fresh page bucket.
//
// RSC (`RSC` header) and router-prefetch (`Next-Router-Prefetch` header)
// requests are excluded: authenticated App Router navigation/prefetch fan-out
// (~30 requests per page load) would otherwise consume one document budget,
// while unauthenticated RSC/prefetch requests return a cheap 307 with 0 bytes
// (measured on dev) and cannot render the SSR document shell.
//
// In-memory, per-process (accepted residual: single container today, a restart
// widens one window). The map is bounded: past MAX_TRACKED_PAGE_IDENTITIES new
// keys share one overflow bucket, and expired timestamps are pruned so memory
// stays bounded.

import { resolveClientIdentity } from "./client-identity.ts";

export const PUBLIC_PAGE_WINDOW_MS = 60_000;
export const PUBLIC_PAGE_MAX_REQUESTS = 120;
export const MAX_TRACKED_PAGE_IDENTITIES = 10_000;
export const OVERFLOW_PAGE_KEY = "__overflow__";

const pageHits = new Map<string, number[]>();

export interface PublicTrafficLimits {
  windowMs?: number;
  max?: number;
  maxKeys?: number;
}

export type PublicTrafficDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * True only for non-API document/page requests that can render the public SSR
 * shell: GET or HEAD, path not under /api/ (including /api/health), not one of
 * the skipped framework/asset paths, and not an App Router RSC/prefetch request
 * (those are navigation/redirect traffic, not document loads).
 */
export function isPublicPageRequest(pathname: string, method: string, headers?: Headers): boolean {
  const m = method.toUpperCase();
  if (m !== "GET" && m !== "HEAD") return false;
  if (headers && (headers.has("rsc") || headers.has("next-router-prefetch"))) return false;
  if (pathname === "/api" || pathname.startsWith("/api/")) return false;
  if (pathname.startsWith("/_next/image")) return false;
  if (pathname === "/_next/static" || pathname.startsWith("/_next/static/")) return false;
  if (pathname === "/favicon.ico") return false;
  return true;
}

function sweepExpired(now: number, windowMs: number): void {
  for (const [key, timestamps] of pageHits) {
    if (timestamps.length === 0 || now - timestamps[timestamps.length - 1] >= windowMs) pageHits.delete(key);
  }
}

/**
 * Account one public page request for the request's trusted identity.
 * Sliding window: PUBLIC_PAGE_MAX_REQUESTS per PUBLIC_PAGE_WINDOW_MS. Over the
 * limit returns the whole seconds until the oldest counted request leaves the
 * window (minimum 1) without recording the denied hit.
 */
export function checkPublicPageTraffic(
  request: Request,
  now: number = Date.now(),
  limits: PublicTrafficLimits = {},
): PublicTrafficDecision {
  const windowMs = limits.windowMs ?? PUBLIC_PAGE_WINDOW_MS;
  const max = limits.max ?? PUBLIC_PAGE_MAX_REQUESTS;
  const maxKeys = limits.maxKeys ?? MAX_TRACKED_PAGE_IDENTITIES;

  let key = resolveClientIdentity(request).key;
  if (!pageHits.has(key) && pageHits.size >= maxKeys) {
    sweepExpired(now, windowMs);
    if (!pageHits.has(key) && pageHits.size >= maxKeys) key = OVERFLOW_PAGE_KEY;
  }

  const recent = (pageHits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    pageHits.set(key, recent);
    const oldest = recent[0] ?? now;
    const remainingMs = oldest + windowMs - now;
    const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  pageHits.set(key, recent);
  return { allowed: true };
}

/** Test-only reset so page-limiter state does not leak across suites. */
export function resetPublicTrafficGuardForTest(): void {
  pageHits.clear();
}

/** Test-only tracked-key count to assert the bounded-map invariant. */
export function publicTrafficGuardTrackedKeysForTest(): number {
  return pageHits.size;
}

/** Test-only timestamp count for one tracked key (assert per-key array bound). */
export function publicTrafficGuardHitsForTest(key: string): number {
  return pageHits.get(key)?.length ?? 0;
}
