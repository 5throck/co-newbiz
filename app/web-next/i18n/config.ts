// Single import point for all locale knowledge (design 2026-10-23-i18n-ui-adoption, D1/D2).
//
// SSOT: ./locales.json (ADR-0230, design 2026-12-16-llm-output-locale §3). Adding a
// locale is one entry in locales.json plus locales/<code>.json — no code change.
//
// Catalog key mapping: the design's keys are flat dot-namespaced paths
// ("common.appName"); next-intl resolves nested JSON objects, so the catalog
// files under ../locales/ use nested objects whose leaf paths equal the dot
// keys — {"common": {"appName": ...}} ↔ "common.appName".
//
// Extension surface: the workspace i18n-locale-config skill's 16-locale
// baseline (en, ko, ja, zh-CN, zh-TW, de, es, fr, pt, vi, ms, id, th, ru,
// it, ar). BCP 47 canonical tags only.

import registryJson from "./locales.json";

/** A BCP 47 locale code. Validated at runtime by `isLocale` — not a closed union. */
export type Locale = string;

export type LocaleStatus = "active" | "preview" | "retired";
export type LocaleDirection = "ltr" | "rtl";

export interface LocaleEntry {
  code: Locale;
  status: LocaleStatus;
  intlTag: string;
  direction: LocaleDirection;
  /** The language's own name, shown in the locale switcher. */
  endonym: string;
  englishName: string;
  /** Fills the LLM language directive (`_shared.language_directive`). */
  llmLanguageName: string;
  /** Ordered chain tried after the requested locale. */
  fallback: Locale[];
  eagerLocalization: boolean;
}

export interface LocaleRegistry {
  $comment?: string;
  defaultLocale: Locale;
  masterLocale: Locale;
  locales: LocaleEntry[];
}

export interface LocaleConfig {
  /** Every registry entry, registry order. */
  localeEntries: readonly LocaleEntry[];
  /** Resolvable codes (active + preview), registry order. */
  locales: readonly Locale[];
  /** Switcher entries: status === "active", registry order. */
  activeLocaleEntries: readonly LocaleEntry[];
  defaultLocale: Locale;
  masterLocale: Locale;
  isLocale: (x: unknown) => x is Locale;
  localeDirection: (locale: Locale) => LocaleDirection;
  intlTag: (locale: Locale) => string;
  getLocaleEntry: (locale: string) => LocaleEntry | undefined;
}

/** Builds the derived locale API from a registry object. The default export
 * below uses ./locales.json; tests inject a registry through this factory
 * (design 2026-12-16-llm-output-locale §11.4) with no production edit. */
export function createLocaleConfig(registry: LocaleRegistry): LocaleConfig {
  const entries: LocaleEntry[] = registry.locales;
  const byCode = new Map(entries.map((entry) => [entry.code, entry]));

  function getLocaleEntry(locale: string): LocaleEntry | undefined {
    return byCode.get(locale);
  }

  function isLocale(x: unknown): x is Locale {
    if (typeof x !== "string") return false;
    const entry = byCode.get(x);
    return entry !== undefined && entry.status !== "retired";
  }

  return {
    localeEntries: entries,
    locales: entries.filter((entry) => entry.status !== "retired").map((entry) => entry.code),
    activeLocaleEntries: entries.filter((entry) => entry.status === "active"),
    defaultLocale: registry.defaultLocale,
    masterLocale: registry.masterLocale,
    isLocale,
    localeDirection(locale: Locale): LocaleDirection {
      return getLocaleEntry(locale)?.direction ?? "ltr";
    },
    intlTag(locale: Locale): string {
      return getLocaleEntry(locale)?.intlTag ?? locale;
    },
    getLocaleEntry,
  };
}

export const defaultLocaleConfig = createLocaleConfig(registryJson as LocaleRegistry);

export const localeEntries = defaultLocaleConfig.localeEntries;
export const locales = defaultLocaleConfig.locales;
export const activeLocaleEntries = defaultLocaleConfig.activeLocaleEntries;

/** Locale served when nothing negotiates, and the catalog master locale: a
 * missing key in any other catalog fails closed to the ko string (D2). */
export const defaultLocale = defaultLocaleConfig.defaultLocale;
export const masterLocale = defaultLocaleConfig.masterLocale;

/** Locale cookie read by i18n/request.ts and written by LocaleSwitcher. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** The 16-locale baseline of skills/i18n-locale-config (extension surface only). */
export const LOCALE_BASELINE = [
  "en",
  "ko",
  "ja",
  "zh-CN",
  "zh-TW",
  "de",
  "es",
  "fr",
  "pt",
  "vi",
  "ms",
  "id",
  "th",
  "ru",
  "it",
  "ar",
] as const;

export const isLocale = defaultLocaleConfig.isLocale;
export const localeDirection = defaultLocaleConfig.localeDirection;
export const intlTag = defaultLocaleConfig.intlTag;
export const getLocaleEntry = defaultLocaleConfig.getLocaleEntry;

/**
 * Pick a value from a locale-keyed map along the registry fallback chain:
 * the resolved locale first, then its registry `fallback` chain, then
 * `defaultLocale` and `masterLocale`. Locale tags outside the registry (for
 * example an unregistered regional tag) try their base language first.
 *
 * This is the registry-driven replacement for `locale === "en" ? ... : ...`
 * branches over two-language display pairs (`{ko, en}`); pairs stay valid
 * schema data, while locale selection comes from `i18n/locales.json`.
 */
export function pickLocalizedValue<T>(
  locale: string | null | undefined,
  values: Readonly<Record<string, T>>,
  config: LocaleConfig = defaultLocaleConfig,
): T | undefined {
  const raw = typeof locale === "string" ? locale.trim() : "";
  const entry = raw ? config.getLocaleEntry(raw) : undefined;
  const chain: string[] = [];
  if (entry && entry.status !== "retired") {
    chain.push(entry.code, ...entry.fallback);
  } else if (raw) {
    chain.push(raw);
    const base = raw.split("-")[0];
    if (base && base !== raw) chain.push(base);
  }
  chain.push(config.defaultLocale, config.masterLocale);
  for (const code of chain) {
    if (code && Object.hasOwn(values, code)) return values[code];
  }
  return undefined;
}

/** A resolved-message lookup bound to a locale (the shape of next-intl's t(), including its optional ICU values argument). Label-map constants store full catalog keys; components resolve them through a TranslatorFn at render. */
export type TranslatorFn = (key: string, values?: Record<string, string | number | Date>) => string;

const CATALOG_KEY = /^(stages|common|pages)\.[A-Za-z0-9_.]+$/;
/** Resolves every catalog-key string inside a label map (nested objects included) so consumers render text, never a dotted key. */
export function resolveLabels<T>(tr: TranslatorFn, value: T): T {
  if (typeof value === "string") return (CATALOG_KEY.test(value) ? tr(value) : value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => resolveLabels(tr, v)) as unknown as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveLabels(tr, v)])) as T;
  }
  return value;
}
