// One market-sizing analysis: status + current pipeline step (for the
// "분석 중" polling) and, once completed, its version history. GET is
// read-only for any authenticated role.
import { getDb } from "../../../../../../../db/client.ts";
import { authenticate, requireBusinessActor } from "../../../../../lib/auth.ts";
import { notFound, ok } from "../../../../../lib/envelope.ts";
import {
  checkMatrixConsistency,
  LEGACY_CONSISTENCY_CODES,
  type ConsistencyViolation,
  type SizingMatrix,
} from "../../../../../lib/market-sizing.ts";
import { readPropagationItems } from "../../../../../lib/sizing-propagation.ts";
import { latestPropagationBatchForAnalysis } from "../../../../../lib/sizing-propagation-batch.ts";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = authenticate(request);
  if (!auth.ok) return auth.response;
  const denied = requireBusinessActor(auth.auth, "read");
  if (denied) return denied;
  const { id } = await params;
  const db = getDb();

  const analysis = db
    .query(
      `SELECT a.id, a.status, a.current_step, a.methodology_version, a.created_by, a.created_at, a.completed_at,
              i.id AS industry_id, i.name_ko, i.ksic_code
       FROM market_sizing_analysis a JOIN md_industry i ON i.id = a.industry_id
       WHERE a.id = ?`,
    )
    .get(id) as {
    id: string;
    status: string;
    current_step: number;
    methodology_version: string;
    created_by: string;
    created_at: string;
    completed_at: string | null;
    industry_id: string;
    name_ko: string;
    ksic_code: string | null;
  } | null;
  if (!analysis) return notFound();

  const versions = db
    .query(
      `SELECT version_no, payload, changelog, created_by, created_at, data_confidence_grade, confidence_basis
       FROM market_sizing_version WHERE analysis_id = ? ORDER BY version_no DESC`,
    )
    .all(id) as Array<{
    version_no: number;
    payload: string;
    changelog: string | null;
    created_by: string;
    created_at: string;
    data_confidence_grade: string | null;
    confidence_basis: string | null;
  }>;
  const versionsWithParsed = versions.map((v) => {
    let payload: unknown = null;
    try {
      payload = JSON.parse(v.payload) as unknown;
    } catch {
      payload = null;
    }
    return { ...v, payload, legacyWarnings: legacyWarningsOf(payload) };
  });

  return ok(
    {
      ...analysis,
      versions: versionsWithParsed,
      propagation: readPropagationItems(db, id),
      // 일괄 반영(§6.6) — 이 분석이 마지막으로 참여한 배치의 산업별 진행. 행 상태는
      // `execution_job.status`에서 읽는다(사본 없음). 패널은 새 폴링 기법을 만들지 않고
      // 이미 있는 3초 주기(작업 진행 중)를 그대로 쓴다.
      propagation_batch: latestPropagationBatchForAnalysis(db, id),
    },
    200,
    { status: analysis.status, versions: versionsWithParsed.length },
  );
}

// 레거시 저장 매트릭스 경고(design 2026-12-12-s1-consistency §4.5 — 차단 없는
// 경고, 결정 3 저장 전 점검 이전에 저장된 버전용). 저장 값을 바꾸지 않고 읽을 때
// 순수 점검으로 계산해 응답에 실는다 — 점검은 가볍고(셀 수 선형), 차단하지 않는
// 이유는 레거시 매트릭스가 읽기 전용 데이터이기 때문이다. CAGR 범위·유한성은
// 경고 대상에서 빼고 점유율 정합 4항(WEIGHT_SUM·MIX_SUM·CELL_SUM·REGION_SHARE)만
// 본다 — 발화 1("어긋난 숫자는 판단을 그르친다")은 점유율 정합에 관한 것이다.
// 배너·행 표식 렌더링은 UI의 몫이다. 백필·마이그레이션 없음(설계 §4.5 "포함하지
// 않는 것"). 저장 페이로드는 임의 JSON이므로(QA LOW-1) 손상된 형태 — 권역이 배열이
// 아니거나 segments가 배열이 아니거나 권역 항목이 레코드가 아닐 때(null 등) — 는
// 점검을 계산하지 않고 빈 경고로 귀결시킨다(남은 잘록힌 권역이 있으면 그 위에서만
// 계산한다). 읽기 경로가 500이 되어서는 안 된다.
function legacyWarningsOf(payload: unknown): ConsistencyViolation[] {
  const matrix = (payload as { matrix?: unknown } | null)?.matrix;
  if (typeof matrix !== "object" || matrix === null) return [];
  const m = matrix as Partial<SizingMatrix>;
  if (
    !Array.isArray(m.regions) ||
    !Array.isArray(m.segments) ||
    !m.regions.length ||
    typeof m.baseline2026 !== "object" ||
    m.baseline2026 === null
  )
    return [];
  const regions = m.regions.filter(
    (r): r is SizingMatrix["regions"][number] => typeof r === "object" && r !== null && !Array.isArray(r),
  );
  if (!regions.length) return [];
  return checkMatrixConsistency({ ...m, regions } as Pick<
    SizingMatrix,
    "regions" | "baseline2026" | "cagrBase" | "anchor" | "segments"
  >).filter((v) => (LEGACY_CONSISTENCY_CODES as ReadonlyArray<string>).includes(v.code));
}
