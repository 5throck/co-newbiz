// Industry detail — value chain, driver sensitivities, and regional data
// for one industry (S1 drill-down). Aggregates from chain_node_sensitivity,
// structure_simulation_result, and md_industry.
import { getDb } from "../../../../../../../db/client.ts";
import { appendAudit } from "../../../../../../../db/lib/access-control.ts";
import { authenticate, requireBusinessActor } from "../../../../../lib/auth.ts";
import { fail, notFound, ok, badRequest } from "../../../../../lib/envelope.ts";
import { matchChainCandidates, relationForIndustry } from "../../../../../lib/value-chain-proposals.ts";
import { parseKsicInput } from "../../../../../lib/ksic.ts";
import { weightedMeanCagrOfCells } from "../../../../../lib/market-sizing.ts";
import { classifyStoredVersionGrounding } from "../../../../../lib/s1-grounding.ts";
import { latestCompletedS1 } from "../../../../../lib/s1-reference.ts";

/** 시장분석 매트릭스 가운데 이 라우트가 읽는 부분 — 저장 payload는 신뢰할 수 없는 JSON이다. */
type SizingMatrixShape = {
  segments?: Array<{ code: string; label: string }>;
  baseline2026?: Record<string, Record<string, number>>;
  cagrBase?: Record<string, Record<string, number>>;
};

/**
 * 표시 척도로 옮긴 파생 민감도 — CAGR(비율) × 10, 소수 둘째 자리(시드 스크립트와 같은
 * placeholder 척도). 가중 평균 자체는 파이프라인과 **같은 정의**인 `weightedMeanCagrOfCells`가
 * 계산하고, 이 함수는 그 값을 화면 척도로 옮기기만 한다.
 *
 * 가중할 2026년 셀이 없으면 `null`(미측정)이다 — 예전처럼 0을 돌려주면 "성장률 0%"라는
 * 측정된 주장이 되어 버린다(design 2026-12-13-forward-demand-growth-weighted-mean §10).
 */
const sensitivityOf = (matrix: SizingMatrixShape | undefined): number | null => {
  const weighted = weightedMeanCagrOfCells(matrix);
  return weighted.value === null ? null : Math.round(weighted.value * 10 * 100) / 100;
};

/**
 * 한 세그먼트의 셀만 남긴 두 표 — **어느 셀을 볼지**만 고르고, 합성 규칙(가중치 조건·
 * 부호 무관·0/누락 처리)은 헬퍼가 그대로 소유한다. 세그먼트별 민감도를 전체 매트릭스
 * 기준으로 계산하면 같은 화면에서 두 정의가 갈라진다.
 */
const cellsOfSegment = (
  matrix: SizingMatrixShape | undefined,
  segment: string,
): { baseline2026: Record<string, Record<string, number>>; cagrBase: Record<string, Record<string, number>> } => {
  const pick = (table: Record<string, Record<string, number>> | undefined) => {
    const out: Record<string, Record<string, number>> = {};
    for (const [region, row] of Object.entries(table ?? {})) {
      const cell = row?.[segment];
      if (typeof cell === "number") out[region] = { [segment]: cell };
    }
    return out;
  };
  return { baseline2026: pick(matrix?.baseline2026), cagrBase: pick(matrix?.cagrBase) };
};

export async function GET(request: Request, { params }: { params: Promise<{ industryId: string }> }) {
  const auth = authenticate(request);
  if (!auth.ok) return auth.response;
  const denied = requireBusinessActor(auth.auth, "read");
  if (denied) return denied;
  const { industryId } = await params;
  const db = getDb();

  const industry = db
    .query("SELECT id, name_ko, name_en, ksic_code, naics_code FROM md_industry WHERE id = ?")
    .get(industryId) as {
    id: string;
    name_ko: string;
    name_en: string | null;
    ksic_code: string | null;
    naics_code: string | null;
  } | null;
  if (!industry) return notFound();

  // Driver sensitivities grouped by driver + region
  const driverSensitivities = db
    .query(
      `SELECT cs.driver_id, d.label_ko AS driver_label, cs.sensitivity, cs.lag_months,
              cs.region_code, cs.segment_code, cs.evidence_ref
       FROM chain_node_sensitivity cs
       JOIN industry_driver d ON d.id = cs.driver_id
       WHERE cs.industry_id = ?
       ORDER BY cs.driver_id, cs.region_code`,
    )
    .all(industryId) as Array<{
    driver_id: string;
    driver_label: string;
    /** DB 컬럼은 `REAL NOT NULL`이지만, 아래에서 파생으로 만드는 행은 미측정일 수 있다(null). */
    sensitivity: number | null;
    lag_months: number | null;
    region_code: string | null;
    segment_code: string | null;
    evidence_ref: string | null;
  }>;

  // 신규 산업(검토/안건 미연계)은 chain_node_sensitivity rows가 없다 — 우선 ADR-0129
  // 큐레이션된 수요산업(전방/전전방)의 CAGR에서 민감도를 파생하고, 아직 큐레이션이
  // 없는 산업은 기존 자기 매트릭스 세그먼트×CAGR 파생(폴백의 폴백)으로 같은 화면을 제공한다.
  // (민감도 = CAGR × 10, 시드 스크립트와 동일한 placeholder 척도)
  //
  // 가중 평균은 여기서 다시 구현하지 않는다 — 파이프라인의 전방 수요 성장률과 **같은
  // 정의**(`weightedMeanCagrOfCells`)를 쓴다. 두 표면이 같은 질문("이 산업의 성장률은?")에
  // 다른 답을 내던 상태를 닫는 변경이다(design 2026-12-13-forward-demand-growth-weighted-mean §10).
  if (driverSensitivities.length === 0) {
    // 1) ADR-0129 큐레이션된 수요산업(전방/전전방) 기반 파생.
    const demandIndustries = db
      .query(
        `SELECT p.relation, p.hop_distance,
                CASE WHEN p.from_industry_id = ? THEN p.to_industry_id ELSE p.from_industry_id END AS related_industry_id
         FROM proxy_link p
         WHERE (p.from_industry_id = ? OR p.to_industry_id = ?)
           AND p.status = 'active' AND p.relation IN ('전방','전전방')`,
      )
      .all(industryId, industryId, industryId) as Array<{
      relation: string;
      hop_distance: number | null;
      related_industry_id: string;
    }>;

    for (const d of demandIndustries) {
      const relatedIndustry = db
        .query("SELECT id, name_ko FROM md_industry WHERE id = ?")
        .get(d.related_industry_id) as { id: string; name_ko: string } | null;
      if (!relatedIndustry) continue;
      const relatedLatestPayload = latestCompletedS1(db, relatedIndustry.id)?.payload ?? null;
      if (!relatedLatestPayload) continue;
      try {
        const matrix = (JSON.parse(relatedLatestPayload) as { matrix?: SizingMatrixShape }).matrix;
        driverSensitivities.push({
          driver_id: `demand-${relatedIndustry.id}`,
          driver_label: `수요산업: ${relatedIndustry.name_ko}`,
          sensitivity: sensitivityOf(matrix),
          lag_months: 0,
          region_code: null,
          segment_code: null,
          evidence_ref: `proxy_link 전방/전전방 큐레이션 — ${d.relation} ${relatedIndustry.name_ko}`,
        });
      } catch {
        // payload 파싱 실패 시 이 수요산업은 건너뜀
      }
    }

    // 2) 큐레이션된 수요산업이 없으면 기존 자기 매트릭스 세그먼트×CAGR 파생으로 폴백.
    if (driverSensitivities.length === 0) {
      const latestPayload = latestCompletedS1(db, industryId)?.payload ?? null;
      if (latestPayload) {
        try {
          const matrix = (JSON.parse(latestPayload) as { matrix?: SizingMatrixShape }).matrix;
          // 세그먼트 단위로 집계해 표시한다 — 권역별 조합은 3단계(권역·세그먼트 배분)의 역할이고,
          // 1단계 축 정의에서는 산업의 세그먼트 구조만 보면 충분하다. 세그먼트 선택만 하고
          // 가중 평균은 헬퍼가 계산한다(정의는 파이프라인과 동일). 그 세그먼트에 가중할 셀이
          // 없으면 sensitivity는 null(미측정)이다 — 0으로 채우면 "성장률 0%"라는 거짓 주장이 된다.
          // 레거시 매트릭스(segments 없음)의 축 기본값은 종전과 같은 3세그먼트를 유지한다.
          const segs = matrix?.segments ?? [
            { code: "construction", label: "건설" },
            { code: "mining", label: "광산" },
            { code: "other", label: "기타" },
          ];
          for (const seg of segs) {
            driverSensitivities.push({
              driver_id: `derived-${seg.code}`,
              driver_label: `수요 규모 (${seg.label})`,
              sensitivity: sensitivityOf(cellsOfSegment(matrix, seg.code)),
              lag_months: 0,
              region_code: null,
              segment_code: seg.code,
              evidence_ref: "market-sizing-pipeline — 세그먼트 통합 CAGR 기반 파생 민감도 (권역 가중 평균)",
            });
          }
        } catch {
          // payload 파싱 실패 시 빈 배열 유지
        }
      }
    }
  }

  // Structure simulation results (regional demand scenarios)
  const simulations = db
    .query(
      `SELECT ss.scenario, ss.region_code, ss.segment_code, ss.metric,
              ss.p05, ss.p50, ss.p95
       FROM structure_simulation_result ss
       JOIN run r ON r.id = ss.run_id
       WHERE ss.industry_id = ?
       ORDER BY ss.scenario, ss.region_code, ss.p50`,
    )
    .all(industryId) as Array<{
    scenario: string;
    region_code: string | null;
    segment_code: string | null;
    metric: string;
    p05: number | null;
    p50: number | null;
    p95: number | null;
  }>;

  // Regional aggregation from simulations
  const regionMap = new Map<string, { region: string; scenarios: Set<string>; p50s: number[] }>();
  for (const s of simulations) {
    if (!s.region_code) continue;
    if (!regionMap.has(s.region_code)) {
      regionMap.set(s.region_code, { region: s.region_code, scenarios: new Set(), p50s: [] });
    }
    const entry = regionMap.get(s.region_code)!;
    entry.scenarios.add(s.scenario);
    if (s.p50 !== null) entry.p50s.push(s.p50);
  }
  const regions = [...regionMap.values()].map((r) => ({
    region: r.region,
    scenario_count: r.scenarios.size,
    avg_p50: r.p50s.length > 0 ? Math.round(r.p50s.reduce((a, b) => a + b, 0) / r.p50s.length) : null,
  }));

  // Time series observations for this industry
  const series = db
    .query(
      `SELECT fmo.series_id, fmo.period_id, fmo.value, fmo.unit_id, fmo.source_id,
              fmo.revision_no, fmo.fetched_at
       FROM fact_market_observation fmo
       WHERE fmo.series_id LIKE '%' || ? || '%'
       ORDER BY fmo.series_id, fmo.period_id`,
    )
    .all(industry.name_ko ?? industryId) as Array<{
    series_id: string;
    period_id: string;
    value: number;
    unit_id: string;
    source_id: string;
    revision_no: number;
    fetched_at: string;
  }>;

  // Assumption-registry rows for the market-sizing report (step 8 of the
  // systematic-market-sizing procedure): hb.* rows live on the seed run.
  const sizingRun = db
    .query("SELECT id FROM run WHERE label = ? ORDER BY created_at DESC LIMIT 1")
    .get("hydraulic-breaker-matrix-seed") as { id: string } | null;
  const sizingAssumptions = sizingRun
    ? (db
        .query(
          `SELECT assumption_key, kind, value, rationale, anchor_ref, as_of, ttl_days
           FROM assumption WHERE run_id = ? AND assumption_key LIKE 'hb.%' ORDER BY assumption_key`,
        )
        .all(sizingRun.id) as Array<{
        assumption_key: string;
        kind: string;
        value: number;
        rationale: string | null;
        anchor_ref: string | null;
        as_of: string;
        ttl_days: number | null;
      }>)
    : [];

  // 가치사슬 연계 — 링크(후방=공급처, 전방=수요처)와 체인 등급 (구칭: 프록시 체인).
  // S1 "가치사슬 구조" 산출물의 산업 단위 조회 surface가 된다.
  // ADR-0129 — id·relation/hop_distance/source/status를 함께 내려준다. 활성
  // 링크만 기본 chain.links에 포함하고(은퇴 링크는 제외), relation 미태깅
  // 레거시 행은 별도로 chain.legacyUntagged에 담아 검토 큐 UI가 소비하게 한다.
  const chainLinkRows = db
    .query(
      `SELECT pl.id, pl.hop_type, pl.coefficient, pl.beta, pl.r2, pl.lag_months, pl.evidence_ref,
              pl.relation, pl.hop_distance, pl.source, pl.status,
              i.id AS industry_id, i.name_ko,
              CASE WHEN pl.to_industry_id = ? THEN 'upstream' ELSE 'downstream' END AS direction
       FROM proxy_link pl
       JOIN md_industry i ON i.id = CASE WHEN pl.to_industry_id = ? THEN pl.from_industry_id ELSE pl.to_industry_id END
       WHERE (pl.from_industry_id = ? OR pl.to_industry_id = ?) AND pl.status = 'active'
       ORDER BY direction, i.name_ko`,
    )
    .all(industryId, industryId, industryId, industryId) as Array<{
    id: string;
    hop_type: "engineering" | "statistical" | "structural";
    coefficient: number | null;
    beta: number | null;
    r2: number | null;
    lag_months: number | null;
    evidence_ref: string;
    relation: string | null;
    hop_distance: number | null;
    source: string;
    status: string;
    industry_id: string;
    name_ko: string;
    direction: "upstream" | "downstream";
  }>;
  const chainLinks = chainLinkRows.filter((r) => r.relation !== null);
  const legacyUntagged = chainLinkRows.filter((r) => r.relation === null);
  const chainGradeRow = db
    .query("SELECT reliability_grade, grade_rationale FROM proxy_chain WHERE target_industry_id = ? LIMIT 1")
    .get(industryId) as { reliability_grade: string; grade_rationale: string } | null;

  // ADR-0126 — S1 시장 구조 정의가 LLM으로 도출한 인접 산업을 md_industry와
  // 매칭해 승인 대기 제안으로 내려준다. 제안은 payload에서 매번 파생한다 —
  // 승인(POST chain-links) 전까지는 데이터가 아니다. 이미 등록된 링크는 제외.
  interface RelatedIndustry {
    relation: string;
    name: string;
    note?: string;
  }
  const query = new URL(request.url).searchParams;
  const analysisId = query.get("analysisId");
  const versionNo = query.get("versionNo");
  if ((analysisId === null) !== (versionNo === null))
    return badRequest("invalid_request", "analysisId and versionNo must be provided together.");
  let related: RelatedIndustry[] = [];
  if (analysisId !== null && versionNo !== null) {
    if (!/^[1-9]\d*$/.test(versionNo)) return badRequest("invalid_request", "Invalid versionNo.");
    const row = db
      .query(`SELECT v.payload FROM market_sizing_version v JOIN market_sizing_analysis a ON a.id = v.analysis_id
      WHERE a.id = ? AND a.industry_id = ? AND a.status = 'completed' AND v.version_no = ?
        AND v.invalidated_at IS NULL
        AND COALESCE(json_extract(v.payload, '$.matrix.primarySource.raw.sourceType'), '') <> 'llm_prior'`)
      .get(analysisId, industryId, Number(versionNo)) as { payload: string } | null;
    if (!row || !classifyStoredVersionGrounding(row.payload).grounded)
      return badRequest("invalid_request", "Analysis version does not belong to this industry.");
    try {
      const data = JSON.parse(row.payload);
      const value = data.matrix?.chainDirection?.relatedIndustries ?? data.chainDirection?.relatedIndustries;
      if (!Array.isArray(value) || value.some((r: unknown) => r === null || typeof r !== "object" || Array.isArray(r)))
        return badRequest("invalid_request", "Analysis has no valid chain candidates.");
      related = value;
    } catch {
      return badRequest("invalid_request", "Invalid analysis payload.");
    }
  }
  // 활성(active) 링크만 "이미 연계됨"으로 취급한다 — 은퇴(retired)된 행은
  // 그 특정 관계 주장이 철회됐다는 뜻일 뿐, 같은 산업 쌍을 다시(예: 관계를
  // 교정해) 등록하는 길까지 영구히 막아서는 안 된다. status 조건이 없으면
  // 은퇴된 행이 있다는 이유만으로 제안 목록과 "직접 등록" 드롭다운 양쪽에서
  // 그 산업이 사라져 재등록할 방법이 없어진다(2026-09-13 사용자 리포트).
  const linkedRows = db
    .query(`SELECT CASE WHEN from_industry_id = ? THEN to_industry_id ELSE from_industry_id END AS other, relation, from_industry_id, to_industry_id
    FROM proxy_link WHERE (from_industry_id = ? OR to_industry_id = ?) AND status = 'active'`)
    .all(industryId, industryId, industryId) as Array<{
    other: string;
    relation: string | null;
    from_industry_id: string;
    to_industry_id: string;
  }>;
  const linkedRelations = new Map<string, string | null>();
  for (const row of linkedRows) {
    const relation = relationForIndustry(row.relation, row.from_industry_id, row.to_industry_id, industryId);
    if (linkedRelations.has(row.other) && linkedRelations.get(row.other) !== relation)
      linkedRelations.set(row.other, null);
    else linkedRelations.set(row.other, relation);
  }
  const existingLinkedIds = new Set(linkedRelations.keys());
  const allIndustries = db.query("SELECT id, name_ko FROM md_industry").all() as Array<{ id: string; name_ko: string }>;
  const { proposals, unmatchedProposals } = matchChainCandidates(related, allIndustries, industryId, linkedRelations);

  return ok(
    {
      industry,
      chain: {
        links: chainLinks,
        legacyUntagged,
        grade: chainGradeRow,
      },
      proposals,
      unmatchedProposals,
      proposalContext:
        analysisId !== null && versionNo !== null ? { analysisId, versionNo: Number(versionNo), industryId } : null,
      linkableIndustries: allIndustries
        .filter((m) => m.id !== industryId && !existingLinkedIds.has(m.id))
        .map((m) => ({ id: m.id, name_ko: m.name_ko })),
      driver_sensitivities: driverSensitivities,
      regions,
      simulations,
      series,
      sizing: sizingRun
        ? {
            run_id: sizingRun.id,
            run_label: "hydraulic-breaker-matrix-seed",
            assumptions: sizingAssumptions,
          }
        : null,
      versions: (
        db
          .query(
            `SELECT v.version_no, v.changelog, v.created_by, v.created_at, v.payload
             FROM market_sizing_version v
             JOIN market_sizing_analysis a ON a.id = v.analysis_id
             WHERE a.industry_id = ? AND v.invalidated_at IS NULL
             ORDER BY v.version_no DESC`,
          )
          .all(industryId) as Array<{
          version_no: number;
          changelog: string | null;
          created_by: string;
          created_at: string;
          payload: string;
        }>
      )
        .filter((v) => classifyStoredVersionGrounding(v.payload).grounded)
        .map(({ payload: _payload, ...rest }) => rest),
    },
    200,
    {
      drivers: driverSensitivities.length,
      regions: regions.length,
      simulations: simulations.length,
      series: series.length,
    },
  );
}

// 산업 정보 수정 — 산업명·KSIC 코드 변경 (analyst+).
export async function PATCH(request: Request, { params }: { params: Promise<{ industryId: string }> }) {
  const auth = authenticate(request);
  if (!auth.ok) return auth.response;
  const denied = requireBusinessActor(auth.auth, "write", {
    viewerMessage: "Industry update requires the analyst role.",
  });
  if (denied) return denied;
  const { industryId } = await params;
  const body = (await request.json().catch(() => null)) as {
    name_ko?: string;
    ksic_code?: string | null;
    pinned?: boolean;
  } | null;

  // 고정(pin) 토글 — S1 목록 큐레이션(전체 보기/핵심만 보기). name_ko 없이
  // pinned만 오면 이 경로로 처리하고, 아래 이름·KSIC 코드 수정 경로는 건드리지 않는다.
  if (body?.name_ko === undefined && typeof body?.pinned === "boolean") {
    const db = getDb();
    const industry = db.query("SELECT id FROM md_industry WHERE id = ?").get(industryId) as { id: string } | null;
    if (!industry) return notFound();
    db.query("UPDATE md_industry SET pinned = ? WHERE id = ?").run(body.pinned ? 1 : 0, industryId);
    const updated = db
      .query("SELECT id, name_ko, name_en, ksic_code, naics_code, pinned FROM md_industry WHERE id = ?")
      .get(industryId);
    return ok(updated, 200);
  }

  const name = body?.name_ko?.trim();
  if (!name) return badRequest("invalid_request", "Industry name is required.");
  const ksic = parseKsicInput(body?.ksic_code);
  if (!ksic.ok) return badRequest("invalid_ksic_code", ksic.reason);
  const code = ksic.code;

  const db = getDb();
  const industry = db.query("SELECT id FROM md_industry WHERE id = ?").get(industryId) as { id: string } | null;
  if (!industry) return notFound();

  try {
    db.query("UPDATE md_industry SET name_ko = ?, ksic_code = ? WHERE id = ?").run(name, code, industryId);
  } catch (err) {
    if (err instanceof Error && err.message.includes("UNIQUE")) {
      return fail(409, "code_in_use", `KSIC code ${code} is already assigned to another industry.`);
    }
    return fail(
      500,
      "update_failed",
      `Error updating the industry: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  const updated = db
    .query("SELECT id, name_ko, name_en, ksic_code, naics_code FROM md_industry WHERE id = ?")
    .get(industryId);
  return ok(updated, 200);
}

// 산업 삭제 — market-sizing 분석 레지스트리와 함께 제거한다. 산업을 참조하는
// 모든 행(proxy_link·value_chain_link·project_industry·분석 산출물)도 같은
// 트랜잭션에서 연쇄 삭제한다 — 은퇴(soft-retire)한 링크 행이나 제거 경로가
// 없는 프로젝트 도메인 행을 참조로 남겨두면 산업 삭제가 영구 막다른 길에
// 빠진다(2026-09-14 사용자 리포트 — 유압식 브레이커).
export async function DELETE(request: Request, { params }: { params: Promise<{ industryId: string }> }) {
  const auth = authenticate(request);
  if (!auth.ok) return auth.response;
  const denied = requireBusinessActor(auth.auth, "write", {
    viewerMessage: "Industry deletion requires the analyst role.",
  });
  if (denied) return denied;
  const ctx = auth.auth;
  const { industryId } = await params;
  const db = getDb();

  const industry = db.query("SELECT id, name_ko FROM md_industry WHERE id = ?").get(industryId) as {
    id: string;
    name_ko: string;
  } | null;
  if (!industry) return notFound();

  // 분석(또는 보호 모드 재분석)이 실행 중이면 삭제를 막는다 — 백그라운드
  // 파이프라인이 삭제 뒤에도 이 industry_id의 market_sizing_analysis 행에
  // current_step을 계속 쓰려 하고, 완료 시점엔 사라진 analysis_id로 새
  // market_sizing_version을 넣으려다 FK 위반으로 실패한다.
  const running = db
    .query(
      "SELECT 1 FROM market_sizing_analysis WHERE industry_id = ? AND (status = 'in_progress' OR rerun_in_progress = 1) LIMIT 1",
    )
    .get(industryId);
  if (running) {
    return fail(
      409,
      "analysis_running",
      "This industry cannot be deleted while an analysis (or re-analysis) is running — retry after it completes.",
    );
  }

  try {
    db.query("BEGIN").run();
    // 시장분석 버전·분석 레지스트리부터 정리한다 (append-only 버전 행 포함).
    db.query(
      `DELETE FROM market_sizing_version WHERE analysis_id IN (SELECT id FROM market_sizing_analysis WHERE industry_id = ?)`,
    ).run(industryId);
    db.query("DELETE FROM market_sizing_analysis WHERE industry_id = ?").run(industryId);
    // S2 연동 정리 — 이 산업에서 발굴되어 아직 검토/안건으로 승격되지 않은 기회는 함께 삭제한다
    // (S1 삭제가 S2 파생 데이터를 남기지 않도록). 승격된 기회(project_id 있음)는
    // 이력 보호를 위해 유지하고 market_scope만 해제한다.
    db.run("DELETE FROM opportunity WHERE market_scope = ? AND project_id IS NULL", [industry.name_ko]);
    db.run("UPDATE opportunity SET market_scope = NULL WHERE market_scope = ? AND project_id IS NOT NULL", [
      industry.name_ko,
    ]);
    // 산업을 참조하는 나머지 행을 모두 정리한다. 링크 "제거"는 평소 은퇴
    // (status='retired', ADR-0129)지만 산업 마스터가 사라지면 은퇴 행도 남을
    // 수 없다. relation IS NULL인 레거시 무태깅 행(ADR-0126 시절)도 마찬가지.
    // project_industry·value_chain_link·fact_industry 등 프로젝트/분석 도메인
    // 행은 개별 제거 경로가 없어 참조만으로는 삭제가 영구 차단된다. 감사
    // 추적은 감사로그(action=industry_delete)로 대신한다.
    const cascaded: Record<string, number> = {};
    const cascade = (label: string, sql: string, params: string[]) => {
      cascaded[label] = Number(db.run(sql, params).changes);
    };
    cascade(
      "project_industry_superseded",
      "UPDATE project_industry SET superseded_by = NULL WHERE superseded_by IN (SELECT id FROM project_industry WHERE industry_id = ?)",
      [industryId],
    );
    cascade("project_industry", "DELETE FROM project_industry WHERE industry_id = ?", [industryId]);
    cascade("value_chain_link", "DELETE FROM value_chain_link WHERE from_industry_id = ? OR to_industry_id = ?", [
      industryId,
      industryId,
    ]);
    cascade("proxy_link", "DELETE FROM proxy_link WHERE from_industry_id = ? OR to_industry_id = ?", [
      industryId,
      industryId,
    ]);
    cascade("proxy_chain", "DELETE FROM proxy_chain WHERE target_industry_id = ?", [industryId]);
    cascade("fact_industry", "DELETE FROM fact_industry WHERE industry_id = ?", [industryId]);
    cascade("chain_node_sensitivity", "DELETE FROM chain_node_sensitivity WHERE industry_id = ?", [industryId]);
    cascade("structure_simulation_result", "DELETE FROM structure_simulation_result WHERE industry_id = ?", [
      industryId,
    ]);
    cascade("pipeline_run", "DELETE FROM pipeline_run WHERE industry_id = ?", [industryId]);
    db.query("DELETE FROM md_industry WHERE id = ?").run(industryId);
    db.query("COMMIT").run();
    appendAudit(db, {
      actor: ctx.userId,
      action: "industry_delete",
      target: `${industry.name_ko} (${industry.id}) — cascade=${JSON.stringify(cascaded)}`,
      now: new Date().toISOString(),
    });
  } catch (err) {
    try {
      db.query("ROLLBACK").run();
    } catch {
      /* no open transaction */
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (/FOREIGN KEY|constraint/i.test(msg)) {
      return fail(
        409,
        "industry_in_use",
        "This industry is referenced by other data (value chain, reviews/cases, etc.) and cannot be deleted.",
      );
    }
    return fail(500, "delete_failed", `Error deleting the industry: ${msg}`);
  }

  return ok({ deleted: industry.id, name_ko: industry.name_ko }, 200);
}
