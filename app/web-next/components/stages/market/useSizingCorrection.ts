"use client";

// 사람 보정 입력 상태 (design 2026-12-12-s1-consistency §5.2·§5.5, 조각 1의
// 편집 표면 = 앵커·가중치·믹스). 셀별 CAGR·밴드 편집 화면은 조각 2다 — API는
// CAGR 변경을 받지만(§5.2 표), 이 화면은 그 입력을 제공하지 않는다.
//
// 미리보기와 저장은 **같은 본문**을 두 라우트로 보낸다. 저장 버튼은 미리보기의
// 정합 점검 결과가 비지 않으면 비활성이다(§5.5 규칙 3) — 서버가 422로 거부할
// 요청을 화면이 먼저 막는다(서버 판정이 최종이다).
import { useState } from "react";
import { api, ApiError } from "../../../lib/api.ts";
import { segmentsOf, type CorrectionPreview, type CorrectionRequestChange } from "../../../lib/market-sizing.ts";
import { useTranslations } from "next-intl";

export interface CorrectionDraft {
  anchor: string;
  weights: Record<string, string>;
  mix: Record<string, Record<string, string>>;
  reason: string;
}

export function useSizingCorrection(props: {
  analysisId: string | null;
  versionNo: number | null;
  matrix: import("../../../lib/market-sizing.ts").SizingMatrix;
  canCurate: boolean;
}) {
  const t = useTranslations("stages.s1.sizingCorrection");
  const tc = useTranslations("common");
  const { analysisId, versionNo, matrix, canCurate } = props;
  const segs = segmentsOf(matrix);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CorrectionDraft>({
    anchor: "",
    weights: {},
    mix: {},
    reason: "",
  });
  const [preview, setPreview] = useState<CorrectionPreview | null>(null);
  const [busy, setBusy] = useState<"preview" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apiErrorText = (e: unknown): string => {
    if (e instanceof ApiError) {
      const violations = (e.details as { violations?: Array<{ code: string; detail: string }> } | undefined)
        ?.violations;
      if (Array.isArray(violations) && violations.length) {
        return `${e.message} ${violations.map((v) => `${v.code}: ${v.detail}`).join(" / ")}`;
      }
      return e.message;
    }
    return e instanceof Error ? e.message : t("requestFailed");
  };

  /** 사람이 실제로 바꾼 값만 보낸다 — 바꾸지 않은 입력은 `changes`에 실리지 않는다. */
  function buildChanges(m: typeof matrix, d: CorrectionDraft): CorrectionRequestChange[] {
    const changes: CorrectionRequestChange[] = [];
    const anchor = Number(d.anchor);
    if (d.anchor.trim() !== "" && Number.isFinite(anchor) && anchor !== m.anchor.total) {
      changes.push({ kind: "anchor", to: anchor });
    }
    for (const r of m.regions) {
      const w = d.weights[r.code];
      if (w !== undefined && w.trim() !== "" && Number.isFinite(Number(w)) && Number(w) !== r.weight) {
        changes.push({ kind: "weight", region: r.code, to: Number(w) });
      }
      for (const s of segmentsOf(m)) {
        const raw = d.mix[r.code]?.[s.code];
        const current = r.mix?.[s.code] ?? 0;
        if (raw !== undefined && raw.trim() !== "" && Number.isFinite(Number(raw)) && Number(raw) !== current) {
          changes.push({ kind: "mix", region: r.code, segment: s.code, to: Number(raw) });
        }
      }
    }
    return changes;
  }

  function requestBody() {
    return { base_version_no: versionNo as number, reason: draft.reason.trim(), changes: buildChanges(matrix, draft) };
  }

  const changes = buildChanges(matrix, draft);
  const ready = Boolean(analysisId) && versionNo !== null && canCurate;

  async function runPreview() {
    if (!ready) return;
    setBusy("preview");
    setError(null);
    try {
      const res = await api.post<CorrectionPreview>(
        `/api/market-overview/analyses/${encodeURIComponent(analysisId as string)}/corrections/preview`,
        requestBody(),
      );
      setPreview(res.data);
    } catch (e) {
      setError(apiErrorText(e));
      setPreview(null);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!ready) return;
    setBusy("save");
    setError(null);
    try {
      await api.post<{ version_no: number }>(
        `/api/market-overview/analyses/${encodeURIComponent(analysisId as string)}/corrections`,
        requestBody(),
      );
      // 저장된 버전은 분석 화면의 별도 조회(MarketReport의 analyses GET)가 그리므로,
      // 형제 폼(CompetitiveInputForm)과 같은 방식으로 화면을 다시 읽는다 — 방금 저장한
      // 버전이 곧 "최신 버전"이고 보정 입력의 base_version_no도 그 값이어야 한다.
      window.location.reload();
    } catch (e) {
      setError(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  }

  const setWeight = (code: string, value: string) =>
    setDraft((d) => ({ ...d, weights: { ...d.weights, [code]: value } }));
  const setMix = (code: string, seg: string, value: string) =>
    setDraft((d) => ({ ...d, mix: { ...d.mix, [code]: { ...(d.mix[code] ?? {}), [seg]: value } } }));

  return {
    t,
    tc,
    open,
    setOpen,
    draft,
    setDraft,
    setWeight,
    setMix,
    preview,
    busy,
    error,
    changes,
    ready,
    canSave:
      ready &&
      draft.reason.trim().length > 0 &&
      changes.length > 0 &&
      preview !== null &&
      preview.consistency.length === 0,
    runPreview,
    save,
    segs,
  };
}

export type SizingCorrectionState = ReturnType<typeof useSizingCorrection>;
