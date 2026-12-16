// Pure locale negotiation (ADR-0230 decision 4, design 2026-12-16-llm-output-locale §4.1).
// Precedence: explicit -> cookie -> profile -> Accept-Language -> defaultLocale.
// next-intl's request config and route handlers both call this, so the order
// lives in one place.

import { type Locale, type LocaleConfig, defaultLocaleConfig } from "./config.ts";

export interface NegotiateLocaleInput {
  /** Explicit `locale` in the body or query (API/MCP callers). */
  explicit?: string | null;
  /** `NEXT_LOCALE` cookie value. */
  cookie?: string | null;
  /** `app_user.preferred_locale` (wired in PR 4; null placeholder today). */
  profile?: string | null;
  /** `Accept-Language` header value. */
  acceptLanguage?: string | null;
}

/** Accept-Language with q-values, matched against the resolvable locale set
 * (exact tag first, then language subtag). */
function negotiateAcceptLanguage(header: string, locales: readonly Locale[]): Locale | null {
  const entries = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      let q = 1;
      for (const p of params) {
        const m = p.trim().match(/^q=([^\s]+)$/);
        if (m) q = Number.parseFloat(m[1]);
      }
      return { tag: tag.trim(), q: Number.isFinite(q) ? q : 1 };
    })
    .filter((e) => e.tag.length > 0 && e.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of entries) {
    const exact = locales.find((l) => l.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const base = (tag.split("-")[0] ?? tag).toLowerCase();
    const byBase = locales.find((l) => l.toLowerCase() === base);
    if (byBase) return byBase;
  }
  return null;
}

/** Resolves the requested locale from explicit, cookie, profile, Accept-Language
 * and finally the registry default. Unknown or retired codes are skipped. */
export function negotiateLocale(
  input: NegotiateLocaleInput,
  config: Pick<LocaleConfig, "locales" | "defaultLocale" | "isLocale"> = defaultLocaleConfig,
): Locale {
  const { explicit, cookie, profile, acceptLanguage } = input;
  if (config.isLocale(explicit)) return explicit;
  if (config.isLocale(cookie)) return cookie;
  if (config.isLocale(profile)) return profile;
  if (acceptLanguage) {
    const negotiated = negotiateAcceptLanguage(acceptLanguage, config.locales);
    if (negotiated) return negotiated;
  }
  return config.defaultLocale;
}
