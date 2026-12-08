// @version 1.0.0
// Trusted client-identity source for every unauthenticated surface that needs
// a per-caller bucket: authentication, self-registration, OAuth dynamic client
// registration, and public share-link lookup (T-20261208-006 class 1).
//
// DEPLOYMENT PRECONDITION (docs/runbooks/deployment.md §8):
//   production runs behind the Cloudflare tunnel: cloudflared terminates TLS
//   and forwards to the container, whose host port is loopback-bound
//   (`127.0.0.1:7749:7749` in docker-compose.yml). Cloudflare sets
//   `CF-Connecting-IP` and the origin is unreachable from any other interface,
//   so an unauthenticated client cannot spoof that header. The app trusts it
//   only when `CO_NEWBIZ_TRUST_PROXY_HEADERS=cloudflare` (set in .env.prod).
//
// When the deployment does not declare a trusted proxy, this module does NOT
// fall back to X-Forwarded-For or X-Real-IP — those are client-controlled on a
// direct connection and were the spoofable key the assessment flagged. Every
// caller instead shares one `untrusted-direct` bucket, which fails CLOSED:
// a spoofed forwarding header can never mint a fresh bucket, so the limit
// still holds (it simply also throttles legitimate callers together, which is
// the correct trade-off until a trusted edge is declared).

import { isIP } from "node:net";
import { normalizeIp, rateKey } from "./ip.ts";

/** Bucket shared by every caller when no trusted proxy is declared. */
export const UNTRUSTED_IDENTITY = "untrusted-direct";

export interface ClientIdentity {
  /** Stable, bounded rate-limit bucket key (IPv4 address or IPv6 /64). */
  key: string;
  /** Normalized source address when the trusted edge supplied one. */
  ip: string | null;
  /** True only when the address was authored by the declared trusted proxy. */
  trusted: boolean;
}

/** True when the operator declared Cloudflare as the trusted edge. */
export function trustsCloudflareProxy(): boolean {
  return (process.env.CO_NEWBIZ_TRUST_PROXY_HEADERS ?? "").trim().toLowerCase() === "cloudflare";
}

/**
 * Resolve the caller's identity from a header an unauthenticated client cannot
 * spoof. Only `CF-Connecting-IP` is considered, and only in Cloudflare mode.
 * Anything missing, oversized, or not an IP literal falls into the shared
 * untrusted bucket (never a caller-supplied forwarding value).
 */
export function resolveClientIdentity(request: Request): ClientIdentity {
  if (trustsCloudflareProxy()) {
    const raw = request.headers.get("cf-connecting-ip")?.trim() ?? "";
    // The header is a bare address; bound it and reject non-IP literals so a
    // garbage value cannot become its own unbounded bucket.
    if (raw && raw.length <= 64) {
      const cleaned = raw.startsWith("[") && raw.endsWith("]") ? raw.slice(1, -1) : raw;
      if (isIP(cleaned)) {
        const ip = normalizeIp(cleaned) ?? cleaned;
        return { key: rateKey(ip), ip, trusted: true };
      }
    }
  }
  return { key: UNTRUSTED_IDENTITY, ip: null, trusted: false };
}

/** Convenience wrapper for limiter maps keyed by the trusted bucket. */
export function clientIdentityKey(request: Request): string {
  return resolveClientIdentity(request).key;
}
