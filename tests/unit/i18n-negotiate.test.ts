// Locale negotiation precedence (ADR-0230 decision 4, design
// 2026-12-16-llm-output-locale §4.1): explicit -> cookie -> profile ->
// Accept-Language -> defaultLocale, extracted into i18n/negotiate.ts.
import { describe, expect, test } from "bun:test";
import {
  createLocaleConfig,
  defaultLocaleConfig,
  type LocaleEntry,
  type LocaleRegistry,
} from "../../app/web-next/i18n/config.ts";
import { negotiateLocale } from "../../app/web-next/i18n/negotiate.ts";
import registryJson from "../../app/web-next/i18n/locales.json";

describe("negotiateLocale precedence", () => {
  test("explicit wins over cookie, profile and Accept-Language", () => {
    const locale = negotiateLocale({
      explicit: "en",
      cookie: "ko",
      profile: "ko",
      acceptLanguage: "ko-KR,ko;q=0.9",
    });
    expect(locale).toBe("en");
  });

  test("cookie wins over profile and Accept-Language when explicit is absent", () => {
    const locale = negotiateLocale({
      cookie: "en",
      profile: "ko",
      acceptLanguage: "ko-KR,ko;q=0.9",
    });
    expect(locale).toBe("en");
  });

  test("profile wins over Accept-Language when explicit and cookie are absent (PR4 seam)", () => {
    const locale = negotiateLocale({
      profile: "en",
      acceptLanguage: "ko-KR,ko;q=0.9",
    });
    expect(locale).toBe("en");
  });

  test("Accept-Language is used when explicit, cookie and profile are absent or invalid", () => {
    const locale = negotiateLocale({
      explicit: "xx",
      cookie: "yy",
      profile: "zz",
      acceptLanguage: "en-US,en;q=0.9",
    });
    expect(locale).toBe("en");
  });

  test("defaultLocale is the final fallback", () => {
    expect(negotiateLocale({})).toBe(defaultLocaleConfig.defaultLocale);
    expect(negotiateLocale({ explicit: null, cookie: null, profile: null, acceptLanguage: null })).toBe("ko");
    expect(negotiateLocale({ acceptLanguage: "fr-FR,de;q=0.8" })).toBe("ko");
  });

  test("whitespace and unsupported values are skipped", () => {
    expect(negotiateLocale({ explicit: "", cookie: " en ", acceptLanguage: "en" })).toBe("en");
    expect(negotiateLocale({ cookie: "not-a-locale", acceptLanguage: "en" })).toBe("en");
  });
});

describe("negotiateLocale Accept-Language parsing", () => {
  test("q-values select the highest-priority supported tag", () => {
    expect(negotiateLocale({ acceptLanguage: "fr;q=1.0,en;q=0.5,ko;q=0.8" })).toBe("ko");
    expect(negotiateLocale({ acceptLanguage: "en;q=0.4,ko;q=0.9" })).toBe("ko");
    expect(negotiateLocale({ acceptLanguage: "ko;q=0,en;q=0.5" })).toBe("en");
  });

  test("exact tag matches case-insensitively, then base language subtag", () => {
    expect(negotiateLocale({ acceptLanguage: "KO-kr" })).toBe("ko");
    expect(negotiateLocale({ acceptLanguage: "en-GB,en;q=0.9" })).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "ko-KR" })).toBe("ko");
  });

  test("malformed q-values fall back to q=1 and the list still resolves", () => {
    expect(negotiateLocale({ acceptLanguage: "en;q=abc,ko;q=0.2" })).toBe("en");
  });
});

describe("negotiateLocale third-locale config seam (design §11.4)", () => {
  const jaEntry: LocaleEntry = {
    code: "ja",
    status: "preview",
    intlTag: "ja-JP",
    direction: "ltr",
    endonym: "日本語",
    englishName: "Japanese",
    llmLanguageName: "Japanese",
    fallback: ["en", "ko"],
    eagerLocalization: false,
  };
  const registry = registryJson as LocaleRegistry;
  const injected = createLocaleConfig({
    ...registry,
    locales: [...registry.locales, jaEntry],
  });

  test("cookie resolves ja in the injected registry", () => {
    expect(negotiateLocale({ cookie: "ja" }, injected)).toBe("ja");
  });

  test("Accept-Language resolves ja by exact tag and base language", () => {
    expect(negotiateLocale({ acceptLanguage: "ja-JP,ja;q=0.9" }, injected)).toBe("ja");
    expect(negotiateLocale({ acceptLanguage: "ja" }, injected)).toBe("ja");
  });

  test("preview locale is resolvable, default config does not know ja", () => {
    expect(injected.isLocale("ja")).toBe(true);
    expect(defaultLocaleConfig.isLocale("ja")).toBe(false);
    expect(negotiateLocale({ cookie: "ja" })).toBe("ko");
  });

  test("retired locale is skipped in negotiation", () => {
    const retired = createLocaleConfig({
      ...registry,
      locales: [
        ...registry.locales,
        {
          code: "de",
          status: "retired",
          intlTag: "de-DE",
          direction: "ltr",
          endonym: "Deutsch",
          englishName: "German",
          llmLanguageName: "German",
          fallback: [],
          eagerLocalization: false,
        },
      ],
    });
    expect(retired.isLocale("de")).toBe(false);
    expect(retired.locales).not.toContain("de");
    expect(negotiateLocale({ cookie: "de", acceptLanguage: "en" }, retired)).toBe("en");
  });
});
