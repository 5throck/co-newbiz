// @version 1.0.0
/**
 * Wiki locale infrastructure parity (multilingual coverage design 2026-12-19
 * §9): existing ko tree remains fully projected under WIKI_BY_LOCALE and the
 * backward-compatible exports, registry-driven locale selection, fallback
 * behavior (en → ko, ja → en → ko) while en/ja source trees are absent,
 * legacy filename-slug alias resolution, locale-aware link rewriting / alert
 * labels / default image label, and locale-aware library manual link mapping.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  defaultRewriteContext,
  getWikiFooter,
  getWikiIndex,
  getWikiPage,
  getWikiSidebarGroups,
  listWikiLocales,
  listWikiPages,
  renderWikiMarkdown,
  resolveProjectedSlug,
  resolveWikiImageFile,
  resolveWikiLocale,
  resolveWikiPage,
  rewriteWikiLinks,
  wikiHref,
  wikiLocaleChain,
} from "../../app/web-next/lib/wiki.ts";
import {
  WIKI_BY_LOCALE,
  WIKI_CONTENT,
  WIKI_LOCALES,
  WIKI_PAGES,
  WIKI_PAGE_INDEX,
  WIKI_SIDEBAR_GROUPS,
} from "../../app/web-next/lib/wiki.generated.ts";
import { buildLibraryLinks, pageIdentity } from "../../scripts/co-newbiz/sync-wiki-projection.ts";

const ROOT = join(import.meta.dirname, "../..");

describe("ko tree remains the projected default with backward-compatible exports", () => {
  test("registry locales with source trees are reported; ko is present", () => {
    expect(listWikiLocales()).toEqual(["ko"]);
    expect(WIKI_LOCALES).toEqual(["ko"]);
    expect(Object.keys(WIKI_BY_LOCALE)).toEqual(["ko"]);
    expect(WIKI_BY_LOCALE.ko).toBeDefined();
  });

  test("backward-compatible exports mirror WIKI_BY_LOCALE.ko", () => {
    const ko = WIKI_BY_LOCALE.ko;
    expect(WIKI_PAGES).toEqual(ko.pages);
    expect(WIKI_CONTENT).toEqual(ko.content);
    expect(WIKI_SIDEBAR_GROUPS).toEqual(ko.sidebarGroups);
    expect(WIKI_PAGES.length).toBe(37);
    expect(WIKI_PAGES[0].slug).toBe("Home");
    expect(WIKI_PAGE_INDEX.Home).toBeDefined();
    expect(WIKI_PAGE_INDEX.Home.locales).toEqual(["ko"]);
    expect(WIKI_PAGES.every((p) => p.lang === "ko")).toBe(true);
    expect(listWikiPages().length).toBe(37);
    expect(getWikiSidebarGroups().length).toBeGreaterThan(0);
    expect(getWikiFooter().length).toBeGreaterThan(0);
  });

  test("projected ko slugs and image allowlist stay unchanged", () => {
    expect(getWikiPage("31-공통-S9-실사")?.slug).toBe("31-공통-S9-실사");
    expect(resolveWikiImageFile("common-01-login.png")).toBe("common-01-login.png");
    expect(defaultRewriteContext("ko").locale).toBe("ko");
    expect(rewriteWikiLinks("[실사](31-공통-S9-실사.md)", defaultRewriteContext("ko"))).toBe(
      "[실사](/wiki/31-공통-S9-실사)",
    );
  });
});

describe("locale fallback chains while en/ja trees are absent", () => {
  test("registry chain order: en → ko, ja → en → ko", () => {
    expect(wikiLocaleChain("ko")).toEqual(["ko"]);
    expect(wikiLocaleChain("en")).toEqual(["en", "ko"]);
    expect(wikiLocaleChain("ja")).toEqual(["ja", "en", "ko"]);
  });

  test("resolveWikiLocale falls back to ko and reports metadata", () => {
    expect(resolveWikiLocale("ko").info).toEqual({ requested: "ko", served: "ko", isFallback: false });
    const en = resolveWikiLocale("en");
    expect(en.info).toEqual({ requested: "en", served: "ko", isFallback: true });
    expect(en.projection.pages.length).toBe(37);
    const ja = resolveWikiLocale("ja");
    expect(ja.info).toEqual({ requested: "ja", served: "ko", isFallback: true });
    const unknown = resolveWikiLocale("not-a-locale");
    expect(unknown.info.served).toBe("ko");
  });

  test("index and page lookups serve ko content with fallback metadata", () => {
    const indexEn = getWikiIndex("en");
    expect(indexEn.locale).toEqual({ requested: "en", served: "ko", isFallback: true });
    expect(indexEn.pages.length).toBe(37);
    expect(indexEn.locale.isFallback).toBe(true);

    const pageEn = resolveWikiPage("Home", "en");
    expect(pageEn?.page.slug).toBe("Home");
    expect(pageEn?.locale).toEqual({ requested: "en", served: "ko", isFallback: true });
    expect(getWikiPage("53-브라운필드-S9-실사", "ja")?.slug).toBe("53-브라운필드-S9-실사");
    expect(resolveWikiPage("99-없는-문서", "en")).toBeNull();
  });
});

describe("legacy filename-slug aliases and canonical ids", () => {
  test("pageIdentity supports shared ASCII id frontmatter with legacy alias", () => {
    expect(pageIdentity("31-공통-S9-실사", { id: "31-common-s9-dd" })).toEqual({
      slug: "31-common-s9-dd",
      fileSlug: "31-공통-S9-실사",
      aliased: true,
    });
    expect(pageIdentity("31-공통-S9-실사", {})).toEqual({
      slug: "31-공통-S9-실사",
      fileSlug: "31-공통-S9-실사",
      aliased: false,
    });
  });

  test("resolveProjectedSlug resolves aliases, canonical keys, and rejects prototypes", () => {
    const projection = {
      content: {
        "31-common-s9-dd": { slug: "31-common-s9-dd" },
      },
      aliases: { "31-공통-S9-실사": "31-common-s9-dd" },
    };
    expect(resolveProjectedSlug(projection as never, "31-공통-S9-실사")).toEqual({
      canonicalSlug: "31-common-s9-dd",
      aliasUsed: true,
    });
    expect(resolveProjectedSlug(projection as never, "31-common-s9-dd")).toEqual({
      canonicalSlug: "31-common-s9-dd",
      aliasUsed: false,
    });
    expect(resolveProjectedSlug(projection as never, "__proto__")).toBeNull();
    expect(resolveProjectedSlug(projection as never, "constructor")).toBeNull();
  });
});

describe("locale-aware rendering and links", () => {
  test("non-default requested locale adds ?locale= to rewritten wiki links", () => {
    const ctx = defaultRewriteContext("en");
    expect(rewriteWikiLinks("[홈](Home.md)", ctx)).toBe("[홈](/wiki?locale=en)");
    expect(rewriteWikiLinks("[S9](31-공통-S9-실사.md#m-a)", ctx)).toBe("[S9](/wiki/31-공통-S9-실사?locale=en#m-a)");
    expect(wikiHref(null, "en")).toBe("/wiki?locale=en");
    expect(wikiHref("31-공통-S9-실사", "en")).toBe("/wiki/31-공통-S9-실사?locale=en");
    expect(wikiHref("Home", "ko")).toBe("/wiki/Home");
  });

  test("alert labels and default full-size label follow the locale catalogs (ja preview falls back to en)", () => {
    expect(renderWikiMarkdown("> [!NOTE]\n> x\n", { locale: "en" })).toContain(">Note<");
    expect(renderWikiMarkdown("> [!WARNING]\n> x\n", { locale: "en" })).toContain(">Warning<");
    expect(renderWikiMarkdown("> [!NOTE]\n> x\n", { locale: "ko" })).toContain(">노트<");
    expect(renderWikiMarkdown("> [!NOTE]\n> x\n", { locale: "ja" })).toContain(">Note<");
    const imgEn = renderWikiMarkdown("![Login](/x.png)", { locale: "en" });
    expect(imgEn).toContain('aria-label="Open full size: Login"');
    const imgKo = renderWikiMarkdown("![로그인](/x.png)", { locale: "ko" });
    expect(imgKo).toContain('aria-label="원본 크기로 열기: 로그인"');
  });

  test("locale manual links map ko targets to the locale counterpart and fall back to ko", () => {
    const docs = [
      { id: "man-admin-manual", file: "docs/manuals/admin-manual.md", lang: "en" },
      { id: "man-admin-manual_ko", file: "docs/manuals/admin-manual_ko.md", lang: "ko" },
      { id: "man-admin-manual_ja", file: "docs/manuals/admin-manual_ja.md", lang: "ja" },
      { id: "man-ops-manual_ko", file: "docs/manuals/ops-manual_ko.md", lang: "ko" },
    ];
    const target = ["../../manuals/admin-manual_ko.md", "../../manuals/ops-manual_ko.md"];
    expect(buildLibraryLinks(target, docs, "ko")).toEqual({
      "../../manuals/admin-manual_ko.md": "man-admin-manual_ko",
      "../../manuals/ops-manual_ko.md": "man-ops-manual_ko",
    });
    expect(buildLibraryLinks(target, docs, "en")).toEqual({
      "../../manuals/admin-manual_ko.md": "man-admin-manual",
      "../../manuals/ops-manual_ko.md": "man-ops-manual_ko",
    });
    expect(buildLibraryLinks(target, docs, "ja")).toEqual({
      "../../manuals/admin-manual_ko.md": "man-admin-manual_ja",
      "../../manuals/ops-manual_ko.md": "man-ops-manual_ko",
    });
  });

  test("wiki viewer sources no longer hardcode catalogText('ko') or docs/wiki/ko path text", () => {
    const lib = readFileSync(join(ROOT, "app/web-next/lib/wiki.ts"), "utf-8");
    const indexPage = readFileSync(join(ROOT, "app/web-next/app/wiki/page.tsx"), "utf-8");
    const detailPage = readFileSync(join(ROOT, "app/web-next/app/wiki/[slug]/page.tsx"), "utf-8");
    expect(lib).not.toContain('catalogText("ko"');
    expect(indexPage).not.toContain("docs/wiki/ko");
    expect(detailPage).not.toContain("docs/wiki/ko");
    expect(indexPage).toContain("useLocale()");
    expect(detailPage).toContain("useLocale()");
    expect(indexPage).toContain("fallbackNotice");
    expect(detailPage).toContain("fallbackNotice");
  });
});
