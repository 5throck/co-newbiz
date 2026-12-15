---
title: "S1 참조 시점 창(전방 +5·후방 −4)과 레거시 미완성 외부 참조 폐기 — 기준 연도·규모·범위가 없는 참조는 백필하지 않고 폐기 후 재분석한다"
status: implemented (2026-12-15)
lang: ko
lang_reason: source-material
spec: 2026-12-15-s1-reference-horizon-legacy-retirement-design
date: 2026-12-15
last_updated: 2026-12-15
related: docs/decisions/DEC-20261215-03.md, docs/designs/2026-12-14-s1-single-source-pinning-design.md, docs/designs/2026-12-15-s1-new-analysis-geography-value-chain-design.md, app/web-next/lib/market-pinning.ts, app/web-next/lib/market-calibration.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/market-failure.ts, app/web-next/lib/market-waiver.ts, app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts, app/web-next/app/api/market-overview/industry/[industryId]/external-reference/route.ts, app/web-next/app/api/market-overview/route.ts, app/web-next/components/stages/market/useMarketLinking.ts, app/web-next/components/stages/market/LinkCandidatesModal.tsx, app/web-next/components/stages/market/IndustryTable.tsx, app/web-next/components/stages/market/SupersedeReferenceButton.tsx, app/web-next/locales/ko.json, app/web-next/locales/en.json, db/migrations/0213_market_sizing_run_failure.sql, tests/unit/s1-single-source-pinning.test.ts, tests/unit/s1-market-scope.test.ts, tests/unit/s1-pinning-routes.test.ts, tests/unit/s1-s2-ui-render.test.ts
---

# S1 참조 시점 창과 레거시 미완성 외부 참조 폐기

- **Status**: implemented (2026-12-15, DEC-20261215-03; PR #1190 merge `43f46e97`)
- **승인 근거(사용자 2026-12-15)**: "권고대로 해줘" — S1 분석 `데이터센터 비상전원 시험서비스` 재분석이 `reference_incomplete`(2035 vs 2026)로 막히는 문제에 대해 제시된 두 정책(시점 창 전방 +5·후방 −4, 레거시 미완성 참조는 백필하지 않고 폐기)과 원클릭 UI를 승인했다.
- **대상 데이터**: `md_industry.id = 01M9A0YCY8Z61GSJT3Y852R69D`, `market_sizing_analysis.id = 01M9A0YCYACW14794BPY9VCJTG`, 활성 사용자 기록 참조 `mer-6i3x394wmxfpgytz`(DataM Intelligence, `target_year=2035`, `external_size_b=14.73`, `external_cagr_pct=11.0`, `captured_from='user'`, `base_year NULL`, `base_size_b NULL`, `market_geography NULL`).
- **이 설계가 대체하는 결정**: `docs/designs/2026-12-14-s1-single-source-pinning-design.md`의 D-10/H-P10(균일 `|y_P−2026| ≤ 4`년 창)은 이 문서의 D-1로 대체(supersede)된다. 나머지 D-P/D 결정은 유효하다.

| # | 결정 | 한 줄 요지 |
|---|---|---|
| D-1 | 시점 창 분리(전방 +5·후방 −4) | 2026 기준 전방은 최대 +5년(2027~2031), 후방은 최대 −4년(2022~2025), 2026은 무제한. `PERIOD_WINDOW_YEARS = 4`를 `PERIOD_FORWARD_YEARS = 5`·`PERIOD_BACKWARD_YEARS = 4`로 분리하고 `resolveAnchor2026`·H-P10·`deriveReferenceView`가 같은 판정 함수를 쓴다. 사유 코드는 `period_too_far`, 상세는 방향/한도를 밝힌다. |
| D-2 | 미래 전망 연도는 제한하지 않는다 | 시점 창은 **후보의 기준 연도**(기록 참조는 `base_year`, 없으면 `target_year`)만 제한한다. 참조의 미래 `target_year` 전망 비교(`futureSizes`, 정합 게이트 `T`, `externalForecast`)는 상한을 두지 않는다(2035 전망 비교는 그대로 동작). |
| D-3 | 레거시 미완성 참조 정의 | 활성 `market_external_reference` 행이 `base_year`(유한 수), `base_size_b`(>0 유한 수), `market_geography`(`domestic`\|`global`) 중 하나라도 없으면 레거시 미완성이다. 순수 헬퍼 `isLegacyIncompleteReference`/`legacyIncompleteReferenceFields`를 `lib/market-pinning.ts`에 둔다. |
| D-4 | 백필 금지·fail-closed | 레거시 미완성 참조는 새 분석·재분석의 후보가 될 수 없다. 추정·백필·조용한 무시 없음. 파이프라인은 후보 구성 전에 차단하고 `market_sizing_run_failure`에 전용 코드 `reference_legacy_incomplete`로 1행을 남기며, `error_message`에 참조 라벨과 누락 필드를 명시한다. 재분석 라우트도 사전 차단(409)한다. |
| D-5 | waiver 상호작용 | 기존 `reference_conflict` waiver(주체 키 = 참조 id 또는 라벨)가 있으면 차단을 면제하고 **이번 실행에서만** 그 참조를 후보·보정 제약에서 제외한다. waiver가 없으면 차단한다. waiver는 행을 수정·백필하지 않으며 `appliedWaivers`에 기록된다. |
| D-6 | 폐기는 기존 supersede 계약 | 폐기는 기존 `DELETE /api/market-overview/industry/[industryId]/external-reference` (`{id}`)로만 한다. `superseded_at`만 기록(물리 삭제 없음), 첫 폐기에만 감사 `market_external_reference.supersede`, 재호출은 멱등 no-op, 완료된 분석·버전은 건드리지 않는다. |
| D-7 | 원클릭 UI(명시적 사람 행동) | 재분석 시도 사전 확인 또는 `reference_legacy_incomplete` 오류 상태에서 경고와 버튼 **"레거시 참조 폐기 후 재분석"**을 노출한다. 클릭 시에만 폐기(DELETE) 후 기존 재분석 흐름을 계속한다(레거시 재분석 시장 범위 팝업 우회 없음). 자동 폐기 없음. |
| D-8 | 최소 API 계약 추가 | 새 엔드포인트 없음. 기존 external-reference GET/PUT/DELETE의 `ExternalReferenceView`에 `legacy_incomplete: boolean`·`missing_fields: LegacyReferenceField[]`를 추가한다. 목록 오류 상태는 이미 있는 `error_message`·`industry_id`로 판별한다. |
| D-9 | 오류 문구·상수·i18n | `error_message`는 `출처 고정 차단(reference_legacy_incomplete) — ...` 접두로 시작하고, UI는 `LEGACY_REFERENCE_FAILURE_CODE` 상수 문자열 포함 여부로 판별한다. 신규 문구는 ko/en 모두 추가한다. |
| D-10 | 운영 적용(배포 후) | 배포 후 DataM 참조 `mer-6i3x394wmxfpgytz`를 폐기한 뒤 `데이터센터 비상전원 시험서비스`를 재분석한다. 이는 코드 마이그레이션이 아니라 운영 절차다(§7). |

---

## 1. 문제와 확인된 현재 상태

### 1.1 재분석 차단의 직접 원인

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 시점 창 상수 | `PERIOD_WINDOW_YEARS = 4` 하나로 전방·후방을 모두 제한한다. | `app/web-next/lib/market-pinning.ts:26–27` |
| 앵커 역투영 | `resolveAnchor2026`은 `\|year−2026\| > 4`이면 null을 돌려준다(2026은 무조건 통과). | `app/web-next/lib/market-pinning.ts:143–167` (157) |
| H-P10 자격 필터 | `selectPrimarySource`는 `year !== 2026 && \|year−2026\| > 4`이면 `period_too_far` 스킵(상세 `"${year} vs 2026"`). | `app/web-next/lib/market-pinning.ts:454–458` |
| 기록 참조의 기준 연도 | 파이프라인은 기록 참조의 후보 `year`를 `base_year`(유효할 때) 아니면 `target_year`로 잡는다. DataM 행은 `base_year NULL`이라 `year = target_year = 2035`. | `app/web-next/lib/market-sizing-pipeline.ts:2408–2438` |
| 현재 결과 | `2035`는 `\|2035−2026\| = 9 > 4` → H-P10에서 `period_too_far`로 탈락 → `selectPrimarySource`가 사용자 기록 참조 충돌을 만든다(현재 코드 경로상 `reference_incomplete`, 상세 `2035 vs 2026`). | `app/web-next/lib/market-pinning.ts:528–564`, `:577–578`; `app/web-next/lib/market-sizing-pipeline.ts:2468–2500` |
| 두 번째 결함 | 기간 창을 통과하더라도 이 행은 `market_geography NULL`이라 범위 기반 분석에서 `reference_scope_unspecified`/`reference_scope_mismatch`로 막힌다. `base_year NULL`·`base_size_b NULL`도 후보의 기준 규모·성장률 해석을 불완전하게 만든다. | `market-pinning.ts:543–557`; `market-sizing-pipeline.ts:2437–2462` |
| 기존 뷰 | `deriveReferenceView`는 `base_year`/`base_size_b`가 있으면 `\|baseYear−2026\| > 4`, 없으면 `\|target_year−2026\| > 4`로 `period_too_far`를 판정한다(두 곳 모두 같은 상수를 직접 사용). | `app/web-next/lib/market-calibration.ts:76–130` (95, 105) |

### 1.2 기존 폐기·실패·waiver·재분석 UI

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 폐기 계약 | `supersedeExternalReference`는 행을 지우지 않고 `superseded_at`만 기록하며, 해당 산업의 모든 활성 행을 폐기한다. 첫 폐기에만 감사 `market_external_reference.supersede`를 남기고, 이미 폐기된 행 재호출은 멱등 no-op이다. | `app/web-next/lib/market-calibration.ts:451–475` |
| 폐기 엔드포인트 | `DELETE .../external-reference`는 `{id}` 필수, 200 `{reference: view}`; GET은 `{reference, latest}`(활성 + 최신) 뷰를 돌려주며 `market_geography` NULL은 `"unspecified"`로 표시한다. PUT은 새 참조 기록. | `app/web-next/app/api/market-overview/industry/[industryId]/external-reference/route.ts:18–61, 63–98, 100–117` |
| 폐기 버튼 선례 | 보정 패널의 `SupersedeReferenceButton`이 `useConfirm` 확인 대화상자로 폐기를 호출한다. | `app/web-next/components/stages/market/SupersedeReferenceButton.tsx:13–44` |
| 실패 저장소 | `market_sizing_run_failure.code`는 CHECK 없는 TEXT이며 `route`만 `pipeline\|seed\|corrections\|rerun` CHECK다. `recordRunFailureSafe`가 append-only 1행을 쓴다(attempt_id 포함). | `db/migrations/0213_market_sizing_run_failure.sql:32–46`; `app/web-next/lib/market-failure.ts:45–81` |
| 파이프라인 실패 기록 | `recordFailureRow(code, detail)`가 실패 저장소 1행 + 감사 `market_sizing_analysis.gate_blocked`를 남긴다. 외부 catch는 던진 오류 메시지를 잘라 `error_message`에 저장한다(보호 모드 재분석은 `rerun_in_progress=0`만). | `app/web-next/lib/market-sizing-pipeline.ts:1671–1693, 1695–1720, 1836–1854, 1912–1928` |
| 기존 참조 충돌 waiver | `selection.userReferenceConflict`가 있으면 `reference_conflict` waiver를 참조 id/라벨로 조회한다. 없으면 실패 행 + throw, 있으면 `ignoreUserReferenceConflict: true`로 재선택하고 `appliedWaivers`에 기록한다. | `app/web-next/lib/market-sizing-pipeline.ts:2474–2500`; `app/web-next/lib/market-waiver.ts:11–29, 205` |
| 재분석 라우트 | 재분석 POST는 분석을 읽은 뒤 조기 반환(reuse) 경로를 지나 `cancelPendingDependents`·상태 전이·파이프라인 기동을 수행한다. 외부 참조 사전 검사는 없다. | `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts:16–190` |
| 재분석 모달 진입 | `openLinkModal`은 재분석 시 `GET /api/market-overview/analyses`로 저장 범위만 조회하고 모달을 연다. `runWithSelections`가 `/rerun` POST 후 연계 산업을 큐잉한다. 레거시 NULL 범위면 1단계 지리 확인(`rerun-geography-selector`)을 거친다. | `app/web-next/components/stages/market/useMarketLinking.ts:157–218, 283–368`; `app/web-next/components/stages/market/LinkCandidatesModal.tsx:107–146, 260–305` |
| 목록 오류 표시 | 목록 API는 분석별 `error_message`·`industry_id`를 반환하고, `IndustryTable`은 실패 칩의 `title`로만 오류를 보여준다(행동 버튼 없음). 완료 보호 모드 실패는 "실패 vN 유지" 칩으로 표시한다. | `app/web-next/app/api/market-overview/analyses/route.ts:16–34`; `app/web-next/app/api/market-overview/route.ts:134–156`; `app/web-next/components/stages/market/IndustryTable.tsx:226–278` |
| 기존 테스트 | 시점 창 테스트는 2022 허용·2021 `period_too_far`, `resolveAnchor2026(2031)` null을 고정한다(새 정책과 반대). | `tests/unit/s1-single-source-pinning.test.ts:72–84, 390–394` |
| i18n | `stages.s1.useMarketLinking`, `stages.s1.linkCandidatesModal`, `stages.s1.calibrationPanel`, `market.sizing.geography`, `errors.codes` 키가 ko/en에 있다. 상태 알림은 `linkNotice`가 `role="status"`로 렌더된다. | `app/web-next/locales/ko.json:4203, 4701`; `app/web-next/locales/en.json`; `app/web-next/components/stages/market/MarketAnalysisStage.tsx:166–169, 194–197` |

---

## 2. 결정 상세

### D-1 — 시점 창 분리 (전방 +5 · 후방 −4)

`app/web-next/lib/market-pinning.ts`에서 균일 상수를 분리한다.

```ts
/** Forward projection window from 2026: +5 years (2027..2031). */
export const PERIOD_FORWARD_YEARS = 5;
/** Backward projection window from 2026: -4 years (2022..2025). */
export const PERIOD_BACKWARD_YEARS = 4;
export const PINNING_BASE_YEAR = 2026;

/** null = within horizon; "forward" | "backward" = outside on that side. */
export function periodHorizonBreach(year: number): "forward" | "backward" | null;
export function periodTooFarDetail(year: number): string;
// forward → `${year} vs 2026 (+5y max)`; backward → `${year} vs 2026 (-4y max)`
```

- `PERIOD_WINDOW_YEARS`는 **삭제**하고, 모든 import/사용처를 교체한다(grep 대상: `app/web-next`, `tests`; `.next`·`node_modules` 제외). 현재 사용처는 `market-pinning.ts` 내부(`:27, :157, :456`)와 `market-calibration.ts:95,105`의 직접 비교다.
- `resolveAnchor2026`은 `periodHorizonBreach(year) !== null`이면 null을 반환한다. 즉 2031은 창 안이므로 통과하고, 이어서 `c_P`가 없으면 기존대로 null(= `reverse_projection_impossible`)이다.
- H-P10(`selectPrimarySource`)은 `c.year !== 2026 && periodHorizonBreach(c.year)`이면 `skip("period_too_far", periodTooFarDetail(c.year))`로 탈락시킨다. 이 필터는 **모든 후보**(풀 후보 + 기록 참조, `origin`·`capturedFrom` 무관)에 적용된다. H-P10이 H-P2(`resolveAnchor2026`)보다 먼저 실행되므로 2032·2021은 `period_too_far`, 2031(무 CAGR)·2022(무 CAGR)는 창은 통과하나 `reverse_projection_impossible`로 구분된다.
- `deriveReferenceView`의 두 시점 판정도 같은 `periodHorizonBreach`를 사용한다(중복 상수 제거).

| 후보 기준 연도 `y` | 자체 `c_P` 있음 | 자체 `c_P` 없음 | 사유 코드 |
|---|---|---|---|
| 2026 | 허용(`same_year`) | 허용(`same_year`) | — |
| 2027~2030 | 허용(`projected`, back-cast) | 창 통과, `reverse_projection_impossible` | `reverse_projection_impossible` |
| 2031 (+5 경계) | 허용(`projected`, back-cast) | `reverse_projection_impossible` | `reverse_projection_impossible` |
| 2032 이상 | `period_too_far` — 상세 `2032 vs 2026 (+5y max)` | 동일 | `period_too_far` |
| 2022~2025 (−4 경계) | 허용(`projected`) | `reverse_projection_impossible` | `reverse_projection_impossible` |
| 2021 이하 | `period_too_far` — 상세 `2021 vs 2026 (-4y max)` | 동일 | `period_too_far` |

### D-2 — 미래 `target_year` 전망 비교는 제한하지 않는다

- H-P10과 `resolveAnchor2026`의 창은 **후보의 기준 연도**에만 적용한다.
- 기록 참조의 미래 전망 비교는 계속 `target_year`(예: 2035)를 쓴다: `futureSizes` 구성(`market-sizing-pipeline.ts:2439–2444`), `checkPrimarySourceCoherence`의 `preferredTargetYear` 선택(`market-pinning.ts:793–801`), `externalForecast` 계산. 2035는 "전망 비교 연도"로 남고 "기준 연도 후보"가 아니다.
- `deriveReferenceView`의 `period_too_far`도 기준 연도(`base_year` 우선, 없으면 `target_year`) 판정에만 같은 창을 적용한다. 단, 레거시 미완성 참조는 D-4가 우선한다.

### D-3 — 레거시 미완성 참조의 정의 (순수 헬퍼)

`app/web-next/lib/market-pinning.ts`(DB/IO/LLM import 없는 순수 모듈)에 추가한다:

```ts
export type LegacyReferenceField = "base_year" | "base_size_b" | "market_geography";

export interface LegacyReferenceLike {
  base_year?: number | null;
  base_size_b?: number | null;
  market_geography?: string | null;
}

/** Missing fields, in stable order. Empty array = complete (not legacy incomplete). */
export function legacyIncompleteReferenceFields(row: LegacyReferenceLike): LegacyReferenceField[] {
  const missing: LegacyReferenceField[] = [];
  if (typeof row.base_year !== "number" || !Number.isFinite(row.base_year)) missing.push("base_year");
  if (typeof row.base_size_b !== "number" || !Number.isFinite(row.base_size_b) || !(row.base_size_b > 0))
    missing.push("base_size_b");
  if (row.market_geography !== "domestic" && row.market_geography !== "global") missing.push("market_geography");
  return missing;
}

export function isLegacyIncompleteReference(row: LegacyReferenceLike): boolean {
  return legacyIncompleteReferenceFields(row).length > 0;
}
```

- 정의는 **활성 행의 저장값**만 본다. `captured_from`(user/web_research/llm_prior)으로 좁히지 않는다 — 어떤 자동 캡처 레거시 행도 새 분석에서 추정으로 살아나지 않는다.
- DataM 행은 세 필드 모두 누락 → `["base_year", "base_size_b", "market_geography"]`.
- 값이 있는데 잘못된 경우(예: `base_size_b = 0`, `market_geography = "both"`)도 각각 누락으로 본다.
- `deriveReferenceView`는 이 헬퍼를 호출해 뷰에 `legacy_incomplete`·`missing_fields`를 싣는다(D-8).

### D-4 — 폐기 원칙: 백필하지 않고 fail-closed 차단

1. **파이프라인 조기 차단**(모든 실행 경로: pipeline/rerun/queue/batch): `const externalReference = resolveExternalReference(...)` 직후(LLM 호출·후보 구성 전)에 `isLegacyIncompleteReference`를 검사한다. 차단 시:
   - `recordFailureRow("reference_legacy_incomplete", { geography: marketGeography, referenceId, referenceLabel, missingFields, detail })`로 `market_sizing_run_failure` 1행 + 감사 1건.
   - 오류 메시지(저장 `error_message`, 최대 2000자)는 다음 형식으로 던진다:
     ```
     출처 고정 차단(reference_legacy_incomplete) — 사람이 기록한 활성 외부 참조(${label})에 기준 연도·기준 규모·시장 범위가 없어 재분석할 수 없습니다(누락: ${missingFields.join(", ")}). 기준값을 추정해 채우지 않으며, 레거시 참조를 폐기한 뒤 재분석하세요.
     ```
   - 이 실행에서는 참조를 후보(`referenceCandidates`)·보정 제약(`externalReference` 사용처: 스윕 주입, 프롬프트) 어디에도 넣지 않는다. 즉 "조용히 후보에서 빼고 계속"이 아니라 **실행 자체를 실패**로 끝낸다.
2. **재분석 라우트 사전 차단**: `POST /api/market-overview/analyses/[id]/rerun`에서 분석 로드·조기 반환(reuse) 경로 이후, `cancelPendingDependents`·상태 전이 **이전**에 활성 참조를 검사한다. 레거시 미완성이고 waiver(D-5)가 없으면 `409` 봉투 `reference_legacy_incomplete` + details `{ reference_id, reference_label, missing_fields, geography }`를 돌려주고 아무 쓰기도 하지 않는다. 이는 대기 연계 취소·상태 전환·파이프라인 기동 같은 낭비/부작용을 막는다. *(비활성/신규 분석 POST 경로는 파이프라인의 조기 차단이 담당한다.)*
3. **백필 금지**: 마이그레이션·스크립트·LLM 추정으로 `base_year`/`base_size_b`/`market_geography`를 채우지 않는다. 기존 행은 읽기 전용으로 남고, 사람이 폐기(D-6)하거나 새 참조를 PUT으로 기록할 때만 상태가 바뀐다.
4. **완료 버전 불변**: 차단·폐기 어느 경로도 `market_sizing_version`·완료된 분석 결과를 수정하지 않는다.

### D-5 — waiver 상호작용 (기존 경로와 일관)

- 스코프는 새로 만들지 않고 기존 `reference_conflict`(`app/web-next/lib/market-waiver.ts:11–14`)를 그대로 쓴다. 주체 키 조회는 기존과 동일하게 `[reference.id, reference.source_label]` 순서다.
- 파이프라인 조기 검사에서 활성 waiver가 있으면 차단하지 않고 `appliedWaivers`에 `{ ...uniformWaiverOf(waiver), scope: "reference_conflict" }`를 기록한 뒤, 이번 실행의 유효 참조를 `null`로 두고 진행한다(참조는 후보·제약에서 제외; 풀 후보로 대체 선택). 재분석 라우트 사전 검사도 같은 waiver 조회를 하여 있으면 통과시킨다.
- waiver는 **명시적 사람 기록**이므로 "조용한 무시"가 아니며, 행을 수정하거나 정합을 주장하지 않는다. waiver가 없으면 D-4 차단이 우선한다. 기존 `selection.userReferenceConflict` waiver 경로(`market-sizing-pipeline.ts:2481–2500`)는 그대로 유지된다(이 조기 검사에 걸리지 않는 다른 참조 충돌용).

### D-6 — 폐기는 기존 supersede 계약 그대로

- 호출: `DELETE /api/market-overview/industry/[industryId]/external-reference` body `{ id }` (analyst 이상 쓰기 권한).
- 동작: `supersedeExternalReference`가 해당 산업의 모든 활성 참조에 `superseded_at = now, superseded_by = NULL` 기록, 첫 폐기 시 감사 `market_external_reference.supersede`(target industryId). 재호출은 200 멱등 no-op(재감사 없음). 물리 삭제 없음. 완료된 분석 버전은 유지.
- 신규 감사 액션·마이그레이션·엔드포인트 없음.

### D-7 — 원클릭 UI: "레거시 참조 폐기 후 재분석"

**원칙**: 폐기는 오직 사람이 이 버튼을 클릭할 때만 일어난다. 자동 폐기·자동 재분석 없음. 폐기 성공 후에도 재분석은 기존 흐름(모달 → 범위 확인 → 연계 선택 → 실행)을 그대로 따른다.

**진입점 2가지**

1. **재분석 시도 사전 확인**: 재분석 UI 진입(목록 행 `재분석`, 리포트 CTA, 불완전 매트릭스/균일 폴백/성장 탭/전파 패널의 `openLinkModal` 경유 경로)에서 `openLinkModal(primaryName, rerunAnalysisId)`가 재분석 분기를 시작할 때:
   - 먼저 `GET /api/market-overview/analyses` 행에서 `industry_id`를 얻고(= 기존 lookup 확장), `GET /api/market-overview/industry/{industryId}/external-reference`로 활성 참조를 조회한다.
   - `reference?.legacy_incomplete === true`이면 **모달을 열지 않고** 경고 대화상자(`role="alertdialog"`)를 띄운다: 제목·본문(참조 라벨, 누락 필드, 완료 버전 유지 안내) + 버튼 "레거시 참조 폐기 후 재분석" + "취소".
   - 활성 참조가 없거나 완성 상태면 경고 없이 기존대로 모달을 연다.
   - 사전 조회 자체가 실패하면 모달은 기존대로 열고, `/rerun` 409 또는 파이프라인 실패가 오류 상태(진입점 2)로 수렴하게 한다(fail-safe).
2. **오류 상태에서의 행동**: `IndustryTable`이 분석의 `status === "failed"` 또는 `completed + error_message`이고 `error_message`에 `reference_legacy_incomplete`가 포함된 경우, 상태 칩 옆에 인라인 경고(`role="alert"`)와 버튼 "레거시 참조 폐기 후 재분석"을 표시한다. 이미 `reference_legacy_incomplete` 오류가 저장된 기존 분석도 이 경로로 복구한다. 클릭 시 활성 참조를 GET으로 다시 확인한다:
   - 활성 레거시 미완성 참조가 있으면 DELETE → 성공 시 재분석 흐름 계속.
   - 활성 참조가 없거나 이미 완성 참조로 교체되었다면 DELETE를 건너뛰고 재분석 흐름만 계속한다(오래된 오류 메시지 정리).
   - 새로 여는 모달은 `openLinkModal(industryName, analysisId)`를 호출하므로 저장 지리 조회·레거시 NULL 지리 확인 팝업(`rerun-geography-selector`)·연계 선택이 그대로 적용된다. 지리 확인을 우회하지 않는다.

**상태 기계**(`useMarketLinking`의 `legacyRefAction` 상태)

| 상태 | 트리거 | 동작 | 다음 상태 |
|---|---|---|---|
| `idle` | 사전 확인에서 레거시 미완성 감지 | 경고 대화상자 연다(참조 id·라벨·누락 필드 보관) | `alert` |
| `alert` | "취소"/Escape/배경 클릭 | 대화상자 닫고 아무 쓰기 없음 | `idle` |
| `alert` | "레거시 참조 폐기 후 재분석" 클릭 | `busy=true`; GET으로 활성 참조 재확인 → 레거시 미완성이면 DELETE(필요 없으면 건너뜀) | `superseding` → `rerun` 또는 `error` |
| `superseding` | DELETE 200 | `setLinkNotice("레거시 참조 ''{label}''를 폐기했습니다. 재분석을 계속합니다.")`; `refreshOverview()`; 대화상자 닫고 `openLinkModal(name, analysisId)` 호출(정상 흐름) | `idle`(모달 열림) 또는 모달 오류 처리 |
| `superseding` | DELETE 실패(네트워크/4xx/5xx) | 대화상자 유지, `error`에 메시지 표시(`role="alert"`), `busy=false`; 재분석 시작 안 함 | `alert`(오류 문구 표시) |
| `superseding` | DELETE 200 후 모달/재분석 POST 실패 | 폐기는 이미 완료·감사됨(되돌리지 않음); 기존 모달 오류 처리(`setError`, 모달 유지)로 표시 | 기존 흐름 |
| `error-row` 버튼 클릭 | (진입점 2) | 버튼 `aria-busy`/비활성 + "참조 폐기 중…" 동안 동일 DELETE 흐름; 실패 시 인라인 `role="alert"`에 오류, 버튼 재활성 | 성공 시 `refreshOverview()` 후 모달 열림 |

- 로딩 중에는 폐기·취소 버튼과 대화상자 닫기를 비활성화하고 `busy`를 노출한다.
- 성공 알림은 기존 `setLinkNotice`(이미 `role="status"` 영역)로 표시하고 목록 새로고침으로 오류 칩을 갱신한다. 새 오류 코드가 있으면 `messages`로 풀어 보여준다.
- ERD/DB 상태 변경 없음; UI는 기존 DELETE 응답을 사용한다.

### D-8 — API 계약 (최소 추가)

1. `ExternalReferenceView`(`market-calibration.ts:66–74`)에 추가:
   ```ts
   legacy_incomplete: boolean;
   missing_fields: LegacyReferenceField[];
   ```
   기존 `GET`/`PUT`/`DELETE .../external-reference` 응답의 `reference`·`latest`가 모두 이 필드를 포함한다. 기존 필드(`id`, `source_label`, `base_year`, `base_size_b`, `market_geography`("unspecified" 포함), `primaryEligible`, `reason`)는 유지.
2. `POST /api/market-overview/analyses/[id]/rerun` 사전 차단 응답:
   - HTTP 409, code `reference_legacy_incomplete`, message(사람용), details:
     `{ reference_id: string, reference_label: string, missing_fields: LegacyReferenceField[], geography: "domestic"|"global" }`.
   - waiver가 있거나 참조가 없거나 완성이면 기존 응답 불변.
3. 파이프라인 실패 저장소: `market_sizing_run_failure.code = "reference_legacy_incomplete"`, `detail_json`에 `geography`, `referenceId`, `referenceLabel`, `missingFields`, `detail`(+ 기존 자동 `attempt_id`). `error_message`는 D-4 문구.
4. 목록/개요 API 변경 없음: `error_message`와 `industry_id`는 이미 반환된다(`analyses/route.ts:16–34`, `market-overview/route.ts:134–156`). 새 엔드포인트 없음.

### D-9 — 상수와 i18n

- `market-pinning.ts`(또는 클라이언트 안전 순수 모듈)에 `export const LEGACY_REFERENCE_FAILURE_CODE = "reference_legacy_incomplete";`를 두고 파이프라인·재분석 라우트·UI가 같은 문자열을 쓴다. UI 판별은 `error_message.includes(LEGACY_REFERENCE_FAILURE_CODE)`.
- 문구는 아래 §5의 키를 ko/en에 모두 추가한다.

---

## 3. 파일 변경 목록

| 구분 | 파일 | 변경 |
|---|---|---|
| 라이브러리 | `app/web-next/lib/market-pinning.ts` | `PERIOD_FORWARD_YEARS`/`PERIOD_BACKWARD_YEARS` 도입·`PERIOD_WINDOW_YEARS` 제거, `periodHorizonBreach`/`periodTooFarDetail` 추가, `resolveAnchor2026`·H-P10 수정, `legacyIncompleteReferenceFields`/`isLegacyIncompleteReference`/`LEGACY_REFERENCE_FAILURE_CODE` 추가 |
| 라이브러리 | `app/web-next/lib/market-calibration.ts` | `deriveReferenceView`가 공용 창 헬퍼와 `legacy_incomplete`/`missing_fields`를 사용; `ExternalReferenceView` 확장 |
| 라이브러리 | `app/web-next/lib/market-sizing-pipeline.ts` | `resolveExternalReference` 직후 레거시 미완성 조기 차단(waiver 분기·failure row·오류 문구), 유효 참조 분리, `appliedWaivers` 공유 |
| 라우트 | `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts` | 폐기·상태 전환 전 레거시 미완성 사전 차단 409(waiver 통과) |
| UI | `app/web-next/components/stages/market/useMarketLinking.ts` | 재분석 openLinkModal 사전 확인, `legacyRefAction` 상태·`retireLegacyReferenceAndRerun`·오류 행 핸들러, 성공 알림·새로고침·오류 처리 |
| UI | `app/web-next/components/stages/market/LegacyReferenceAlertDialog.tsx` (신규) | `role="alertdialog"` 경고 대화상자(포커스 트랩, 오류 표시, busy 처리) |
| UI | `app/web-next/components/stages/market/IndustryTable.tsx` | `reference_legacy_incomplete` 오류 상태 인라인 경고 + "레거시 참조 폐기 후 재분석" 버튼 |
| UI | `app/web-next/components/stages/market/MarketAnalysisStage.tsx` | `LegacyReferenceAlertDialog` 마운트(목록·상세 양쪽) |
| i18n | `app/web-next/locales/ko.json`, `app/web-next/locales/en.json` | `stages.s1.useMarketLinking` 신규 키, `errors.codes.reference_legacy_incomplete` |
| 테스트 | `tests/unit/s1-single-source-pinning.test.ts` | 시점 창 경계 테스트 갱신(2031 허용/2032 거부, 2022 허용/2021 거부, 상세 문자열), 레거시 헬퍼 단위 테스트 |
| 테스트 | `tests/unit/s1-market-scope.test.ts` | `deriveReferenceView` 레거시 미완성 표시·범위 판정, 레거시 참조가 범위 분석에서 차단되는지 |
| 테스트 | `tests/unit/s1-pinning-routes.test.ts` | 재분석 409 사전 차단, waiver 통과, DELETE supersede 후 재분석 통과, external-reference 뷰 신규 필드 |
| 테스트 | 신규 `tests/unit/s1-legacy-reference-retirement.test.ts` | 파이프라인 조기 실패 코드·상세·error_message·waiver, `resolveAnchor2026` 경계(선택) |
| 테스트 | `tests/unit/s1-s2-ui-render.test.ts` | 경고 대화상자·오류 버튼 렌더/소스 배선·i18n 키·DELETE 후 `openLinkModal` 호출 순서 |

---

## 4. UI 구조·문구·접근성

### 4.1 컴포넌트 구조

- `LegacyReferenceAlertDialog.tsx`: props `{ open, referenceLabel, missingFields, busy, error, onConfirm, onCancel }`. `useModalFocus`로 포커스 트랩·Escape 닫기(단 `busy`면 무시), `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, 열림 시 기본 포커스는 주 동작 버튼이 아닌 대화상자 제목 또는 설명(파괴적 아님, 명시 클릭 유도), 닫힘 시 트리거로 포커스 복귀.
- `IndustryTable`: 오류 조건에서 상태 칩 옆에 `<div role="alert">…<button disabled={busy} aria-busy={busy} onClick={...}>레거시 참조 폐기 후 재분석</button></div>`.
- `useMarketLinking`: `legacyRefAction` 상태와 핸들러를 반환해 `MarketAnalysisStage`와 `IndustryTable`이 공유. `openLinkModal`의 재분석 분기는 `await` 사전 조회 중복 호출을 막기 위해 직전 lookup 결과의 `industry_id`를 재사용한다.

### 4.2 i18n 키 (ko / en)

`stages.s1.useMarketLinking`:

| 키 | ko | en |
|---|---|---|
| `legacyReferenceAlertTitle` | 레거시 참조를 폐기해야 재분석할 수 있습니다 | The legacy reference must be retired before re-analysis |
| `legacyReferenceAlertBody` | 활성 외부 참조 ''{p1}''에 기준 연도·기준 규모·시장 범위가 없습니다(누락: {p2}). 기준값을 추정해 채우지 않으며, 이 참조를 폐기한 뒤 재분석해야 합니다. 완료된 분석 버전은 그대로 유지됩니다. | The active external reference ''{p1}'' has no base year, base size, or market geography (missing: {p2}). Missing values are never inferred; retire the reference and then re-analyze. Completed analysis versions are kept unchanged. |
| `legacyReferenceRetireAndRerun` | 레거시 참조 폐기 후 재분석 | Retire legacy reference and re-analyze |
| `legacyReferenceRetiring` | 참조 폐기 중… | Retiring reference… |
| `legacyReferenceRetiredNotice` | 레거시 참조 ''{p1}''를 폐기했습니다. 재분석을 계속합니다. | Retired the legacy reference ''{p1}''. Continuing re-analysis. |
| `legacyReferenceRetireFailed` | 레거시 참조 폐기 실패: {p1} | Failed to retire the legacy reference: {p1} |
| `legacyReferenceMissingFieldBaseYear` | 기준 연도 | base year |
| `legacyReferenceMissingFieldBaseSize` | 기준 규모 | base size |
| `legacyReferenceMissingFieldGeography` | 시장 범위 | market geography |
| `legacyReferenceInlineAlert` | 이 분석의 활성 외부 참조 ''{p1}''는 레거시 미완성 참조입니다(누락: {p2}). | The active external reference ''{p1}'' for this analysis is a legacy incomplete reference (missing: {p2}). |

`errors.codes.reference_legacy_incomplete`: ko `"레거시 외부 참조에 기준 연도·기준 규모·시장 범위가 없어 재분석할 수 없습니다. 레거시 참조를 폐기한 뒤 재분석하세요."` / en `"The legacy external reference has no base year, base size, or market geography. Retire it and re-analyze."`

### 4.3 접근성 (WCAG 2.1 AA)

- 대화상자: `role="alertdialog"` + `aria-modal="true"` + `aria-labelledby`/`aria-describedby`, 포커스 트랩(`useModalFocus`), Escape 닫기(대기 중 제외), 닫힘 시 포커스 복귀. 키보드만으로 경고 열기 → 버튼 실행 → 모달 진입까지 가능.
- 상태·오류는 텍스트로 전달(색만 의존 금지): 경고 제목·누락 필드 목록·오류 문구는 텍스트이며 `role="alert"`(오류)/`role="status"`(성공)로 알린다. `role="alert"` 남용을 피하고 대화상자 자체는 `alertdialog`로 1회 announce.
- 버튼은 네이티브 `<button type="button">`, 접근 가능한 이름("레거시 참조 폐기 후 재분석"), `disabled` + `aria-busy`는 처리 중 상태를 보조기술에 노출. 최소 터치 타깃 24×24 CSS px 이상(기존 `btn-sm` 토큰 준수, 모바일 44px 목표 토큰 적용).
- 대비: 기존 위험 색 토큰(`--red-fg` 등) 사용, 새 색 추가 없음. 포커스 링 가시성 유지.
- 표 안 인라인 경고는 셀을 과도하게 밀지 않도록 `flex-wrap`으로 줄바꿈하고 390px 폭에서 가로 스크롤 없이 읽힌다.
- i18n 문자열은 ICU 보간으로 조립하고 한국어/영어 모두 문장 단위(부분 문자열 이어붙이기 금지).

### 4.4 Preview Verification (ADR-0070)

구현 PR에 다음 증거를 첨부한다:
1. ko/en 각 로케일: 목록 오류 상태 → 경고/버튼 표시 → 클릭 → 폐기 알림 → 모달(레거시 지리 NULL이면 1단계 팝업) → 재분석 시작 화면 스크린샷.
2. DELETE 실패(네트워크 차단 모의) 화면: 대화상자 유지 + `role="alert"` 오류 + 버튼 재활성, 재분석 미시작.
3. 390px·1440px 폭 렌더, 키보드-only 경로(Tab/Shift+Tab/Escape/Enter), axe 검사 심각·치명 0건.
4. 재분석 후 목록 새로고침으로 오류 칩 소멸·완료 진행 표시 확인.

---

## 5. 테스트 계획

### 5.1 순수 경계 (`tests/unit/s1-single-source-pinning.test.ts`)

- 2031 + cagr 0.05 → `resolveAnchor2026` 성공(backCast, projected), `selectPrimarySource` 선택됨. 2031 무 cagr → 창 통과 후 `reverse_projection_impossible`.
- 2032 + cagr → `period_too_far`, 상세에 `2032 vs 2026 (+5y max)` 포함.
- 2022 + cagr → 허용; 2022 무 cagr → `reverse_projection_impossible`; 2021 → `period_too_far`, 상세에 `2021 vs 2026 (-4y max)`.
- 2026 무 cagr → `same_year` 허용 유지.
- `legacyIncompleteReferenceFields`/`isLegacyIncompleteReference`: 완성 행 → `[]`/false, DataM 형태(`base_year null`, `base_size_b null`, `market_geography null`) → 세 필드, 각 단일 누락·`base_size_b=0`·`market_geography="unspecified"` 처리. `deriveReferenceView`가 `legacy_incomplete`/`missing_fields` 반환.

### 5.2 파이프라인·라우트 (`tests/unit/s1-legacy-reference-retirement.test.ts`, `s1-pinning-routes.test.ts`)

- 활성 레거시 미완성 참조가 있는 산업의 분석 실행: `market_sizing_run_failure` 1행 code `reference_legacy_incomplete`, detail에 `geography`·`referenceId`·`referenceLabel`·`missingFields`, `error_message`가 접두 `출처 고정 차단(reference_legacy_incomplete)`와 라벨·누락 필드를 포함, 버전 미저장, 실행 전 LLM 호출 없음.
- 같은 상태에서 `reference_conflict` waiver 생성: 차단 해제·`appliedWaivers` 기록·참조는 후보에서 제외하고 풀 후보로 진행. waiver 없으면 여전히 차단.
- `POST /analyses/[id]/rerun`: 409 `reference_legacy_incomplete` + details, 분석 상태·`rerun_in_progress`·대기 연계 변동 없음. waiver 있으면 통과.
- 폐기 후: `DELETE .../external-reference {id}` 200, `superseded_at` 설정·감사 1건·완료 버전 불변, 재분석 POST에서 더 이상 차단되지 않음. DELETE 재호출 멱등 no-op.
- `deriveReferenceView`/GET 뷰의 신규 필드와 기존 422/400 코드(`reference_incoherent` 등) 회귀 없음.

### 5.3 UI (`tests/unit/s1-s2-ui-render.test.ts` 또는 신규)

- `IndustryTable` 소스/렌더: `error_message`에 `reference_legacy_incomplete`가 있으면 인라인 경고와 버튼 라벨이 렌더된다.
- `useMarketLinking` 소스 배선: `openLinkModal` 재분석 분기가 `external-reference` GET과 `legacy_incomplete` 분기를 가지며, 대화상자 확인 핸들러가 DELETE(`{id}`) → `openLinkModal` 순서로 호출하고, 자동 DELETE 호출이 없음.
- `LinkCandidatesModal`/`LegacyReferenceAlertDialog`: `alertdialog`·`aria-modal`·라벨 키·busy 비활성·오류 `role="alert"` 존재. ko/en 키 존재 확인.
- `MarketAnalysisStage`: `linkNotice` `role="status"`, 대화상자 마운트 확인.
- 기존 `tests/scenarios/wayfinding.test.ts` 4클릭 예산에 영향 없음(새 경고는 실패/레거시 조건에서만). 기존 `s1-market-scope.test.ts` 회귀 유지.

---

## 6. 위험·범위 밖·열린 이슈

- **위험**: 전방 +5년 허용으로 2031년 기준 출처가 새로 자격을 얻는다(D-1 의도). CAGR 없는 2031은 여전히 `reverse_projection_impossible`로 거부되어 추정 투영은 생기지 않는다.
- **위험**: 활성 자동 캡처(`web_research`/`llm_prior`) 레거시 미완성 행도 fail-closed 대상이다. 폐기는 해당 산업의 모든 활성 참조를 은퇴시키므로(기존 계약) 한 번의 조치로 정리되지만, 다른 산업에 같은 행이 있으면 각각 폐기해야 한다. 운영 알림은 기존 실패 저장소 코드 집계로 확인한다.
- **위험**: 사전 확인 GET과 DELETE 사이 경합(다른 사람이 먼저 폐기) → DELETE 멱등/404면 재확인 후 활성 참조가 없으면 재분석을 계속한다.
- **범위 밖**: 자동 폐기·자동 재분석, 레거시 행 값 추정/백필, 과거 완료 버전 재계산, 새 API 엔드포인트·마이그레이션, 참조의 미래 `target_year` 전망 비교 제한, 다른 산업의 참조 일괄 정리 스크립트.
- **열린 이슈**: 없음(승인된 정책·Q는 모두 본문에 확정). 구현 중 §5 키 이름은 기존 i18n 규칙에 맞춰 확정하되 의미·라벨은 유지한다.

---

## 7. 배포 후 운영 적용 (DataM 레거시 참조)

코드 배포 후 대상 분석을 다시 열기 전에 다음 중 하나를 수행한다:
- UI에서 `데이터센터 비상전원 시험서비스`의 재분석을 시도 → 경고 대화상자의 "레거시 참조 폐기 후 재분석" 클릭 → 지리 확인(레거시 NULL이면 팝업) 후 재분석 진행.
- 또는 API로 `DELETE /api/market-overview/industry/01M9A0YCY8Z61GSJT3Y852R69D/external-reference` body `{"id":"mer-6i3x394wmxfpgytz"}` 실행 후 재분석 UI에서 재분석.

폐기는 기록 보존(supersede)이며 완료된 v13 등 기존 버전은 그대로 유지된다. 재분석 결과는 새 버전으로 쌓인다.

---

## 8. 결정 요약 (DEC-20261215-03 대조)

- D-1 전방 +5·후방 −4 시점 창, D-9와 함께 상세·상수.
- D-2 미래 `target_year` 전망 비교 불변.
- D-3 레거시 미완성 정의·순수 헬퍼.
- D-4 백필 금지·fail-closed·`reference_legacy_incomplete` 실패 코드·409 사전 차단.
- D-5 기존 `reference_conflict` waiver로 진행 시 참조 제외.
- D-6 기존 DELETE supersede(기록 보존·감사·멱등).
- D-7 원클릭 "레거시 참조 폐기 후 재분석" UI(자동화 금지, 지리 팝업 유지, 오류 상태 행동 포함).
- D-8 최소 API 뷰 필드 추가.
- D-10 배포 후 DataM 참조 운영 폐기·재분석.
