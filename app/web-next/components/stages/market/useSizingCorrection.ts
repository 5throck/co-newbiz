"use client";

// 사람 보정 입력 상태 (design 2026-12-12-s1-consistency §5.2·§5.5, 조각 1의
// 편집 표면 = 앵커·가중치·믹스). 셀별 CAGR·밴드 편집 화면은 조각 2다 — API는
// CAGR 변경을 받지만(§5.2 표), 이 화면은 그 입력을 제공하지 않는다.
//
// 미리보기와 저장은 **같은 본문**을 두 라우트로 보낸다. 저장 버튼은 미리보기의
// 정합 점검 결과가 비지 않으면 비활성이다(§5.5 규칙 3) — 서버가 422로 거부할
// 요청을 화면이 먼저 막는다(서버 판정이 최종이다).
//
// §5.5 규칙 "미리보기와 저장이 다른 수를 낼 수 없다"의 화면 쪽 집행 두 겹:
//  1. 초안을 고치는 모든 변경자는 미리보기를 버린다(`setPreview(null)`) — 낡은
//     표를 계속 보여주면 사람이 보지 않은 수를 저장하게 된다.
//  2. 저장은 **미리 본 그 본문**일 때만 열린다(`canSaveCorrection`의 본문 비교).
//     1번을 나중에 누가 빠뜨려도 2번이 막는다 — 불변식이 상태에 붙어 있다.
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

/**
 * 저장 가능 판정 — 순수 함수로 빼서 테스트가 상태 없이 고정한다.
 * `previewedBody === body`가 §5.5의 "미리 본 그대로" 조건이다: 초안을 고치면
 * 본문이 달라지므로 미리보기가 낡은 것이고, 저장은 열리지 않는다.
 */
export function canSaveCorrection(input: {
  ready: boolean;
  reason: string;
  changeCount: number;
  preview: CorrectionPreview | null;
  previewedBody: string | null;
  body: string;
}): boolean {
  return (
    input.ready &&
    input.reason.trim().length > 0 &&
    input.changeCount > 0 &&
    input.preview !== null &&
    input.preview.consistency.length === 0 &&
    input.previewedBody === input.body
  );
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
  /** 미리보기를 만든 본문 — 지금 본문과 같을 때만 저장이 열린다(§5.5). */
  const [previewedBody, setPreviewedBody] = useState<string | null>(null);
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
  const body = JSON.stringify(requestBody());
  const canSave = canSaveCorrection({
    ready,
    reason: draft.reason,
    changeCount: changes.length,
    preview,
    previewedBody,
    body,
  });

  /** 초안 변경 — 미리보기는 이 초안에서 나온 것이 아니므로 버린다. */
  function clearPreview() {
    setPreview(null);
    setPreviewedBody(null);
  }

  const setAnchor = (value: string) => {
    clearPreview();
    setDraft((d) => ({ ...d, anchor: value }));
  };
  const setReason = (value: string) => {
    clearPreview();
    setDraft((d) => ({ ...d, reason: value }));
  };
  const setWeight = (code: string, value: string) => {
    clearPreview();
    setDraft((d) => ({ ...d, weights: { ...d.weights, [code]: value } }));
  };
  const setMix = (code: string, seg: string, value: string) => {
    clearPreview();
    setDraft((d) => ({ ...d, mix: { ...d.mix, [code]: { ...(d.mix[code] ?? {}), [seg]: value } } }));
  };

  async function runPreview() {
    // 재진입 금지 — 두 번 눌러 두 요청이 서로의 상태를 덮어쓰지 않게 한다.
    if (busy || !ready) return;
    setBusy("preview");
    setError(null);
    const sent = requestBody();
    try {
      const res = await api.post<CorrectionPreview>(
        `/api/market-overview/analyses/${encodeURIComponent(analysisId as string)}/corrections/preview`,
        sent,
      );
      setPreview(res.data);
      setPreviewedBody(JSON.stringify(sent));
    } catch (e) {
      setError(apiErrorText(e));
      clearPreview();
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    // 저장은 미리 본 본문일 때만(§5.5) — 그리고 재진입도 막는다.
    if (busy || !canSave) return;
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

  return {
    t,
    tc,
    open,
    setOpen,
    draft,
    setAnchor,
    setReason,
    setWeight,
    setMix,
    preview,
    busy,
    error,
    changes,
    ready,
    canSave,
    runPreview,
    save,
    segs,
  };
}

export type SizingCorrectionState = ReturnType<typeof useSizingCorrection>;
