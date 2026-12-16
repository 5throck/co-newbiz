// Server-side deterministic-prose rendering (design §8 read path): non-UI
// consumers (MCP responses, report composer, API projections) render ProseRef
// codes with next-intl `createTranslator` in the viewer/user locale so no raw
// code object leaks.
import { createTranslator } from "next-intl";
import ko from "../../locales/ko.json";
import en from "../../locales/en.json";
import { defaultLocale, isLocale, type Locale } from "../../i18n/config.ts";
import {
  isProseRef,
  parseStoredProseRef,
  recognizeLegacyProse,
  renderProseValue,
  type ProseRef,
  type ProseTranslator,
  type ProseValue,
} from "./prose.ts";

type Messages = Record<string, unknown>;
const CATALOGS: Record<string, Messages> = {
  ko: ko as Messages,
  en: en as Messages,
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Fail-closed merge (same as i18n/request.ts): the active locale is laid over
 * the ko master so a missing key resolves to the ko string, never a raw key. */
function deepMerge(master: Messages, override: Messages): Messages {
  const out: Messages = { ...master };
  for (const [k, v] of Object.entries(override)) {
    const m = out[k];
    out[k] = isPlainObject(m) && isPlainObject(v) ? deepMerge(m, v) : v;
  }
  return out;
}

const translatorCache = new Map<string, ProseTranslator>();

export function resolveProseLocale(locale?: string | null): Locale {
  return isLocale(locale) ? locale : defaultLocale;
}

export function createProseTranslator(locale?: string | null): ProseTranslator {
  const loc = resolveProseLocale(locale);
  const cached = translatorCache.get(loc);
  if (cached) return cached;
  const master = CATALOGS[defaultLocale] ?? {};
  const selected = CATALOGS[loc] ?? {};
  const messages = loc === defaultLocale ? master : deepMerge(master, selected);
  const t = createTranslator({ locale: loc, messages }) as unknown as (
    key: string,
    params?: Record<string, unknown>,
  ) => string;
  const translator: ProseTranslator = (key, params) => {
    try {
      return t(key, params);
    } catch {
      return key;
    }
  };
  translatorCache.set(loc, translator);
  return translator;
}

/** Render one ProseValue server-side in a locale. */
export function translateProseValue(value: ProseValue | null | undefined, locale?: string | null): string {
  if (value === null || value === undefined) return "";
  return renderProseValue(value, createProseTranslator(locale));
}

/** Render a ProseRef server-side. */
export function translateProseRef(ref: ProseRef, locale?: string | null): string {
  return createProseTranslator(locale)(ref.code, ref.params);
}

/** Recursively replace ProseRef objects (and fixed legacy constants held as
 * strings) in a response copy. The stored payload is never mutated. Used at
 * server output boundaries (MCP / API) so raw code objects never leak. */
export function localizeProseDeep<T>(value: T, locale?: string | null): T {
  const t = createProseTranslator(locale);
  const walk = (v: unknown): unknown => {
    if (isProseRef(v)) return t(v.code, v.params);
    if (typeof v === "string") {
      const legacy = recognizeLegacyProse(v);
      return legacy ? t(legacy.code, legacy.params) : v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (isPlainObject(v)) {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v)) out[k] = walk(val);
      return out;
    }
    return v;
  };
  return walk(value) as T;
}

/** Render a TEXT column that may carry a JSON-encoded ProseRef (changelog /
 * confidence_basis) or a legacy prose value. */
export function translateStoredColumn(raw: string | null | undefined, locale?: string | null): string | null {
  if (raw === null || raw === undefined) return null;
  const ref = parseStoredProseRef(raw);
  if (ref) return createProseTranslator(locale)(ref.code, ref.params);
  return raw;
}

/** Server-side pseudolocale-safe marker render: marker tokens / legacy marker
 * text in narrative strings are rendered as their catalog label (plain text) so
 * MCP output never exposes a raw token. UI chips use lib/markers.ts. */
export function renderMarkerTokensPlain(text: string, locale?: string | null): string {
  if (typeof text !== "string" || text === "") return text;
  const t = createProseTranslator(locale);
  return text
    .replace(/\[\[needs_verification\]\]/g, () => t("common.markers.needs_verification"))
    .replace(/\[\[estimate_needs_verification\]\]/g, () => t("common.markers.estimate_needs_verification"))
    .replace(/\[\[insufficient_evidence\]\]/g, () => t("common.markers.insufficient_evidence"));
}

export function renderProseListServer(
  values: ReadonlyArray<ProseValue> | null | undefined,
  locale?: string | null,
  separator = "",
): string {
  if (!Array.isArray(values)) return "";
  const t = createProseTranslator(locale);
  return values.map((v) => renderProseValue(v, t)).join(separator);
}
