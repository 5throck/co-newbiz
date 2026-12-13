// 사람 보정의 단일 쓰기 경로 (design 2026-12-12-s1-consistency §5.2, 결정 4).
//
// 사람은 입력(앵커·가중치·믹스·CAGR)만 바꾼다. 이 라우트는 서버가 모든 셀과
// 파생 수치를 다시 계산하고(lib/sizing-correction.ts → lib/market-sizing-derivation.ts,
// 파이프라인과 같은 순수 함수), 저장 전 정합 점검(결정 3)을 통과한 경우에만
// **새 버전(N+1)** 으로 저장한다. 기존 버전은 절대 변이하지 않는다(ADR-0005).
//
// 위반이 있으면 422 + 위반 목록(§4.4.1 모양 — seed 라우트와 같은 계약)으로
// 거부하고 아무것도 쓰지 않는다. 버전이 만들어지지 않으므로 다시 제출하면 같은
// version_no를 받는다.
import { appendAudit } from "../../../../../../../../db/lib/access-control.ts";
import { deriveDataConfidence } from "../../../../../../../../db/lib/data-confidence.ts";
import { ulid } from "../../../../../../../../db/lib/ulid.ts";
import { consistencyTolerances, segmentsOf } from "../../../../../../lib/market-sizing.ts";
import { refreshAutoSizingLinks } from "../../../../../../lib/sizing-auto-link.ts";
import { buildCorrection } from "../../../../../../lib/sizing-correction.ts";
import { prepareCorrection } from "../../../../../../lib/sizing-correction-request.ts";
import { fail, ok } from "../../../../../../lib/envelope.ts";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const prep = await prepareCorrection(request, params);
  if (!prep.ok) return prep.response;
  const { db, analysisId, baseVersionNo, newVersionNo, payload, request: spec } = prep.base;

  const result = buildCorrection(payload, spec);
  if (!result.ok) {
    return fail(400, result.code, result.message);
  }
  const { outcome } = result;

  // 결정 3 — 저장 전 정합 점검. 위반이 있으면 아무것도 쓰지 않는다(§4.4.1 모양).
  if (outcome.violations.length > 0) {
    const matrix = outcome.matrix;
    const cellTotal = Object.values(matrix.baseline2026 ?? {})
      .flatMap((row) => Object.values(row ?? {}))
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
      .reduce((a, b) => a + b, 0);
    const tol = consistencyTolerances(matrix.regions.length, segmentsOf(matrix).length);
    return fail(
      422,
      "matrix_inconsistent",
      "보정 결과가 정합하지 않아 저장하지 않았습니다. 아래 위반 항목을 확인하세요.",
      {
        violations: outcome.violations,
        anchor_total: matrix.anchor.total,
        cell_total: Math.round(cellTotal * 1e6) / 1e6,
        tolerances: { weight_sum: tol.weightSum, mix_sum: tol.mixSum, cell_sum: tol.cellSum },
        remedy: "입력(앵커·가중치·믹스·CAGR)을 조정해 다시 제출하세요 — 서버는 셀을 대신 고치지 않습니다.",
        base_version_no: baseVersionNo,
      },
    );
  }

  const now = spec.at;
  const versionId = ulid();
  const analysis = db.query("SELECT industry_id FROM market_sizing_analysis WHERE id = ?").get(analysisId) as {
    industry_id: string;
  } | null;
  // 데이터 신뢰도 등급은 새 버전 행이 함께 진다(파이프라인·seed와 같은 규칙) —
  // 보정은 셀·CAGR을 다시 계산했을 뿐 산출 기원(provenance·합성 여부)을 바꾸지 않는다.
  const confidence = deriveDataConfidence(db, analysis?.industry_id ?? "", outcome.matrix.provenance, {
    synthesized: outcome.matrix.synthesized,
  });
  db.transaction(() => {
    db.run(
      `INSERT INTO market_sizing_version (id, analysis_id, version_no, payload, changelog, created_by, created_at, data_confidence_grade, chain_hops, confidence_basis)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        versionId,
        analysisId,
        newVersionNo,
        JSON.stringify(outcome.payload),
        outcome.changelog,
        spec.by,
        now,
        confidence.grade,
        confidence.chainHops,
        confidence.basis,
      ],
    );
  })();

  appendAudit(db, {
    actor: spec.by,
    action: "market_sizing_analysis.correct",
    target: `${analysisId}:v${newVersionNo}`,
    now,
  });

  // 자동 연결 기회는 새 버전을 따라간다(§5.1) — 사람이 고정한 버전은 그대로.
  // 실패가 보정 자체를 실패로 만들지 않는다(파이프라인과 같은 정직한 열화).
  try {
    if (analysis) refreshAutoSizingLinks(db, analysis.industry_id, "market-sizing-correction", now);
  } catch {
    // 표시 계층이 낡음을 계속 알린다 — 보정은 유효하다.
  }

  return ok(
    {
      analysis_id: analysisId,
      version_no: newVersionNo,
      version_id: versionId,
      consistency: [],
      changelog: outcome.changelog,
      corrections: outcome.matrix.corrections ?? [],
    },
    201,
    { corrected: true },
  );
}
