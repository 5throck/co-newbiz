// 사람 보정의 단일 쓰기 경로 (design 2026-12-12-s1-consistency §5, 결정 4).
//
// 사람은 **입력**만 바꾼다(앵커·가중치·믹스·CAGR). 서버가:
//  1. 바뀐 입력으로 모든 셀을 다시 유도하고(§5.1 — lib/market-sizing-derivation.ts의
//     순수 함수. 파이프라인과 같은 구현이다. 두 번째 구현을 만들지 않는다),
//  2. 셀에서 계산되는 저장 파생 수치를 다시 계산하고(§5.3a),
//  3. 퇴화 그룹을 다시 표시하고,
//  4. 저장 전 정합 점검(결정 3)을 실행하고,
//  5. 통과하면 새 버전(N+1)의 페이로드를 만든다. 통과하지 못하면 저장하지 않는다.
//
// 이 모듈은 DB도 LLM도 부르지 않는다 — 입력은 기준 버전의 페이로드와 변경 목록,
// 출력은 새 페이로드·변경 기록·미리보기다. 라우트가 저장과 감사를 담당한다.
// DB 그래프(access-control)를 import하는 모듈(market-calibration·calibration-sweep)을
// 쓰므로 **클라이언트에서 import하지 않는다** — 계약 타입은 market-sizing.ts에 있다.
import {
  type CorrectionPreview,
  type CorrectionPreviewCell,
  type CorrectionPreviewRegion,
  type CorrectionRequestChange,
  type CorrectionViolation,
  type MatrixCorrectionChange,
  type MatrixCorrectionRecord,
  type SizingMatrix,
  checkMatrixConsistency,
  checkSegmentAxis,
  markDegenerateRegions,
  segmentsOf,
} from "./market-sizing.ts";
import {
  deriveMatrix,
  positiveWeightRegions,
  projectedTotal,
  rollupCagr,
  round3,
  toCagrPct,
} from "./market-sizing-derivation.ts";
import { ANCHOR_CITATION_TOLERANCE_PCT, isCalibrationTriggered, relativeCagrGapPct } from "./market-calibration.ts";
import { buildOvershootSignal } from "./calibration-sweep.ts";

/** 저장 페이로드의 요약 행 — 파이프라인이 쓰는 형태 그대로(재작성 없이 유지·덧붙임). */
export interface CorrectionStepSummary {
  step: number;
  summary: string;
  source: string;
  pendingInputs: string[];
}

/** 분석 스코프 자체 선언(ADR-0179/ADR-0181) — 버전 페이로드에 매트릭스와 함께 실린다. */
export interface CorrectionScope {
  regions: string[];
  segments: string[];
  unit_basis?: string | null;
}

/** 매트릭스 버전 페이로드 — 보정은 이 전체를 새 버전으로 복제하며 파생값만 다시 쓴다. */
export interface CorrectionPayload {
  methodology?: string;
  /** 저장 형태는 `matrix` + `scope`(파이프라인과 동일 — scope는 매트릭스 옆에 선다). */
  matrix: SizingMatrix & { scope?: CorrectionScope };
  stepSummaries?: CorrectionStepSummary[];
  scope?: CorrectionScope;
  [key: string]: unknown;
}

export interface CorrectionRequest {
  base_version_no: number;
  new_version_no: number;
  reason: string;
  changes: CorrectionRequestChange[];
  by: string;
  /** ISO 시각 — 기록·문구에 그대로 실린다. */
  at: string;
}

export interface CorrectionOutcome {
  /** 저장할 새 페이로드(새 버전 N+1). */
  payload: CorrectionPayload;
  matrix: SizingMatrix;
  /** 이번 보정이 더한 변경 기록(누적 목록의 마지막 항목). */
  record: MatrixCorrectionRecord;
  /** 버전 changelog 한 줄 (§5.4). */
  changelog: string;
  /** 저장 전 정합 점검 결과 — 비어 있지 않으면 저장하면 안 된다. */
  violations: CorrectionViolation[];
  preview: CorrectionPreview;
}

export type CorrectionResult = { ok: true; outcome: CorrectionOutcome } | { ok: false; code: string; message: string };

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const KIND_LABEL: Record<MatrixCorrectionChange["kind"], string> = {
  anchor: "앵커",
  weight: "가중치",
  mix: "믹스",
  cagr: "CAGR",
};

/** 변경 하나를 사람이 읽는 한 조각으로 — changelog·권역 노트가 같은 표기를 쓴다. */
function changePart(c: MatrixCorrectionChange): string {
  const where =
    c.kind === "weight" ? `${c.region} ` : c.kind === "mix" || c.kind === "cagr" ? `${c.region}/${c.segment} ` : "";
  return `${where}${KIND_LABEL[c.kind]} ${c.from} → ${c.to}`;
}

/**
 * 입력 검증 — 거부 조건은 400(요청이 틀림)이다. 버전·상태 거부(409)는 라우트가
 * 한다. 범위: 가중치·믹스 0–100%, CAGR 0–0.25(§5.2 "범위 밖은 400"), 앵커 > 0.
 */
function validateChanges(
  matrix: SizingMatrix,
  changes: CorrectionRequestChange[],
): { ok: true; changes: CorrectionRequestChange[] } | { ok: false; code: string; message: string } {
  if (!Array.isArray(changes) || changes.length === 0) {
    return { ok: false, code: "no_changes", message: "변경 항목이 없습니다 — 바꿀 값을 하나 이상 보내세요." };
  }
  const regionCodes = new Set(matrix.regions.map((r) => r.code));
  const segCodes = new Set(segmentsOf(matrix).map((s) => s.code));
  const seen = new Set<string>();
  for (const c of changes) {
    if (!c || typeof c !== "object")
      return { ok: false, code: "invalid_change", message: "변경 항목의 형태가 잘못되었습니다." };
    if (!["anchor", "weight", "mix", "cagr"].includes(c.kind)) {
      return { ok: false, code: "invalid_change", message: `알 수 없는 변경 종류입니다: ${String(c.kind)}` };
    }
    if (!isFiniteNumber(c.to)) {
      return { ok: false, code: "invalid_change", message: `${KIND_LABEL[c.kind]} 값이 유한한 수가 아닙니다.` };
    }
    if (c.kind === "anchor") {
      if (seen.has("anchor"))
        return { ok: false, code: "duplicate_change", message: "앵커 변경이 두 번 들어왔습니다." };
      seen.add("anchor");
      if (!(c.to > 0)) return { ok: false, code: "invalid_change", message: "앵커는 0보다 커야 합니다." };
      continue;
    }
    if (!c.region || !regionCodes.has(c.region)) {
      return { ok: false, code: "unknown_region", message: `이 버전에 없는 권역입니다: ${String(c.region)}` };
    }
    if (c.kind === "weight") {
      const key = `weight|${c.region}`;
      if (seen.has(key))
        return { ok: false, code: "duplicate_change", message: `${c.region} 가중치 변경이 두 번 들어왔습니다.` };
      seen.add(key);
      if (c.to < 0 || c.to > 100)
        return { ok: false, code: "invalid_change", message: "가중치는 0–100 사이여야 합니다." };
      continue;
    }
    // mix · cagr — 세그먼트까지 지정해야 한다.
    if (!c.segment || !segCodes.has(c.segment)) {
      return {
        ok: false,
        code: "unknown_segment",
        message: `이 버전의 세그먼트 축에 없는 코드입니다: ${String(c.segment)}`,
      };
    }
    const key = `${c.kind}|${c.region}|${c.segment}`;
    if (seen.has(key)) {
      return {
        ok: false,
        code: "duplicate_change",
        message: `${c.region}/${c.segment} ${KIND_LABEL[c.kind]} 변경이 두 번 들어왔습니다.`,
      };
    }
    seen.add(key);
    if (c.kind === "mix") {
      if (c.to < 0 || c.to > 100)
        return { ok: false, code: "invalid_change", message: "믹스는 0–100 사이여야 합니다." };
    } else if (c.to < 0 || c.to > 0.25) {
      // 결함 수정 §4.7과 같은 상한 — 셀 CAGR의 고정 범위 [0, 0.25].
      return { ok: false, code: "invalid_change", message: "CAGR은 0–0.25 사이여야 합니다." };
    }
  }
  return { ok: true, changes };
}

/**
 * 변경 적용 — 바뀐 값 하나만 사람이 정하고, 나머지는 **비례 재정규화**한다
 * (§5.2). 재정규화로 움직인 값은 전부 `renormalized`에 실려 미리보기에 보인다
 * (조용한 재스케일 금지).
 */
function applyChanges(
  matrix: SizingMatrix,
  changes: CorrectionRequestChange[],
): {
  weights: Record<string, number>;
  mix: Record<string, Record<string, number>>;
  anchorTotal: number;
  cagr: Record<string, Record<string, number>>;
  changes: MatrixCorrectionChange[];
} {
  const segCodes = segmentsOf(matrix).map((s) => s.code);
  const weights: Record<string, number> = {};
  const mix: Record<string, Record<string, number>> = {};
  const cagr: Record<string, Record<string, number>> = {};
  for (const r of matrix.regions) {
    weights[r.code] = r.weight;
    mix[r.code] = {};
    cagr[r.code] = {};
    for (const seg of segCodes) {
      mix[r.code][seg] = r.mix?.[seg] ?? 0;
      // 읽기 경로가 이미 유한한 수만 저장하지만, 레거시 페이로드 방어로 폴백을 쓴다.
      cagr[r.code][seg] = isFiniteNumber(matrix.cagrBase?.[r.code]?.[seg]) ? matrix.cagrBase[r.code][seg] : 0.05;
    }
  }
  let anchorTotal = matrix.anchor.total;
  const applied: MatrixCorrectionChange[] = [];

  for (const c of changes) {
    if (c.kind === "anchor") {
      applied.push({ kind: "anchor", from: anchorTotal, to: c.to });
      anchorTotal = c.to;
      continue;
    }
    const code = c.region as string;
    if (c.kind === "weight") {
      const from = weights[code];
      const to = round3(c.to);
      const others = Object.keys(weights).filter((k) => k !== code);
      const othersSum = others.reduce((a, k) => a + weights[k], 0);
      const renormalized: NonNullable<MatrixCorrectionChange["renormalized"]> = [];
      for (const k of others) {
        const next = othersSum > 0 ? round3((weights[k] / othersSum) * (100 - to)) : 0;
        if (next !== weights[k]) renormalized.push({ region: k, from: weights[k], to: next });
        weights[k] = next;
      }
      weights[code] = to;
      applied.push({ kind: "weight", region: code, from, to, ...(renormalized.length ? { renormalized } : {}) });
      continue;
    }
    const seg = c.segment as string;
    if (c.kind === "mix") {
      const from = mix[code][seg];
      const to = round3(c.to);
      const others = segCodes.filter((s) => s !== seg);
      const othersSum = others.reduce((a, s) => a + mix[code][s], 0);
      const renormalized: NonNullable<MatrixCorrectionChange["renormalized"]> = [];
      for (const s of others) {
        const next = othersSum > 0 ? round3((mix[code][s] / othersSum) * (100 - to)) : 0;
        if (next !== mix[code][s]) renormalized.push({ region: code, segment: s, from: mix[code][s], to: next });
        mix[code][s] = next;
      }
      mix[code][seg] = to;
      applied.push({
        kind: "mix",
        region: code,
        segment: seg,
        from,
        to,
        ...(renormalized.length ? { renormalized } : {}),
      });
      continue;
    }
    const from = cagr[code][seg];
    cagr[code][seg] = c.to;
    applied.push({ kind: "cagr", region: code, segment: seg, from, to: c.to });
  }
  return { weights, mix, anchorTotal, cagr, changes: applied };
}

/** §5.6 — 보정된 권역의 근거 열에 기계 노트를 덧붙인다. 문장이 보정 전 숫자를
 *  설명한 채 남으면 "텍스트와 숫자가 어긋나는" 결함이 한 층 위에서 재현된다. */
function appendRegionNote(adjustment: string, parts: string[], date: string, reason: string): string {
  return `${adjustment} 사람 보정: ${parts.join(", ")} (${date}) — ${reason}`;
}

const regionTotals = (
  cells: Record<string, Record<string, number>>,
  regionCodes: string[],
  segCodes: string[],
): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const r of regionCodes) out[r] = segCodes.reduce((a, s) => a + (cells[r]?.[s] ?? 0), 0);
  return out;
};

/**
 * 보정 실행 — §5.1의 다섯 단계 전체. 저장 라우트와 미리보기 라우트가 **같은
 * 함수**를 부른다(미리보기와 저장이 다른 수를 낼 수 없게, §5.5 규칙 2).
 */
export function buildCorrection(payloadIn: CorrectionPayload, req: CorrectionRequest): CorrectionResult {
  const base = payloadIn.matrix;
  if (!base || !Array.isArray(base.regions) || base.regions.length === 0) {
    return { ok: false, code: "matrix_incomplete", message: "기준 버전의 매트릭스 구조가 온전하지 않습니다." };
  }
  if (!isFiniteNumber(base.anchor?.total)) {
    return { ok: false, code: "matrix_incomplete", message: "기준 버전의 앵커가 유효하지 않습니다." };
  }
  const validated = validateChanges(base, req.changes);
  if (!validated.ok) return validated;

  const segs = segmentsOf(base);
  const segCodes = segs.map((s) => s.code);
  const regionCodes = base.regions.map((r) => r.code);
  const applied = applyChanges(base, validated.changes);
  const date = req.at.slice(0, 10);

  // 1) 모든 셀을 다시 유도한다 — 파이프라인과 같은 순수 함수.
  const derived = deriveMatrix({
    anchorTotal: applied.anchorTotal,
    regions: regionCodes.map((code) => ({ code, weight: applied.weights[code], mix: applied.mix[code] })),
    segmentCodes: segCodes,
    cagrInput: applied.cagr,
  });
  const baseline2026 = derived.baseline2026;
  const cagrBase = derived.cagrBase;

  // 2) 권역 레코드 — 저장 가중치·믹스, 값 기원, 근거 열 노트, 퇴화 그룹.
  const touched = new Set(
    applied.changes.filter((c) => c.kind !== "anchor" && c.region).map((c) => c.region as string),
  );
  const regions = base.regions.map((r) => {
    const next: SizingMatrix["regions"][number] = {
      ...r,
      weight: derived.structure.storedWeight[r.code] ?? r.weight,
      mix: segCodes.reduce<Record<string, number>>((acc, s) => {
        acc[s] = derived.structure.storedMix[r.code]?.[s] ?? r.mix?.[s] ?? 0;
        return acc;
      }, {}),
    };
    // §5.6 — 사람이 실제 수치를 넣은 권역은 더 폴백이 아니다("user").
    if (touched.has(r.code)) next.valueOrigin = "user";
    const parts = applied.changes
      .filter((c) => c.region === r.code)
      .map((c) => `${KIND_LABEL[c.kind]} ${c.segment ? `${c.segment} ` : ""}${c.from} → ${c.to}`);
    if (parts.length) next.adjustment = appendRegionNote(r.adjustment ?? "", parts, date, req.reason);
    return next;
  });
  // 3) 퇴화 재판정 — 파이프라인과 같은 입력(잔여 분배 앞의 도출값).
  markDegenerateRegions(regions, derived.reconcile.preResidualBaseline ?? baseline2026, cagrBase, segCodes);

  // 4) §5.3a — 셀에서 계산되는 저장 파생 수치를 같은 실행 안에서 다시 계산한다.
  const bottomUpCagr = rollupCagr(applied.anchorTotal, baseline2026, cagrBase, regionCodes, segCodes);
  const ourCagrPct = toCagrPct(bottomUpCagr);
  const targetYear = base.externalForecast?.targetYear ?? 2030;
  const yearIndex = Math.max(1, targetYear - 2026);
  const ourSize = projectedTotal(baseline2026, cagrBase, regionCodes, segCodes, yearIndex);
  const extCagrPct = isFiniteNumber(base.externalForecast?.cagr)
    ? Math.round((base.externalForecast?.cagr as number) * 1000) / 10
    : null;
  const cagrGap = extCagrPct != null ? relativeCagrGapPct(ourCagrPct, extCagrPct) : null;
  const sizeGapPct =
    isFiniteNumber(base.externalForecast?.marketSize) && (base.externalForecast?.marketSize as number) > 0
      ? Math.round(((base.externalForecast?.marketSize as number) / ourSize - 1) * 1000) / 10
      : undefined;

  // 앵커 인용 — 규모 일치가 유지되면 격차만 새 값으로, 깨지면 인용을 걷는다
  // (파이프라인은 ±ANCHOR_CITATION_TOLERANCE_PCT 안에서만 인용을 만들므로 같은
  // 규칙을 되돌려 적용한다).
  const anchorSources = [...(base.anchor.sources ?? [])];
  let externalReferenceMatch = base.anchor.externalReferenceMatch;
  let citationNote = "";
  // 외부 전망(참조 연도·규모)이 없는 페이로드는 격차를 다시 만들 수 없다 — 손대지 않는다
  // (파이프라인은 전망이 있을 때만 인용을 만들므로 정상 페이로드에는 도달하지 않는다).
  if (externalReferenceMatch && base.externalForecast) {
    const deviation = sizeGapPct ?? Math.round((externalReferenceMatch.sizeB / ourSize - 1) * 1000) / 10;
    const citedIndex = anchorSources.findIndex((s) => (s.methodology ?? "").startsWith("external_reference —"));
    if (Math.abs(deviation) <= ANCHOR_CITATION_TOLERANCE_PCT) {
      externalReferenceMatch = { ...externalReferenceMatch, deviationPct: deviation };
      if (citedIndex >= 0) {
        const cited = anchorSources[citedIndex];
        anchorSources[citedIndex] = {
          ...cited,
          methodology: `external_reference — 기록 참조 ${targetYear}년 규모 (격차 ${deviation >= 0 ? "+" : ""}${deviation}%)`,
        };
      }
    } else {
      externalReferenceMatch = undefined;
      if (citedIndex >= 0) anchorSources.splice(citedIndex, 1);
      citationNote = ` 보정: 외부 참조 인용 해제(규모 격차 ${deviation}% > ±${ANCHOR_CITATION_TOLERANCE_PCT}%)`;
    }
  }

  const externalForecast = base.externalForecast
    ? {
        ...base.externalForecast,
        ourMarketSize: Math.round(ourSize * 100) / 100,
        gapPct: sizeGapPct ?? cagrGap ?? undefined,
        cagrGapPct: cagrGap ?? undefined,
        cagrBasis: sizeGapPct === undefined,
      }
    : undefined;

  const calibration = base.calibration
    ? {
        ...base.calibration,
        triggered: extCagrPct != null && isCalibrationTriggered(ourCagrPct, extCagrPct),
        ourCagrPct,
        gapPct: cagrGap ?? null,
        // 직전 버전(기준 버전)의 격차가 이 보정 버전의 "이전"이다 (§5.3a).
        previousGapPct: base.calibration.gapPct ?? null,
        overshoot:
          buildOvershootSignal({
            ourCagrPct,
            externalCagrPct: extCagrPct ?? 0,
            acceptedImpactSumPct: base.calibration.overshoot?.acceptedImpactSumPct ?? 0,
            runStartFeasibleRatio: base.calibration.overshoot?.feasibleRatio ?? null,
          }) ?? undefined,
      }
    : undefined;

  // 5) 변경 기록 (§5.4) — 누적 목록에 하나 더한다.
  const prior = base.corrections ?? [];
  const record: MatrixCorrectionRecord = {
    seq: (prior[prior.length - 1]?.seq ?? 0) + 1,
    version_no: req.new_version_no,
    at: req.at,
    by: req.by,
    reason: req.reason,
    changes: applied.changes,
  };

  const changelog =
    `v${req.new_version_no} — 사람 보정 ${applied.changes.length}건(by ${req.by}, ${date}): ` +
    applied.changes.map(changePart).join("; ");

  const anchorNext: SizingMatrix["anchor"] = { ...base.anchor, total: applied.anchorTotal, sources: anchorSources };
  if (externalReferenceMatch) anchorNext.externalReferenceMatch = externalReferenceMatch;
  else delete anchorNext.externalReferenceMatch;
  const matrix: SizingMatrix = {
    ...base,
    anchor: anchorNext,
    regions,
    baseline2026,
    cagrBase,
    consistency: { ...base.consistency, bottomUpCagr: toCagrPct(bottomUpCagr) },
    ...(externalForecast ? { externalForecast } : {}),
    ...(calibration ? { calibration } : {}),
    corrections: [...prior, record],
  };
  // 6) 저장 전 정합 점검 (결정 3, §4.3 — 보정 경로는 저장 값을 그대로 본다).
  const violations: CorrectionViolation[] = [
    ...checkMatrixConsistency(matrix),
    ...checkSegmentAxis(matrix).map((v) => ({ ...v, code: "SEGMENT_AXIS" })),
  ];

  // 7) 페이로드 — 요약·스코프는 유지하고 기계 사실만 덧붙인다(§5.3b).
  const stepSummaries = (payloadIn.stepSummaries ?? []).map((s) => ({ ...s }));
  const factSuffix = ` 사람 보정 v${req.new_version_no}: ${applied.changes.map(changePart).join("; ")} — 입력만 바꾸고 전부 재계산(정합 점검 통과 시 저장).`;
  for (const step of [3, 4, 5]) {
    const row = stepSummaries.find((s) => s.step === step);
    if (row) row.summary += factSuffix;
  }
  // 인용이 걷힌 사실(§5.3b) — LLM 서술은 유지하고 기계 사실만 덧붙인다.
  if (citationNote) {
    const row = stepSummaries.find((s) => s.step === 5);
    if (row) row.summary += citationNote;
  }
  // §5.3b — LLM이 쓴 격차 서술(gapAnalysis·newDrivers)은 다시 계산할 수 없다.
  // 값을 유지하되 "보정 전 생성"임을 저장 문자열에 밝힌다(변경 기록은 §5.4의
  // 정확한 필드만 담으므로 표시는 서술 옆에 둔다 — 재생성은 다음 재분석의 일).
  if (externalForecast && (externalForecast.gapAnalysis || externalForecast.newDrivers?.length)) {
    const row = stepSummaries.find((s) => s.step === 5);
    if (row) row.summary += " 외부 격차 서술은 보정 전 생성 — 다음 재분석에서 다시 생성됩니다.";
  }
  const scope = {
    regions: positiveWeightRegions(regions),
    segments: segCodes,
    unit_basis: payloadIn.scope?.unit_basis ?? null,
  };
  const payload: CorrectionPayload = {
    ...payloadIn,
    matrix: { ...matrix, scope },
    stepSummaries,
    scope,
  };

  // 8) 미리보기 (§5.5) — 같은 계산에서 나온다.
  const fromTotals = regionTotals(base.baseline2026 ?? {}, regionCodes, segCodes);
  const toTotals = regionTotals(baseline2026, regionCodes, segCodes);
  const grandFrom = regionCodes.reduce((a, r) => a + fromTotals[r], 0);
  const grandTo = regionCodes.reduce((a, r) => a + toTotals[r], 0);
  const renormalizedRegions = new Set(applied.changes.flatMap((c) => (c.renormalized ?? []).map((x) => x.region)));
  const previewRegions: CorrectionPreviewRegion[] = regions.map((r) => ({
    code: r.code,
    label: r.label,
    weightFrom: base.regions.find((b) => b.code === r.code)?.weight ?? r.weight,
    weightTo: r.weight,
    renormalized: renormalizedRegions.has(r.code) && !touched.has(r.code),
    total2026From: fromTotals[r.code] ?? 0,
    total2026To: toTotals[r.code] ?? 0,
    shareTo: grandTo > 0 ? Math.round((toTotals[r.code] / grandTo) * 1000) / 10 : 0,
  }));
  const previewCells: CorrectionPreviewCell[] = [];
  for (const r of regionCodes) {
    for (const s of segCodes) {
      const from = base.baseline2026?.[r]?.[s] ?? 0;
      const to = baseline2026[r]?.[s] ?? 0;
      const cagr = cagrBase[r]?.[s] ?? 0;
      previewCells.push({
        region: r,
        segment: s,
        from,
        to,
        cagr,
        proj2030From: Math.round(from * (1 + (base.cagrBase?.[r]?.[s] ?? 0)) ** 4 * 1000) / 1000,
        proj2030To: Math.round(to * (1 + cagr) ** 4 * 1000) / 1000,
      });
    }
  }
  const total2030To = projectedTotal(baseline2026, cagrBase, regionCodes, segCodes, 4);
  const total2030From = projectedTotal(base.baseline2026 ?? {}, base.cagrBase ?? {}, regionCodes, segCodes, 4);
  const bottomUpFrom = (total2030From / base.anchor.total) ** (1 / 4) - 1;
  const preview: CorrectionPreview = {
    base_version_no: req.base_version_no,
    new_version_no: req.new_version_no,
    anchor: { from: base.anchor.total, to: applied.anchorTotal },
    regions: previewRegions,
    segments: segs.map((s) => ({ code: s.code, label: s.label })),
    cells: previewCells,
    summary: {
      total2026From: Math.round(grandFrom * 1000) / 1000,
      total2026To: Math.round(grandTo * 1000) / 1000,
      total2030From: Math.round(total2030From * 1000) / 1000,
      total2030To: Math.round(total2030To * 1000) / 1000,
      bottomUpCagrFrom: toCagrPct(bottomUpFrom),
      bottomUpCagrTo: toCagrPct(bottomUpCagr),
      externalGapFrom: base.externalForecast?.gapPct ?? null,
      externalGapTo: externalForecast?.gapPct ?? base.externalForecast?.gapPct ?? null,
      calibrationTriggeredFrom: base.calibration?.triggered ?? false,
      calibrationTriggeredTo: calibration?.triggered ?? false,
      loopStateChanged: (base.calibration?.triggered ?? false) !== (calibration?.triggered ?? false),
    },
    changes: applied.changes,
    consistency: violations,
  };
  return { ok: true, outcome: { payload, matrix, record, changelog, violations, preview } };
}
