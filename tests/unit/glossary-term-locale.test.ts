// @version 1.0.0
// GlossaryTerm popover locale fallback (batch D, ADR-0230 / design
// 2026-12-16-llm-output-locale Q7/Q8, ADR-0108 content deferral): glossary
// definitions exist only in Korean, so the English UI shows a localized notice
// ("English definition is not available — showing Korean."), tags the Korean
// body with lang="ko", leads with the English term name, and never duplicates
// identical names ("WACC (WACC)"); the Korean UI shows the Korean definition
// with no fallback notice.
import { describe, expect, test } from "bun:test";

const WEB = "../../app/web-next";
const { renderToStaticMarkup } = (await import(`${WEB}/node_modules/react-dom/server.js`)) as {
  renderToStaticMarkup: (el: unknown) => string;
};
const { createElement } = (await import(`${WEB}/node_modules/react/index.js`)) as {
  createElement: (type: unknown, props: unknown, ...c: unknown[]) => unknown;
};
const { NextIntlClientProvider } = (await import(`${WEB}/node_modules/next-intl`)) as {
  NextIntlClientProvider: unknown;
};
const ko = (await import(`${WEB}/locales/ko.json`)).default as Record<string, unknown>;
const en = (await import(`${WEB}/locales/en.json`)).default as Record<string, unknown>;
const { GlossaryTermPopover } = (await import(`${WEB}/components/GlossaryTerm.tsx`)) as {
  GlossaryTermPopover: unknown;
};

interface TermData {
  key: string;
  ko: string;
  en: string;
  category: string;
  definition_ko: string;
  why_it_matters_ko: string;
}

const WACC: TermData = {
  key: "WACC",
  ko: "가중평균자본비용",
  en: "WACC",
  category: "financial",
  definition_ko: "부채와 자본의 조달비용을 가중평균한 할인율.",
  why_it_matters_ko: "할인율의 기준이 된다.",
};

const SAME_NAME: TermData = {
  key: "DSCR",
  ko: "DSCR",
  en: "DSCR",
  category: "financial",
  definition_ko: "원리금 상환 능력 비율.",
  why_it_matters_ko: "대출 약정의 기준 지표다.",
};

function render(data: TermData, locale: "ko" | "en"): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, messages: locale === "ko" ? ko : en, now: new Date(), timeZone: "Asia/Seoul" },
      createElement(GlossaryTermPopover, { data }),
    ),
  );
}

function notices(locale: "ko" | "en"): string {
  const catalog = (locale === "ko" ? ko : en) as {
    components: { glossaryTerm: { koreanOnlyNotice: string } };
  };
  return catalog.components.glossaryTerm.koreanOnlyNotice;
}

describe("GlossaryTermPopover locale fallback", () => {
  test("en: localized notice, English name first, Korean definition tagged lang=ko", () => {
    const html = render(WACC, "en");
    expect(html).toContain(notices("en"));
    expect(html).toContain("English definition is not available — showing Korean.");
    expect(html).toContain("WACC");
    expect(html).toContain('<span lang="ko">가중평균자본비용</span>');
    expect(html).not.toContain("가중평균자본비용 (WACC)");
    expect(html).toContain('<p lang="ko">부채와 자본의 조달비용을 가중평균한 할인율.</p>');
    expect(html).toContain('class="glossary-why" lang="ko"');
    expect(html).toContain("할인율의 기준이 된다.");
  });

  test("ko: Korean definition is the source text, no fallback notice", () => {
    const html = render(WACC, "ko");
    expect(html).not.toContain(notices("ko"));
    expect(html).not.toContain(notices("en"));
    expect(html).toContain("가중평균자본비용");
    expect(html).toContain("WACC");
    expect(html).toContain('<p lang="ko">부채와 자본의 조달비용을 가중평균한 할인율.</p>');
  });

  test("identical Korean and English names render once (no 'DSCR (DSCR)')", () => {
    for (const locale of ["ko", "en"] as const) {
      const html = render(SAME_NAME, locale);
      expect(html).toContain("<strong>DSCR</strong>");
      expect(html).not.toContain("DSCR (DSCR)");
      expect(html).not.toContain("DSCR (");
    }
  });

  test("en with no English name falls back to the Korean term and still shows the notice", () => {
    const html = render({ ...WACC, en: "" }, "en");
    expect(html).toContain(notices("en"));
    expect(html).toContain("가중평균자본비용");
  });

  test("both catalogs carry a non-empty notice and en copy is Hangul-free", () => {
    expect(notices("ko").length).toBeGreaterThan(0);
    expect(notices("en").length).toBeGreaterThan(0);
    expect(notices("en")).not.toMatch(/[\uAC00-\uD7A3]/);
  });
});
