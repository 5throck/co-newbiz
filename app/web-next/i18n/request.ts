import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, masterLocale } from "./config.ts";
import { createI18nErrorLogger } from "./diagnostics.ts";
import { negotiateLocale } from "./negotiate.ts";

type Messages = Record<string, unknown>;

/**
 * D2 fail-closed merge: the active locale's messages are laid over the ko
 * master catalog, so a key missing from the active catalog resolves to the
 * ko string — never to a raw key or an empty string.
 */
function isPlainObject(v: unknown): v is Messages {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function deepMerge(master: Messages, override: Messages): Messages {
  const out: Messages = { ...master };
  for (const [k, v] of Object.entries(override)) {
    const m = out[k];
    out[k] = isPlainObject(m) && isPlainObject(v) ? deepMerge(m, v) : v;
  }
  return out;
}

export default getRequestConfig(async () => {
  // D3: cookie → Accept-Language → defaultLocale. No [locale] route segment;
  // every URL is unchanged. Negotiation itself is pure (i18n/negotiate.ts).
  const cookieValue = (await cookies()).get(LOCALE_COOKIE)?.value;
  const headerValue = (await headers()).get("accept-language");
  const locale = negotiateLocale({ cookie: cookieValue, acceptLanguage: headerValue });

  const masterMessages = (await import(`../locales/${masterLocale}.json`)).default as Messages;
  const activeMessages =
    locale === masterLocale ? masterMessages : ((await import(`../locales/${locale}.json`)).default as Messages);

  return {
    locale,
    messages: deepMerge(masterMessages, activeMessages),
    // The deep merge pre-fills every ko key, so MISSING_MESSAGE only fires
    // for keys absent from both catalogs — a bug, but never a render breaker.
    // Log one structured warning per key instead of swallowing it silently.
    onError: createI18nErrorLogger(locale),
    getMessageFallback({ namespace, key }: { namespace?: string; key: string }) {
      return [namespace, key].filter(Boolean).join(".");
    },
  };
});
