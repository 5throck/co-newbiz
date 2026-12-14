"use client";

// 균등 폴백 산출물 배너 (design 2026-12-12-s1-consistency Amendment 2026-12-14 §11,
// DEC-20261214-04). 서버(GET analyses/[id])가 읽기 시점에 계산한 서명을 그대로 그리고,
// 여기서는 판정하지 않는다 — 판정은 lib/market-sizing.ts의 detectUniformFallback 하나뿐이다.
//
// 왜 배너인가(칩 아님): 이 버전의 권역 구조는 모델 추정이 아니라 코드가 채운 균등값이라
// 배분 표·점유율 파이·셀 어디를 봐도 "정보"가 없다. 칩은 읽고 지나칠 수 있지만, 이
// 사실을 모른 채 숫자를 인용하면 판단이 그대로 틀어진다 — 그래서 보고서 최상단에서
// "분석에 사용하지 마세요"를 말하고 재분석 행동을 함께 준다.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { api } from "../../../lib/api.ts";
import type { UniformFallbackFinding } from "../../../lib/market-sizing.ts";

export function UniformFallbackNotice({
  finding,
  analysisId,
  canRerun,
  legacyGeography = false,
  onRequestRerun,
}: {
  finding: UniformFallbackFinding;
  analysisId: string | null;
  canRerun: boolean;
  legacyGeography?: boolean;
  onRequestRerun?: (analysisId: string, opts?: { propagationItemId?: string }) => void;
}) {
  const t = useTranslations("stages.s1.marketReport");
  const tc = useTranslations("common");
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section
      aria-label={t("uniformFallbackTitle")}
      className="market-section sizing-step"
      data-testid="uniform-fallback-banner"
    >
      <p role="alert" className="font-semibold text-[color:var(--red-fg)]">
        {t("uniformFallbackTitle")}
      </p>
      <p className="text-[length:var(--fs-caption)]">
        {t("uniformFallbackBody", { regionCount: finding.regions.length, equalWeight: finding.equalWeight })}
      </p>
      {started ? (
        <p role="status" className="text-[length:var(--fs-caption)] text-[color:var(--green-fg)]">
          {t("uniformFallbackStarted")}
        </p>
      ) : canRerun ? (
        <button
          type="button"
          className="btn-primary"
          onClick={async () => {
            if (!analysisId) {
              setError(t("analysisIdNotFoundFrom"));
              return;
            }
            if (legacyGeography) {
              onRequestRerun?.(analysisId);
              return;
            }
            try {
              await api.post(`/api/market-overview/analyses/${encodeURIComponent(analysisId)}/rerun`);
              setStarted(true);
            } catch (e) {
              setError(e instanceof Error ? e.message : tc("reanalyzeStartFailed"));
            }
          }}
        >
          {tc("reanalyze")}
        </button>
      ) : null}
      {error && (
        <p role="alert" className="text-[length:var(--fs-caption)] text-[color:var(--red-fg)]">
          {error}
        </p>
      )}
    </section>
  );
}
