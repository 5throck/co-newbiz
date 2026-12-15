// 읽기 시점 앵커 소스 중복 표시 제거 (design 2026-12-15) — 저장된 v12형
// 페이로드에서 같은 URL 문서를 가리키는 synthetic external_reference 행과
// "외부 참조 일치" 배지를 숨긴다. 헬퍼는 순수 함수이며 저장 페이로드를 바꾸지
// 않는다. 실제 distinct-reference synthetic 행은 그대로 보인다.
import { describe, expect, test } from "bun:test";
import {
  isSyntheticExternalReferenceSource,
  visibleAnchorSources,
  visibleExternalReferenceMatch,
} from "../../app/web-next/lib/anchor-source-evidence.ts";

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
const { SizingSizeTab } = (await import(`${WEB}/components/stages/market/SizingMarketTabs.tsx`)) as {
  SizingSizeTab: unknown;
};

type Source = {
  label: string;
  estimate: number;
  status: "consensus" | "excluded";
  methodology?: string;
  sourceUrl?: string;
  note?: string;
};

const PRIMARY_URL = "https://www.precedenceresearch.com/hydrogen-market";

const v12Sources = (): Source[] => [
  {
    label: "LLM 선험 소스",
    estimate: 300,
    status: "excluded",
    methodology: "모델 기억",
    note: "recollection",
  },
  {
    label: "Hydrogen Market Companies, Size & Trends 2026-2035 (검증 전 제안) — $304.73B",
    estimate: 304.73,
    status: "consensus",
    methodology: "웹 검색 발췌 추출 (기준 2026년)",
    sourceUrl: PRIMARY_URL,
    note: "웹 검색 발췌",
  },
  {
    label: "Hydrogen Market Companies, Size & Trends 2026-2035 (검증 전 제안) — $594.97B",
    estimate: 594.97,
    status: "excluded",
    methodology: "웹 검색 발췌 추출 (기준 2035년)",
    sourceUrl: "https://www.precedenceresearch.com/hydrogen-market?utm_source=dup",
    note: "동일 소스 중복 — 통합",
  },
  {
    label: "Hydrogen Market Companies, Size & Trends 2026-2035 (검증 전 제안)",
    estimate: 594.97,
    status: "consensus",
    methodology: "external_reference — 기록 참조 2035년 규모 (격차 +19.80%)",
    sourceUrl: PRIMARY_URL,
    note: "기록된 외부 참조와 규모 일치 — external_reference 기원",
  },
];

describe("visibleAnchorSources — 읽기 시점 synthetic 중복 제거", () => {
  test("같은 URL 문서를 가리키는 synthetic external_reference 행을 숨긴다 (v12 페이로드)", () => {
    const sources = v12Sources();
    const frozen = sources.map((s) => Object.freeze({ ...s }));
    Object.freeze(frozen);
    const visible = visibleAnchorSources(frozen);
    expect(visible).toHaveLength(3);
    expect(visible.some((s) => isSyntheticExternalReferenceSource(s))).toBe(false);
    // 원본(저장 페이로드)은 변경하지 않는다.
    expect((frozen as Source[]).some((s) => isSyntheticExternalReferenceSource(s))).toBe(true);
    expect(frozen).toHaveLength(4);
    // 기본 웹 소스와 기존 dedup_loser 줄은 그대로 남는다.
    expect(visible.filter((s) => s.sourceUrl?.includes("precedenceresearch.com"))).toHaveLength(2);
    expect(visible[0].label).toBe("LLM 선험 소스");
    expect(visible[1].estimate).toBe(304.73);
  });

  test("서로 다른 참조 URL의 synthetic 행은 그대로 보인다", () => {
    const sources: Source[] = [
      {
        label: "웹 primary",
        estimate: 12,
        status: "consensus",
        methodology: "웹 검색 발췌 추출",
        sourceUrl: PRIMARY_URL,
      },
      {
        label: "기록 전망 보고서",
        estimate: 14,
        status: "consensus",
        methodology: "external_reference — 기록 참조 2030년 규모 (격차 +13.8%)",
        sourceUrl: "https://example.com/recorded",
      },
    ];
    const visible = visibleAnchorSources(sources);
    expect(visible).toHaveLength(2);
    expect(visible[1].label).toBe("기록 전망 보고서");
  });

  test("일반 행은 모두 그대로 남는다 (URL 중복·URL 누락·excluded 포함)", () => {
    const sources: Source[] = [
      { label: "A", estimate: 1, status: "consensus", sourceUrl: "https://example.com/a/" },
      { label: "B", estimate: 2, status: "excluded", sourceUrl: "http://www.example.com/a" },
      { label: "C", estimate: 3, status: "consensus" },
      { label: "D", estimate: 4, status: "consensus", sourceUrl: "" },
    ];
    expect(visibleAnchorSources(sources)).toEqual(sources);
  });

  test("URL 없는 synthetic 행은 보수적으로 유지한다", () => {
    const sources: Source[] = [
      { label: "웹 primary", estimate: 12, status: "consensus", sourceUrl: PRIMARY_URL },
      {
        label: "웹 primary",
        estimate: 14,
        status: "consensus",
        methodology: "external_reference — 기록 참조 2030년 규모",
      },
    ];
    const visible = visibleAnchorSources(sources);
    expect(visible).toHaveLength(2);
  });

  test("같은 URL의 synthetic 행이 둘이면 첫 행만 남긴다", () => {
    const sources: Source[] = [
      {
        label: "ref 1",
        estimate: 14,
        status: "consensus",
        methodology: "external_reference — 기록 참조 2030년 규모",
        sourceUrl: PRIMARY_URL,
      },
      {
        label: "ref 2",
        estimate: 15,
        status: "consensus",
        methodology: "external_reference — 기록 참조 2030년 규모",
        sourceUrl: PRIMARY_URL,
      },
    ];
    const visible = visibleAnchorSources(sources);
    expect(visible).toHaveLength(1);
    expect(visible[0].label).toBe("ref 1");
  });
});

describe("visibleExternalReferenceMatch — 같은 문서 match 배지 숨김", () => {
  const match = {
    referenceId: "ref-1",
    sizeB: 594.97,
    deviationPct: 19.8,
    sourceUrl: PRIMARY_URL,
  };

  test("match.sourceUrl이 비-synthetic 앵커 소스 URL과 같은 문서면 배지를 숨긴다", () => {
    expect(visibleExternalReferenceMatch(match, v12Sources())).toBeUndefined();
    // URL 정체성 정규화(www/query/slash 변형)도 같은 문서로 판정한다.
    expect(
      visibleExternalReferenceMatch(
        { ...match, sourceUrl: "http://precedenceresearch.com/hydrogen-market/?utm_source=x" },
        v12Sources(),
      ),
    ).toBeUndefined();
  });

  test("서로 다른 참조 URL의 match 배지는 그대로 보인다", () => {
    const sources: Source[] = [
      {
        label: "웹 primary",
        estimate: 12,
        status: "consensus",
        sourceUrl: PRIMARY_URL,
      },
    ];
    const distinct = { ...match, sourceUrl: "https://example.com/recorded" };
    expect(visibleExternalReferenceMatch(distinct, sources)).toEqual(distinct);
  });

  test("match.sourceUrl이 없거나 비어 있으면 배지를 유지한다 (얼굴 없는 숨김 금지)", () => {
    const sources: Source[] = [{ label: "웹 primary", estimate: 12, status: "consensus", sourceUrl: PRIMARY_URL }];
    expect(visibleExternalReferenceMatch({ ...match, sourceUrl: null }, sources)).toEqual({
      ...match,
      sourceUrl: null,
    });
    expect(visibleExternalReferenceMatch({ ...match, sourceUrl: undefined }, sources)).toEqual({
      ...match,
      sourceUrl: undefined,
    });
    expect(visibleExternalReferenceMatch(undefined, sources)).toBeUndefined();
    expect(visibleExternalReferenceMatch(null, sources)).toBeUndefined();
  });

  test("synthetic 행만 같은 URL이면(비-synthetic 없음) 배지는 숨기지 않는다", () => {
    const sources: Source[] = [
      {
        label: "ref",
        estimate: 594.97,
        status: "consensus",
        methodology: "external_reference — 기록 참조 2035년 규모",
        sourceUrl: PRIMARY_URL,
      },
    ];
    expect(visibleExternalReferenceMatch(match, sources)).toEqual(match);
  });
});

describe("SizingSizeTab — 저장된 v12형 페이로드 렌더", () => {
  test("같은 URL synthetic 소스 행과 '외부 참조 일치' 배지가 보이지 않는다", () => {
    const matrix = {
      anchor: {
        sources: v12Sources(),
        total: 304.73,
        distinctVerified: 1,
        externalReferenceMatch: {
          referenceId: "ref-1",
          sizeB: 594.97,
          deviationPct: 19.8,
          sourceUrl: PRIMARY_URL,
        },
      },
    };
    const html = renderToStaticMarkup(
      createElement(
        NextIntlClientProvider,
        { locale: "ko", messages: ko, now: new Date(), timeZone: "Asia/Seoul" },
        createElement(SizingSizeTab, { ctx: { tab: "size", matrix } }),
      ),
    );
    expect(html).toContain("$304.73B");
    expect(html).not.toContain("external_reference — 기록 참조 2035년 규모");
    expect(html).not.toContain("기록된 외부 참조와 규모 일치");
    expect(html).not.toContain("외부 참조 일치");
  });

  test("서로 다른 참조 URL의 synthetic 소스와 match 배지는 그대로 렌더된다", () => {
    const matrix = {
      anchor: {
        sources: [
          {
            label: "웹 primary",
            estimate: 12,
            status: "consensus",
            methodology: "웹 검색 발췌 추출 (기준 2026년)",
            sourceUrl: PRIMARY_URL,
            note: "웹 검색 발췌",
          },
          {
            label: "기록 전망 보고서",
            estimate: 14,
            status: "consensus",
            methodology: "external_reference — 기록 참조 2030년 규모 (격차 +13.8%)",
            sourceUrl: "https://example.com/recorded",
            note: "기록된 외부 참조와 규모 일치 — external_reference 기원",
          },
        ],
        total: 12,
        distinctVerified: 1,
        externalReferenceMatch: {
          referenceId: "ref-2",
          sizeB: 14,
          deviationPct: 13.8,
          sourceUrl: "https://example.com/recorded",
        },
      },
    };
    const html = renderToStaticMarkup(
      createElement(
        NextIntlClientProvider,
        { locale: "ko", messages: ko, now: new Date(), timeZone: "Asia/Seoul" },
        createElement(SizingSizeTab, { ctx: { tab: "size", matrix } }),
      ),
    );
    expect(html).toContain("기록 전망 보고서");
    expect(html).toContain("external_reference — 기록 참조 2030년 규모");
    expect(html).toContain("외부 참조 일치");
  });
});
