// i18n catalog parity (design 2026-10-23-i18n-ui-adoption §5.1; registry-driven
// since ADR-0230 / design 2026-12-16-llm-output-locale §3.2, §11.4) — the
// project-runnable form of the workspace i18n-audit skill's parity
// methodology: every resolvable locale in app/web-next/i18n/locales.json must
// mirror the master catalog's key tree (missing and extra keys both fail) and
// every value must be a non-empty string. The third-locale test proves a new
// registry entry is enforced with no code edit.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createLocaleConfig,
  defaultLocaleConfig,
  type LocaleConfig,
  type LocaleEntry,
  type LocaleRegistry,
  locales,
  masterLocale,
} from "../../app/web-next/i18n/config.ts";
import { renderFragment, renderPrompt, renderSystemPrompt } from "../../app/web-next/lib/prompts.ts";

type Catalog = Record<string, unknown>;

const LOCALES_DIR = join(import.meta.dirname, "../../app/web-next/locales");

function keyTree(obj: Catalog, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    return v !== null && typeof v === "object" ? keyTree(v as Catalog, path) : [path];
  });
}

function loadCatalog(locale: string): Catalog {
  return JSON.parse(readFileSync(join(LOCALES_DIR, `${locale}.json`), "utf8")) as Catalog;
}

/** Pure parity verdict: every resolvable locale mirrors the master key tree,
 * and every leaf value in every catalog is a non-empty string. */
export function catalogParityIssues(config: LocaleConfig, catalogs: Map<string, Catalog>): string[] {
  const issues: string[] = [];
  const master = catalogs.get(config.masterLocale);
  if (!master) return [`missing master catalog ${config.masterLocale}`];
  const masterKeys = keyTree(master).sort();
  for (const locale of config.locales) {
    const catalog = catalogs.get(locale);
    if (!catalog) {
      issues.push(`missing catalog ${locale}`);
      continue;
    }
    const keys = keyTree(catalog).sort();
    if (JSON.stringify(keys) !== JSON.stringify(masterKeys)) {
      const missing = masterKeys.filter((k) => !keys.includes(k));
      const extra = keys.filter((k) => !masterKeys.includes(k));
      issues.push(
        `${locale} key tree differs from ${config.masterLocale}: missing=${missing.join(",")} extra=${extra.join(",")}`,
      );
    }
    for (const key of keys) {
      const v = key.split(".").reduce<unknown>((acc, k) => (acc as Catalog)[k], catalog);
      if (typeof v !== "string" || v === "") issues.push(`${locale}.${key} is not a non-empty string`);
    }
  }
  return issues;
}

const productionCatalogs = new Map(locales.map((locale) => [locale, loadCatalog(locale)]));

describe("i18n catalog parity (registry-driven)", () => {
  test("every registry locale's key tree exactly mirrors the master", () => {
    const issues = catalogParityIssues(defaultLocaleConfig, productionCatalogs);
    expect(issues).toEqual([]);
  });

  test("every registry locale value is a non-empty string", () => {
    for (const locale of locales) {
      const catalog = productionCatalogs.get(locale);
      expect(catalog, `locales/${locale}.json`).toBeDefined();
      for (const key of keyTree(catalog as Catalog)) {
        const v = key.split(".").reduce<unknown>((acc, k) => (acc as Catalog)[k], catalog);
        expect(typeof v, `${locale}.${key}`).toBe("string");
        expect(v as string, `${locale}.${key}`).not.toBe("");
      }
    }
  });

  test("registry covers ko and en today", () => {
    expect([...locales].sort()).toEqual(["en", "ko"]);
    expect(masterLocale).toBe("ko");
  });
});

describe("third-locale config seam (design §11.4)", () => {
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
  const baseRegistry = JSON.parse(
    readFileSync(join(import.meta.dirname, "../../app/web-next/i18n/locales.json"), "utf8"),
  ) as LocaleRegistry;
  const injected = createLocaleConfig({
    ...baseRegistry,
    locales: [...baseRegistry.locales, jaEntry],
  });
  const masterCatalog = loadCatalog(baseRegistry.masterLocale);
  const jaCatalog = structuredClone(masterCatalog);
  const jaCatalogs = new Map<string, Catalog>([...productionCatalogs, ["ja", jaCatalog]]);

  test("injected ja flows through config with no code change", () => {
    expect(injected.isLocale("ja")).toBe(true);
    expect(injected.locales).toContain("ja");
    expect(injected.activeLocaleEntries.map((e) => e.code)).toEqual(["ko", "en"]);
    expect(injected.intlTag("ja")).toBe("ja-JP");
    expect(injected.getLocaleEntry("ja")?.fallback).toEqual(["en", "ko"]);
  });

  test("catalog parity demands ja keys and passes when the ja catalog mirrors the master", () => {
    expect(catalogParityIssues(injected, jaCatalogs)).toEqual([]);

    const failing = new Map(jaCatalogs);
    failing.delete("ja");
    const missing = catalogParityIssues(injected, failing);
    expect(missing).toContain("missing catalog ja");

    // Deleting a nested block shows up as a key-tree mismatch for ja.
    const partial = structuredClone(masterCatalog);
    delete partial.common;
    failing.set("ja", partial);
    const issues = catalogParityIssues(injected, failing);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some((issue) => issue.startsWith("ja key tree"))).toBe(true);
  });

  test("renderPrompt uses Japanese for an injected ja preview locale with no code change", () => {
    const rendered = renderPrompt("s11.report_narration", { outputLocale: "ja", config: injected });
    expect(rendered.messages[0].content).toContain("Write every narrative value in Japanese.");
    expect(rendered.messages[0].content).not.toContain("Write every narrative value in Korean.");
    expect(rendered.agent.detail?.outputLocale).toBe("ja");
    // The injected config is a test seam only — the production registry does not know ja.
    expect(() => renderPrompt("s11.report_narration", { outputLocale: "ja" })).toThrow(/invalid outputLocale 'ja'/);
    expect(renderSystemPrompt("s2.discover", "ja", injected)).toContain("Write every narrative value in Japanese.");
    expect(renderFragment("_shared.language_directive", { outputLocale: "ja", config: injected })).toStartWith(
      "Write every narrative value in Japanese.",
    );
    // fixed:<code> still pins its own language regardless of the injected locale.
    const fixed = renderPrompt("s1.industry_name_translate", { outputLocale: "ja", config: injected });
    expect(fixed.messages[0].content).toContain("Write every narrative value in English.");
  });
});
