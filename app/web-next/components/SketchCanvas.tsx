"use client";

// SketchCanvas — 비즈니스 모델 스케치 v2 렌더러 (목업 bms-v2.html 확정안).
// 캔버스(BMC 9블록)에 항목별 ERRC 배지·근거를 통합 표시하고, 하단에 ERRC 요약
// 스트립·시나리오·핵심 리스크를 둔다. 구형(v1, schema 태그 없는 6필드) 스케치는
// 텍스트 뷰로만 렌더링된다(호환 폴백).

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { proseT, renderProseValue } from "../lib/localization/prose.ts";
import {
  SKETCH_BLOCK_LABELS,
  SKETCH_BLOCKS,
  sketchSchema,
  type ErrcAction,
  type SketchBlockKey,
  type SketchItem,
} from "../lib/sketch-schema.ts";

const ERRC_LABEL: Record<ErrcAction, string> = {
  eliminate: "제거",
  reduce: "감축",
  raise: "증대",
  create: "창조",
};

function Item({ item, t }: { item: SketchItem; t: ReturnType<typeof proseT> }) {
  const text = renderProseValue(item.text, t);
  if (!item.action) return <li data-i18n-exempt="user-data">{text}</li>;
  return (
    <li className="bms-item-marked">
      <span className={`bms-mk bms-mk-${item.action}`}>{ERRC_LABEL[item.action]}</span>
      <span data-i18n-exempt="user-data">{text}</span>
      {item.why && (
        <div className="bms-why" data-i18n-exempt="user-data">
          {renderProseValue(item.why, t)}
        </div>
      )}
    </li>
  );
}

function Block({
  blockKey,
  items,
  t,
}: {
  blockKey: SketchBlockKey;
  items: SketchItem[];
  t: ReturnType<typeof proseT>;
}) {
  return (
    <div className={`bms-blk bms-blk-${blockKey}`}>
      <h3>{SKETCH_BLOCK_LABELS[blockKey]}</h3>
      <ul>
        {items.length === 0 ? (
          <li className="bms-empty">—</li>
        ) : (
          items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: read-only sketch report content (free-text items may repeat; never reordered or edited)
            <Item key={i} item={it} t={t} />
          ))
        )}
      </ul>
    </div>
  );
}

interface SketchV2Loose {
  canvas?: Partial<Record<SketchBlockKey, SketchItem[]>>;
  errc?: Partial<Record<ErrcAction, Array<{ item: string; why?: string }>>>;
  marketEntry?: string[];
  scenarios?: Array<{ name: unknown; assumption: unknown }>;
  keyRisks?: unknown[];
}

/** 시나리오 전제(낙관/기본/비관) — 비즈니스 모델 검토(sketch)의 일부지만, 화면
    배치상 "기회·위험 요인" 탭 아래에 노출된다(사용자 요청) — 별도 컴포넌트로
    분리해 두 화면에서 같은 데이터를 재사용한다. */
export function ScenarioPremises({ sketch, actions }: { sketch: Record<string, unknown> | null; actions?: ReactNode }) {
  const tRoot = useTranslations();
  const tp = proseT(tRoot);
  const scenarios = sketch && sketchSchema(sketch) === 2 ? ((sketch as SketchV2Loose).scenarios ?? []) : [];
  if (scenarios.length === 0) return null;
  return (
    <>
      <h2 className="bms-sec flex items-center justify-between gap-2">
        <span>시나리오 전제 (낙관 / 기본 / 비관)</span>
        {actions}
      </h2>
      <div className="bms-aux">
        {scenarios.map((sc, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: read-only scenario list from the sketch report (never reordered or edited)
          <div key={i} className="bms-card">
            <div className="bms-card-name" data-i18n-exempt="user-data">
              {renderProseValue(sc.name as never, tp)}
            </div>
            <p data-i18n-exempt="user-data">{renderProseValue(sc.assumption as never, tp)}</p>
          </div>
        ))}
      </div>
    </>
  );
}

export function SketchCanvas({ sketch }: { sketch: Record<string, unknown> }) {
  const t = useTranslations("common");
  const tRoot = useTranslations();
  const tp = proseT(tRoot);
  const isV2 = sketchSchema(sketch) === 2;

  // ERRC 배지 집계 — 캔버스 항목 + 별도 errc 블록 항목을 합산한다.
  const counts: Record<ErrcAction, number> = { eliminate: 0, reduce: 0, raise: 0, create: 0 };
  const v2 = isV2 ? (sketch as unknown as SketchV2Loose) : null;
  if (v2) {
    for (const key of SKETCH_BLOCKS) {
      for (const it of v2.canvas?.[key] ?? []) {
        if (it.action) counts[it.action] += 1;
      }
    }
    for (const action of Object.keys(v2.errc ?? {}) as ErrcAction[]) {
      counts[action] += (v2.errc?.[action] ?? []).length;
    }
  }

  const textItems: Array<[string, string | undefined]> = [
    ["고객", (sketch as { customer?: string }).customer],
    ["가치 제안", (sketch as { valueProposition?: string }).valueProposition],
    ["수익 모델", (sketch as { revenueModel?: string }).revenueModel],
    ["필요 역량", (sketch as { requiredCapabilities?: string[] }).requiredCapabilities?.join(", ")],
    ["핵심 리스크", (sketch as { keyRisks?: string[] }).keyRisks?.join(", ")],
    [
      "시나리오 전제",
      (sketch as { scenarios?: Array<{ name: string; assumption: string }> }).scenarios
        ?.map((sc) => `${sc.name}: ${sc.assumption}`)
        .join(" / "),
    ],
  ];

  return (
    <div className="bms-root">
      {isV2 && v2 && (
        <div>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a horizontally scrollable region must be keyboard-focusable */}
          {/* biome-ignore lint/a11y/useSemanticElements: the div is the styled keyboard-scroll container every table-scroll region uses (ADR-0088) */}
          <div className="table-scroll" role="region" tabIndex={0} aria-label={t("sketchCanvasRegion")}>
            <div className="bms-canvas">
              {SKETCH_BLOCKS.map((key) => (
                <Block key={key} blockKey={key} items={v2.canvas?.[key] ?? []} t={tp} />
              ))}
            </div>
          </div>

          {v2.marketEntry && v2.marketEntry.length > 0 && (
            <div className="bms-entry">
              <span className="bms-entry-lbl">시장 진입</span>
              {v2.marketEntry.map((s, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: read-only market-entry steps from the sketch report (never reordered or edited)
                <span key={i} className="bms-entry-step" data-i18n-exempt="user-data">
                  {renderProseValue(s as never, tp)}
                </span>
              ))}
            </div>
          )}

          <div className="bms-legend">
            {(Object.keys(ERRC_LABEL) as ErrcAction[]).map((a) => (
              <div key={a} className={`bms-lg bms-lg-${a}`}>
                <b>
                  {ERRC_LABEL[a]} {counts[a]}
                </b>
                <span>
                  {a === "eliminate" && "업계가 당연하게 여기는 요소를 버린다"}
                  {a === "reduce" && "업계 표준보다 줄인다"}
                  {a === "raise" && "업계 기준보다 높인다"}
                  {a === "create" && "업계에 없는 것을 만든다"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!isV2 && (
        <ul className="bms-text">
          {textItems.map(([label, value]) => (
            <li key={label}>
              <strong>{label}</strong> — {value ?? "—"}
            </li>
          ))}
        </ul>
      )}

      {v2?.keyRisks && v2.keyRisks.length > 0 && (
        <div className="bms-risks">
          <h4>핵심 리스크</h4>
          <ul>
            {v2.keyRisks.map((r, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: read-only risk list from the sketch report (free-text items may repeat; never reordered or edited)
              <li key={i} data-i18n-exempt="user-data">
                {renderProseValue(r as never, tp)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
