---
title: "S2 기회분석의 S1 시장분석 버전 연동 — 하위 산출물·판정은 명시적으로 고정한 S1 버전만 읽고, 최신 버전은 사람의 명시적 재기준화로만 반영한다"
status: implemented (Phase 1, 2026-12-15; Phase 2–3 pending)
lang: ko
lang_reason: source-material
spec: 2026-12-15-s2-s1-version-linkage-design
date: 2026-12-15
last_updated: 2026-12-15
related: docs/designs/2026-11-11-s6-universe-viability-criteria-design.md, docs/designs/2026-12-14-s1-single-source-pinning-design.md, docs/designs/2026-12-12-s1-consistency-design.md, docs/designs/2026-11-16-s6-bulk-ai-eval-versioning-design.md, app/web-next/lib/sizing-auto-link.ts, app/web-next/lib/gate-brief.ts, app/web-next/lib/track-advisory.ts, app/web-next/lib/brownfield-universe.ts, app/web-next/lib/entry-market-context.ts, app/web-next/lib/business-case-generator.ts, db/repositories/entry-market.repository.ts, db/migrations/0149_opportunity_sizing_link.sql, db/migrations/0151_entry_market_tables.sql, db/migrations/0173_gate_decision_snapshot.sql, db/migrations/0208_market_sizing_propagation.sql
---

# S2 기회분석의 S1 시장분석 버전 연동

- **Status**: implemented (Phase 1, 2026-12-15, DEC-20261215-05; PR #1192 merge `07d496cd`); Phase 2–3 pending — 승인 2026-12-15 ("승인"). Frontmatter status records Phase 1 implementation while Phase 2 (rebase route, explicit re-derivation/confirmation, gate 409 enforcement, S8 new case/re-adoption) and Phase 3 (optional notifications/tooling) remain pending.
- **승인 대상**: 이 문서의 D-1~D-12 (2026-12-15 사용자 승인). Q1은 2026-12-15 사용자 확인으로 확정(기회 산업 pin 단일 통일); §6의 Q2~Q7은 설계 승인을 막지 않는 구현 단계 정책 질문으로 단계 계획 시 확정한다.
- **출처**: 사용자 질문(2026-12-15) "S2의 기회분석도 버전관리를 통해 시장분석 최신 버전에 맞춰서 연동이 되어야 하지 않을까? 그렇지 않으면 브라운필드와 그린 필드 단계까지 진행될 경우에는 사업성 분석이 달라지는 문제가 발생할 수 있어서인데" + PM 의견(암묵적 latest 금지·명시적 고정, 변경 감지+사람의 명시적 재기준화, 단일 S1 버전 해석기).

| # | 결정 | 한 줄 요지 |
|---|---|---|
| D-1 | 단일 S1 참조 해석기 | `lib/s1-reference.ts` 하나가 (a) 산출물의 명시적 기준선, (b) 기회의 산업 고정, (c) 최신 완료 버전을 구분해 해석한다. "최신"은 같은 산업의 완료 `market_sizing_version`을 `created_at DESC, version_no DESC`로 고른 기존 정의(`sizing-auto-link.ts:51-59`)를 유일한 정의로 삼는다. 해석 결과는 항상 `{version_id, analysis_id, version_no, resolution}`을 갖고, `latest`는 `derived_latest`로만 라벨된다. |
| D-2 | 산출물별 기준선 | S1 단계 자체·산업 보정은 최신 완료(무변경). **S2~S8 모든 단계·산출물은 기회 산업 고정**(`opportunity.sizing_version_id`)을 유일한 정본 기준선으로 읽는다(공용 해석기 경유). `entry_market.sizing_version_id`는 독립 고정이 아니라 그 정본의 **동기화된 미러이자 진입시장 도출 출처 스냅샷**이다(아래 D-3·Q1 확정). S8 사업성의 수치 앵커는 기존대로 S2 진입시장 도출값이며, 그 도출이 어느 S1 버전에서 나왔는지(기회 pin + 도출 해시/스코프/버전)를 함께 스냅샷한다. 게이트 브리프·게이트 판정·IC 패키지는 그 산출물들의 기준선을 상속한다. |
| D-3 | 미러 동기화·자동 팔로우 동결 | 현재 `entry_market.sizing_version_id`는 최초 INSERT 때만 쓰이고 이후 기회 고정과 동기화되지 않으며, 도출 계산은 `opportunity.sizing_version_id`를 직접 읽는다(§1.1). v1은 **기회 고정 1개(단일 정본) + `entry_market` 미러/도출 출처 스냅샷**으로 통일하고, 미러가 정본과 다르면 조용히 어느 쪽도 고르지 않고 `inconsistent=true`로 표시하며 동기화·재기준화가 고친다. `refreshAutoSizingLinks`의 자동 팔로우는 진입시장 도출·진행 중 산출물·판정이 생기면 **구조적으로 동결**한다(수동 고정과 별개 provenance `frozen_structural`). |
| D-4 | 결정 관련 산출물 기준선 스냅샷 | `route_decision`, `brownfield_target`, `business_case_model`, `opportunity_sketch_version`에 nullable `s1_sizing_version_id`를 additive로 추가하고, `business_case_model`에는 진입시장 도출 스냅샷 참조(`entry_market_derivation_hash`, `entry_market_derivation_json`)를 additive로 추가한다. append-only `gate_decision_s1_reference` 테이블(판정·브리프가 읽은 S1 참조)을 새로 만든다. 마이그레이션 1개(0219), 되돌리기 가능. |
| D-5 | 변경 감지·staleness·영향 diff | 읽기 시점 계산(compute-on-read). 순수 함수 `compareS1Versions(old,new)`가 앵커 규모·CAGR·시장 지리·신뢰도·버전번호·스코프/세그먼트 축 변화를 요약한다. 저장된 알림 테이블은 v1에서 만들지 않는다. `GET /api/opportunities/[id]/s1-reference`와 기존 응답 확장으로 노출한다. |
| D-6 | 명시적 재기준화(rebase) | 사람 전용 `POST /api/opportunities/[id]/s1-rebase`가 기회 정본 고정+`entry_market` 미러를 새 완료 버전으로 옮기고, 바뀐 pin과 범위/해시가 어긋나는 진입시장 도출을 stale로 표시하며 감사 `opportunity_sizing_link.rebase`를 남긴다. 진입시장 도출은 자동 재계산하지 않고 사람이 명시적으로 재도출·확인해야 새 S8 사업성 케이스를 만들 수 있다. 확정 산출물·판정은 덮어쓰지 않는다(새 행/새 버전 생성, 기존 행은 stale로 보존). |
| D-7 | 게이트 판정 가드 | 판정에 쓰인 기준선이 최신 완료 S1과 다르면 **경고 + 명시적 확인(`stale_acknowledgement`+사유)** 을 요구한다. 기존 레거시(기준선 미기록)는 막지 않고 "레거시" 라벨만 남긴다. Phase 2는 경고+확인, 강제 차단은 soak 후 별도 결정(비목표). |
| D-8 | 레거시 행 호환 | 기존 행의 기준선은 **추정·백필하지 않는다**. `NULL`은 "미기록(레거시)"로 정직하게 표시하고, 현재 기회 고정은 "참고"로만 분리 표시한다. 마이그레이션은 nullable 추가만 한다. |
| D-9 | 전파·알림 재사용 판단 | `market_sizing_propagation`(산업↔산업 S1 정합 전파, 0208)과는 개념이 다르므로 재사용하지 않는다. v1은 읽기 시점 계산, Phase 3에서 필요 시 별도 알림 저장소를 검토한다. |
| D-10 | 브라운필드/그린필드 | S5~S8 모두 기회 산업 pin(`opportunity.sizing_version_id`)을 기준선으로 삼는다. S6/S7(브라운필드)은 타깃 생성 시 그 기회 pin을 `brownfield_target`에 스냅샷하고, S8(브라운필드/그린필드 공통)은 기회 pin + 그 버전에서 파생된 진입시장 도출 스냅샷(해시·스코프·도출 버전)을 `business_case_model`에 스냅샷한다. S5는 S1 수치를 직접 계산하지 않고 S1/시장 맥락이 필요하면 기회 pin을 읽는다. S8 채택(`process_run s8_case_adopt`)은 S1 재분석·수정으로 바뀌지 않으며, 재계산은 새 모델 행 생성 + 사람의 재채택이다. |
| D-11 | UI·i18n·접근성·미리보기 검증 | 공용 `S1ReferenceBanner`(고정 버전·최신 버전·영향 diff·"최신 S1 버전으로 재기준화" 버튼)를 S2~S8 헤더·게이트 패널·S8 채택 카드에 배치한다. ko/en 키 동시 추가, WCAG 2.1 AA, ADR-0070 Preview Verification 증거를 PR에 첨부한다. |
| D-12 | 단계화·롤백 | Phase 1(해석기 통일+스냅샷+stale/diff), Phase 2(재기준화 라우트+진입시장 명시적 재도출·확인+게이트 경고/확인+S8 재계산 경로), Phase 3(선택적 알림/운영 도구). 각 단계 독립 롤백 가능, additive 마이그레이션만 사용. |

---

## 1. 문제와 확인된 현재 상태

### 1.1 확인된 사실 (파일:행 재검증)

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 기회 고정 컬럼 | `opportunity.sizing_analysis_id`, `opportunity.sizing_version_id` (nullable, 0149). | `db/migrations/0149_opportunity_sizing_link.sql:18-19` |
| 자동 연결 | 기회 생성/새 버전 완료 시 산업의 **최신 완료 버전**으로 자동 고정, 사람이 한 번이라도 수동 쓰기(고정·해제)하면 영구 동결(`hasManualLinkWrite`), 새 버전에서 동결 안 된 자동 링크를 이동(`refreshAutoSizingLinks`). 감사 `opportunity_sizing_link.auto`. | `app/web-next/lib/sizing-auto-link.ts:29-59, 90-101, 127-142` |
| 자동 팔로우 호출 지점 | 완료 시 파이프라인(`market-sizing-pipeline.ts:4529`), 수정(corrections) 라우트(`corrections/route.ts:179`). **진입시장·라우트 결정·S6 타깃·게이트 판정·사업성 케이스의 존재를 보지 않는다.** | `app/web-next/lib/market-sizing-pipeline.ts:4529`; `app/web-next/app/api/market-overview/analyses/[id]/corrections/route.ts:179` |
| 진입시장 미러 컬럼 | `entry_market.sizing_version_id NOT NULL REFERENCES market_sizing_version` — 최초 INSERT 때 `opportunity.sizing_version_id`를 복사(`entry-market.repository.ts:358-369`). **기존 행의 사슬 교체 시 갱신하지 않는다(`:371`).** 도출 계산은 `opportunity.sizing_version_id`를 직접 읽는다(`:609-611`). 현재는 사실상 최초 스냅샷이고 동기화 미러로 유지되지 않는다(본 설계의 D-3 대상). | `db/migrations/0151_entry_market_tables.sql:55`; `db/repositories/entry-market.repository.ts:352-371, 598-615` |
| 진입시장 컨텍스트 빌더 | `buildSubjectMarketContext`는 `resolveDerivedEntryMarket`(위 기회 고정 사용)와 `entry_market` 레코드를 읽는다. | `app/web-next/lib/entry-market-context.ts:51-68` |
| S8 사업성 입력 | `caseInputsBaseForProject`가 `opportunity.sizing_version_id` 존재 시 `resolveDerivedEntryMarket`를 읽고, 앵커 스코프도 `resolveLinkedAnchorScope`(기회 고정)로 계산한다. `inputs_json`에는 jobSpec을 저장하지만 S1 버전 식별자는 없다. | `app/web-next/lib/business-case-generator.ts:1925-1936, 1953, 2051, 2843` |
| 게이트 브리프 해석 | `resolveS1MarketRow`가 **고정을 무시**하고 `opportunity.industry_id`의 완료 분석 최신 버전을 읽는다(없으면 `market_scope` 명칭 대체). `s1Summary`가 이를 사용. | `app/web-next/lib/gate-brief.ts:193-217, 220-259` |
| 트랙 권고 | `computeTrackAdvisory`의 S1 시장 신호가 **산업 최신 완료**를 읽는다(명칭 대체 포함). 진입시장 성장률이 있으면 성장률만 대체. | `app/web-next/lib/track-advisory.ts:44-64, 86-92` |
| 라우트/스케치/기회 발굴/매력도/요인 | 각각 **산업 최신 완료**를 읽는다. | `route-recommendation/route.ts:195-196`, `route-advisory/route.ts:48-49`, `attractiveness-recommendation/route.ts:83`, `sketch/route.ts:87-88`, `discover/route.ts:44-45`, `lib/opportunity-factors.ts:55-58` |
| 시너지 | `synergy-pipeline.ts:410-412`, `synergy-rescore.ts:94-96`이 분석별 최신 버전(`MAX(version_no)` per analysis)을 읽는다 — 기회 고정과 무관. | 각 행 |
| S6 유니버스 | `resolveUniverseS1`은 **고정 우선** → 산업 FK 최신 → 명칭 대체 → 미설정. 고정이 미완료 분석이면 최신으로 대체하고 `pinDiscarded`로 표시. | `app/web-next/lib/brownfield-universe.ts:55-116` |
| S1 단계 자체 점검 | S1 완료 판정의 경쟁구조·신뢰도 확인은 산업 최신 완료를 읽는다. **S1 단계 자체 뷰이므로 최신이 정당**. S2 완료 판정은 고정 존재만 확인. | `app/web-next/lib/process-flow.ts:604-640, 667-676` |
| 산업 보정 | `resolveEffectiveCagr`는 산업 최신 완료 CAGR을 읽는다 — 산업 단위 보정 도메인(기회 스코프 아님). | `app/web-next/lib/market-calibration.ts:720-745` |
| 게이트 스냅샷 | `gate_decision_snapshot`은 kill/RAG/validator/WACC 등만 담고 S1 버전 참조가 없다. `snapshotInputVersion`도 S1 고정을 포함하지 않는다. `gate_brief_record`는 추천·신뢰도·해시만 저장. | `db/migrations/0173_gate_decision_snapshot.sql:33-75`; `app/web-next/lib/gate-snapshot.ts:154-196, 1296, 1335-1405` |
| 기존 문서화된 사례 | S6 유니버스 설계가 고정 v7($39.88B)과 명칭 대체 다른 산업 최신 v2($38.66B) 불일치를 기록. 당시 설계는 "기회 고정(S6 산업 시장) vs `entry_market.sizing_version_id`(S3~S12 진입시장)"으로 구분했으나, 본 설계는 Q1 확정에 따라 기회 산업 pin 단일 정본 + `entry_market.sizing_version_id` 미러/도출 출처 스냅샷으로 통일한다. | `docs/designs/2026-11-11-s6-universe-viability-criteria-design.md:70-95, 213-241` |
| S1 버전 append-only | `market_sizing_analysis`의 rerun/수정은 새 `market_sizing_version` 행을 추가한다. 시장 범위(`market_geography`), 세그먼트 축, 단위(`unit_basis`), 신뢰도 등급이 분석/버전마다 다를 수 있다. | `db/migrations/0046_market_sizing_analysis.sql`, `0125`, `0152`, `0212`; `sizing-auto-link.ts:51-59` |
| 기존 UI 힌트 | `readSizingLink`가 `newer_version_available` 계산, `EntryMarketFlow`가 "더 최신 S1 버전 있음" 표시. 재고정 시 사슬 앵커 재계산 경고 문구 존재. | `app/web-next/app/api/opportunities/[id]/sizing-link/route.ts:71-88`; `app/web-next/components/EntryMarketFlow.tsx:368`; `app/web-next/lib/entry-market-flow-state.ts:140-148` |
| 다음 마이그레이션 번호 | 현재 최대 0218 → 신규는 0219. | `db/migrations/` 목록 |

### 1.2 구체적 실패 시나리오

- **F1 — 같은 화면의 두 S1 숫자**: 기회가 산업 v13에 수동 고정되어 있고 진입시장 사슬도 v13에서 도출됐는데, 산업에 v14가 완료되면 `gate-brief`·`track-advisory`·`route-recommendation`·`sketch`·`attractiveness`는 **v14**를 읽고, S6 `resolveUniverseS1`·S2 고정 카드·S8 사업성 도출은 **v13**을 읽는다. 한 화면에서 기준 규모·CAGR·경쟁구조가 두 버전에서 섞여 나오고, 어느 쪽도 "이 판정은 어느 버전을 읽었다"를 기록하지 않는다.
- **F2 — 자동 팔로우가 진행 중 사업성을 조용히 바꿈**: 기회가 자동 링크(수동 쓰기 이력 없음) 상태에서 S8 사업성 케이스가 생성·채택되고 게이트 판정이 기록된 뒤, S1 재분석/수정이 완료되면 `refreshAutoSizingLinks`가 기회 고정을 v14로 옮긴다. `entry_market.sizing_version_id`는 v13에 남지만 `resolveDerivedEntryMarket`과 `business-case-generator`는 기회 고정(v14)을 읽으므로, 이미 채택된 케이스의 근거 버전이 기록 없이 이동한다. `gate_decision_snapshot`에는 v13이었다는 흔적이 없다.
- **F3 — 범위·축 변경 중간 투입**: S1 재분석이 `market_geography`를 `domestic`→`global`로, 세그먼트 축을 바꾸며 완료된다. 기존 진입시장 사슬 단계의 `market_geography`·`segment_tags`와 S3~S12 진입시장 맥락, S8 매출 앵커의 해석이 바뀌지만 하위 산출물은 이를 stale로 표시하지 않는다.
- **F4 — 브라운필드/그린필드 분기에서 서로 다른 기준**: 브라운필드 S6 유니버스·S7 평가는 고정(v13) 기반이지만 `target_screening` 게이트 브리프는 최신(v14), S8 채택 케이스는 기회 고정 기반으로 계산되어 게이트 판단 근거와 사업성 숫자가 다른 버전에서 온다. 그린필드 S5/S8도 S1 재분석 후 "기존 채택 케이스 재계산" 경로 없이 stale 상태를 알 수 없다.
- **F5 — 미러 불일치**: 진입시장 행이 생성된 뒤 사람이 기회 S1 연결을 수동으로 바꾸면 `opportunity.sizing_version_id`(정본)와 `entry_market.sizing_version_id`(미러)가 서로 다르다. 도출 계산은 기회 pin을 읽고, `entry_market.sizing_version_id`를 읽는 코드·조회는 다른 버전을 본다. 본 설계는 이 상태를 존재하는 정본 pin으로 해석하되 조용히 선택하지 않고 `inconsistent=true`로 표시하며, 동기화·재기준화로 정렬한다.

---

## 2. 결정 상세

### D-1 — 단일 S1 참조 해석기 (`app/web-next/lib/s1-reference.ts`)

DB 핸들 타입 외에 무거운 의존성이 없는 공용 모듈. 기존 `brownfield-universe.ts`의 해석 사슬·`sizing-auto-link.ts`의 "최신" 정의를 흡수한다.

```ts
export type S1ReferencePurpose = "industry_market" | "subject_market";
// 두 purpose 모두 기준선은 동일한 기회 산업 pin(opportunity.sizing_version_id) 하나다.
// "subject_market"은 진입시장 도출 소비자(S2 진입시장 도출·S3~S12 맥락·S8 사업성)용으로,
// 같은 정본 pin을 읽으면서 entry_market.sizing_version_id 미러와 그 시점의 진입시장 도출
// 스냅샷(해시/스코프/도출 버전)을 함께 검증한다. 독립 pin 경로는 없다.
export type S1Resolution =
  | "artifact_pin"          // 산출물 자체에 기록된 기준선(같은 기회 pin에서 파생)
  | "opportunity_pin"       // 기회 산업 pin(수동/자동/구조동결) — S2~S8의 유일한 정본
  | "entry_market_mirror"   // 정본 pin을 읽되 entry_market 미러 대조를 함께 통과(정본과 다르면 inconsistent=true)
  | "derived_latest"        // 고정 없음 + 작업 중 탐색에서만 허용
  | "name_fallback"         // 레거시 명칭 대체(industry_id NULL일 때만)
  | "unset";

export interface S1Reference {
  version_id: string | null;
  analysis_id: string | null;
  version_no: number | null;
  resolution: S1Resolution;
  /** true when resolution is derived_latest/name_fallback — 표시·감사에 라벨 필수 */
  derived: boolean;
  /** 고정이 미완료 분석을 가리켜 폴백한 경우(기존 pinDiscarded와 동일 의미) */
  pin_discarded: boolean;
  /** purpose="subject_market"에서 entry_market 미러가 정본 pin과 다르거나(레거시/수동 상태)
   *  미러/도출 스냅샷 검증에 실패한 경우. true면 어느 쪽도 조용히 선택하지 않는다. */
  inconsistent: boolean;
  industry_id: string | null;
  payload?: string;
  data_confidence_grade?: string | null;
  ...
}

export function resolveS1Reference(db: Database, opportunityId: string, opts: {
  purpose: S1ReferencePurpose;
  artifactPinVersionId?: string | null;   // 명시적 산출물 기준선
  allowDerivedLatest?: boolean;           // 기본 false (판정·산출물 소비자는 latest 금지)
}): S1Reference;

export function latestCompletedS1(db: Database, industryId: string): { version_id; analysis_id; version_no; completed_at } | null;
export function s1Staleness(db: Database, opportunityId: string, artifactPinVersionId: string | null, entryMarketDerivation?: { hash: string; s1VersionId: string; scope: unknown } | null): S1StaleState;
export function compareS1Versions(oldPayload: string, newPayload: string, meta: {...}): S1ImpactDiff;
```

- **"최신"의 유일한 정의**: `market_sizing_version` JOIN `market_sizing_analysis`에서 `status='completed'`인 행을 `created_at DESC, version_no DESC LIMIT 1` (기존 `sizing-auto-link.ts:51-59` 그대로). 새 분석(rerun)으로 `version_no`가 1로 리셋되어도 `created_at` 우선이라 최신 분석의 최신 버전이 선택된다. `latestCompletedVersionNo`(오래된 `MAX(version_no)` 기반, `sizing-auto-link.ts:63-71`)는 폐기하고 이 정의로 교체한다.
- **해석 순서(기회 산업 pin 단일 정본, latest는 마지막·명시적)**:
  1. `artifactPinVersionId`가 있으면 그 버전(완료 분석인지 확인; 미완료/삭제면 `pin_discarded=true`로 두고 다음 단계 — 단, 판정 가드(D-7)에서는 덮지 않고 stale/invalid로 표시).
  2. 정본: 두 purpose 모두 `opportunity.sizing_version_id`(완료 확인)를 읽는다.
     `purpose="subject_market"`은 같은 정본 pin을 읽으면서 `entry_market.sizing_version_id` 미러와 그 시점의 진입시장 도출 스냅샷을 대조한다 — 미러가 `opportunity.sizing_version_id`와 다르면 **`inconsistent=true`**(D-3). 이때 `entry_market.sizing_version_id`를 정본 대신 조용히 선택하지 않는다: 해석 결과는 정본 pin을 가리키고 `resolution="entry_market_mirror"`, `inconsistent=true`로 API·UI에 노출하며, 소비자는 정본 값으로 계산하되 UI에서 "진입시장 미러 불일치" 경고를 표시한다.
  3. `entry_market` 행이 없으면 정본 pin을 그대로 사용(현행 코드와 동일한 기준선, 별도 폴백 아님).
  4. 고정이 없고 `allowDerivedLatest=true`인 **작업 중 탐색**(예: `discover`, 미연결 기회의 S2 프롬프트 초안)만 산업 최신 완료를 `derived_latest`로 반환. API 응답·UI에 "최신 버전 참고(미고정)" 라벨 강제.
  5. `industry_id`가 없고 `market_scope`만 있는 레거시 기회는 `name_fallback`(기존 `gate-brief.ts:205-215`의 `industry_id IS NOT NULL` 자기배제 규칙 유지). 결과에 `derived=true`.
  6. 없으면 `unset` — 앵커 수치를 인용하지 않는다(`gate-brief.ts` §9.4 정직 미설정 문구 유지).
- **금지**: 결정·산출물 소비 경로(S3~S8, 게이트 브리프·판정, IC 패키지)에서 `ORDER BY version_no DESC` 류의 자체 최신 조회를 두지 않는다. 모든 소비자는 이 모듈을 통과한다.
- 기존 `brownfield-universe.ts`의 `resolveUniverseS1`은 이 모듈의 `resolveS1Reference(..., {purpose:"industry_market"})` 래퍼로 재구현하고(`S1Resolution` 라벨 매핑 유지), `gate-brief.ts`의 `resolveS1MarketRow`는 삭제 후 공용 해석기로 대체한다.

### D-2 — 산출물별 기준선 선택 규칙

| 소비자/산출물 | 기준선(`purpose`) | 해석 규칙 | 비고 |
|---|---|---|---|
| S1 시장분석 단계 자체(목록·완료 판정 `process-flow` S1, 산업 보정 `resolveEffectiveCagr`) | 산업 최신 완료 | 무변경 | 산업 단위 도메인. 기회 스코프 아님 |
| S2 기회 링크 카드(`sizing-link` GET/PUT, `EntryMarketFlow`) | 기회 pin(`industry_market`) | pin 없으면 `derived_latest` 참고만, 사람 고정 전까지 | 기존 `newer_version_available` 유지 + stale/diff 확장 |
| S2 매력도·요인·스케치·발굴(`attractiveness-recommendation`, `opportunity-factors`, `sketch`, `discover`) | 기회 pin(`industry_market`) | pin 없으면 `derived_latest`(초안·탐색에 한정) 라벨 필수 | `discover`는 기회 생성 전 탐색이므로 산업 최신이 정당하나 `derived_latest` 표기·감사 로그에 버전 기록 |
| S2 진입시장 도출(`entry-market-derivation*`, `entry-market-context`, `resolveDerivedEntryMarket`) | 기회 pin(`subject_market`) | 정본 `opportunity.sizing_version_id`를 읽고 `entry_market.sizing_version_id` 미러와 도출 스냅샷을 대조; 미러 불일치는 `inconsistent=true`(조용한 선택 금지) | 도출 계산은 기존대로 `opportunity.sizing_version_id`를 직접 읽는다; `entry_market.sizing_version_id`는 미러+도출 출처 스냅샷 |
| S3 시너지(`synergy-pipeline`, `synergy-rescore`) | 기회 pin(`industry_market`) | pin 없으면 `derived_latest` 금지(프롬프트에 "S1 미연결" 정직 표시) | 기존 "분석별 MAX(version_no)" 제거 |
| S4 라우트 권고·결정(`track-advisory`, `route-recommendation`, `route-advisory`, `route_decision`) | 기회 pin(`industry_market`/`subject_market`) | 결정 시 `route_decision.s1_sizing_version_id`에 스냅샷(D-4) | `track-advisory`의 진입시장 성장률 대체는 유지하되 같은 정본 기회 pin의 도출 스냅샷을 읽는다 |
| S5 역량·투자계획 | 직접 S1 수치 계산 없음. S1/시장 맥락을 읽는 부분은 기회 pin(`industry_market`) | pin이 있으면 그 pin 맥락만 표시, pin 없으면 미설정 정직 표시 | S5 산출물 자체는 S1 기준선 스냅샷 대상 아님(S8 jobSpec의 S5 참조는 기존 s5 pin) |
| S6 유니버스·타깃(`brownfield-universe`, `brownfield_target`, target-proposals) | 기회 pin(`industry_market`) | 기존 `resolveUniverseS1` 순서 유지, 공용 해석기로 통일 | 타깃 생성 시 `brownfield_target.s1_sizing_version_id` 스냅샷(기회 pin) |
| S7 평가(`brownfield_target_eval_state`, eval-draft) | 타깃 스냅샷 → 없으면 기회 pin(`industry_market` 폴백) | 타깃 산출물 고정 우선, 같은 기회 pin 기준선 | 평가 기준선은 타깃 스냅샷과 동일(폴백 시에도 정본 기회 pin) |
| S8 사업성(`business-case-generator`, `caseInputsForProject`, `caseInputsForTarget`) | 기회 pin(`subject_market`) | 정본 `opportunity.sizing_version_id` 기준 + 그 버전에서 파생된 진입시장 도출 스냅샷(해시/스코프/도출 버전)을 함께 기록·검증. 생성 시 `business_case_model.s1_sizing_version_id` + `entry_market_derivation_hash/json` 스냅샷 | 수치 앵커는 기존대로 S2 진입시장 도출값(`resolveDerivedEntryMarket`); pin 변경/재기준화 후에는 명시적 재도출·확인 전까지 새 케이스 생성 불가 |
| 게이트 브리프(`gate-brief`, `s1Summary`, `buildSubjectMarketContext`, `resolveAnchorScopeFlag`) | 해당 게이트 매니페스트 산출물의 기준선 | 기회 게이트는 기회 pin, 프로젝트 게이트는 `md_project.source_opportunity_id`의 기회 pin(및 채택 BC 스냅샷) | 브리프 기록에 참조 저장(D-4) |
| 게이트 판정(`gate_decision`, `gate_decision_snapshot`) | 브리프·산출물 기준선 | `gate_decision_s1_reference`에 기록(D-4, D-7) | 스냅샷 해시는 별도 테이블로 건드리지 않음 |
| IC 패키지(`ic-package` route) | 프로젝트의 채택 BC 기준선 + 기회 pin | 채택 BC가 있으면 그 스냅샷을 정본으로 | 미기록이면 "레거시" 라벨 |

**S8이 무엇을 기준선으로 쓰는가**: S8은 브라운필드·그린필드 공통으로 **기회 산업 pin(`opportunity.sizing_version_id`)이 유일한 정본 기준선**이다. 사업성 수식의 수치 앵커는 기존 구현대로 그 정본 pin에서 파생된 **진입시장 도출값**(`resolveDerivedEntryMarket`, 권역/세그먼트 요인은 그 S1 버전에 대해 적용된 값)이고, 도출 사슬이 없으면 기회 pin의 S1 앵커를 쓴다(`business-case-generator.ts:1953-1960`). S8은 정본 pin만 기록하는 것으로 충분하지 않다 — 도출 스냅샷(해시·스코프·도출 버전, `entry_market_derivation_hash/json`)도 함께 기록해, 같은 pin에서라도 도출 사슬이 바뀌었는지(stale)를 판정한다. `entry_market.sizing_version_id`는 독립 기준선이 아니라 이 정본 pin의 미러이며, pin 변경/재기준화 후 도출이 재확인되기 전까지는 새 사업성 케이스를 만들 수 없다(D-6).

**`entry_market.sizing_version_id`의 지위**: 정의상 **기회 pin의 동기화된 미러 + 진입시장 도출 출처 스냅샷**이다. 기회 pin과 다른 버전을 독립적으로 고정하는 경로는 v1에 없다. 레거시/수동 상태 등으로 미러가 정본 pin과 다르면 자동으로 한쪽을 고르지 않고 `inconsistent=true`로 표시하며, 동기화(쓰기 트랜잭션) 또는 재기준화(D-6)가 정렬한다.

### D-3 — 정본 pin 미러 동기화와 자동 팔로우 동결

1. **단일 정본 + 미러 불변식**: `opportunity.sizing_version_id`가 S2~S8의 유일한 정본 pin이고, `entry_market.sizing_version_id`는 그 **동기화된 미러 + 진입시장 도출 출처 스냅샷**이다(독립 pin 아님). `entry_market` 행이 존재하면 `entry_market.sizing_version_id = opportunity.sizing_version_id`를 쓰기 트랜잭션에서 함께 보장한다. 적용 지점: `writeChain`/`writeEntryMarketMeta`/`writeFx`의 INSERT·UPDATE(`entry-market.repository.ts:345-409, 433-489, 503-552`)는 기존 행이면 `UPDATE entry_market SET sizing_version_id = ?`도 수행한다. 기회 정본 pin을 바꾸는 모든 경로(`sizing-link` PUT, `sizing-auto-link` 자동 갱신, 신규 rebase)은 같은 트랜잭션에서 미러를 갱신한다. 기존 데이터에 이미 미러 불일치가 있으면 **자동 수정하지 않고** 읽기 시 `inconsistent=true`로 노출(어느 쪽도 조용히 선택하지 않음)하며, 동기화 쓰기 또는 첫 재기준화(D-6) 때 정렬한다.
2. **자동 팔로우 동결 트리거(구조 동결)**: 다음 중 하나라도 존재하면 `refreshAutoSizingLinks`는 그 기회를 더 이상 이동시키지 않는다(감사 `opportunity_sizing_link.freeze`, target `<id>#sizing-link@structural:<reason>`, 최초 1회).
   - `entry_market_step` 행 또는 `entry_market` 레코드(도출 사슬·진입시장 입력) 존재
   - `route_decision` 행 존재
   - `brownfield_target` 행 존재
   - `gate_decision` 행 존재(기회 또는 프로젝트)
   - `md_project.source_opportunity_id = 기회` 프로젝트 존재
   - `business_case_model`이 프로젝트를 통해 기회에 연결됨
   - `opportunity_sketch_version` 행 존재(스케치 생성 후 고정된 스케치의 근거 보호)
3. **provenance**: `sizingLinkProvenance` 반환형을 `"auto" | "manual" | "frozen_structural" | "none"`로 확장한다(마지막 감사가 `opportunity_sizing_link.freeze`면 구조 동결). 수동 쓰기(`manual`)는 기존대로 영구 동결. 구조 동결 상태에서 새 버전이 완료되면 자동으로 옮기지 않고 stale 힌트만 띄운다.
4. **동결 이후 사람의 고정 변경**(sizing-link PUT 또는 rebase)은 허용하지만, 확정 산출물은 각자의 스냅샷(D-4) 때문에 조용히 바뀌지 않는다. 정본 pin이 바뀌면 같은 트랜잭션에서 `entry_market` 미러도 갱신하고, 진입시장 도출 스냅샷은 자동으로 다시 계산하지 않는다 — 도출 stale 표시 후 사람의 명시적 재도출(D-6) 전까지 새 S8 케이스 생성을 막는다. stale/diff(D-5)로 노출되고 재계산은 명시적 행동(D-6)으로만 한다.

### D-4 — 기준선 스냅샷 (마이그레이션 0219, additive)

`db/migrations/0219_s1_reference_baseline.sql` (가역, nullable 추가 + append-only 테이블 1개 + 인덱스):

```sql
-- @reversible: true
-- ROLLBACK-SQL-BEGIN
--   DROP TRIGGER trg_gdsr_no_update; DROP TRIGGER trg_gdsr_no_delete;
--   DROP INDEX idx_gdsr_version; DROP INDEX idx_bcm_s1_version;
--   DROP INDEX idx_bft_s1_version; DROP INDEX idx_rd_s1_version;
--   DROP TABLE gate_decision_s1_reference;
--   ALTER TABLE gate_brief_record DROP COLUMN s1_reference_json;
--   ALTER TABLE opportunity_sketch_version DROP COLUMN s1_sizing_version_id;
--   ALTER TABLE business_case_model DROP COLUMN entry_market_derivation_json;
--   ALTER TABLE business_case_model DROP COLUMN entry_market_derivation_hash;
--   ALTER TABLE business_case_model DROP COLUMN s1_sizing_version_id;
--   ALTER TABLE brownfield_target DROP COLUMN s1_sizing_version_id;
--   ALTER TABLE route_decision DROP COLUMN s1_sizing_version_id;
-- ROLLBACK-SQL-END

ALTER TABLE route_decision ADD COLUMN s1_sizing_version_id TEXT REFERENCES market_sizing_version(id);
ALTER TABLE brownfield_target ADD COLUMN s1_sizing_version_id TEXT REFERENCES market_sizing_version(id);
ALTER TABLE business_case_model ADD COLUMN s1_sizing_version_id TEXT REFERENCES market_sizing_version(id);
-- 진입시장 도출 스냅샷 참조: 정본 기회 pin에서 파생된 도출 사슬의 해시와 스냅샷(도출 버전·스코프·스텝 요약).
ALTER TABLE business_case_model ADD COLUMN entry_market_derivation_hash TEXT;
ALTER TABLE business_case_model ADD COLUMN entry_market_derivation_json TEXT
  CHECK (entry_market_derivation_json IS NULL OR json_valid(entry_market_derivation_json) = 1);
ALTER TABLE opportunity_sketch_version ADD COLUMN s1_sizing_version_id TEXT REFERENCES market_sizing_version(id);
ALTER TABLE gate_brief_record ADD COLUMN s1_reference_json TEXT
  CHECK (s1_reference_json IS NULL OR json_valid(s1_reference_json) = 1);

CREATE TABLE gate_decision_s1_reference (
  decision_id TEXT PRIMARY KEY NOT NULL REFERENCES gate_decision(id),
  s1_sizing_version_id TEXT REFERENCES market_sizing_version(id),
  resolution TEXT NOT NULL CHECK (resolution IN
    ('artifact_pin','opportunity_pin','entry_market_mirror','derived_latest','name_fallback','unset')),
  artifact_pins_json TEXT CHECK (artifact_pins_json IS NULL OR json_valid(artifact_pins_json) = 1),
  latest_sizing_version_id TEXT REFERENCES market_sizing_version(id),
  stale INTEGER NOT NULL DEFAULT 0 CHECK (stale IN (0,1)),
  stale_acknowledged INTEGER NOT NULL DEFAULT 0 CHECK (stale_acknowledged IN (0,1)),
  stale_ack_reason TEXT,
  recorded_by TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  CHECK (stale = 0 OR stale_acknowledged = 1),
  CHECK (stale_acknowledged = 0 OR (stale_ack_reason IS NOT NULL AND length(trim(stale_ack_reason)) > 0))
);
CREATE TRIGGER trg_gdsr_no_update BEFORE UPDATE ON gate_decision_s1_reference
BEGIN SELECT RAISE(ABORT, 'gate_decision_s1_reference is append-only (design 2026-12-15-s2-s1-version-linkage-design)'); END;
CREATE TRIGGER trg_gdsr_no_delete BEFORE DELETE ON gate_decision_s1_reference
BEGIN SELECT RAISE(ABORT, 'gate_decision_s1_reference is append-only (design 2026-12-15-s2-s1-version-linkage-design)'); END;
CREATE INDEX idx_rd_s1_version ON route_decision(s1_sizing_version_id);
CREATE INDEX idx_bft_s1_version ON brownfield_target(s1_sizing_version_id);
CREATE INDEX idx_bcm_s1_version ON business_case_model(s1_sizing_version_id);
CREATE INDEX idx_gdsr_version ON gate_decision_s1_reference(s1_sizing_version_id);
```

스냅샷 기록 시점:
- `route_decision`: S4 최종 결정 INSERT 시(`api/opportunities/[id]/route-decision/route.ts:223`) 해석된 기회 고정 버전을 기록. draft는 기록하지 않는다(또는 최종 시 덮지 않음).
- `brownfield_target`: 타깃 생성/제안 채택 시(`api/brownfield/[oppId]/targets/route.ts`, target-proposals) 그 시점의 유니버스 해석 버전 기록.
- `opportunity_sketch_version`: 스케치 버전 INSERT 시(`api/opportunities/[id]/sketch/route.ts:197`) 프롬프트에 실제 주입한 S1 버전 기록.
- `business_case_model`: S8 케이스 생성 시(`business-case-generator.ts` 모델 INSERT) 정본 기회 pin을 `s1_sizing_version_id`에, 그 버전에서 파생된 진입시장 도출 스냅샷을 `entry_market_derivation_hash`(기존 `derivationHash(steps)` 값)와 `entry_market_derivation_json`(`{derivation_version, s1_sizing_version_id, scope: {market_geography, segment_axis, target_scope}, steps_count, steps_hash, derived_at, resolution}`)에 기록한다. `inputs_json`(2843)의 jobSpec에도 `s1_reference: {version_id, analysis_id, version_no, resolution}`와 `entry_market_derivation: {hash, derivation_version, scope}`를 넣어 재현 계약을 강화한다. `entry_market_derivation_hash`/`json`은 nullable — 진입시장 도출 없이 S1 앵커를 직접 쓰는 케이스는 `NULL`(레거시·도출 없음으로 정직 표시). 채택은 기존 `process_run s8_case_adopt`(`lib/business-case.ts:116`) 그대로.
- `gate_decision_s1_reference`: 게이트 판정 기록 트랜잭션에서 결정 1행당 1행 INSERT. 프로젝트 게이트는 `source_opportunity_id`의 기회 pin 기준 + 채택 BC 스냅샷(기회 pin + 진입시장 도출 해시)을 `artifact_pins_json`에.
- `gate_brief_record.s1_reference_json`: 브리프 생성 시 LLM에 실제 주입한 S1 참조(버전 id·해석·매니페스트 요약)를 INSERT 컬럼에 기록.
- `entry_market.sizing_version_id`: 기존 컬럼 = 정본 기회 pin의 동기화된 미러이자 진입시장 도출 출처 스냅샷(D-3). 추가 컬럼 없음.
- **최소 필수 집합**을 넘는 S2 저장 점수(`opportunity.attractiveness_score`, `factors_json`)는 v1에서 스냅샷 컬럼을 추가하지 않는다 — 산출물을 읽을 때 고정을 재해석하고, 값 자체의 레거시 여부는 D-8로 표시한다. 필요 시 Phase 3 후속(비목표).

### D-5 — 변경 감지·staleness·영향 diff (compute-on-read)

- **순수 diff 계약**: `compareS1Versions(oldRef, newRef)`는 두 버전 payload와 메타에서 아래를 비교해 `S1ImpactDiff`를 만든다.
  - `version_id`, `analysis_id`, `version_no`
  - `anchor_total_usd_b` (이전→이후, 델타·델타%)
  - `cagr_pct` (`matrix.consistency.bottomUpCagr`, basis 포함)
  - `market_geography` (분석/페이로드: `domestic`|`global`|미선언)
  - `confidence_grade`(`data_confidence_grade`), `chain_hops`
  - `unit_basis`, `segment_axis`(권역·세그먼트 코드 집합 변화)
  - `material: boolean` — 위 값 중 하나라도 다르면 true. 버전 id만 다르고 수치·범위·등급이 동일하면 `material=false`(그래도 `stale=true`: 기준선은 옛 버전).
- **stale 판정**: 산출물 기준선 `pinned`와 "같은 산업의 최신 완료"(`latestCompletedS1`)가 다르면 `stale=true`. `pinned`가 없는 레거시 행은 `legacy=true`(stale 계산하지 않음, D-8). 기회 pin이 최신보다 오래된 경우도 동일 정의. **S8 사업성은 두 축을 모두 검사한다**: (a) 기회 pin 변경(새 S1 완료 버전) (b) 진입시장 도출 staleness — 저장된 `entry_market_derivation_hash`/`json`(해시·스코프·도출 버전)이 현재 정본 기회 pin에서 재계산한 도출(또는 현재 `entry_market` 미러/도출 사슬)과 다르면 `derivation_stale=true`(예: pin 재기준화 후 미재도출, 범위 `market_geography`/세그먼트 축 변경, 도출 스텝 변경). 둘 중 하나라도 참이면 S8 응답의 `s1_reference.stale=true`(사유 플래그 분리 노출). 미러 `entry_market.sizing_version_id` 자체가 정본 pin과 다르면 `consistent=false`(D-3)로 별도 표시.
- **영향 받는 집합**: 버전 id를 참조하는 컬럼·테이블을 역조회한다 — `opportunity.sizing_version_id`, `entry_market.sizing_version_id`, `route_decision.s1_sizing_version_id`, `brownfield_target.s1_sizing_version_id`, `business_case_model.s1_sizing_version_id`, `opportunity_sketch_version.s1_sizing_version_id`, `gate_decision_s1_reference.s1_sizing_version_id`. 인덱스로 조회. 만료·보관 행 여부(archived)는 응답에 구분 플래그로 담는다.
- **노출 계약**:
  - 새 읽기 라우트 `GET /api/opportunities/[id]/s1-reference` → `{ opportunity_pin, entry_market_mirror, consistent, latest, stale, derivation_stale, impact_diff, affected: [{kind, id, s1_sizing_version_id, entry_market_derivation_hash, stale, derivation_stale, material}], legacy }` (인증: read). `entry_market_mirror`는 정본의 미러 상태 표시이며 독립 기준선이 아니다.
  - 기존 응답 확장(파괴적 변경 없음): `GET .../sizing-link`에 `stale_detail`·`impact_diff` 추가, `GET /api/opportunities/[id]/gate-brief`와 프로젝트 `business-case`, `brownfield/[oppId]/targets`, `route-decision`, `ic-package` 응답에 `s1_reference` 요약 추가.
- **계산 비용**: 조회는 기회 1건 기준 소수 쿼리와 payload JSON 파싱 2~3건으로 제한한다. 목록 화면에서 대량 필요하면 Phase 3에 배치/캐시를 검토하되 v1은 읽기 시점 계산으로 단순화한다(저장 알림의 stale 위험 회피).

### D-6 — 명시적 재기준화(rebase) 워크플로

- **라우트**: `POST /api/opportunities/[id]/s1-rebase` (body `{ target_version_id?: string }`).
  - 사람 전용: `humanOnlyDenied` + `requireBusinessActor(ctx, "write")`, `HUMAN_ONLY_ROUTES` 등록(기존 sizing-link PUT 선례 `sizing-link/route.ts:99-102`). 에이전트·MCP 호출은 403.
  - 검증: `target_version_id`가 없으면 최신 완료, 있으면 그 버전이 존재·완료이고 기회 산업 소속인지 확인(아니면 400/409, 조용히 무시 금지). 이미 고정과 같으면 멱등 no-op(감사 없음).
  - 단일 트랜잭션: `opportunity.sizing_analysis_id/sizing_version_id`(정본 pin) 갱신 + `entry_market.sizing_version_id` 미러 동기화(행 있으면) + 감사 `opportunity_sizing_link.rebase` (`target: <id>#sizing-link@rebase`, payload에 old/new version id·analysis id·해석·diff 요약·진입시장 도출 stale 여부). 감사 API가 payload를 지원하지 않으면 감사 target 문자열과 별도 `gate_decision_s1_reference`가 아닌 audit 목록으로 남기는 기존 `appendAudit` 계약을 따른다(구현 시 `appendAudit` 시그니처 확인). 진입시장 도출 스냅샷은 rebase가 자동으로 다시 계산·덮어쓰지 않는다 — pin/범위가 어긋나면 stale로 표시만 한다.
  - 응답: `{ link, reference, impact_diff, derivation_stale, affected, next_steps }` — `next_steps`는 "진입시장 도출 명시적 재도출·확인(새 pin 기준)", "그 후 S8 사업성 새 케이스 생성 → 사람의 재채택", "기존 채택 BC는 불변·stale 표시", "필요 시 라우트 결정 재기록(새 행)"을 순서대로 안내한다.
- **확정 산출물 불변**: rebase는 `route_decision`, `brownfield_target`, `business_case_model`, `opportunity_sketch_version`, `gate_decision` 및 그 스냅샷을 **UPDATE하지 않는다**. 이들은 자기 스냅샷 기준선을 유지하므로 stale=true로 남고, 사람이 각 단계에서 새 행/새 버전을 만든다(스케치는 기존 `force` 재생성이 새 `opportunity_sketch_version` 행, 타깃 재생성은 새 행 또는 새 평가, S8은 새 `business_case_model` 생성→기존 adopt 라우트로 재채택, 게이트는 새 `gate_decision` 행).
- **진입시장 사슬**: 기존 단계(factor·source)는 유지한다(곱 비율은 버전 독립적). 앵커만 새 버전 1차년도 값으로 재계산되며, `entry_market_step.market_geography`가 옛 버전 범위로 저장돼 있어 새 버전 범위와 다르면 stale/diff에 "범위 변경" 경고를 표시한다(자동 덮어쓰기·자동 재도출 없음). 사람이 도출 단계를 명시적으로 저장·확인할 때 새 범위 스냅샷이 기록된다(기존 `writeChain` 동작 + 감사).
- **재도출 전 새 S8 케이스 생성 차단**: 정본 pin이 바뀐 경로(rebase 또는 수동 고정 변경)에서 진입시장 도출이 있으면, 그 도출을 새 pin 기준으로 사람이 명시적으로 재도출·확인하기 전까지 **새 `business_case_model` 생성은 409 `entry_market_derivation_stale`로 차단**한다. 조용한 재도출(서버가 도출 스냅샷을 자동 갱신)은 금지한다. 진입시장 도출이 없는 기회(도출 없이 S1 앵커 직접 사용)는 해당 없음. 기존 채택 BC는 이 차단과 무관하게 불변(덮어쓰기 없음).
- **S8 재계산·재채택**: 재기준화 + 명시적 진입시장 재도출·확인 후 사업성 화면에서 "최신 S1으로 새 사업성 케이스 생성"을 실행하면 새 `business_case_model` 행(새 정본 pin + 새 진입시장 도출 스냅샷 포함)이 만들어지고, 기존 채택은 사람이 `POST /api/projects/[id]/business-case/adopt`로 다시 채택하기 전까지 유지·stale 표시된다. 자동 재채택 없음(경계 #2).
- **감사·권한**: 기존 `opportunity_sizing_link.write`(수동 고정)와 별도 `rebase` 감사로 구분한다.

### D-7 — 게이트 판정 가드

- 판정 기록 시(`api/opportunities/[id]/gate-decisions/route.ts`, `api/projects/[id]/gate-decisions/route.ts`, `recordGateDecisionRow` 경로):
  1. 그 게이트 매니페스트가 읽는 산출물 기준선과 기회/프로젝트의 해석 버전을 모아 `gate_decision_s1_reference` 후보를 만든다.
  2. 그 기준선 중 어느 것이든 `latestCompletedS1`보다 오래되고 물질적 diff가 있으면 `stale=true`.
  3. 요청 본문에 `s1_stale_acknowledgement: { reason: string }`(비어 있지 않음)가 있으면 확인으로 기록하고 진행. 없으면 **409 `s1_stale_ack_required`** 로 차단하고 응답에 `impact_diff`·`affected`·최신 버전 정보를 담는다. UI는 경고 모달(기존 `useConfirm`/`ConfirmDialog`, ADR-0082)로 사유를 받는다.
  4. 레거시(기준선 미기록)만 있는 경우 또는 최신과 동일하면 차단하지 않는다. `stale=false`면 확인 불필요.
  5. 프로젝트 게이트는 `md_project.source_opportunity_id` 기회의 정본 pin과 채택된 BC 스냅샷(정본 pin + 진입시장 도출 해시/스코프/도출 버전)을 함께 본다. 채택 BC의 pin 또는 진입시장 도출 스냅샷이 현재 정본과 어긋나면 stale(도출 stale 사유 별도 표기).
- 판정 스냅샷 해시(`gate-snapshot.ts`)는 **건드리지 않는다**(별도 테이블 기록; 기존 해시 검증·ADR-0186 계약 유지). 브리프 기록(`gate_brief_record.s1_reference_json`)은 브리프가 실제 읽은 참조를 남긴다.
- **강도 결정**: Phase 2는 경고+확인 필수(차단은 확인 누락에만). 기존 레거시 워크플로를 막지 않는다. soak 후 강제 정책은 별도 결정(미해결 질문 Q3).

### D-8 — 레거시 행·호환

- 기존 산출물 행의 새 컬럼은 `NULL`로 시작한다. **백필·추정하지 않는다**(당시 어떤 버전을 읽었는지 기록이 없으므로 지어내면 거짓 감사가 된다).
- 읽기 규칙: 스냅샷이 `NULL`이면 `legacy=true`, UI 라벨 "S1 기준선 미기록(레거시)". 현재 기회 고정은 "참고: 현재 연결 vN"으로 분리 표시하고 stale 판정은 하지 않는다(판정은 "미기록"으로만).
- 기존 `entry_market` 미러 불일치(F5)는 `inconsistent=true`로 노출(정본 pin을 기준선으로 표시하되 어느 쪽도 조용히 선택하지 않음), 자동 수정 금지, 동기화 쓰기 또는 첫 재기준화에서 정렬.
- 마이그레이션은 nullable 컬럼과 새 테이블·인덱스만 추가한다. `PRAGMA foreign_key_check` 통과, 기존 행 무변경. 롤백은 `ROLLBACK-SQL-BEGIN` 블록대로(트리거·인덱스·테이블·컬럼 제거).

### D-9 — 전파·알림 재사용 판단

- `market_sizing_propagation`(0208)은 "산업 B가 자기 S1을 다시 봐야 한다"는 산업↔산업 정합 알림이고, `market_sizing_propagation_batch`(0209)는 그 일괄 재실행 기록이다. 기회→산출물 stale은 소비자·산출물 축이 달라 스키마를 억지 확장하지 않는다.
- v1: 저장 알림 없음. 모든 stale/impact는 D-5의 compute-on-read. 장점: 새 버전 완료 시 훅 실패로 알림이 누락되거나 낡는 문제가 없고, 감사는 기존 버전 append-only가 보장. 단점: 목록 대량 조회 비용 — Phase 1 범위 밖 화면은 개별 조회만 하고, 필요하면 Phase 3에 인덱스 기반 배치나 별도 `s1_stale_notice` 테이블을 검토한다(비목표로 명시).

### D-10 — 브라운필드/그린필드 특성

- **브라운필드(S6·S7)**: S6 유니버스·타깃 제안은 기회 산업 pin을 읽고(`brownfield-universe.ts`, `resolveS1Reference industry_market`), 타깃 행 생성 시 그 정본 pin을 스냅샷한다. S7 평가·eval-draft 및 `target_screening` 게이트 브리프는 타깃 스냅샷(없으면 기회 pin 폴백)을 일관되게 읽는다 — 모두 같은 기회 pin 기준선이다. S1 재분석/수정은 타깃·평가·판정을 바꾸지 않고 stale로만 표시한다.
- **그린필드(S5·S8)**: S5 투자계획은 S1 수치를 직접 계산하지 않으므로 S1 기준선 스냅샷 대상이 아니다(S8 jobSpec의 S5 참조는 기존 s5 pin이 담당). S5 화면에 S1/시장 맥락을 표시하는 부분은 기회 pin을 읽는다. S8 사업성은 브라운필드와 동일하게 기회 pin을 정본 기준선으로 삼아, 생성 시 기회 pin + 그 버전에서 파생된 진입시장 도출 스냅샷(해시·스코프·도출 버전)을 함께 스냅샷한다. 재기준화 후에는 명시적 진입시장 재도출·확인 전까지 새 S8 케이스 생성이 차단된다(D-6). S1 재분석·수정은 채택된 사업성(`s8_case_adopt`)을 절대 바꾸지 않는다 — stale 배너 + 명시적 새 케이스 생성 + 재채택 경로만 제공.
- **공통**: 브라운필드·그린필드 모두 S5~S8의 기준선은 기회 산업 pin 하나다(독립 대상시장 pin 없음). 프로젝트는 `source_opportunity_id`를 통해 기회 pin을 참조하지만, 채택 BC가 있으면 BC 스냅샷(기회 pin + 진입시장 도출 스냅샷)이 S8·IC의 정본이다.

### D-11 — UI·i18n·접근성·미리보기 검증

- **공용 컴포넌트** `app/web-next/components/S1ReferenceBanner.tsx` (client):
  - 상태: `current`(정본 pin = 최신, 조용한 칩 "S1 vN 기준"), `stale`(경고 배너: "S1 최신 vM이 완료되었습니다 — 이 화면은 vN 기준입니다" + diff 요약 목록: 기준 규모·CAGR·시장 범위·신뢰도·발행 버전), `derivation_stale`(S8 전용: 같은 pin이라도 진입시장 도출이 현재 정본과 어긋남 — "진입시장 도출 재확인 필요", 재도출 링크·생성 차단 사유 표시), `inconsistent`(정본 기회 pin ≠ 진입시장 미러 경고), `legacy`(중립 정보 "S1 기준선 미기록(레거시)"), `unset`.
  - stale 배너에 버튼 **"최신 S1 버전으로 재기준화"**(rebase 가능한 화면: S2 링크·진입시장 도출) 또는 안내 링크(다른 화면은 "S2에서 재기준화" 링크). 클릭 시 확인 모달(`useConfirm`/`ConfirmDialog`), 사유는 게이트 판정·S8 재계산에서 필수. 도출 stale 시 S8 화면은 "진입시장 도출 재도출·확인"(S2 도출 화면 링크)을 안내하고 새 케이스 생성 버튼을 비활성화한다.
  - 표면: S2 기회 링크 카드/`EntryMarketFlow`(기존 "더 최신 S1 버전 있음" 문구 흡수), S3 시너지·S4 라우트 결정 헤더(`components/stages/route-decision`), S6/S7 `BrownfieldStage`/`LonglistSection`/`ShortlistSection`, S8 `BusinessCaseStage`·채택 카드, `GateDecisionPanel`(판정 전 경고+사유 입력), 프로젝트 IC 패키지 화면.
- **i18n**: `locales/ko.json`·`en.json`에 `s1Reference.*` 키를 동일 집합으로 추가 — `staleTitle`, `staleBody`, `baseLabel`, `latestLabel`, `diffAnchor`, `diffCagr`, `diffGeography`, `diffConfidence`, `diffVersion`, `rebaseButton`, `rebaseConfirmTitle`, `rebaseConfirmBody`, `rebaseReasonLabel`, `rebaseSuccess`, `legacyLabel`, `inconsistentLabel`, `derivedLatestLabel`, `derivationStaleTitle`, `derivationStaleBody`, `rederiveEntryMarket`, `gateStaleAckTitle`, `gateStaleAckReason`, `gateStaleAckRequired`, `generateNewCase`, `readopt`. 서버 오류 코드 `errors.codes.s1_stale_ack_required`, `errors.codes.entry_market_derivation_stale`도 추가. 기존 키(`entry_market_flow`·`stages.opportunities` 등)와 중복 정의 금지.
- **접근성 (WCAG 2.1 AA)**:
  - 배너는 상태 알림으로 `role="status"`(stale 변경 감지 시), 차단 오류는 `role="alert"`; 색만으로 상태를 전달하지 않고 텍스트 라벨("오래된 기준선")을 병기.
  - 재기준화·게이트 확인 모달: 제목 `aria-labelledby`, 설명 `aria-describedby`, 사유 `<textarea>`에 명시적 `<label htmlFor>`, `aria-required="true"`, 빈 사유 시 제출 비활성 + 인라인 이유 텍스트, 오류는 `aria-invalid`와 텍스트, 포커스 트랩·Escape·포커스 복귀(기존 `useConfirm` 패턴).
  - 키보드 전용 경로(Tab/Shift+Tab/Enter/Escape)로 stale 확인→재기준화→완료 알림 도달 가능. 390px에서 diff 목록·버튼 줄바꿈(가로 스크롤 없음). 대비는 기존 토큰 사용.
- **Preview Verification (ADR-0070)** — 구현 PR에 증거 첨부:
  1. ko/en 각각: S1 v13 고정 기회에 v14 완료 후 S2·S4·S6·S8·게이트 브리프에서 stale 배너·diff 표시 스크린샷.
  2. 재기준화 확인 모달 → 사유 입력(게이트) → 감사 `opportunity_sizing_link.rebase`·`gate_decision_s1_reference` 행 확인.
  3. 레거시(기준선 NULL) 산출물의 "미기록(레거시)" 표시와 기회 고정 "참고" 분리 표시.
  4. 브라운필드: S6 타깃 기준선 스냅샷·S7·`target_screening` 게이트 경고. 그린필드/브라운필드 공통 S8: 채택된 케이스가 S1 재분석 후에도 불변, 재기준화 후 진입시장 도출 stale 배너·새 케이스 생성 차단(409 `entry_market_derivation_stale`), 명시적 재도출·확인 → 새 케이스 생성 → 재채택 흐름. `entry_market` 미러 불일치 `inconsistent` 표시.
  5. 390px·1440px 폭, 키보드-only 경로, axe 검사 심각·치명 0건.

### D-12 — 단계화·비목표·롤백

- **Phase 1 — 해석기 통일 + 기준선 스냅샷 + stale/diff (읽기 중심)**
- **Phase 2 — 명시적 재기준화 + 진입시장 명시적 재도출·확인 + 게이트 경고/확인 + S8 새 케이스·재채택 경로**
- **Phase 3 — (선택) 알림 저장·운영 도구·성능**
- **비목표**: S1 버전 자체의 수정·삭제(append-only 유지), 기존 레거시 행의 기준선 백필·날조, 자동 재기준화·자동 재채택·자동 게이트 재판정·자동 진입시장 재도출, `gate_decision_snapshot` 해시 스키마 변경, `market_sizing_propagation` 스키마 확장, S2 저장 점수(`attractiveness_score`/`factors_json`)의 버전별 이력화, S5 투자계획의 S1 스냅샷, `entry_market.sizing_version_id`의 독립 pin 경로.
- **롤백**: 0219는 가역 SQL 블록 제공. Phase 1 코드를 롤백해도 추가 컬럼/테이블은 무해(기존 코드 무시). Phase 2 라우트 비활성화는 신규 호출 차단만 하며 감사·기준선 기록은 남는다(append-only 증거).

---

## 3. 파일 변경 목록 (단계별, 실제 경로)

### Phase 1 — 해석기 통일·스냅샷·stale/diff

| 파일 | 변경 |
|---|---|
| `db/migrations/0219_s1_reference_baseline.sql` (신규) | D-4 DDL, 가역 블록·pre/post 훅 주석(0214 형식) |
| `app/web-next/lib/s1-reference.ts` (신규) | `resolveS1Reference`, `latestCompletedS1`, `s1Staleness`, `compareS1Versions` (순수 경계 + DB 해석) |
| `app/web-next/lib/sizing-auto-link.ts` | 최신 정의를 `latestCompletedS1`로 위임, 구조 동결 트리거 검사·감사 `opportunity_sizing_link.freeze`, `sizingLinkProvenance` 확장, 기회 고정 변경 시 `entry_market` 미러 동기화 |
| `db/repositories/entry-market.repository.ts` | 기존 행 쓰기 시 `entry_market.sizing_version_id` 미러 갱신, 해석 시 `inconsistent` 판정 노출, `resolveDerivedEntryMarket`은 정본 기회 pin(`subject_market`) 해석기 경유(미러·도출 스냅샷 검증), 도출 스냅샷 조회 함수 추가 |
| `app/web-next/lib/gate-brief.ts` | `resolveS1MarketRow` 제거 → `resolveS1Reference(industry_market)`; `buildSubjectMarketContext` 기준선 일치; `s1Summary`에 버전 라벨 표시 |
| `app/web-next/lib/track-advisory.ts` | 고정 기반 해석기로 교체(최신 직접 쿼리 제거) |
| `app/web-next/lib/brownfield-universe.ts` | 공용 해석기 래퍼로 축소, `S1Resolution` 라벨·`pinDiscarded` 계약 유지 |
| `app/web-next/lib/opportunity-factors.ts` | 최신 쿼리 → 해석기 |
| `app/web-next/lib/synergy-pipeline.ts`, `app/web-next/lib/synergy-rescore.ts` | 분석별 MAX(version_no) 쿼리 → 기회 고정 해석기 |
| `app/web-next/app/api/opportunities/[id]/attractiveness-recommendation/route.ts`, `route-recommendation/route.ts`, `route-advisory/route.ts`, `sketch/route.ts`, `discover/route.ts` | 최신 직접 쿼리 → 해석기 (`discover`는 `derived_latest` 라벨) |
| `app/web-next/app/api/opportunities/[id]/sizing-link/route.ts` | `newer_version_available` 유지 + `stale_detail`·`impact_diff`·`link_provenance` 확장; PUT 시 미러 동기화 |
| `app/web-next/app/api/opportunities/[id]/s1-reference/route.ts` (신규) | D-5 읽기 계약 |
| `app/web-next/app/api/opportunities/[id]/route-decision/route.ts`, `route-decision/draft/route.ts` | 최종 결정 INSERT에 `s1_sizing_version_id` 기록 |
| `app/web-next/app/api/brownfield/[oppId]/targets/route.ts`, `target-proposals/route.ts` | 타깃 생성 시 `s1_sizing_version_id` 기록 |
| `app/web-next/app/api/opportunities/[id]/sketch/route.ts` | 스케치 버전 INSERT에 `s1_sizing_version_id` 기록 |
| `app/web-next/lib/business-case-generator.ts` | `business_case_model.s1_sizing_version_id`(정본 기회 pin) + `entry_market_derivation_hash/json` 기록, jobSpec에 `s1_reference`·`entry_market_derivation` 추가; 진입시장 도출 stale 시 새 케이스 생성 차단 |
| `app/web-next/app/api/opportunities/[id]/gate-brief/route.ts`, `app/api/projects/[id]/gate-brief/route.ts` | 브리프가 읽은 S1 참조를 `gate_brief_record.s1_reference_json`에 기록·응답에 포함 |
| `app/web-next/app/api/opportunities/[id]/gate-decisions/route.ts`, `app/api/projects/[id]/gate-decisions/route.ts`, `app/web-next/lib/gate-decision-contract.ts` | 판정 트랜잭션에 `gate_decision_s1_reference` 기록(Phase 1은 기록만, 차단은 Phase 2) |
| `app/web-next/lib/process-flow.ts` | S1 완료 판정(최신)은 유지, S2 완료 판정은 동결 상태 책임 명확화(변경 최소) |
| `app/web-next/components/S1ReferenceBanner.tsx` (신규), `components/EntryMarketFlow.tsx`, `components/GateDecisionPanel.tsx`, `components/stages/BusinessCaseStage.tsx` | 상태 칩·stale 배너·diff 목록(Phase 1 읽기 전용) |
| `app/web-next/locales/ko.json`, `app/web-next/locales/en.json` | `s1Reference.*` ko/en 키 추가 |
| `tests/unit/s1-reference.test.ts`, `tests/unit/s1-reference-consumers.test.ts`, `tests/unit/s1-reference-snapshot.test.ts`, `tests/unit/s1-reference-ui.test.ts` (신규) | §4 테스트 계획 |

### Phase 2 — 재기준화·게이트 가드·S8 재계산

| 파일 | 변경 |
|---|---|
| `app/web-next/app/api/opportunities/[id]/s1-rebase/route.ts` (신규) | D-6 사람 전용 라우트, `HUMAN_ONLY_ROUTES` 등록, 감사 `opportunity_sizing_link.rebase`, 정본 pin+미러 동기화, 진입시장 도출 stale 표시(자동 재도출 금지) |
| `app/web-next/app/api/opportunities/[id]/gate-decisions/route.ts`, `app/api/projects/[id]/gate-decisions/route.ts`, `app/web-next/lib/gate-decision-contract.ts` | stale 감지 시 409 `s1_stale_ack_required` + `s1_stale_acknowledgement.reason` 저장, 응답에 diff 포함 |
| `app/web-next/lib/business-case.ts`, `app/api/projects/[id]/business-case/generate/route.ts`, `app/api/projects/[id]/business-case/adopt/route.ts` | 진입시장 도출 재도출·확인 전까지 새 모델 행 생성 차단(409 `entry_market_derivation_stale`), 기존 채택 행 불변, 기준선·도출 스냅샷 기록, 재채택 흐름·stale 응답 노출 |
| `app/web-next/app/api/projects/[id]/ic-package/route.ts` | 채택 BC 기준선·stale 요약 포함 |
| `app/web-next/components/S1ReferenceBanner.tsx` | "최신 S1 버전으로 재기준화" 버튼·확인 모달·결과 알림(사람 전용) |
| `app/web-next/components/GateDecisionPanel.tsx` | 사유 입력 모달·경고 표시·409 처리 |
| `app/web-next/components/stages/route-decision/*`, `components/stages/brownfield/BrownfieldStage.tsx`, `LonglistSection.tsx`, `ShortlistSection.tsx`, `components/stages/BusinessCaseStage.tsx` | 헤더/카드에 배너·기준선 라벨·재계산 링크 배치 |
| `app/web-next/locales/ko.json`, `en.json` | `gateStaleAck*`, `rebase*`, `derivationStale*`, `rederiveEntryMarket`, `generateNewCase`, `readopt`, `errors.codes.s1_stale_ack_required`, `errors.codes.entry_market_derivation_stale` |
| `tests/unit/s1-rebase-route.test.ts`, `tests/unit/s1-gate-stale-guard.test.ts`, `tests/unit/s1-reference-rebase-ui.test.ts`, `tests/scenarios/s1-reference-staleness.test.ts` (신규) | §4 |

### Phase 3 — 선택(승인 범위에서 제외 가능)

- `s1_stale_notice` 류 저장 알림·목록/배치(필요 판단 후 별도 설계), 대량 목록용 집계 쿼리/캐시, 강제 차단 정책 soak 결과 반영. 백필 도구는 만들지 않는다(D-8).

---

## 4. 테스트·검증 계획

- **순수 경계 (`tests/unit/s1-reference.test.ts`)**: `latestCompletedS1`이 `created_at DESC, version_no DESC`(새 분석 v1이 옛 분석 v13보다 최신)로 고르는지; 해석 우선순위(artifact pin → 정본 기회 pin → 고정 없음 시 `allowDerivedLatest=false`면 `unset`, true면 `derived_latest`); `subject_market` purpose가 같은 정본 기회 pin을 읽으면서 `entry_market` 미러/도출 스냅샷을 대조하고 미러 불일치 시 `inconsistent=true`로 표시(미러 버전을 정본으로 선택하지 않음)하는지; 미완료 고정 시 `pin_discarded`; `industry_id` 있는 기회에서 명칭 대체가 FK를 가리지 않는지(기존 `$38.66B` vs `$39.88B` 회귀); `compareS1Versions`가 앵커·CAGR·지리·신뢰도·단위·축 변화를 각각 감지하고 동일 수치 버전 변경은 `material=false`.
- **소비자 회귀 (`s1-reference-consumers.test.ts`)**: 정본 기회 pin v13·산업 최신 v14인 DB 픽스처에서 `gate-brief.s1Summary`·`computeTrackAdvisory`·attractiveness/route/sketch/opportunity-factors/synergy가 **v13 숫자**를 쓰는지(v14 금지). `brownfield-universe.resolveUniverseS1` 동치. `discover`는 `derived_latest` 라벨. S8(`caseInputsForProject`/`caseInputsForTarget`)이 정본 기회 pin v13과 그 도출 스냅샷을 쓰는지(독립 `entry_market.sizing_version_id` 분기 없음), S5 맥락 소비자도 같은 pin을 쓰는지.
- **스냅샷 (`s1-reference-snapshot.test.ts`)**: route_decision 최종·brownfield_target 생성·sketch 버전·business_case_model 생성·gate_decision 기록 시 새 컬럼/행에 정본 해석 버전이 기록되는지; business_case_model의 `s1_sizing_version_id` + `entry_market_derivation_hash/json`(해시·스코프·도출 버전)이 함께 기록되는지; 자동 팔로우가 구조 동결(진입시장 행·라우트 결정·타깃·판정·프로젝트·스케치 존재 각각) 뒤 고정을 옮기지 않는지; `entry_market` 미러 동기화·기존 불일치 `inconsistent` 노출; 정본 pin 바꾸는 쓰기 경로(sizing-link PUT·auto-link·rebase)가 같은 트랜잭션에서 미러를 갱신하는지.
- **라우트 (`s1-rebase-route.test.ts`, `s1-gate-stale-guard.test.ts`)**: rebase 사람 전용(에이전트 403), 동일 버전 멱등, 미완료/타 산업 버전 400, 감사 기록, 기존 산출물 행 미변경, 정본 pin+미러 동시 갱신, 도출 stale 표시(자동 재도출 없음), 도출 stale 상태에서 새 S8 케이스 생성 409 차단·명시적 재도출·확인 후 생성 허용; 게이트 판정 stale 시 409·확인 사유 없으면 차단, 사유 있으면 `gate_decision_s1_reference`에 저장, 레거시만 있으면 통과, 채택 BC의 도출 스냅샷 mismatch도 stale로 판정.
- **UI 렌더 (`s1-reference-ui.test.ts`, `s1-reference-rebase-ui.test.ts`)**: ko/en 각 상태(current/stale/derivation_stale/inconsistent/legacy/unset) 렌더, 버튼 라벨·diff 항목, 409 오류 텍스트(`s1_stale_ack_required`, `entry_market_derivation_stale`), `role`/`aria-*` 속성.
- **시나리오 (`tests/scenarios/s1-reference-staleness.test.ts`)**: F2 재현 — 자동 링크 기회에 S8 채택·게이트 판정 후 S1 재분석 완료 → 정본 기회 pin 불변(구조 동결), S8 채택 행 불변, stale/diff 노출; 사람 rebase → 정본 pin·미러 갱신, 진입시장 도출 stale 표시, 기존 산출물 stale 유지, 명시적 재도출·확인 전 새 BC 생성 차단, 재도출 후 새 BC 생성·재채택 → 최신 기준선. F5 재현 — 기존 미러 불일치 fixture에서 `inconsistent=true` 노출, 어느 쪽도 자동 선택·자동 수정하지 않음.
- **검증**: `bun test` 관련 파일, `bun scripts/audit.ts`(또는 프로젝트 QA 명령), migration `PRAGMA foreign_key_check`, 이전 버전 해시 스냅샷 테스트 회귀 없음(0173 계약 유지), ADR-0070 Preview 증거(§2 D-11).

---

## 5. 단계·위험·롤백

| 위험 | 영향 | 완화 |
|---|---|---|
| 소비자 교체로 기존 화면·프롬프트 숫자가 달라짐(고정이 최신과 다를 때) | 의도된 정상화지만 사용자 혼란 | stale 배너·diff로 이유를 표시, 레거시는 종전 최신 해석 유지(D-8) 또는 `derived_latest` 라벨 |
| `entry_market` 미러 동기화가 기존 데이터를 바꿈 | 조용한 변경 우려 | 기존 불일치는 자동 수정 금지, 읽기 노출·재기준화 시 정렬만 |
| 구조 동결이 사용자 기대(자동 최신 유지)와 충돌 | S2 탐색 중 최신 자동 반영 중단 | 동결은 산출물·판정이 생긴 뒤에만; UI에 이유 표시·재기준화 원클릭 |
| 게이트 409가 진행을 막음 | 업무 마찰 | 사유 입력으로 즉시 통과, 레거시 면제, Phase 2는 경고+확인(강제 차단 아님) |
| 재기준화 후 진입시장 재도출 전 새 S8 케이스 차단(409 `entry_market_derivation_stale`) | S8 진행 일시 정지 | 응답·배너에 재도출 링크·사유 명시, 재도출·확인 즉시 해제, 기존 채택 BC는 불변 |
| 읽기 시점 계산 성능 | 목록 지연 | v1은 단건 조회만, Phase 3 배치 검토 |
| 마이그레이션 0219 롤백 | 기준선 기록 손실 | 가역 SQL 제공, append-only 증거는 되돌리지 않음 문서화 |

---

## 6. 미해결 질문 (승인 요청 Q2~Q7, Q1 확정)

1. **Q1 — (확정, 2026-12-15) 기회 pin 단일 통일**: 기회 pin 단일 통일 — `opportunity.sizing_version_id`가 S2~S8의 유일한 정본, `entry_market.sizing_version_id`는 동기화된 미러이자 진입시장 도출 출처 스냅샷. 독립 대상시장 pin 경로는 두지 않는다.
2. **Q2 — 자동 팔로우 구조 동결 트리거 범위**: D-3의 7개 트리거(진입시장 행·라우트 결정·타깃·게이트 판정·프로젝트·사업성·스케치 버전)가 적절한가? 특히 스케치 버전·진입시장 메타 입력만으로도 동결할지.
3. **Q3 — 게이트 가드 강도**: Phase 2는 경고+사유 확인(409), 강제 차단 없음. soak 후 하드 블록으로 전환할지, 아니면 경고만으로 충분한지.
4. **Q4 — 재기준화 시 진입시장 사슬 의미**: 기존 factor 단계를 유지하고 새 앵커로 재계산(현행 계산)하는 것으로 충분한가, 아니면 범위(`market_geography`) 변경 시 사슬 단계 재확인을 별도 강제할지.
5. **Q5 — S2 매력도·요인 저장 점수 버전화**: v1은 저장 점수 스냅샷을 추가하지 않는다(`attractiveness_score`, `factors_json`). 이들도 버전별 이력이 필요한가(Phase 3 후속)?
6. **Q6 — 프로젝트 게이트 기준선**: 프로젝트 게이트(`fs`·`dd`·`entity_ic`·`group_ic`)는 채택 BC 스냅샷(기회 pin + 진입시장 도출 스냅샷)이 정본인데, 채택 전 단계는 `source_opportunity_id`의 정본 기회 pin을 본다. 채택 BC가 없을 때 stale 판단을 면제할지 아니면 기회 pin 기준으로 경고할지.
7. **Q7 — 목록·전파 알림**: v1 compute-on-read로 충분한가, 초기부터 기회 목록 단위 stale 필터/알림이 필요한가(Phase 3 범위 확정).
