"use client";

// 보정 미리보기의 순수 표시 계층 (design 2026-12-12-s1-consistency §5.5) —
// 상태도 fetch도 없다. 사람이 저장 전에 보는 네 가지: 전체 요약 · 권역 배분
// (전 → 후) · 셀 (전 → 후) · 정합 점검. 계산은 서버(같은 도출 함수)가 했고 이
// 컴포넌트는 그 결과만 그린다 — 미리보기와 저장이 다른 수를 낼 수 없게 하는
// 구조의 화면 쪽 절반이다.
import type { CorrectionPreview } from "../../../lib/market-sizing.ts";
import { useTranslations } from "next-intl";
import { StoredCagrValue } from "./StoredCagrValue.tsx";

const mono = "tabular-nums";

export function CorrectionPreviewView({
  preview,
  segments,
}: {
  preview: CorrectionPreview;
  segments: ReadonlyArray<{ code: string; label: string }>;
}) {
  const t = useTranslations("stages.s1.sizingCorrection");
  const tc = useTranslations("common");
  const labelOf = (code: string) => segments.find((s) => s.code === code)?.label ?? code;
  return (
    <>
      <div className="summary-cards">
        <div className="summary-card glass">
          <span className="summary-value mono-num">
            {preview.summary.total2026From} → {preview.summary.total2026To}
          </span>
          <span className="text-label">{t("summaryTotal2026")}</span>
        </div>
        <div className="summary-card glass">
          <span className="summary-value mono-num">
            {preview.summary.total2030From} → {preview.summary.total2030To}
          </span>
          <span className="text-label">{t("summaryTotal2030")}</span>
        </div>
        <div className="summary-card glass">
          <span className="summary-value mono-num">
            <StoredCagrValue
              consistency={{
                bottomUpCagr: preview.summary.bottomUpCagrFrom,
                ...(preview.summary.bottomUpCagrFromBasis
                  ? { bottomUpCagrBasis: preview.summary.bottomUpCagrFromBasis }
                  : {}),
                ...(preview.summary.bottomUpCagrFromLegs
                  ? { bottomUpCagrLegs: preview.summary.bottomUpCagrFromLegs }
                  : {}),
              }}
            />{" "}
            →{" "}
            <StoredCagrValue
              consistency={{
                bottomUpCagr: preview.summary.bottomUpCagrTo,
                ...(preview.summary.bottomUpCagrToBasis
                  ? { bottomUpCagrBasis: preview.summary.bottomUpCagrToBasis }
                  : {}),
                ...(preview.summary.bottomUpCagrToLegs ? { bottomUpCagrLegs: preview.summary.bottomUpCagrToLegs } : {}),
              }}
            />
          </span>
          <span className="text-label">{t("summaryBottomUp")}</span>
        </div>
        <div className="summary-card glass">
          <span className="summary-value mono-num">
            {preview.summary.externalGapFrom ?? "—"} → {preview.summary.externalGapTo ?? "—"}
          </span>
          <span className="text-label">{t("summaryExternalGap")}</span>
        </div>
      </div>

      {preview.summary.loopStateChanged && (
        <p className="text-[length:var(--fs-caption)] text-[color:var(--muted-fg)] mt-2">{t("loopStateChanged")}</p>
      )}

      {/* 권역 배분 — 전 → 후. 재정규화로 움직인 권역은 다른 표식으로 보인다. */}
      <h5 className="text-[length:var(--fs-caption)] text-[color:var(--muted-fg)] mt-3 mb-1">{t("allocationTitle")}</h5>
      {/* biome-ignore lint/a11y/useSemanticElements: keyboard-scroll affordance shared by every table-scroll region */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard-focusable */}
      <div className="table-scroll" role="region" aria-label={tc("dataTableHorizontalScroll")} tabIndex={0}>
        <table className="data-table" aria-label={t("allocationTitle")}>
          <thead>
            <tr>
              <th scope="col">{tc("region")}</th>
              <th scope="col">{t("colWeight")}</th>
              <th scope="col">{t("colTotal2026")}</th>
              <th scope="col">{t("colShare")}</th>
            </tr>
          </thead>
          <tbody>
            {preview.regions.map((r) => (
              <tr key={r.code}>
                <td className="font-semibold">
                  {r.label}
                  {r.renormalized && <span className="status-chip status-amber ml-1">{t("renormalizedChip")}</span>}
                </td>
                <td className={mono}>
                  {r.weightFrom} → <strong>{r.weightTo}</strong>
                </td>
                <td className={mono}>
                  {r.total2026From.toFixed(3)} → <strong>{r.total2026To.toFixed(3)}</strong>
                </td>
                <td className={mono}>{r.shareTo}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 셀 — 권역 × 세그먼트. 바뀐 칸은 굵게. */}
      <h5 className="text-[length:var(--fs-caption)] text-[color:var(--muted-fg)] mt-3 mb-1">{t("cellsTitle")}</h5>
      {/* biome-ignore lint/a11y/useSemanticElements: keyboard-scroll affordance shared by every table-scroll region */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard-focusable */}
      <div className="table-scroll" role="region" aria-label={tc("dataTableHorizontalScroll")} tabIndex={0}>
        <table className="data-table" aria-label={t("cellsTitle")}>
          <thead>
            <tr>
              <th scope="col">{tc("region")}</th>
              <th scope="col">{t("colSegment")}</th>
              <th scope="col">{t("colCell2026")}</th>
              <th scope="col">{t("colCagr")}</th>
              <th scope="col">{t("colCell2030")}</th>
            </tr>
          </thead>
          <tbody>
            {preview.cells.map((c) => (
              <tr key={`${c.region}|${c.segment}`}>
                <td>{c.region}</td>
                <td>{labelOf(c.segment)}</td>
                <td className={mono}>
                  {c.from.toFixed(3)} →{" "}
                  <strong className={c.from === c.to ? "" : "text-[color:var(--accent)]"}>{c.to.toFixed(3)}</strong>
                </td>
                <td className={mono}>{(c.cagr * 100).toFixed(1)}%</td>
                <td className={mono}>
                  {c.proj2030From.toFixed(3)} → <strong>{c.proj2030To.toFixed(3)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 정합 점검 — 비어 있으면 "정합" 한 줄, 아니면 위반 목록. */}
      <h5 className="text-[length:var(--fs-caption)] text-[color:var(--muted-fg)] mt-3 mb-1">
        {t("consistencyTitle")}
      </h5>
      {preview.consistency.length === 0 ? (
        <p className="text-[length:var(--fs-caption)]">{t("consistentLine")}</p>
      ) : (
        <ul className="sizing-note-list text-[length:var(--fs-caption)] text-[color:var(--red-fg)]">
          {preview.consistency.map((v) => (
            <li key={`${v.code}-${v.region ?? ""}-${v.segment ?? ""}-${v.detail}`}>
              {v.code}
              {v.region ? ` ${v.region}` : ""}
              {v.segment ? `/${v.segment}` : ""}: {v.detail}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
