import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAllowedDevOrigins } from "./lib/dev-origins.ts";
import { securityHeaderRules } from "./lib/security-headers.ts";

const appRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(/*turbopackIgnore: true*/ appRoot, "..", "..");

const nextConfig: NextConfig = {
  // Wave C-1: the E2E harness builds into its own dist dir so it never touches
  // the operator's dev (.next/dev) or production (.next) output.
  distDir: process.env.CO_NEWBIZ_DIST_DIR ?? ".next",
  // db/client.ts imports "bun:sqlite" — a Bun-runtime builtin. Route
  // Handlers under app/api/** must not be bundled for the Edge runtime
  // (which has no bun:sqlite); this config keeps them on the Node/Bun
  // server runtime, matching every route in this phase.
  serverExternalPackages: ["bun:sqlite", "playwright-core"],
  // Next/Turbopack can otherwise infer C:\git as the workspace root because
  // this workstation has parent-directory lockfiles. Scope the workspace to
  // the co-newbiz repository: wide enough for ../../db imports, narrow enough
  // to avoid tracing the whole checkout hierarchy.
  turbopack: { root: repoRoot },
  // Disk-usage guard: the Turbopack dev filesystem cache (.next/dev/cache)
  // grew to ~68GB on the operator workstation. Disabling it trades slower
  // dev-server cold starts for bounded disk use.
  experimental: {
    turbopackFileSystemCacheForDev: false,
  },
  // Remote (IP) access: dev resources (/_next/webpack-hmr etc.) are blocked
  // cross-origin by default. List every host the operator browses dev from —
  // the Tailscale IP, the LAN IP of this workstation, and the public domain
  // served through the Cloudflare tunnel (production hostname
  // newbiz.bizknights.org plus the older co-newbiz host). The tunnel targets
  // 7749, which is now the Docker production container; the dev server runs on
  // 7748. The entry stays so a dev server reached through the public name
  // does not lose HMR (403 on /_next/webpack-hmr).
  // Wave U-1 (finding 5): the dev-only Next indicator defaults to bottom-left
  // and overlaps the sidebar footer. Anchor it bottom-right (clear of the
  // sidebar); production builds never render it. tests/unit/layout-fixed.test.ts
  // guards this together with the fixed-position CSS allowlist.
  devIndicators: { position: "bottom-right" },
  // Bare hostnames/IPs only (no scheme, no port). Built-in defaults live in
  // lib/dev-origins.ts; extra hosts come from CO_NEWBIZ_ALLOWED_DEV_ORIGINS
  // (process env, else the repo-root .env). Evaluated at dev-server startup.
  allowedDevOrigins: resolveAllowedDevOrigins(repoRoot),
  // T-20261208-006 classes 5-6: one baseline on every route (CSP with
  // frame-ancestors 'none', X-Content-Type-Options, X-Frame-Options,
  // Referrer-Policy, HSTS, Permissions-Policy) and no framework banner.
  // poweredByHeader=false removes `X-Powered-By: Next.js` (version disclosure);
  // the header set lives in lib/security-headers.ts so tests assert it directly.
  // FIND-0031 (design 2026-12-18-web-assessment-residual-remediation §1):
  // the app has no next/image usage; disabling the optimizer build-side is
  // defense-in-depth behind the proxy's 404 block on /_next/image.
  images: { unoptimized: true },
  poweredByHeader: false,
  async headers() {
    return securityHeaderRules();
  },
};

export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);
