// 전파 표시 계층 (design 2026-12-12-s1-consistency §6.3, 결정 5 조각 1 ②) —
// 목록 칩(PropagationChip)과 리포트 패널(PropagationPanelView)을 ko·en 카탈로그로
// 렌더해 두 언어 모두에서 실제로 그려지는지 고정한다. 서버 계산·전이·사슬은
// sizing-propagation.test.ts가 맡고, 이 파일은 표시만 본다.
import { describe, expect, test } from "bun:test";
import type { PropagationItem } from "../../app/web-next/components/stages/market/types.ts";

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
const ko = (await import(`${WEB}/locales/ko.json`)).default as Record<string, any>;
const en = (await import(`${WEB}/locales/en.json`)).default as Record<string, any>;
const { PropagationChip, PropagationPanelView } = (await import(
  `${WEB}/components/stages/market/PropagationPanel.tsx`
)) as {
  PropagationChip: unknown;
  PropagationPanelView: unknown;
};

const render = (el: unknown, locale: "ko" | "en" = "ko") =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, messages: locale === "ko" ? ko : en, now: new Date(), timeZone: "Asia/Seoul" },
      el,
    ),
  );

const chip = (counts: { needs_action: number; reference: number; rerun_started: number; open: number } | null) =>
  createElement(PropagationChip, { counts });

const ACTION_ITEM: PropagationItem = {
  id: "item-action",
  industry_id: "ind-b",
  industry_name: "산업B",
  analysis_id: "an-b",
  root_change_id: "root-1",
  root_industry_id: "ind-a",
  root_industry_name: "산업A",
  relation: "전방",
  kind: "action_needed",
  depth: 1,
  summary: {
    anchor: { from: 4, to: 8 },
    bottomUpCagr: { from: 5, to: 5.5 },
    weightedCagr: { from: 5, to: 5.2 },
  },
  state: "open",
  dismissed_reason: null,
  last_error: null,
  created_at: "2026-12-13T00:00:00.000Z",
  settled_at: null,
};

const REFERENCE_ITEM: PropagationItem = {
  ...ACTION_ITEM,
  id: "item-reference",
  industry_id: "ind-c",
  industry_name: "산업C",
  analysis_id: "an-c",
  relation: "후방",
  kind: "reference",
  depth: 1,
};

/** 패널은 데이터·콜백만 받는 순수 뷰다 — 라벨은 카탈로그에서 직접 넘긴다. */
function panel(items: PropagationItem[], locale: "ko" | "en", canAct = true) {
  const m = (locale === "ko" ? ko : en).stages.s1.propagationPanel as Record<string, string>;
  return createElement(PropagationPanelView, {
    items,
    canAct,
    busyId: null,
    error: null,
    dismissCandidate: null,
    dismissReason: "",
    onStartDismiss: () => {},
    onCancelDismiss: () => {},
    onReasonChange: () => {},
    onRerun: () => {},
    onDismiss: () => {},
    title: m.title,
    actionNeededLabel: m.actionNeeded,
    referenceLabel: m.reference,
    rerunLabel: m.rerun,
    dismissLabel: m.dismiss,
    confirmDismissLabel: m.confirmDismiss,
    cancelLabel: m.cancel,
    reasonLabel: m.reasonLabel,
    reasonPlaceholder: m.reasonPlaceholder,
    anchorLabel: m.anchorLabel,
    bottomUpLabel: m.bottomUpLabel,
    weightedLabel: m.weightedLabel,
  });
}

describe("목록 칩 — ko·en (§6.3 ②)", () => {
  test("반영 필요가 있으면 노란 칩, 참고만 있으면 회색 칩", () => {
    const koHtml = render(chip({ needs_action: 1, reference: 0, rerun_started: 0, open: 1 }));
    expect(koHtml).toContain("연계 산업 변경 — 반영 필요");
    expect(koHtml).toContain("status-amber");
    const koRef = render(chip({ needs_action: 0, reference: 1, rerun_started: 0, open: 1 }));
    expect(koRef).toContain("연계 산업 변경 — 참고");
    expect(koRef).toContain("status-not-started");
    const enHtml = render(chip({ needs_action: 1, reference: 0, rerun_started: 0, open: 1 }), "en");
    expect(enHtml).toContain("Linked industry changed — update needed");
  });

  test("열린 항목이 없으면 칩을 그리지 않는다", () => {
    expect(render(chip(null))).toBe("");
    expect(render(chip({ needs_action: 0, reference: 0, rerun_started: 0, open: 0 }))).toBe("");
  });
});

describe("리포트 전파 패널 — ko·en (§6.3 ②)", () => {
  test("원점 산업·관계·깊이·앞뒤 값이 ko에서 그려지고 반영·무시 버튼이 붙는다", () => {
    const html = render(panel([ACTION_ITEM], "ko"));
    expect(html).toContain("연계 산업 변경 — 전파");
    expect(html).toContain("산업A");
    expect(html).toContain("전방");
    expect(html).toContain("4.00 → 8.00");
    expect(html).toContain("5.0 → 5.5%");
    expect(html).toContain("재분석으로 반영");
    expect(html).toContain("무시");
    expect(html).toContain('data-testid="propagation-item-action_needed"');
  });

  test("en 카탈로그도 같은 항목을 영어로 그린다", () => {
    const html = render(panel([ACTION_ITEM], "en"), "en");
    expect(html).toContain("Linked industry changed — propagation");
    expect(html).toContain("Update needed");
    expect(html).toContain("Reflect by re-analysing");
    expect(html).toContain("Dismiss");
    expect(html).toContain("4.00 → 8.00");
  });

  test("참고(공급자 방향) 항목은 회색 안내만 — 재분석 버튼이 없다", () => {
    const html = render(panel([REFERENCE_ITEM], "ko"));
    expect(html).toContain('data-testid="propagation-item-reference"');
    expect(html).toContain("참고");
    expect(html).not.toContain("재분석으로 반영");
  });

  test("열린 항목이 없으면 패널 자체가 렌더되지 않는다", () => {
    expect(render(panel([{ ...ACTION_ITEM, state: "done" }], "ko"))).toBe("");
  });

  test("권한이 없으면 행동 버튼 없이 알림만 보인다", () => {
    const html = render(panel([ACTION_ITEM], "ko", false));
    expect(html).toContain("연계 산업 변경 — 전파");
    expect(html).not.toContain("재분석으로 반영");
  });
});
