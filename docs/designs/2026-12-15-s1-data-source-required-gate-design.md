---
title: "S1 외부 근거 필수 게이트 — 외부 출처가 없는 시장 분석은 자료를 요청하고, 버전을 올리지 않으며, 기존 분석도 같은 기준으로 초기화한다"
status: implemented (2026-12-15)
lang: ko
lang_reason: source-material
spec: 2026-12-15-s1-data-source-required-gate-design
date: 2026-12-15
last_updated: 2026-12-15
related: docs/decisions/DEC-20261215-06.md, docs/designs/2026-12-14-s1-single-source-pinning-design.md, docs/designs/2026-12-14-region-share-benchmark-prior-design.md, docs/decisions/DEC-20261215-03.md, docs/designs/2026-12-15-s1-reference-horizon-legacy-retirement-design.md, docs/designs/2026-12-15-s1-new-analysis-geography-value-chain-design.md, docs/decisions/DEC-20261215-02.md, docs/designs/2026-12-15-s2-s1-version-linkage-design.md, app/web-next/lib/s1-grounding.ts, app/web-next/lib/market-pinning.ts, app/web-next/lib/region-prior.ts, app/web-next/lib/market-sizing.ts, app/web-next/lib/market-failure.ts, app/web-next/lib/market-calibration.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/s1-reference.ts, app/web-next/lib/sizing-auto-link.ts, app/web-next/app/api/market-overview/route.ts, app/web-next/app/api/market-overview/analyses/route.ts, app/web-next/app/api/market-overview/analyses/[id]/route.ts, app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts, app/web-next/app/api/market-overview/industry/[industryId]/external-reference/route.ts, app/web-next/components/stages/market/IndustryTable.tsx, app/web-next/components/stages/market/MarketReport.tsx, app/web-next/components/stages/market/SizingReport.tsx, app/web-next/components/stages/market/CalibrationPanel.tsx, app/web-next/components/stages/market/useMarketLinking.ts, app/web-next/components/stages/market/types.ts, app/web-next/locales/ko.json, app/web-next/locales/en.json, db/migrations/0046_market_sizing_analysis.sql, db/migrations/0061_market_sizing_analysis_failed_status.sql, db/migrations/0094_market_sizing_analysis_queue.sql, db/migrations/0212_market_geography.sql, db/migrations/0213_market_sizing_run_failure.sql, db/migrations/0214_market_sizing_waiver.sql, tests/unit/s1-single-source-pinning.test.ts, tests/unit/s1-market-scope.test.ts, tests/unit/s1-region-prior.test.ts, tests/unit/sizing-uniform-fallback.test.ts, tests/unit/s1-pinning-routes.test.ts, tests/unit/s1-s2-ui-render.test.ts, tests/unit/s1-pipeline-integration.test.ts
---

# S1 외부 근거 필수 게이트와 기존 분석 일괄 초기화

- **Status**: implemented (2026-12-15, DEC-20261215-06; PR #1192 merge `07d496cd`)
- **사용자 승인(2026-12-15)**: S1 시장 분석에 외부 데이터 출처가 없을 때 분석을 가능한 것처럼 진행하지 말고 **시장 분석 자료를 요청**하며, **모든 데이터를 초기화하고 버전을 올리지 않는다**. 이어서 **기존 산업 분석에도 같은 기준을 적용**한다.
- **선행 결정과의 관계**: `2026-12-14-s1-single-source-pinning-design` D-P1/D-P2/D-26(단일 출처 고정·LLM 선험 금지)과 `2026-12-15-s1-reference-horizon-legacy-retirement-design`(D-1 시점 창, D-3/D-4 레거시 미완성 참조)를 유지한다. 이 설계는 "LLM 선험이 primary 자격에서 빠지지 않는 구멍"을 **H-P0 외부 근거 필터**로 닫고, `data_source_required` 실패 코드·무버전 증가·격리/초기화·기존 데이터 정리 계약을 확정한다.
- **명칭 구분**: `data_source_required` ≠ `primary_source_unavailable`/`domestic_source_unavailable`/`global_source_unavailable` ≠ `reference_legacy_incomplete`(DEC-03) ≠ `SOURCE_COHERENCE`(단일 출처 정합 게이트).

| # | 결정 | 한 줄 요지 |
|---|---|---|
| D-1 | 외부 근거 필터(H-P0) | primary 후보는 **외부 근거**가 있어야 한다: 검증된 웹/리서치 출처(`web_research` + `evidenceClass === "verified"` + 비어 있지 않은 URL) 또는 유효한 사람 기록 외부 참조(`recorded_reference` + `capturedFrom === "user"`, DEC-03 검증 통과). `sourceType === "llm_prior"`/`evidenceClass === "recollection"`/`capturedFrom === "llm_prior"`/URL·검증 증거 없는 pool 후보는 `llm_prior_ineligible`/`ungrounded_source`로 탈락. peer-median 풀·권역 prior 후보·균등 분배 근거에서도 제외(D-13). |
| D-2 | LLM 선험은 숫자가 되지 않는다 | LLM 선험은 구조·축·가설·서술에만 쓰고, primary 앵커·top-down 폴백·step 5-B 외부 전망 폴백에 쓰지 않는다. step 5-B의 LLM 선험 폴백과 `llm_prior` 참조 자동 저장을 제거한다(새 실행 경로). |
| D-3 | `data_source_required` 실패 코드 | 외부 근거 후보가 **0건**이면 시장 범위와 무관하게 `data_source_required`. 기존 `primary_source_unavailable`/`domestic_source_unavailable`/`global_source_unavailable`은 외부 근거 후보가 1건 이상 있으나 비범위 자격/범위에서 모두 탈락한 경우에만 유지한다. 이 실패에는 waiver 경로가 없다(v1). |
| D-4 | 버전 미증가 | 게이트는 버전 조립·INSERT 전에 실행한다. `data_source_required` 실패 시 `market_sizing_version` 행을 삽입하지 않고 `version_no`를 올리지 않으며 매트릭스·국가 캡처·보정 제안·전파 완료도 쓰지 않는다. 실패 저장소 `version_attempt = MAX(version_no)+1`(잠재 번호, 소비 안 함). 다음 성공 재분석은 이전 최대+1이다. |
| D-5 | 초기화·격리 규칙 | 무근거 버전은 삭제하지 않고 **격리**(`invalidated_at`/`invalidated_reason`/`invalidated_by`)한다. 격리 후 유효 외부 근거 버전이 남으면 그 최신 버전을 유지(`status='completed'`)하고 최신 시도가 자료 필요임을 `error_message` 접두로 표시한다. 남는 근거 버전이 0건이면 분석을 `status='data_source_required'`로 초기화(`current_step=0, completed_at=NULL, rerun_in_progress=0, error_message=접두`)한다. |
| D-6 | 마이그레이션 0220 | `market_sizing_analysis.status` CHECK에 `'data_source_required'` 추가(테이블 재구축, 0061/0094 패턴, `@notransaction`+FK off+`foreign_key_check`)와 `market_sizing_version` 격리 컬럼 3개(additive)를 추가한다. 유효 버전 삭제·백필 없음. |
| D-7 | 저장 버전 판정식(기존 데이터) | 순수 함수 `classifyStoredVersionGrounding(payload)`로 판정한다. `primarySource` 있으면 `llm_prior`/recollection/무URL pool → 무근거, 기록 참조 또는 검증 URL 웹 → 근거 있음. `primarySource` 없는 레거시는 `synthesized===true` 또는 `anchor.sources[]`에 비어 있지 않은 `sourceUrl`(recollection 제외)이 하나도 없으면 무근거(LLM 추정 전용). `externalForecast.sourceUrl` 단독은 앵커 근거가 아니다. |
| D-8 | 기존 분석 일괄 정리 | 로컬 DB 스냅샷 기준 31개 분석·86개 버전 중 **46개 버전·22개 분석**에 무근거 버전이 있고, 최신 버전이 무근거인 분석은 **18개**다. 그중 **14개 분석은 남는 근거 버전이 0개 → `data_source_required` 초기화**, **4개 분석은 최신 유효 근거 버전 유지 + 자료 필요 표시**. 무근거 버전 46개 전부 격리. 일회성 스크립트 `reset-ungrounded-s1.ts`(기본 dry-run, `--apply`, 멱등, 감사 1건/분석, 활성 실행 중이면 중단)로 수행한다. |
| D-9 | 읽기 시점 가드 | 모든 활성 조회는 `v.invalidated_at IS NULL`과 외부 근거 판정을 통과한 버전만 쓴다. S1 목록·리포트·상세·산업 API, `latestCompletedS1`/S2 해석기·자동 연결·전파·사업성 입력이 대상이다. 격리 버전을 가리키는 기존 S2 pin은 조용히 재연결하지 않고 `pin_discarded`/자료 필요로 표면화한다. |
| D-10 | API·UI 계약 | 목록 칩 **"시장 분석 자료 필요"**, 빈 상태/유지 배너 공지를 별도 컴포넌트로 표시하고 필수 자료 체크리스트와 기존 외부 참조 등록 폼·재분석 동작을 제공한다. ko/en 키, WCAG 2.1 AA, ADR-0070 Preview Verification. |
| D-11 | 재분석·번호 연속성 | `data_source_required` 분석의 재분석은 기존 `/rerun` 경로로 `in_progress` 전환 후 실행한다. 유효 외부 참조(예: `market_external_reference` PUT) 또는 웹 근거 소스가 있으면 정상 완료되고 새 버전은 기존 최대 `version_no+1`(격리 행 포함 MAX)로 저장된다. DEC-03 `reference_legacy_incomplete` 사전 차단은 그대로 선행한다. |
| D-12 | 테스트·범위 | 순수 판정·파이프라인·마이그레이션·정리 스크립트·라우트·UI/i18n·기존 데이터 픽스처 테스트를 추가/갱신한다. LLM 선험을 전제한 기존 픽스처는 검증 웹 출처 또는 사람 기록 참조로 바꾸거나 `data_source_required` 기대값으로 갱신한다. 다른 산업 데이터 삭제·유효 버전 재계산·자동 재분석은 범위 밖이다. |
| D-13 | 권역 prior·균등 분배 외부 근거 | `selectRegionPrior`/`selectRegionSourceFromOrdered`(파이프라인의 `evaluateRegionCandidate` 포함)는 `llm_prior`/`recollection`/무근거 후보를 권역 후보에서 탈락시킨다. `hasGroundedEqualShare`는 선택 출처의 외부 근거 증명(`sourceGrounding`)이 `externalGroundingOfCandidate`를 통과할 때만 true다. LLM 선험의 균등 `region_split`은 명명 출처 균등 분할로 인정하지 않는다 → 균등 가중치+동일 믹스는 외부 근거 출처가 실제로 발표하고 모든 권역이 인용한 경우에만 저장 허용, 아니면 기존 균등 가드로 저장 거부(방어 심층). |

---

## 1. 문제와 확인된 현재 상태

### 1.1 런타임 결함 (직접 확인)

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| step 2 후보 구성 | `anchorSources`(LLM 선험 최대 4 + 웹 추출 최대 3) 전량을 `sourceCandidates`로 만든다. LLM 항목은 `capturedFrom: "llm_prior"`, `web: false`, `evidenceClass: "recollection"`, `sourceType`은 모델이 `llm_prior`를 적으면 그대로 온다. | `app/web-next/lib/market-sizing-pipeline.ts:2290-2320, 2403-2437` |
| 기록 참조 후보 | 활성 참조는 `capturedFrom`을 그대로 쓰고 `llm_prior`면 `web:false`, `origin:"pool"`. | `app/web-next/lib/market-sizing-pipeline.ts:2441-2499` |
| 자격 필터의 구멍 | `selectPrimarySource`는 recollection을 **peer-median 풀에서만** 제외하고(`:465`) primary 자격(H-P1~H-P10)에서는 거르지 않는다. 따라서 웹 후보가 없으면 LLM 선험이 primary로 선택된다. | `app/web-next/lib/market-pinning.ts:439-666` (465, 488-568) |
| 실패 코드 | `selection.selected === null`일 때만 실패한다. `poolEmpty` → `primary_source_unavailable`, 국내/국외 전 범위 탈락 → `domestic_source_unavailable`/`global_source_unavailable`. | `app/web-next/lib/market-sizing-pipeline.ts:2500-2552` |
| step 5-B 선험 폴백 | primary 전망이 없으면 LLM 선험으로 미래 전망을 묻고 `captured_from='llm_prior'` 참조를 자동 저장한다. | `app/web-next/lib/market-sizing-pipeline.ts:3418-3455` |
| 레거시 top-down | `resolveTopDownConsensus`에 `llm` 폴백 분기가 남아 있다(새 실행에서는 직접 호출되지 않으나 레거시 해석 경로). | `app/web-next/lib/market-sizing-pipeline.ts:633-750` |
| 버전 저장 | `nextVersionNo = MAX(version_no)+1`은 저장 트랜잭션 직전에 계산된다. 게이트에서 throw하면 버전은 저장되지 않는다. | `app/web-next/lib/market-sizing-pipeline.ts:4404-4439` |
| 실패 기록 | `recordRunFailure`가 `version_attempt = MAX+1`로 append-only 1행을 쓴다(소비하지 않음). `route`는 `pipeline|seed|corrections|rerun`. | `app/web-next/lib/market-failure.ts:37-84`; `db/migrations/0213_market_sizing_run_failure.sql:25-42` |
| 실패 시 상태 변경 | `recordFailure`는 보호 모드(완료 분석 재분석)가 아니면 `status='failed'`로 설정한다. | `app/web-next/lib/market-sizing-pipeline.ts:1709-1731` |
| 상태 CHECK | 현재 `market_sizing_analysis.status CHECK IN ('in_progress','completed','failed','pending')`. `data_source_required` 값이 없다. | `db/migrations/0046`, `0061`, `0094`; 로컬 DB `sqlite_master` 확인 |
| waiver | `market_sizing_waiver.scope CHECK IN ('source_coherence','reference_conflict','country_reconciliation')`. | `db/migrations/0214_market_sizing_waiver.sql:20-32` |

### 1.2 확인된 영향 데이터 (로컬 DB `db/data/co-newbiz.sqlite`, 2026-12-15 조회)

- 최신 버전 기준 `primarySource.raw.sourceType='llm_prior'`, 출처 라벨에 "검증 필요", `url NULL`, `anchor.sources` 전부 `evidenceClass='recollection'`, `data_confidence_grade='U'`:
  - `청정수소 발전사업` 분석 `01M8TRRV271310AZVWFPWZK0BE` (산업 `01M8TRRV2516PZD234KD5BRFHP`, domestic) **v11**, `sourcePinning.state='pinned'` — 실제로 다른 무근거 LLM 추정 2건을 제치고 primary로 선택됨.
  - `데이터센터 비상전원 시험서비스` 분석 `01M9A0YCYACW14794BPY9VCJTG` (산업 `01M9A0YCY8Z61GSJT3Y852R69D`, global) **v15** (및 v14, v11) `degraded`.
  - `[시연] 발전소 OT 보안` 분석 `01M9TD3GFHV3TAANZBZME4Z3DM` (산업 `01M9TD3GFHV3TAANZBZME4Z3DK`, global) **v4** (및 v2, v3) `degraded`.
- 로컬 DB 전체 인벤토리(아래 D-7 판정식 적용): 분석 31개, 버전 86개, **무근거 버전 46개 / 22개 분석**, 최신 버전 무근거 분석 **18개**, 남는 근거 버전 0개 분석 **14개**, 최신 유효 근거 버전 보존 가능 분석 **4개**(최신 무근거) + 과거 무근거만 있는 분석 **4개**.
- 격리 대상 최신 버전을 opportunity가 pin한 경우: 청정수소 v11에 6개, 데이터센터 v15에 3개(합계 9개 기회). 이들은 조용히 재연결하지 않고 읽기 가드가 무효 기준선으로 처리한다(D-9).

### 1.3 기존 조회·UI 상태

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 목록 API `latest_version` | `MAX(version_no)`만 계산하고 격리 개념이 없다. | `app/web-next/app/api/market-overview/analyses/route.ts:16-34`; `app/web-next/app/api/market-overview/route.ts:134-156` |
| 개요 최신 페이로드 | `a.status='completed'` 최신 버전 payload를 읽는다. | `app/web-next/app/api/market-overview/route.ts:59-66` |
| 분석 상세 | `error_message`를 SELECT하지 않고 모든 버전을 반환한다. | `app/web-next/app/api/market-overview/analyses/[id]/route.ts:27-74` |
| S2 최신 해석기 | `latestCompletedS1`은 `a.status='completed'`만 보고 `created_at DESC, version_no DESC`. | `app/web-next/lib/s1-reference.ts:93-183` |
| 자동 연결 | `refreshAutoSizingLinks`·`linkOpportunityOnCreate`가 `latestCompletedS1`을 쓴다. | `app/web-next/lib/sizing-auto-link.ts:14-19, 171-219` |
| 목록 UI | 상태 칩 분기는 `pending`/`in_progress`/`completed+rerun_in_progress`/`completed+error_message`/`failed` 등. `data_source_required` 값과 자료 요청 전용 공지가 없다. | `app/web-next/components/stages/market/IndustryTable.tsx:226-303` |
| 타입 | `AnalysisInfo.status`가 `"in_progress" \| "completed" \| "failed" \| "pending"`. | `app/web-next/components/stages/market/types.ts:98-100` |
| 외부 참조 폼 | `CalibrationPanel`이 `PUT /api/market-overview/industry/[industryId]/external-reference` 폼(source_label, source_url, target_year, external_cagr_pct, external_size_b, market_geography, base_year, base_size_b)을 이미 제공한다. | `app/web-next/components/stages/market/CalibrationPanel.tsx:59-130, 265-365`; `app/web-next/app/api/market-overview/industry/[industryId]/external-reference/route.ts:63-98` |
| 재분석 | `completed`는 보호 모드, 그 외(`failed` 등)는 `status='in_progress'`로 전환 후 파이프라인 실행. `data_source_required`도 같은 비보호 경로를 탄다. | `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts:205-265` |

### 1.4 동반 결함 — LLM 선험이 권역 균등 분배의 "명명 출처"로 인정됨 (v15 증상)

사용자 보고: "데이터센터 비상전원 시험서비스 시장 분석에서 권역 비중이 모두 같은 비율로 만들어져 있다."

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 증상(v15) | `데이터센터 비상전원 시험서비스` v15의 `matrix.regions` 6권역 가중치가 16.67/16.67/16.67/16.67/16.66/16.66이고 세그먼트 믹스가 전 권역 동일(`weightBasis:"prior"`, `degenerateWith` 존재). | 로컬 DB v15 payload; `app/web-next/lib/market-sizing-pipeline.ts` 저장 전 균등 가드 `:2978` |
| 원인 1 — 권역 후보 자격 | v15 `anchor.regionPrior.selected`가 LLM 선험 출처("검증 필요: 데이터센터 건설·시운전 기반 추정 관점, 실제 기관·리포트 아님", `sourceType: llm_prior`, `evidenceClass: recollection`)이고 `pool.admissible=1`. 파이프라인 `selectRegionSourceFromOrdered`의 `evaluateRegionCandidate`는 basis/라벨/year/합만 보고 `sourceType`·`evidenceClass`를 거르지 않는다. | `app/web-next/lib/market-sizing-pipeline.ts:1341-1463`; v15 `anchor.regionPrior` |
| 원인 2 — 균등 근거 판정 | `hasGroundedEqualShare`는 `regionPrior.selected.share` 6값이 같은지만 보고 출처 외부 근거를 확인하지 않는다. `detectUniformFallback`이 이를 근거로 null을 반환해 저장 전 거부(`:2978`)를 우회했다. | `app/web-next/lib/region-prior.ts:914-934`; `app/web-next/lib/market-sizing.ts:961-1005`; v15 payload |
| 원인 3 — 별도 region-prior 경로 | 순수 `selectRegionPrior.evaluateCandidate`(H1–H6)도 `RegionPriorCandidate`에 `capturedFrom`/`evidenceClass`/`origin`이 없어 LLM 선험을 자격 심사에서 거르지 못한다. | `app/web-next/lib/region-prior.ts:229-265, 405-485, 509-545` |
| 재발 범위 | 동일 LLM 선험 후보는 `market-pinning.ts`의 primary 후보이기도 하므로(원인 1.1), D-1 H-P0만 고치면 정상 primary 선택은 막히지만 **권역 prior·균등 분배·저장 가드의 방어 심층**은 별도로 닫아야 한다. | `app/web-next/lib/market-pinning.ts:462-476`; `app/web-next/lib/region-prior.ts:914-934` |

---

## 2. 결정 상세

### D-1 — 외부 근거 필터(H-P0)와 순수 판정 함수

새 순수 모듈 `app/web-next/lib/s1-grounding.ts`(DB/IO/LLM import 없음, 클라이언트·스크립트 공용)에 판정식을 둔다.

```ts
export const DATA_SOURCE_REQUIRED_CODE = "data_source_required";
export const REQUIRED_MATERIAL_FIELDS = [
  "market_scope", "base_year", "base_size_b", "cagr",
  "source_label", "source_url", "market_definition_evidence",
] as const;

export type CandidateGroundingSkip = "llm_prior_ineligible" | "ungrounded_source";

export interface CandidateGroundingInput {
  origin?: "recorded_reference" | "pool";
  capturedFrom?: "user" | "web_research" | "llm_prior";
  sourceType?: string | null;
  evidenceClass?: "verified" | "recollection";
  web?: boolean;
  url?: string | null;
}

/** Input stage H-P0 — true only when a positive external-grounding condition holds. */
export function externalGroundingOfCandidate(
  c: CandidateGroundingInput,
): { grounded: boolean; reason?: CandidateGroundingSkip } {
  const sourceType = (c.sourceType ?? "").trim().toLowerCase();
  if (
    sourceType === "llm_prior" ||
    c.evidenceClass === "recollection" ||
    c.capturedFrom === "llm_prior"
  ) {
    return { grounded: false, reason: "llm_prior_ineligible" };
  }
  // Valid human-recorded external reference (already validated by DEC-03 rules before selection).
  if (c.origin === "recorded_reference" && c.capturedFrom === "user") {
    return { grounded: true };
  }
  // Verified web research: must carry evidenceClass verified, web=true, non-empty URL.
  const hasUrl = typeof c.url === "string" && c.url.trim() !== "";
  if (c.web === true && c.evidenceClass === "verified" && hasUrl) {
    return { grounded: true };
  }
  return { grounded: false, reason: "ungrounded_source" };
}
```

- `market-pinning.ts`의 `PrimarySourceCandidate`는 이미 `origin`/`capturedFrom`/`sourceType`/`evidenceClass`/`web`/`url`을 갖는다(`:218-272`). `selectPrimarySource`에서 기존 `retired`/`inPool`/`dedupLoser` 검사 뒤, H-P1 이전에 **H-P0**를 실행한다.
  - `const grounding = externalGroundingOfCandidate(c); if (!grounding.grounded) return skip(grounding.reason!, ...);`
  - `PrimarySkipReason`에 `"llm_prior_ineligible" | "ungrounded_source"`를 추가한다(`:283-298`).
  - detail 예: `llm_prior_ineligible → "LLM prior/recollection — not externally grounded"`, `ungrounded_source → "no verified external source URL/evidence"`.
- peer-median 풀(`:462-476`)은 `evidenceClass !== "verified"`/`externalGroundingOfCandidate(c).grounded === false` 후보를 제외한다(기존 recollection 제외를 일반화). LLM 선험은 중앙값·순위 어디에도 영향을 주지 않는다.
- 풀·정의 거리·공표 계층·동점 규칙(`compareCandidates`)은 바꾸지 않는다.
- `SourceSelectionResult`에 `externalCandidateCount: number`를 추가한다. H-P0를 통과한 후보 수(다른 H-P 필터 이전, §3.2 전)로, D-3 코드 구분의 유일한 기준이다.
- 파이프라인 후보 구성(`market-sizing-pipeline.ts:2403-2437`, `:2471-2498`)은 그대로 두되, 웹 접지 후보는 `evidenceClass: "verified"`와 `sourceUrl`이 이미 채워지고, LLM 선험 후보는 `capturedFrom: "llm_prior"`·`evidenceClass: "recollection"`으로 태깅되어 H-P0에서 탈락한다. 자동 캡처된 `captured_from='llm_prior'` 참조 역시 `capturedFrom: "llm_prior"`로 H-P0에서 탈락한다.
- **LLM 사용 범위**: LLM은 섹션 서술·세그먼트 축 후보·가설·프롬프트 구조에만 남는다(기존 고지·라벨 유지). 숫자 primary·top-down·외부 전망 폴백·권역 prior 출처·균등 분배 근거로 쓰지 않는다(D-2, D-13).

### D-2 — step 5-B LLM 선험 폴백 제거

- `market-sizing-pipeline.ts:3418-3455`의 "LLM prior fallback is allowed ONLY for the primary source itself" 블록을 **삭제**한다. 새 실행에서는 `futureByYear`가 비면 `externalForecast`를 만들지 않고 `sourceLabel`·`externalSize`·`externalCagrFrac`은 null/0으로 남는다(pendingInputs로 "primary 출처 전망 보완"만 안내). `llm_prior` 외부 참조 자동 저장(`appendExternalReference` with `captured_from: "llm_prior"`)도 새 실행에서 제거한다.
- `resolveTopDownConsensus`(순수 함수)는 레거시 페이로드 해석용으로 남기되, 새 파이프라인은 호출하지 않는다(D-P2 유지: top-down은 primary의 `c_P`/두 점 함의만). LLM 선험으로 CAGR을 채우는 경로가 새 버전에 생기지 않는다.
- 이미 저장된 `llm_prior` 참조는 후보 단계에서 H-P0 `llm_prior_ineligible`로 탈락하며, 활성 상태로 남아 있으면 DEC-03의 레거시 미완성 차단(`reference_legacy_incomplete`)이 먼저 적용된다.

### D-3 — `data_source_required` 실패 코드와 기존 코드 구분

`selectPrimarySource` 결과 `selected === null`일 때:

| 조건 | 실패 코드 | 의미 |
|---|---|---|
| `externalCandidateCount === 0` (빈 풀, LLM 선험만, recollection만, URL·검증 증거 없는 pool만) | **`data_source_required`** | 외부 근거가 있는 자료가 아예 없다 → 자료 요청. 시장 범위(국내/국외)와 무관. |
| `externalCandidateCount >= 1`, 국내이고 외부 근거 후보의 탈락 사유가 모두 범위 유형(`scope_mismatch`/`geography_ambiguous`/`not_stated_domestic`) | `domestic_source_unavailable` | 국내 외부 자료 있으나 모두 국외/불명 → 기존 코드 유지 |
| `externalCandidateCount >= 1`, 국외이고 위와 동일 | `global_source_unavailable` | 기존 코드 유지 |
| `externalCandidateCount >= 1`, 그 외(기간·역투영·정의 거리·하드 필드·중복 등) | `primary_source_unavailable` | 외부 자료는 있으나 자격 미달 → 기존 코드 유지 |

- `allScopeFails` 계산은 **H-P0를 통과한 후보의 skipped만** 대상으로 한다(LLM 선험 `llm_prior_ineligible`은 범위 실패 집계에 섞지 않는다). `poolEmpty`는 별도 코드 근거로 쓰지 않는다(외부 후보 0이면 항상 `data_source_required`).
- `recordFailureRow("data_source_required", detail)`의 `detail_json`:
  ```json
  {
    "geography": "domestic" | "global",
    "industryId": "...",
    "industryName": "...",
    "externalCandidateCount": 0,
    "poolSize": 3,
    "reason": "no_external_source",
    "candidates": [ { "label": "...", "reason": "llm_prior_ineligible", "detail": "..." } ],
    "requiredMaterials": ["market_scope","base_year","base_size_b","cagr","source_label","source_url","market_definition_evidence"]
  }
  ```
  `attempt_id`는 `recordRunFailure`가 자동 추가한다(`market-failure.ts:51-57`). `version_attempt`는 `COALESCE(MAX(version_no),0)+1`(잠재 번호, 소비 안 함 — D-4).
- `error_message`(최대 2000자) 접두 형식:
  ```
  시장 분석 자료 필요(data_source_required) — 외부 근거가 있는 시장 분석 출처가 없습니다(시장 범위: {국내|국외}). 필요한 자료: 시장 범위(국내/국외), 기준연도(base_year), 기준 시장규모(base_size_b), CAGR, 출처명·URL, 시장 정의·범위 근거. 외부 참조를 등록하거나 출처를 제공한 뒤 재분석하세요.
  ```
  UI 판별은 영문 ASCII 코드 토큰 `data_source_required` 포함 여부(`isDataSourceRequiredMessage`)로 한다.
- **waiver 없음(v1)**: `market_sizing_waiver`에 새 scope를 추가하지 않는다. 어떤 waiver도 `data_source_required`를 통과시키지 못한다. "LLM 추정만으로 분석 진행" 경로는 없다. 사람이 명시적으로 예외를 원하면 새 DEC로 정책을 바꿔야 한다.
- **필수 자료 체크리스트** (`REQUIRED_MATERIAL_FIELDS`, 순수 상수):
  1. `market_scope` — 시장 범위(국내/국외): 분석 행 또는 재분석 범위 확인으로 이미 정해져 있으면 충족으로 안내.
  2. `base_year` — 기준연도(`market_external_reference.base_year`).
  3. `base_size_b` — 기준 시장규모(십억 달러, `base_size_b`).
  4. `cagr` — 성장률(`external_cagr_pct`, 또는 `base_size_b`+`external_size_b`+`target_year`의 정합 CAGR).
  5. `source_label` — 출처명.
  6. `source_url` — 원문 URL.
  7. `market_definition_evidence` — 시장 정의·범위 근거: 외부 참조의 `source_label`/`source_url`이 시장 정의·범위를 식별하도록 기재하거나, 웹 리서치 실행이 `marketGeographyEvidence`를 제공. v1에서는 참조 테이블 컬럼을 추가하지 않는다.
  - 외부 참조 폼 매핑: `market_geography`, `base_year`, `base_size_b`, `target_year`, `external_cagr_pct`, `source_label`, `source_url` (기존 `PUT .../external-reference` 검증 그대로).

### D-4 — 버전 미증가와 재실행 번호 연속성

- 게이트는 step 2 선택 직후(버전 조립·저장 훨씬 이전)에 throw한다. 따라서 `market_sizing_version` INSERT(`market-sizing-pipeline.ts:4420-4435`)에 도달하지 않고:
  - 새 `version_no`가 생성·증가하지 않는다. `MAX(version_no)`는 실패 전 값 그대로다.
  - 매트릭스 payload, 국가 캡처(`writeCountryCapture`), 전파 완료(`completeAndChainPropagation`), 보정 제안(`industry_driver_calibration`), 제외 제안 저장이 일어나지 않는다.
  - `market_sizing_run_failure`에 `code='data_source_required'`, `route='pipeline'|'rerun'`, `version_attempt = MAX(version_no)+1`인 1행이 남는다. `version_attempt`는 "저장했다면 받았을 번호"이며 소비되지 않는다(0213 헤더의 기존 의미 그대로 — 연속 실패는 같은 `version_attempt`를 가질 수 있다).
  - 감사 `market_sizing_analysis.gate_blocked`(기존 `recordFailureRow`) + 초기화 시 `market_sizing_analysis.data_source_required_reset`(D-5).
- 성공 재분석 번호: `nextVersionNo = COALESCE(MAX(version_no) including quarantined rows, 0)+1`. 격리 행을 삭제하지 않으므로 예: 청정수소 v11 격리 후 유효 외부 참조로 재분석 성공 → **v12**(v11 번호 재사용·건너뛰기 없음). 이전 버전이 없는 분석은 v1. 실패 시도는 번호를 소비하지 않으므로 실패 2회 후 성공해도 여전히 이전 최대+1이다.

### D-5 — 실패 시 초기화·격리 규칙 (런타임·정리 공통)

`data_source_required` 실패(또는 기존 데이터 정리) 시 한 분석에 대해 결정론적으로:

1. **무근거 버전 격리**: 분석의 `market_sizing_version` 중 `invalidated_at IS NULL`이고 저장 판정식(D-7)이 무근거인 행에
   `invalidated_at = now`, `invalidated_reason = <reason code>`, `invalidated_by = 'market-sizing-pipeline' | 'script:reset-ungrounded-s1'`를 기록한다. **행은 삭제하지 않는다**(감사·번호 연속성·이력 보존). 유효 외부 근거 버전은 건드리지 않는다.
2. **남는 유효 근거 버전 ≥ 1건**:
   - `market_sizing_analysis.status`는 `'completed'` 유지, `completed_at` 유지(최신 유효 버전은 계속 읽힘). `error_message`에 `data_source_required` 접두 메시지를 기록해 "최신 시도는 자료 필요, 마지막 유효 버전 vN은 유지"를 표시한다. `current_step`/`rerun_in_progress`는 0으로 정리.
   - S1 리포트·S2의 기존 유효 pin·게이트 기준선은 유효 버전으로 계속 동작한다(유효 버전을 조용히 깨지 않는다).
3. **남는 유효 근거 버전 0건**:
   - `status = 'data_source_required'`, `current_step = 0`, `completed_at = NULL`, `rerun_in_progress = 0`, `error_message = data_source_required 접두 메시지`.
   - 리포트/상세는 기존 매트릭스 렌더링을 우회하고 빈 "시장 분석 자료 필요" 상태 + 체크리스트를 표시한다. 목록 칩도 "시장 분석 자료 필요".
4. **반복 실패 멱등**: 이미 `data_source_required`이고 격리할 새 버전이 없으면 상태·버전 번호는 그대로, 실패 행 1건과 감사 1건만 추가된다. `started_protected_rerun`(status completed + rerun_in_progress=1) 중 실패하면 status/completed_at은 유지하고 D-5 2/3 규칙의 `error_message`만 갱신한다.

### D-6 — 마이그레이션 0220 (스키마)

파일 `db/migrations/0220_s1_data_source_required.sql`. 0219(다른 작업: S2 기준선) 다음 번호이며 내용은 독립적이다.

```sql
-- @notransaction  (부모 테이블 재구축 동안 PRAGMA foreign_keys=OFF 필요)
-- 1) 버전 격리 컬럼 (additive, nullable)
ALTER TABLE market_sizing_version ADD COLUMN invalidated_at TEXT;
ALTER TABLE market_sizing_version ADD COLUMN invalidated_reason TEXT;
ALTER TABLE market_sizing_version ADD COLUMN invalidated_by TEXT;
CREATE INDEX idx_msv_active ON market_sizing_version(analysis_id, version_no DESC) WHERE invalidated_at IS NULL;

-- 2) market_sizing_analysis 재구축 — status CHECK에 'data_source_required' 추가
PRAGMA foreign_keys = OFF;
CREATE TABLE market_sizing_analysis_rebuilt (
  id TEXT PRIMARY KEY,
  industry_id TEXT NOT NULL REFERENCES md_industry(id),
  status TEXT NOT NULL CHECK (status IN ('in_progress','completed','failed','pending','data_source_required')),
  current_step INTEGER NOT NULL DEFAULT 0,
  methodology_version TEXT NOT NULL DEFAULT '1.1.0',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  error_message TEXT,
  after_analysis_id TEXT REFERENCES market_sizing_analysis(id),
  linked_relation TEXT CHECK (linked_relation IS NULL OR linked_relation IN ('전방','전전방','후방','후후방')),
  started_at TEXT,
  rerun_in_progress INTEGER NOT NULL DEFAULT 0 CHECK (rerun_in_progress IN (0,1)),
  unit_basis TEXT CHECK (unit_basis IS NULL OR (length(unit_basis) <= 32 AND unit_basis = lower(unit_basis))),
  market_geography TEXT CHECK (market_geography IS NULL OR market_geography IN ('domestic','global')),
  country_iso TEXT,
  market_geography_declared_at TEXT,
  market_geography_declared_by TEXT
);
INSERT INTO market_sizing_analysis_rebuilt SELECT * FROM market_sizing_analysis;
DROP TABLE market_sizing_analysis;
ALTER TABLE market_sizing_analysis_rebuilt RENAME TO market_sizing_analysis;
CREATE INDEX idx_msa_industry ON market_sizing_analysis(industry_id, created_at DESC);
CREATE INDEX idx_msa_queue ON market_sizing_analysis(after_analysis_id, status);
CREATE UNIQUE INDEX uq_msa_one_active ON market_sizing_analysis(industry_id)
  WHERE status IN ('in_progress','pending');
PRAGMA foreign_keys = ON;
PRAGMA foreign_key_check;
```

- 0061/0094와 같은 재구축 패턴이다. 재구축 전후 행 수 동일 assert는 마이그레이션 후-hook/테스트에서 확인한다(러너는 문장별 실행, `@notransaction` 파일은 부분 실패 시 pre-migration 백업 복원이 공식 복구 경로, ADR-0014).
- **롤백**: 헤더 `ROLLBACK-SQL`은 (a) `UPDATE market_sizing_analysis SET status='failed' WHERE status='data_source_required'` 후 0046/0061/0094 형태 CHECK로 재구축, (b) 격리 인덱스·컬럼 3개 DROP. 공식 롤백은 pre-migration 백업 복원. 데이터 초기화는 자동 가역이 아니다(D-8).
- `status='data_source_required'`는 부분 유니크 인덱스(`in_progress`,`pending`)에 포함되지 않는다 → 같은 산업의 재분석·새 분석 등록을 막지 않는다.

### D-7 — 저장 버전 판정식(기존 데이터·읽기 가드 공용)

`app/web-next/lib/s1-grounding.ts`에 순수 함수:

```ts
export type StoredGroundingReason =
  | "llm_prior_primary"
  | "recollection_primary"
  | "pool_without_url"
  | "legacy_synthesized"
  | "legacy_no_external_source"
  | "unparseable_payload";

export function classifyStoredVersionGrounding(
  payload: string | Record<string, unknown> | null | undefined,
): { grounded: boolean; reason?: StoredGroundingReason };
```

판정 규칙(결정론적, 필드 존재만 사용):

1. payload JSON 파싱 실패 또는 `matrix` 없음 → 무근거(`unparseable_payload`).
2. **`matrix.primarySource` 존재(핀 고정 이후 버전)**:
   - `raw.sourceType` 소문자 === `"llm_prior"` → 무근거(`llm_prior_primary`).
   - 같은 `label`의 `matrix.anchor.sources[]`에 `evidenceClass === "recollection"` → 무근거(`recollection_primary`) (sourceType 누락 LLM 응답 방어).
   - `origin === "pool"`: `url`이 비어 있지 않고 위 recollection이 아니면 근거 있음; `url`이 없으면 무근거(`pool_without_url`).
   - `origin === "recorded_reference"` → 근거 있음(사람 기록 참조; 유효성은 파이프라인/DEC-03이 검증).
   - 그 외 → 무근거.
3. **`primarySource` 없음(핀 고정 이전 레거시)**:
   - `matrix.synthesized === true` → 무근거(`legacy_synthesized`) — 합성 폴백은 외부 근거가 아니다.
   - `matrix.anchor.sources[]` 중 하나라도 `sourceUrl`이 non-empty 문자열이고 `evidenceClass !== "recollection"`이면 근거 있음(`legacy_anchor_url`). 레거시 웹 검색 발췌 추출 항목의 URL이 이에 해당한다.
   - 없으면 무근거(`legacy_no_external_source`).
   - `matrix.externalForecast.sourceUrl`만 있는 경우는 앵커 근거로 치지 않는다(앵커가 LLM 선험인데 별도 전망 URL만 있는 경우 차단). `matrix.provenance === "llm-estimate"`와 `stepSummaries[].source === "llm"`은 신규 근거 버전에도 동일하므로 판정 기준으로 쓰지 않는다. `note` 문구는 설명용이며 판정식이 아니다.

- 신규 파이프라인 저장 버전은 D-1 때문에 항상 이 판정식에서 근거 있음이 된다(회귀 방어 테스트).
- 이 판정식은 (a) 런타임 `data_source_required` 실패 시 격리 대상 탐지, (b) 읽기 가드, (c) 기존 데이터 정리 스크립트, (d) 테스트가 공유한다.

### D-8 — 기존 데이터 인벤토리와 일회성 정리

**로컬 DB 스냅샷(2026-12-15) 판정 결과**(재현 쿼리는 `sqlite3 -readonly db/data/co-newbiz.sqlite` + `classifyStoredVersionGrounding` 스크립트):

| 지표 | 수 |
|---|---|
| 분석 | 31 |
| 버전 | 86 |
| 무근거 버전(격리 대상) | **46** (llm_prior primary 6: 청정 v11, 데이터센터 v14·v15, OT v2·v3·v4; 레거시 40) |
| 무근거 버전이 있는 분석 | 22 |
| 최신 버전이 무근거인 분석 | 18 |
| 남는 근거 버전 0 → `data_source_required` 초기화 | **14개 분석 / 17개 무근거 버전** (아래 표) |
| 최신 무근거·유효 근거 버전 유지 + 자료 필요 표시 | **4개 분석** (아래 표) |
| 과거 무근거 버전만 있고 최신은 유효 근거 | **4개 분석** (아래 표, 초기 상태 변경 없음) |

**`data_source_required`로 초기화되는 14개 분석** (모든 버전 격리, `status='data_source_required'`, `current_step=0`, `completed_at=NULL`, `error_message` 접두):

| 분석 id | 산업명 | 무근거 버전 | 사유 |
|---|---|---|---|
| `01M6JT4P1GCPHZR20N3N81D5CA` | 산업·제조 전력수요 산업 | v1 | legacy_no_external_source |
| `01M6ZNGXQ547MSF1E64J4FR3RT` | 원전 운영·정비(MRO) 산업 | v1–v4 | legacy_no_external_source |
| `01M725E0EA3BFF1KP8W64G2BRC` | 수소 연료전지 | v1 | legacy_no_external_source |
| `01M72B14XW0GX8YHTK04X3R4BG` | 드론 원자재·소재 공급 산업 | v1 | legacy_synthesized |
| `01M72B16GY2YYCARWMA33261XA` | 드론 핵심 부품·장비 공급 산업 | v1 | legacy_synthesized |
| `01M72B172ZD819PGS5JZPG680P` | 드론 유통·설치 서비스 산업 | v1 | legacy_synthesized |
| `01M72B17MGGZ61V10W7T9C2N3G` | 드론 최종 수요처 산업 | v1 | legacy_synthesized |
| `01M76NWN5GBZE1E7M6RXQDYTP9` | 해외 원전 운영·정비 시장 | v1 | legacy_no_external_source |
| `01M76Q88CG1SJXVVS3JJJSRCDQ` | 측량·인프라 점검 | v1 | legacy_no_external_source |
| `01M76Q88GZQRA9AW0WN22MERK6` | 농업 서비스 | v1 | legacy_synthesized |
| `01M7PD3AM558TM8RMX5W0PTX0M` | 물류 | v1 | legacy_no_external_source |
| `01M8DMS78TB0VNYQY3ZF8G74GH` | 철도 여객 운송업 | v1 | legacy_no_external_source |
| `01M8DP2BN89MGQE1ZE9133Y9XD` | 철도 신호 시스템 | v1 | legacy_no_external_source |
| `demo-s1-s12-analysis` | S1-S12 데모 산업 | v1 | legacy_synthesized |

**최신 무근거·유효 근거 버전 유지 + 자료 필요 표시 4개** (무근거 버전만 격리, `status='completed'` 유지, `error_message` 접두):

| 분석 id | 산업명 | 격리 버전 | 유효 최신 버전 | 비고 |
|---|---|---|---|---|
| `01M8TRRV271310AZVWFPWZK0BE` | 청정수소 발전사업 | v11 | v10 | 사용자 지적 v11 검증됨 |
| `01M9A0YCYACW14794BPY9VCJTG` | 데이터센터 비상전원 시험서비스 | v11, v14, v15 | v13 | 사용자 지적 v15 검증됨 |
| `01M9TD3GFHV3TAANZBZME4Z3DM` | [시연] 발전소 OT 보안 | v2, v3, v4 | v1 | 사용자 지적 v4 검증됨 |
| `01M6KW43X64QH335VW46R0KGPD` | 산업·제조 전력수요 산업 | v1, v4 | v3 | 기존 v2, v3 유효 |

**과거 무근거 버전만 격리(최신 유효, 상태 변경 없음) 4개**:

| 분석 id | 산업명 | 격리 버전 | 유지 최신 |
|---|---|---|---|
| `01M6JGQEWSNFJZH90WVN7CBR41` | 원자력 발전소 | v1–v6 | v7 |
| `01M6JH25332WHHM23Z1WG5EXCM` | 원자력 발전소 핵심 부품·장비 공급 산업 | v1 | v2 |
| `01M72AXET4ZYFKZBNQDMTVCF0N` | 드론 | v1–v12 | v13–v15 |
| `01M8DC97JNF4QRR56Z13HAFFVF` | 교통 신호장치 제조업 | v1 | v2 |

**일회성 정리 메커니즘**: `scripts/co-newbiz/reset-ungrounded-s1.ts` (마이그레이션 0220 적용 후 운영자가 실행; 새 lib help).
- 사용법: `bun scripts/co-newbiz/reset-ungrounded-s1.ts [--dry-run] [--apply] [--json]` — 기본은 dry-run(쓰기 없음, 영향 목록·건수 출력). `--apply`만 실제 쓰기.
- 사전 조건: 0220 적용(격리 컬럼·status CHECK 존재 확인), `status IN ('in_progress','pending')` 또는 `rerun_in_progress=1`인 분석이 하나라도 있으면 **중단**(쓰기 없음, exit 1). 파이프라인·큐가 유휴일 때 실행한다.
- 동작(단일 트랜잭션, idempotent): 0220 이후 `invalidated_at IS NULL`인 모든 버전을 `classifyStoredVersionGrounding`으로 판정 → 무근거 행 격리(`invalidated_by='script:reset-ungrounded-s1'`) → 분석별 D-5 분기 적용(status/error_message/current_step 등) → 분석마다 audit_log `market_sizing_analysis.data_source_required_reset`, target `${analysisId}#${"data_source_required" | "keep_latest_grounded" | "quarantined_history_only"}`. 재실행 시 새로 바뀌는 행이 0이면 감사 0건·출력 `changed: 0`으로 종료한다.
- 삭제 없음: `market_sizing_version`·`market_external_reference`·opportunity pin·기존 사용자 데이터 행을 DELETE하지 않는다. 무근거 버전만 격리 표시하고, 유효 버전 payload는 재작성하지 않는다.
- **롤백/비가역성**: 스키마는 0220 `ROLLBACK-SQL` 또는 pre-migration 백업으로 되돌린다. `--apply` 이후의 데이터 변경(상태 초기화·`error_message`·격리 표시·감사)은 자동 롤백이 없다. 공식 복구는 적용 전 DB 백업 복원(ADR-0014 `scripts/co-newbiz/restore.ts`)이다. 격리만 되돌리려면 `invalidated_*`를 NULL로 지우는 수동 SQL이 가능하나 분석 status/error_message는 수동 복원해야 함을 문서에 명시한다.
- 정리 결과 검증 쿼리(스모크):
  - `SELECT COUNT(*) FROM market_sizing_version WHERE invalidated_at IS NOT NULL` → 기대 **46** (스냅샷 기준).
  - `SELECT COUNT(*) FROM market_sizing_analysis WHERE status='data_source_required'` → 기대 **14**.
  - `SELECT COUNT(*) FROM market_sizing_analysis WHERE status='completed' AND error_message LIKE '%data_source_required%'` → 기대 **4**.
  - 활성(비격리) 버전 중 `json_extract(payload,'$.matrix.primarySource.raw.sourceType')='llm_prior'` → 기대 **0**.

### D-9 — 읽기 시점 가드와 소비처 차단

- **공통 규칙**: 활성 버전 판정은 `v.invalidated_at IS NULL` **그리고** `classifyStoredVersionGrounding(payload).grounded === true`. 정리 스크립트가 적용되지 않은 DB에서도 읽기 가드가 LLM-prior/레거시 무근거 버전을 선택하지 않는다(방어적 이중 가드).
- SQL 소비처(목록·개요·산업·달력 등): `v.invalidated_at IS NULL`을 추가하고, SQL 수준에서도 `COALESCE(json_extract(v.payload,'$.matrix.primarySource.raw.sourceType'),'') <> 'llm_prior'`를 방어 필터로 둔다. JSON을 파싱하는 소비처는 `classifyStoredVersionGrounding`으로 추가 확인한다.
- **`app/web-next/lib/s1-reference.ts`**:
  - `latestCompletedS1`: `v.invalidated_at IS NULL` + `classifyStoredVersionGrounding` 통과 행만 반환. 무근거 행을 건너뛰려면 `ORDER BY created_at DESC, version_no DESC` 후보를 순회해 첫 유효 근거 행을 고른다(성능상 상위 N 제한 가능).
  - `fetchVersion`/pin 해석: pin이 격리 버전을 가리키면 `isCompleted`를 통과하더라도 무효 기준선으로 보고 `pin_discarded=true` + 사유(`version_invalidated`/`ungrounded_source`)로 표시한다. 조용히 다른 버전으로 재연결하지 않는다(기존 pin 무결성 규칙).
  - `compareS1Versions`/stale 계산은 유효 버전만 대상.
- **`sizing-auto-link.ts`**: `latestCompletedS1`이 유효 근거 버전만 반환하므로 자동 연결은 무근거 버전을 고르지 않는다. 자동 연결이 격리 버전으로 이동하는 일이 없어야 한다(테스트).
- **전파·사업성**: `sizing-propagation`, `entry-market` 도출, `business-case-generator`, 게이트·화면 조회가 `market_sizing_version`을 읽는 모든 지점에 같은 술어를 적용한다(grep 대상: `market_sizing_version`, `market_sizing_analysis` 완료 조회). 기존에 격리 버전에 연결된 9개 opportunity pin은 덮어쓰지 않고 읽기 시 S1 자료 필요/재연결 안내로 노출한다.
- **S2 기준선 설계(`2026-12-15-s2-s1-version-linkage-design`) 연계**: 최신 해석기(`latestCompletedS1`)와 pin 검증이 격리/무근거 버전을 거부하는 것은 이 설계의 D-2·D-5와 충돌하지 않으며, S2 자동 연결·최신 파생은 유효 근거 완료 버전만 쓴다. S2 설계 문서의 "최신 완료" 정의에 `invalidated_at IS NULL`과 외부 근거 조건이 추가된다.
- **상세/리포트 API**: `GET /api/market-overview/analyses/[id]`는 `error_message`를 SELECT에 추가하고, `versions`는 활성(비격리) 버전만 반환하며(invalidated 수는 `data_state.invalidated_versions`로 선택 제공), `data_state`를 추가한다:
  ```ts
  data_state: {
    required: boolean;                 // status==='data_source_required' || isDataSourceRequiredMessage(error_message)
    code: "data_source_required" | null;
    has_grounded_versions: boolean;    // 활성 + 외부 근거 버전 존재 여부
    latest_grounded_version_no: number | null;
    required_materials: typeof REQUIRED_MATERIAL_FIELDS;
  }
  ```
  빈 상태 초기화 분석은 `versions=[]`, `data_state.required=true`, `has_grounded_versions=false`. 유지 분석은 `versions`에 유효 버전이 남고 `data_state.required=true`, `latest_grounded_version_no=N`.

### D-10 — UI·i18n·접근성·Preview Verification

- **컴포넌트 `DataSourceRequiredNotice.tsx`(신규, `app/web-next/components/stages/market/`)**:
  - props: `{ analysisId, industryId, status, hasGroundedVersions, latestGroundedVersionNo, geography, mode: "empty" | "retained", onRerun }`.
  - `empty`: 제목 "시장 분석 자료 필요", 본문(외부 출처 없음 안내), 필수 자료 체크리스트(`<ul>` 7항목, ko/en 라벨), 기존 `CalibrationPanel`(외부 참조 등록 폼) 마운트, "외부 참조 등록 후 재분석" 안내와 기존 재분석 흐름(`onRerun` → 기존 `openLinkModal`/범위 확인 popup 경로) 버튼.
  - `retained`: 배너("시장 분석 자료 필요 — 최신 유효 버전 v{N} 유지") + 같은 체크리스트/등록 폼/재분석 버튼. 기존 리포트는 유효 버전으로 계속 렌더한다.
  - `role="status"`/`aria-live="polite"` 제목·설명, 체크리스트는 시맨틱 목록, 버튼은 네이티브 `<button type="button">`, 포커스 가시성, 기존 색 토큰 사용(새 색 없음), 390px에서 가로 스크롤 없이 줄바꿈.
- **목록 `IndustryTable.tsx`**:
  - `a.status === "data_source_required"` → 상태 칩 **"시장 분석 자료 필요"** (`data-testid={`data-source-required-${a.id}`}`), title/설명에는 체크리스트 요약. 기존 `failed` 일반 칩("분석 실패")과 구분한다.
  - `a.status === "completed"` && `isDataSourceRequiredMessage(a.error_message)` → 기존 `completed + error_message` 분기보다 먼저 별도 칩 **"시장 분석 자료 필요 · v{latest} 유지"**로 표시(일반 "실패 vN 유지"와 구분). 행 아래 `role="status"` 인라인 안내와 "외부 참조 등록" 링크/버튼(리포트 상세 열기)을 둔다.
  - 기존 `legacy_incomplete` 인라인 경고·버튼(`reference_legacy_incomplete`)은 그대로 공존한다(우선순위: DEC-03 레거시 참조 차단 안내 → 자료 필요 안내).
- **리포트/상세**: `MarketAnalysisStage`/`MarketReport`에서 `data_state.required && !hasGroundedVersions`이면 기존 `SizingReport` 매트릭스 렌더를 우회하고 `DataSourceRequiredNotice mode="empty"`만 표시한다. `has_grounded_versions=true`이면 기존 리포트 + `mode="retained"` 배너. 상세 API 응답에 `data_state`가 없으면(구버전 서버 호환) `status`/`error_message`로 폴백.
- **타입**: `AnalysisInfo.status`에 `"data_source_required"` 추가(`types.ts:98-100`). 목록 API 상세 응답의 `versions` 타입에 `invalidated_at` 미포함(활성만).
- **i18n 키(ko/en 모두 추가, `stages.s1.dataSourceRequired.*`)**:
  | 키 | ko | en |
  |---|---|---|
  | `title` | 시장 분석 자료 필요 | Market analysis data required |
  | `body` | 외부 근거가 있는 시장 분석 출처가 없어 분석을 진행하지 않았습니다. 아래 자료를 등록한 뒤 재분석하세요. | No externally grounded market source was found, so the analysis did not run. Provide the materials below and re-analyze. |
  | `checklistScope` | 시장 범위(국내/국외) | Market scope (domestic/global) |
  | `checklistBaseYear` | 기준연도(base_year) | Base year (base_year) |
  | `checklistBaseSize` | 기준 시장규모(base_size_b) | Base market size (base_size_b) |
  | `checklistCagr` | 성장률(CAGR) | Growth rate (CAGR) |
  | `checklistSourceLabel` | 출처명 | Source name |
  | `checklistSourceUrl` | 출처 URL | Source URL |
  | `checklistDefinition` | 시장 정의·범위 근거 | Market definition and scope evidence |
  | `registerReference` | 외부 참조 등록 | Register external reference |
  | `rerunAfterReference` | 자료 등록 후 재분석 | Re-analyze after providing data |
  | `retainedBanner` | 시장 분석 자료 필요 — 최신 유효 버전 v{p1} 유지 | Market analysis data required — latest valid v{p1} is kept |
  | `noVersionBumped` | 자료가 없어 새 버전을 만들지 않았습니다. | No new version was created without a source. |
  - `errors.codes.data_source_required`: ko `"외부 근거가 있는 시장 분석 출처가 없습니다. 시장 범위·기준연도·기준 시장규모·CAGR·출처명/URL·시장 정의 근거를 등록한 뒤 재분석하세요."` / en `"No externally grounded market source is available. Provide market scope, base year, base market size, CAGR, source name/URL and market definition evidence, then re-analyze."`
  - `data_source_required` 코드 토큰은 기존 `legacyReference` 방식처럼 ASCII 토큰 포함으로 판별하며, 문구는 ICU 보간으로 조립한다.
- **접근성(WCAG 2.1 AA)**: 제목·설명은 텍스트(색만 의존 금지), 체크리스트 `<ul>/<li>`, 상태 안내 `role="status"`(오류 아님, 과도한 `role="alert"` 금지; 단 재분석 실패 오류는 기존 `role="alert"`), 키보드만으로 목록 칩 확인 → 상세 열기 → 외부 참조 폼 입력 → 재분석 실행 가능, 포커스 순서 논리적, 대비는 기존 토큰, 모바일 390px 레이아웃.
- **Preview Verification(ADR-0070, PR 첨부)**: ko/en 각각 (1) `data_source_required` 목록 칩·상세 빈 상태·체크리스트·외부 참조 폼, (2) 참조 등록 후 재분석 → 새 버전 번호가 이전 최대+1로 저장되고 배너/칩 해소, (3) 유지 배너(유효 버전 vN 표시, 리포트 렌더 유지), (4) 390px·1440px 렌더, 키보드 경로, axe 심각·치명 0건, (5) 실패 시 버전 수/버전 번호 불변 스크린샷/API 로그.

### D-13 — 권역 prior 자격과 균등 분배 근거의 외부 근거 필수화 (v15 균등 권역 결함)

**원칙**: LLM 선험/recollection/무근거 후보는 권역 분해를 숫자로 만들 수 없다. `externalGroundingOfCandidate`(D-1)를 권역 후보 자격과 균등 분배 "명명 출처" 증명의 단일 판정식으로 쓴다.

1. **권역 후보 자격 (`region-prior.ts` / `market-sizing-pipeline.ts`)**:
   - `RegionPriorCandidate`(`region-prior.ts:229-265`)에 `origin?`, `capturedFrom?`, `evidenceClass?`를 추가한다(이미 `sourceType`, `web`, `url`, `inPool` 있음).
   - `evaluateCandidate`(`region-prior.ts:405-485`)의 첫 자격 검사(또는 H4 직후)에서 `externalGroundingOfCandidate(c)`를 호출해 통과하지 못하면 `admissible:false`로 탈락시킨다. `RegionPriorSkipReason`에 `h_excluded:llm_prior_ineligible`와 `h_excluded:ungrounded_source`를 추가하고 detail에 LLM 선험/무근거 사유를 남긴다. LLM 선험 후보가 `region_split`을 제공해도 `skipped[]`에 기록될 뿐 `admissible`·`selected`·`conflictWith` 어디에도 못 들어간다.
   - 파이프라인 `evaluateRegionCandidate`(`market-sizing-pipeline.ts:1341-1406`)와 `selectRegionSourceFromOrdered`(`:1413-1463`)도 같은 판정식을 먼저 적용한다(탈락 사유 `llm_prior_ineligible`/`ungrounded_source`, 또는 기존 매핑 스타일 `h_excluded:*`). `sourceCandidates`/`allCandidates`는 이미 `origin`/`capturedFrom`/`sourceType`/`evidenceClass`/`web`/`url`을 보유하므로 후보 구성(`:2403-2437`, `:2471-2498`)에 새 메타데이터를 발명할 필요가 없다.
   - `buildRegionPriorPayload`(`market-sizing-pipeline.ts:1467-1542`)는 `regionSel.candidate`의 근거 메타를 `selected.sourceGrounding`으로 저장한다(아래 2). `pool.withSplit`은 원래 풀 기준 건수(기록용)를 유지하되 `admissible`은 근거 통과 후보 수만 센다.
   - 결과: LLM 선험만 있으면 regionPrior는 `state:"none"`, `pool.admissible:0`이 되고 파이프라인은 D-3 `data_source_required`로 먼저 실패한다(같은 실행에서 균등 가중치가 만들어지지 않는다).

2. **균등 분배 "명명 출처" 증명 (`hasGroundedEqualShare` / `detectUniformFallback`)**:
   - `RegionPriorSelected`(`region-prior.ts:305-321`)에 선택적 `sourceGrounding` 필드를 추가한다:
     ```ts
     sourceGrounding?: {
       origin?: "recorded_reference" | "pool";
       capturedFrom?: "user" | "web_research" | "llm_prior";
       sourceType?: string | null;
       evidenceClass?: "verified" | "recollection";
       web?: boolean;
       url?: string | null;
     };
     ```
     새 파이프라인이 저장하는 `regionPrior.selected.sourceGrounding`은 `buildRegionPriorPayload`가 `candidate`의 해당 필드에서 채운다. `selected`에는 `externallyGrounded: true` 같은 별도 주장 필드를 두지 않는다 — 판정은 항상 저장된 메타데이터에 `externalGroundingOfCandidate`를 다시 적용해 결정론적으로 계산한다.
   - `hasGroundedEqualShare(prior, codes?)`(`region-prior.ts:914-934`)는 기존 `state`·share 균등 검사에 더해 **`prior.selected.sourceGrounding`이 존재하고 `externalGroundingOfCandidate(sourceGrounding).grounded === true`**일 때만 true를 반환한다. `sourceGrounding`이 없는 기존 저장 payload(v15 포함)는 `false`로 판정한다(보수적).
   - `detectUniformFallback`(`market-sizing.ts:961-1005`)은 이 함수를 그대로 호출하므로, LLM 선험 균등 `region_split`은 어떤 경로에서도 "명명 출처의 정당한 균등 분할"로 통과하지 못한다. 저장 전 가드(`market-sizing-pipeline.ts:2978`)와 읽기 시점 감지(`analyses/[id]`의 `uniformFallbackOf`, `market-overview` data_quality 등)가 같은 판정식을 공유한다.
   - **하위 호환**: 이전 버전(2026-12-15 이전)에 저장된 legitimately-equal 외부 출처 payload는 `sourceGrounding`이 없어 `detectUniformFallback`이 균등 폴백으로 표시할 수 있다. 이는 잘못된 균등을 실제 근거로 오인하지 않는 보수적 처리이며, 해당 버전은 "이 버전으로 판단하지 마라" 배너(기존 표시)로 남고 재분석 시 새 `sourceGrounding`이 채워진다. 기존 데이터 정리(D-8)에서 v15는 이미 격리 대상이다.
   - **결정론적 테스트 불변식**: `hasGroundedEqualShare(prior)`는 `true` **iff** `prior.state ∈ {selected,conflict}` && 선택 `share` 6값 균등(반올림 허용) && `externalGroundingOfCandidate(prior.selected.sourceGrounding) === {grounded:true}`. LLM 선험/`recollection`/무 URL pool/`sourceGrounding` 누락은 모두 false다.

3. **저장 거부(방어 심층)**: D-1로 step 2에서 `data_source_required`가 먼저 발생하더라도, 다른 경로(향후 후보 구성 오류·부분 웹 후보 등)에서 균등 가중치+동일 믹스가 나오면 `detectUniformFallback`이 발화해 `market-sizing-pipeline.ts:2978`의 기존 예외로 저장을 거부한다. 저장 전 가드는 **외부 근거 출처가 실제로 균등 분할을 발표했고 모든 권역이 그 값을 `weightBasis:"prior"`로 인용한 경우에만** 통과한다. LLM 선험은 이 예외의 근거가 될 수 없다.

4. **기존 v15 데이터**: D-8 정리에서 `데이터센터 비상전원 시험서비스` v15(및 v14, v11)는 격리되어 활성 화면·S2에서 사라지고, 분석은 최신 유효 v13 유지 + 자료 필요 배너 상태가 된다. v15의 균등 권역 수치는 삭제하지 않고 격리 이력으로만 보존하며 어떤 유효 버전에도 복사·재사용하지 않는다(데이터 발명 없음). 다른 LLM 선험 분석(청정 v11, OT v2–v4)도 같은 정리로 격리된다.

### D-11 — 재분석과 기존 차단의 상호작용

- `POST /api/market-overview/analyses/[id]/rerun`:
  - `data_source_required` 분석은 `protectPriorVersion=false` 경로를 타 `status='in_progress'`, `current_step=0`, `completed_at=NULL`, `started_at=now`로 전환된다. `error_message`는 기존 else 분기에서 초기화되지 않으므로, 재분석 시작 시 `error_message = NULL`도 함께 설정하도록 보강한다(현재 completed 보호 분기에만 NULL 설정이 있음).
  - DEC-03 레거시 미완성 참조 사전 차단(409 `reference_legacy_incomplete`)은 그대로 먼저 실행된다. 자료 필요 분석에 레거시 미완성 참조가 활성 상태면 사용자는 기존 "레거시 참조 폐기 후 재분석" 흐름 또는 새 참조 PUT으로 해결한다.
  - 유효 외부 참조(완성: `base_year`, `base_size_b`, `market_geography` 있음)가 있으면 D-1 H-P0에서 기록 참조가 외부 근거로 통과하고, 정상 완료 시 `MAX(version_no)+1`로 저장된다. 웹 근거 소스만 있는 경우(참조 없이)도 검증 웹 후보가 있으면 진행한다.
- 재분석 후 성공하면 `UPDATE market_sizing_analysis SET status='completed', current_step=8, completed_at=?, rerun_in_progress=0, error_message=NULL`(기존 `:4437`)이 그대로 적용된다.
- 새 분석 POST(`/analyses`)의 재사용 규칙은 바꾸지 않는다(`data_source_required`는 재사용 대상이 아니며 새 분석 생성은 새 분석 행 v1로 시작). 동일 산업 복구의 정규 경로는 기존 분석의 재분석이다.
- 큐: `data_source_required` 분석은 `releaseQueueNext` 완료 훅을 타지 않는다(성공 아님). 대기 연계 산업이 있으면 기존 실패 시퀀스(루트 실패 → 대기 취소, 연계 실패 → 다음 진행)를 따른다. `anchor.status==='failed'` 차단과 별개로 `data_source_required` 앵커에 연계 큐잉 요청이 오면 `anchor_not_ready`에 준하는 409로 안내하는 것을 권장한다(구현 시 기존 `failed` 검사 목록에 추가; 범위 최소).

---

## 3. 파일 변경 목록

| 구분 | 파일 | 변경 |
|---|---|---|
| 라이브러리 | `app/web-next/lib/s1-grounding.ts` (신규, 순수) | D-1 후보 판정, D-7 저장 판정, `DATA_SOURCE_REQUIRED_CODE`, `REQUIRED_MATERIAL_FIELDS`, 메시지/체크리스트 헬퍼 |
| 라이브러리 | `app/web-next/lib/market-pinning.ts` | H-P0 적용, `PrimarySkipReason` 확장, `SourceSelectionResult.externalCandidateCount`, peer-median 일반화 |
| 라이브러리 | `app/web-next/lib/region-prior.ts` | `RegionPriorCandidate`·`RegionPriorSelected`에 근거 메타/`sourceGrounding` 추가, `evaluateCandidate` H-P0, skip 사유 확장, `hasGroundedEqualShare` 외부 근거 요구(D-13) |
| 라이브러리 | `app/web-next/lib/market-sizing.ts` | `detectUniformFallback` 호환 확인(외부 근거 없는 균등 근거 거부; 읽기 감지 동일 판정식) |
| 라이브러리 | `app/web-next/lib/market-sizing-pipeline.ts` | step 2 `data_source_required` 분기·detail·메시지·초기화/격리(D-5), step 5-B LLM 폴백 삭제(D-2), 실패 시 재시도 상태 정리, `evaluateRegionCandidate`/`selectRegionSourceFromOrdered` H-P0·`buildRegionPriorPayload` `sourceGrounding` 기록(D-13) |
| 라이브러리 | `app/web-next/lib/s1-reference.ts` | `latestCompletedS1`·pin 해석에 격리/외부 근거 가드 |
| 라이브러리 | `app/web-next/lib/sizing-auto-link.ts` | 유효 근거 버전만 자동 연결(해석기 가드로 충족, 회귀 테스트) |
| 마이그레이션 | `db/migrations/0220_s1_data_source_required.sql` (신규) | 격리 컬럼·인덱스, status CHECK 재구축, 롤백 SQL |
| 스크립트 | `scripts/co-newbiz/reset-ungrounded-s1.ts` (신규) | 기존 데이터 일괄 정리: dry-run/apply, 멱등, 사전 점검, 감사 |
| API | `app/web-next/app/api/market-overview/route.ts` | 개요 최신 payload·목록 `latest_version` 쿼리에 `invalidated_at IS NULL` + 방어 필터 |
| API | `app/web-next/app/api/market-overview/analyses/route.ts` | 목록 `latest_version` 필터 |
| API | `app/web-next/app/api/market-overview/analyses/[id]/route.ts` | `error_message` SELECT, 활성 버전만 반환, `data_state` 추가 |
| API | `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts` | 비보호 경로 `error_message=NULL` 초기화, `data_source_required` 앵커 연계 차단(권장) |
| API | `app/web-next/app/api/market-overview/industry/[industryId]/**` 등 버전 조회 소비처 | `market_sizing_version` 직접 조회에 `invalidated_at IS NULL`·근거 가드 적용 (calibration, chain-links, insights, related-candidates, value-chain-graph, process-flow, synergy-pipeline 등) |
| UI | `app/web-next/components/stages/market/DataSourceRequiredNotice.tsx` (신규) | 빈 상태/유지 배너, 체크리스트, 외부 참조 폼, 재분석 버튼 |
| UI | `app/web-next/components/stages/market/IndustryTable.tsx` | "시장 분석 자료 필요" 칩·유지 칩·인라인 안내 |
| UI | `app/web-next/components/stages/market/MarketReport.tsx`, `MarketAnalysisStage.tsx`, `useMarketData.ts`/`useMarketLinking.ts` | `data_state` 수신, 빈 상태 리포트 우회, 유지 배너, 재분석 진입 유지(범위 팝업 경유) |
| UI | `app/web-next/components/stages/market/types.ts` | 상태 유니온에 `"data_source_required"` 추가, `data_state` 타입 |
| i18n | `app/web-next/locales/ko.json`, `en.json` | `stages.s1.dataSourceRequired.*`, `errors.codes.data_source_required` |
| 테스트 | `tests/unit/s1-data-source-required.test.ts` (신규) | 후보 H-P0/실패 코드 구분/버전 미증가/초기화·격리/저장 판정식/기존 데이터 픽스처/스크립트 dry-run·apply·멱등·precondition |
| 테스트 | `tests/unit/s1-single-source-pinning.test.ts`, `s1-market-scope.test.ts`, `s1-region-prior.test.ts`, `sizing-uniform-fallback.test.ts`, `s1-pinning-routes.test.ts`, `s1-pipeline-integration.test.ts` | 픽스처에 검증 웹 URL/`evidenceClass`/사람 참조 추가 또는 `data_source_required` 기대값 갱신; LLM 선험 primary 탈락·버전 불변·기존 무근거 버전 숨김/유지·자동 연결 제외; LLM 선험 권역 prior 탈락·균등 분배 근거 거부·정당한 외부 균등 분할 허용(D-13) |
| 테스트 | `tests/unit/s1-s2-ui-render.test.ts`, `tests/scenarios/wayfinding.test.ts` | 칩·공지·체크리스트·i18n·접근성 렌더, 재분석 경로 회귀 |
| 테스트 | `tests/unit/migration-0220.test.ts` (신규) | CHECK 재구축·기존 행 보존·격리 컬럼·인덱스·FK 정합·롤백 SQL 검증 |
| 문서 | `docs/decisions/DEC-20261215-06.md`, `docs/specs/entries/2026-12-15-s1-data-source-required-gate-design.json` | 결정 기록·spec 등록(approved) |

---

## 4. 테스트 계획

### 4.1 순수 판정 (`tests/unit/s1-data-source-required.test.ts`)

- `externalGroundingOfCandidate`: `sourceType:'llm_prior'` → `llm_prior_ineligible`(sourceType 대소문자 무관); `evidenceClass:'recollection'` → 탈락; `capturedFrom:'llm_prior'` → 탈락; `origin:'pool', web:true, url:''` → `ungrounded_source`; `origin:'pool', web:true, evidenceClass:'verified', url:'https://…'` → 통과; `origin:'recorded_reference', capturedFrom:'user'` → 통과.
- `selectPrimarySource`: 웹 후보 없이 LLM 선험 3건만 → `selected=null`, `externalCandidateCount=0`, 모든 후보 `llm_prior_ineligible`; 빈 풀도 `externalCandidateCount=0`; 외부 후보 1건이 `period_too_far` → `externalCandidateCount=1`(파이프라인에서 `primary_source_unavailable`); 국내 분석에 유효 국외 웹 후보만 → `externalCandidateCount=1`, `domestic_source_unavailable`.
- peer-median 풀에서 무근거 후보 제외(기존 recollection 테스트 확장).
- `classifyStoredVersionGrounding`: v11/v15/v4 실제 payload 형태(LLM prior + recollection) → `llm_prior_primary`; primarySource 있는 검증 웹/기록 참조 → grounded; 레거시 `synthesized:true` → `legacy_synthesized`; 레거시 anchor URL 없음 → `legacy_no_external_source`; 레거시 anchor URL 있음 → grounded; `externalForecast.sourceUrl`만 있음 → `legacy_no_external_source`; 깨진 JSON → `unparseable_payload`.
- `selectRegionPrior`/`hasGroundedEqualShare`/`detectUniformFallback`(D-13, `tests/unit/s1-region-prior.test.ts`·`sizing-uniform-fallback.test.ts`): LLM 선험(`sourceType:'llm_prior'`, `web:false`, recollection) 후보가 `region_split`(균등 6권역 포함)·유효 basis/year/map을 모두 갖춰도 `admissible:false`, skip 사유 `h_excluded:llm_prior_ineligible`, `selected`/`conflictWith`에 없음; `capturedFrom:'llm_prior'`/`evidenceClass:'recollection'`/URL 없는 pool 후보도 거부; 파이프라인 `evaluateRegionCandidate`도 같은 후보를 `llm_prior_ineligible`로 탈락(LLM 선험만 있는 풀에서 regionPrior `state:"none"`·`admissible:0`); `hasGroundedEqualShare`는 v15 형태(payload에 `sourceGrounding` 없음, `selected.sourceType='llm_prior'` 취급) → false, `detectUniformFallback` 발화 → 저장 전 가드 거부; `sourceGrounding`이 검증 웹 URL(`evidenceClass:'verified'`, `web:true`, `origin:'pool'`) 또는 유효 사람 기록 참조(`origin:'recorded_reference'`, `capturedFrom:'user'`)인 같은 균등 `share` → `hasGroundedEqualShare` true & 모든 권역 `weightBasis:'prior'`+`priorWeight` 일치 시 `detectUniformFallback` null(정당한 균등 분할 허용); 외부 근거 있어도 일부 권역만 인용/편차 시 null 아님; 결정론적(같은 입력 → 같은 선택·사유).

### 4.2 파이프라인·라우트

- LLM 응답만 있고 웹 접수/참조 없음 → `market_sizing_run_failure.code='data_source_required'`, detail에 geography/industry/candidates/requiredMaterials, `error_message`가 `시장 분석 자료 필요(data_source_required)` 접두, **버전 수·`MAX(version_no)` 불변**, 매트릭스/국가 캡처/보정/전파 저장 없음, waiver가 있어도 차단.
- 기존 무근거 버전이 있는 분석에서 같은 실패 → 무근거 버전 `invalidated_at` 설정(삭제 없음), 남는 근거 버전 있으면 `status='completed'`+유지 안내, 없으면 `status='data_source_required'`+`current_step=0`+`completed_at NULL`.
- 유효 외부 참조(base_year/base_size_b/market_geography/target_year/cagr 있는 `captured_from='user'`) 또는 검증 웹 후보가 있으면 정상 완료, 새 버전 `MAX(version_no)+1`(격리 행 포함), 성공 후 `data_source_required`/`error_message` 해소.
- DEC-03 레거시 미완성 참조는 재분석 409 사전 차단 유지.
- 상세/목록 API: `data_state`, 활성 버전만 반환, `latest_version`이 격리 번호를 세지 않음; `latestCompletedS1`·자동 연결·전파·사업성 입력이 격리 버전 제외; 격리 버전 pin은 `pin_discarded`로 표시(자동 재연결 없음).

### 4.3 기존 데이터·마이그레이션·스크립트

- `tests/unit/migration-0220.test.ts`: 구 스키마 픽스처 → 0220 적용 → status `data_source_required` 삽입 가능, `failed` 등 기존 status 보존, `uq_msa_one_active` 동작, 격리 컬럼/인덱스 생성, `foreign_key_check` 0건, 롤백 SQL 실행 후 원복.
- 스크립트 테스트(임시 DB, 2026-12-15 스냅샷 형태 픽스처): dry-run은 쓰기 0건이고 46/22/18/14/4 건수·목록 출력; `--apply` 후 위 검증 수치·감사 행 수; 재실행 `changed: 0`; 활성 분석 존재 시 중단·쓰기 0건; 유효 근거 버전 payload/행 수정 없음; 삭제 행 0건.

### 4.4 UI·i18n·접근성

- `IndustryTable` 렌더: `data_source_required` 칩 "시장 분석 자료 필요", `completed + data_source_required error_message` 유지 칩; `DataSourceRequiredNotice` empty/retained 렌더, 체크리스트 7항목, ko/en 키 존재·`role="status"`·버튼 라벨·외부 참조 폼 배선; 리포트 빈 상태에서 `SizingReport` 미렌더; 기존 `legacy_incomplete` 흐름 회귀 없음; wayfinding 4클릭 예산 불변.

---

## 5. 위험·범위 밖·열린 이슈

- **위험(테이블 재구축)**: `market_sizing_analysis`는 10개 자식 테이블의 FK 부모다. 0220은 `@notransaction` + `PRAGMA foreign_keys=OFF` + `foreign_key_check`로 0061/0094 패턴을 따르고, pre-migration 백업과 마이그레이션 테스트를 필수로 한다. 실패 시 부분 재구축 가능성을 문서화하고 복원 절차(ADR-0014)를 배포 런북에 포함한다.
- **위험(정리 비가역성)**: 스크립트 `--apply`는 상태·에러 메시지·격리 표시를 바꾸며 자동 롤백이 없다. dry-run 출력과 운영자 확인 후 실행하고, 적용 전 백업을 필수로 한다. 행 삭제·유효 버전 재계산은 없다.
- **위험(과거 유효 버전의 근거 수준)**: 레거시 버전은 `evidenceClass`가 없어 URL 존재로 근거를 판정한다(D-7). 이는 유효한 이전 버전을 보존하기 위한 명시적 레거시 규칙이며, 신규 버전은 더 엄격한 검증 근거 규칙(D-1)을 따른다. 화면은 레거시 버전임을 기존 경고 체계로 계속 표시한다.
- **위험(LLM 호출 비용/지연)**: 외부 근거가 없어도 step 1·2 LLM 호출 후 탈락할 수 있다. 게이트는 step 2 후보 선택 시점에 실행하며, 웹 리서치/참조가 전혀 없음을 더 일찍 알 수 있는 경우(예: 웹 미설정 + 활성 참조 없음)라도 LLM 후보 생성 후 H-P0로 동일 결과를 내도록 단일 경로를 유지한다(조기 판정 최적화는 범위 밖).
- **위험(기존 균등 분할 버전 표시)**: D-13의 `sourceGrounding` 도입으로 증명 필드가 없는 이전 균등 분할 버전은 읽기 시 균등 폴백 배너로 표시될 수 있다. 이는 잘못된 LLM 균등 분할을 근거로 오인하지 위한 보수적 동작이며, 기존 유효 버전은 삭제되지 않고 재분석 시 새 증명이 저장된다. 기존 v15는 D-8 정리로 격리된다.
- **범위 밖**: 새 분석 POST의 산업별 재사용 정책 변경, 같은 산업의 중복 분석 행 병합, opportunity pin 자동 재연결, 외부 참조 테이블에 시장 정의 전용 컬럼 추가, 무근거 참조 행 삭제, 유효 버전 재계산, 다른 산업 데이터 일괄 삭제, data_source_required waiver 도입.
- **열린 이슈**: 없음(사용자 승인 정책과 기존 데이터 적용 요구를 본문에 확정). 구현 중 i18n 키 이름은 기존 규칙에 맞춰 확정하되 문구 의미·접두 코드는 유지한다.

---

## 6. 결정 요약 (DEC-20261215-06 대조)

- D-1 H-P0 외부 근거 필터(후보 자격), D-2 LLM 선험 숫자 금지·step 5-B 폴백 제거.
- D-3 `data_source_required` 코드·기존 코드 구분·필수 자료 체크리스트·waiver 없음.
- D-4 버전 미증가·실패 시도 `version_attempt`·성공 시 MAX+1(격리 포함).
- D-5 격리(삭제 없음)·유효 버전 유지/무버전 초기화 분기·`status='data_source_required'`.
- D-6 마이그레이션 0220(status CHECK 재구축 + 격리 컬럼/인덱스).
- D-7 저장 버전 판정식(primarySource/레거시 규칙).
- D-8 기존 데이터 인벤토리(31/86/46/22/18/14/4)와 `reset-ungrounded-s1.ts` 일회성 정리(멱등·감사·롤백).
- D-9 읽기 가드(S1·S2 해석기·자동 연결·전파·사업성, 격리 pin 비재연결).
- D-10 UI/API/i18n/접근성/Preview Verification, D-11 재분석·번호 연속성, D-12 테스트·범위.
- D-13 권역 prior 자격·균등 분배 근거의 외부 근거 필수화(v15 균등 권역 결함): LLM 선험 후보 탈락, `hasGroundedEqualShare`의 `sourceGrounding` 검증, 균등 가드 방어 심층, v15 격리·비발명.
