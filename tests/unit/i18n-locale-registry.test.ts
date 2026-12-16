// Locale registry SSOT checks (ADR-0230 decision 1, design
// 2026-12-16-llm-output-locale §3, §11.4). The registry JSON is the single
// source for locales, default/master locale, direction, Intl tag, switcher
// entries and LLM language names.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  LOCALE_COOKIE,
  activeLocaleEntries,
  defaultLocale,
  defaultLocaleConfig,
  getLocaleEntry,
  intlTag,
  isLocale,
  localeDirection,
  localeEntries,
  locales,
  masterLocale,
} from "../../app/web-next/i18n/config.ts";
import registryJson from "../../app/web-next/i18n/locales.json";
import type { LocaleRegistry } from "../../app/web-next/i18n/config.ts";

describe("i18n/locales.json registry SSOT", () => {
  const registry = registryJson as LocaleRegistry;

  test("declares the design §3 shape for ko and en", () => {
    expect(typeof registry.$comment).toBe("string");
    expect(registry.$comment).toContain("ADR-0230");
    expect(registry.defaultLocale).toBe("ko");
    expect(registry.masterLocale).toBe("ko");
    expect(registry.locales.map((entry) => entry.code)).toEqual(["ko", "en"]);
    expect(registry.locales[0]).toEqual({
      code: "ko",
      status: "active",
      intlTag: "ko-KR",
      direction: "ltr",
      endonym: "한국어",
      englishName: "Korean",
      llmLanguageName: "Korean",
      fallback: [],
      eagerLocalization: true,
    });
    expect(registry.locales[1]).toEqual({
      code: "en",
      status: "active",
      intlTag: "en-US",
      direction: "ltr",
      endonym: "English",
      englishName: "English",
      llmLanguageName: "English",
      fallback: ["ko"],
      eagerLocalization: true,
    });
  });

  test("config exports derive from the JSON", () => {
    expect(locales).toEqual(["ko", "en"]);
    expect(localeEntries).toEqual(registry.locales);
    expect(activeLocaleEntries.map((entry) => entry.endonym)).toEqual(["한국어", "English"]);
    expect(defaultLocale).toBe("ko");
    expect(masterLocale).toBe("ko");
    expect(LOCALE_COOKIE).toBe("NEXT_LOCALE");
    expect(localeDirection("ko")).toBe("ltr");
    expect(localeDirection("en")).toBe("ltr");
    expect(intlTag("ko")).toBe("ko-KR");
    expect(intlTag("en")).toBe("en-US");
    expect(getLocaleEntry("ko")?.llmLanguageName).toBe("Korean");
    expect(getLocaleEntry("en")?.llmLanguageName).toBe("English");
  });

  test("isLocale validates against non-retired registry entries", () => {
    expect(isLocale("ko")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("ja")).toBe(false);
    expect(isLocale("")).toBe(false);
    expect(isLocale(null)).toBe(false);
    expect(isLocale(undefined)).toBe(false);
    expect(isLocale(42)).toBe(false);
    expect(defaultLocaleConfig.masterLocale).toBe("ko");
  });

  test("registry file is referenced by the switcher through config, not a closed union", () => {
    const switcher = readFileSync(
      join(import.meta.dirname, "../../app/web-next/components/LocaleSwitcher.tsx"),
      "utf8",
    );
    expect(switcher).toContain("activeLocaleEntries");
    expect(switcher).toContain("endonym");
    expect(switcher).not.toContain('"ko" | "en"');
  });
});
