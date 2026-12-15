---
title: "S1 권역 합계 라벨을 '총합'으로 변경, 재분석 시 시장 범위(국내/국외) 항상 선택"
status: implemented (2026-12-15)
lang: ko
lang_reason: source-material
spec: 2026-12-15-s1-region-total-label-and-rerun-geography-design
date: 2026-12-15
last_updated: 2026-12-15
related: docs/designs/2026-12-15-s1-new-analysis-geography-value-chain-design.md, docs/decisions/DEC-20261215-02.md, docs/decisions/DEC-20261215-04.md, app/web-next/components/stages/market/SizingCharts.tsx, app/web-next/components/stages/market/SizingScenarioCharts.tsx, app/web-next/components/stages/market/LinkCandidatesModal.tsx, app/web-next/components/stages/market/useMarketLinking.ts, app/web-next/components/stages/market/link-candidates-client.ts, app/web-next/lib/link-analysis-queue.ts, app/web-next/components/stages/market/MarketReport.tsx, app/web-next/components/stages/market/UniformFallbackNotice.tsx, app/web-next/components/stages/market/SizingGrowthTabs.tsx, app/web-next/components/stages/market/GrowthBannerViews.tsx, app/web-next/components/stages/market/PropagationPanel.tsx, app/web-next/components/stages/market/MarketAnalysisStage.tsx, app/web-next/components/stages/market/PropagationBatchPanel.tsx, app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts, app/web-next/locales/ko.json, app/web-next/locales/en.json, tests/unit/link-analysis-queue.test.ts, tests/unit/s1-s2-ui-render.test.ts, tests/unit/s1-legacy-reference-retirement-ui.test.ts, tests/scenarios/wayfinding.test.ts
---

# S1 권역 합계 라벨 '총합' 변경·재분석 시장 범위 항상 선택 (최종 개정)

- **Status**: implemented (2026-12-15, DEC-20261215-04; PR #1191 merge `0b90d536`, fix `7b417c25`)
- **요구 1(구속, 사용자 2026-12-15)**: "권역으로 구분된 시장을 다 더할 때 총합을 글로벌이라고 표현하고 있는데 총합으로 바꾸어야 할 듯 해."
- **요구 2(구속, 사용자 2026-12-15)**: "또한 재분석 시에도 국내와 국외를 선택할 수 있어야 할 듯 해."

### 최종 설계 요지

1. **권역 합계 라벨**: 권역별 시장을 모두 더한 **합계 행**의 라벨을 "글로벌"에서 **"총합"**(연도별 점유율 표 합계 행은 **"총합 ($B)"**)으로 바꾼다. i18n 키 이름도 `global`/`globalTotalMarket` → `total`/`totalMarket`으로 고쳐 키 이름과 의미를 일치시킨다. 시장 **범위** 용어(`market.sizing.scope.global` = "국외(세계)", `market.sizing.geography.global` = "국외(세계)")와 "글로벌 CAGR"(합성 CAGR 비교 문구)는 합계 행 라벨이 아니므로 바꾸지 않는다.
2. **재분석은 항상 시장 범위 1단계부터 연다**: 저장 범위가 있는 분석도 재분석 모달이 `step="geography"`로 열리고, 저장 범위가 **미리 선택된 채** 표시된다(레거시 NULL은 빈 값 → 선택 필수). 사용자는 그대로 두고 `다음`을 눌러 상속하거나, 국내/국외를 바꿀 수 있다. 후보 조회는 어느 재분석이든 1단계 `다음` 이후까지 미룬다(D-2 연장).
3. **저장 범위 변경은 사유 필수**: 저장 범위가 있고 다른 범위를 고르면 1단계에 경고와 **필수 사유 입력란**이 나타나며, 사유가 비면 `다음`이 비활성이다. 제출은 `{ market_geography_change, confirm_scope_change: true, reason }`을 보내고 기존 서버 계약(쓰기 + `scope_changed` 감사)을 그대로 쓴다. 같은 범위면 범위 필드를 보내지 않고 상속하며, 레거시 NULL은 기존처럼 `{ market_geography }` 명시 선언(사유 불필요, `scope_declared_explicit`)이다.
4. **모든 단건 재분석 진입점이 같은 모달을 경유**: 저장 범위 분석에 대해 직접 `POST /rerun`으로 빠지던 불완전 매트릭스·균등 폴백 배너·성장 탭 CTA·전파 패널 "반영"도 `onRequestRerun` 모달로 통일한다. 백엔드 `/rerun` 라우트는 변경하지 않는다(이미 세 경로 모두 지원).

| # | 결정 | 한 줄 요지 |
|---|---|---|
| D-1 | 권역 합계 라벨 = 총합 | 권역 합계 행 라벨 ko "총합"/en "Total", 연도별 점유율 표 합계 행 ko "총합 ($B)"/en "Total ($B)". 캡션도 "연도별 권역 점유율 및 총합"으로 정렬. |
| D-2 | i18n 키 이름 정리 | `stages.s1.sizingCharts.global` → `total`, `stages.s1.sizingScenarioCharts.global` → `total`, `globalTotalMarket` → `totalMarket`. 구 키 삭제, ko/en 동시. 범위·CAGR 용어는 불변(D-1). |
| D-3 | 재분석은 항상 1단계 | `initialLinkModalStep(rerunAnalysisId, storedGeography)`는 `rerunAnalysisId !== null`이면 항상 `"geography"`. 신규 분석은 `"candidates"` 유지. `marketGeography = storedGeography ?? ""`. `candidatesLoaded=false`, 후보 조회 없음. **2026-12-15 기존 설계 D-11·D-15의 "저장 범위 재분석은 1단계 건너뜀·이전은 레거시만"을 대체한다.** |
| D-4 | 1단계 문구·상태 | 저장 범위 있음: `storedRerunGeographyNote`(현재 저장 범위 {p1}, 그대로 두거나 변경 가능) + 선택값 미리 선택. 레거시 NULL: 기존 `legacyRerunGeographyNote` + 빈 값. |
| D-5 | 변경 시 사유 필수 | `chosen !== stored`(stored ≠ null)일 때만 경고(`scopeChangeWarning`)·사유 입력란(`scopeChangeReasonLabel`, `scopeChangeReasonPlaceholder`) 표시. `reason.trim() === ""`이면 `다음` 비활성 + `scopeChangeReasonRequired` 힌트. |
| D-6 | 단계 이동 | `다음`은 게이트 통과 시 `"candidates"`로 가고 `candidatesLoaded`가 false면 1회 후보 조회. `이전`은 **모든 재분석**의 2단계에서 표시(`rerunAnalysisId !== null`), 후보·선택·로딩 상태 보존. 범위를 바꿔도 후보 목록은 유지하며 2단계 상단 범위 표시·제출 시점에 새 값이 반영된다. 신규 분석은 1단계·`이전` 없음. |
| D-7 | 재분석 요청 계약 | 순수 헬퍼 `resolveRerunGeographyRequest({ chosen, stored, reason })`: 같은 범위 → `{ }`(상속), 레거시 NULL → `{ market_geography: chosen }`(명시 선언), 다른 범위 → `{ market_geography_change: chosen, confirm_scope_change: true, reason: reason.trim() }`(변경). `propagation_item_id`는 함께 전송. |
| D-8 | 응답·연계 큐 범위 | 대상 응답 `market_geography`가 `domestic`/`global`이면 그 값을, 아니면 선택값을 `effectiveGeography`로 삼아 연계 산업 POST payload의 `market_geography`에 쓴다. 409 `active_analysis_geography_mismatch`·400 `scope_change_requires_confirmation`은 기존 오류 표시, 모달 2단계 유지·`running=false`·`이전`으로 1단계 복귀 가능. |
| D-9 | 진입점 통일 | 목록 행·리포트 CTA·불완전 매트릭스·균등 폴백 배너·성장 탭 CTA·전파 패널 "반영" 모두 `onRequestRerun` → `openLinkModal` 경유. 저장 범위용 직접 `POST /rerun` UI 분기와 `legacyGeography` prop 전달을 제거한다. batch·보정 사이클 라우드는 변경하지 않는다(범위 밖). |
| D-10 | 백엔드 무변경 | `/api/market-overview/analyses/[id]/rerun`은 상속·레거시 선언·변경(확인+사유)·`scope_changed`/`scope_declared_explicit` 감사·early-return 409을 이미 구현한다. API·DB·마이그레이션 변경 없음. |
| D-11 | 접근성·검증 | WCAG 2.1 AA: 사유 입력란 label·`aria-required`·`aria-describedby`(힌트/경고), `aria-invalid`, 비활성 `다음` 사유 텍스트 노출, 포커스 이동 유지. Preview Verification(ADR-0070) 증거 PR 첨부. |
| D-12 | 테스트 갱신 | 기존 저장 범위 1단계 건너뜀 가정 테스트(wayfinding, UI 렌더, `initialLinkModalStep`)를 새 흐름으로 갱신하고 변경 사유·상속·레거시·총합 라벨 테스트를 추가한다. |

---

## 1. 문제와 확인된 현재 상태

### 1.1 권역 합계 라벨이 "글로벌"로 표시됨

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 권역 구성 표 합계 행 | 권역별 mix·기준 규모 표의 마지막 합계 행이 `{t("global")}` 라벨을 쓴다. 값은 `global2026(matrix)`로 권역 총합이다. | `app/web-next/components/stages/market/SizingCharts.tsx:339` |
| 시나리오 권역 표 합계 행 | `RegionScenarioTable`의 합계 행이 `{t("global")}` 라벨을 쓰고, 값은 권역별 `regionTotal`의 시나리오 합이다. | `app/web-next/components/stages/market/SizingScenarioCharts.tsx:86` |
| 연도별 점유율 표 합계 행 | 합계 행 라벨이 `{t("globalTotalMarket")}`("글로벌 총시장 ($B)")이고, 캡션 `regionalShareByYearAnd`도 "연도별 권역 점유율 및 글로벌 총시장"이다. 값은 권역별 점유율 분모·합계 `totals[y]`다. | `app/web-next/components/stages/market/SizingScenarioCharts.tsx:228`; ko.json `stages.s1.sizingScenarioCharts.regionalShareByYearAnd` |
| 로케일 값 | `stages.s1.sizingCharts.global` = "글로벌"/"Global", `stages.s1.sizingScenarioCharts.global` = "글로벌"/"Global", `stages.s1.sizingScenarioCharts.globalTotalMarket` = "글로벌 총시장 ($B)"/"Global total market ($B)". | `app/web-next/locales/ko.json:4404, 4616, 4617`; `app/web-next/locales/en.json:4404, 4616, 4617` |
| 키 사용처 | 세 키는 위 3개 컴포넌트 위치에서만 쓰인다(다른 컴포넌트 사용 없음). `regionalShareByYearAnd`는 `SizingScenarioCharts.tsx` 캡션에서만 쓰인다. | `grep`로 `app/web-next` 확인 |
| 바꾸지 않는 용어 | `market.sizing.scope.global`("국외(세계)"), `market.sizing.geography.global`("국외(세계)"), "글로벌 CAGR" 비교 문구(`comparesTheImpliedGlobalCagr`)는 시장 **범위** 또는 CAGR 비교 용어이지 권역 합계 행 라벨이 아니다. | ko.json `market.sizing.scope`/`geography`; `SizingGrowthTabs.tsx:201` |

### 1.2 재분석 시 저장 범위가 있으면 국내/국외를 고를 수 없음

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 모달 초기 단계 | `initialLinkModalStep(rerunAnalysisId, storedGeography)`는 재분석 && `storedGeography === null`일 때만 `"geography"`, 그 외는 `"candidates"`. 저장 범위 재분석은 1단계를 건너뛴다. | `app/web-next/lib/link-analysis-queue.ts:29–35` |
| 모달 열기 | 재분석 분기에서 `step = initialLinkModalStep(...)`, `marketGeography: candidateStep ? (storedGeography ?? "") : ""`. 저장 범위가 있으면 후보 단계로 바로 열고 즉시 후보 조회. | `useMarketLinking.ts:155–171` |
| `이전` 버튼 | `backToGeographyStep`은 `rerunAnalysisId === null \|\| storedGeography !== null`이면 무시. 모달의 `canGoBack`도 레거시 NULL 재분석만 참. | `useMarketLinking.ts:186–190`; `LinkCandidatesModal.tsx:59` |
| 1단계 문구 | 1단계는 항상 `legacyRerunGeographyNote`("시장 범위가 지정되지 않은 기존 분석")를 보여준다. 저장 범위 안내 문구·선택값 초기화가 없다. | `LinkCandidatesModal.tsx:109–140` |
| 재분석 제출 본문 | 저장 범위 보유 시 `{}`(상속)만 보내고 `market_geography_change`를 보낼 UI가 없다. 레거시 NULL은 `{ market_geography: chosen }`을 보낸다. | `useMarketLinking.ts:223–239` |
| `effectiveGeography` | 응답 `market_geography`가 `domestic`/`global`이면 그 값, 아니면 `storedGeography ?? marketGeography`. | `useMarketLinking.ts:236–241`; `LinkCandidatesModal.tsx:62` |
| 1단계 게이트 | `canProceedFromGeographyStep(geo)`는 `geo !== ""`만 본다. 사유 입력·검증 없음. | `link-analysis-queue.ts:38–40` |
| 저장 범위 직접 POST | 불완전 매트릭스·균등 폴백 배너·성장 탭 CTA·전파 패널 "반영"은 `legacyGeography`가 `true`일 때만 모달로 가고, 저장 범위 분석은 컴포넌트가 직접 `POST …/rerun` 한다. | `MarketReport.tsx:241–246`; `UniformFallbackNotice.tsx:58–63`; `SizingGrowthTabs.tsx:94–112`; `GrowthBannerViews.tsx:90–92`; `PropagationPanel.tsx:347–356` |
| 모든 UI 재분석이 공유하는 모달 | `MarketAnalysisStage`가 `LinkCandidatesModal`을 마운트하고(목록·상세 뷰) `onRequestRerun`과 `onAddLinked`가 모두 `openLinkModal`을 호출한다. `rerunAnalysis`도 `openLinkModal`을 호출한다. | `MarketAnalysisStage.tsx:165–168, 183, 243`; `IndustryTable.tsx` `rerunAnalysis` |
| 백엔드 계약(기존) | `/rerun`은 `market_geography_change`(또는 `market_geography` 축약)를 `parseMarketGeographyInput`으로 파싱한다. 저장 범위와 다르면 `confirm_scope_change === true` && `reason.trim() !== ""`을 요구(아니면 400 `scope_change_requires_confirmation`), 충족 시 `market_geography` 갱신 + `market_sizing_analysis.scope_changed` 감사(target `${id}#market-geography:${stored}->${chosen}`). 레거시 NULL + 명시 값은 사유 없이 `market_geography`·`market_geography_declared_at/by` 저장 + `scope_declared_explicit` 감사. early-return 경로에서 요청 지리가 저장값과 다르거나 저장값이 NULL이면 409 `active_analysis_geography_mismatch`. 성공 응답은 `{ analysis_id, status, market_geography }`. | `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts:37–71, 108–156, 158–186, 196–248, 265–282` |
| 오류 문구 | `errors.codes.scope_change_requires_confirmation`, `errors.codes.active_analysis_geography_mismatch` 존재. | ko.json `errors.codes` |
| 대체 대상 결정 | 2026-12-15 설계 D-11("이전은 레거시만")·D-15("저장 범위 재분석은 1단계 건너뜀")·D-17 3~6번(저장 범위 직접 POST 유지). | `docs/designs/2026-12-15-s1-new-analysis-geography-value-chain-design.md:42, 46, 358–361` |

---

## 2. 결정 상세

### D-1 · D-2 — 권역 합계 라벨과 i18n 키

**컴포넌트 변경**

```tsx
// SizingCharts.tsx:339
<td className="font-semibold">{t("total")}</td>

// SizingScenarioCharts.tsx:86
<td className="font-semibold">{t("total")}</td>

// SizingScenarioCharts.tsx:228
<td className="font-semibold">{t("totalMarket")}</td>
```

**로케일 키 변경 (ko / en)**

| 네임스페이스 | 구 키 → 신 키 | ko | en |
|---|---|---|---|
| `stages.s1.sizingCharts` | `global` → `total` | `총합` | `Total` |
| `stages.s1.sizingScenarioCharts` | `global` → `total` | `총합` | `Total` |
| `stages.s1.sizingScenarioCharts` | `globalTotalMarket` → `totalMarket` | `총합 ($B)` | `Total ($B)` |
| `stages.s1.sizingScenarioCharts` | `regionalShareByYearAnd` (키 유지, 값 변경) | `연도별 권역 점유율 및 총합` | `Regional share by year and total` |

- 키 이름을 바꾸는 이유: 값만 "총합"으로 바꾸고 키를 `global`로 두면 다음 사람이 다시 "글로벌 = 권역 합계"로 오해한다. 사용처가 3곳뿐이라 구 키를 남기지 않고 삭제한다(중복·미사용 키 방지).
- 권역 행 라벨(`r.label`), 표 캡션 `n2030OutlookByScenarioAnd`, 단일 권역 각주·차트 시리즈 등은 변경하지 않는다.
- `market.sizing.scope.*`, `market.sizing.geography.*`, "글로벌 CAGR" 문구 등 시장 범위·비교 용어는 요구 범위 밖이므로 그대로 둔다.

### D-3 · D-4 · D-5 · D-6 — 재분석 시장 범위 단계 상태 기계

```ts
// app/web-next/lib/link-analysis-queue.ts (순수, React 비의존)
export type LinkModalStep = "geography" | "candidates";
export type MarketGeographyValue = "domestic" | "global";
export type RerunGeographyMode = "inherit" | "declare" | "change";

/** 신규(null) → "candidates". 재분석 → 저장 범위 유무와 무관하게 항상 "geography". */
export function initialLinkModalStep(
  rerunAnalysisId: string | null,
  _storedGeography: MarketGeographyValue | null,
): LinkModalStep;

/** 1단계 선택 게이트(신규·공통): 범위 선택 필수. */
export function canProceedFromGeographyStep(geo: "" | MarketGeographyValue): boolean;

/** 저장 범위와 다른 범위를 고른 경우(변경 모드)인가. */
export function isRerunGeographyChange(
  chosen: "" | MarketGeographyValue,
  stored: MarketGeographyValue | null,
): boolean;

/** 재분석 1단계 `다음` 게이트: 범위 선택 + (변경 모드이면) 사유 비어 있지 않음. */
export function canProceedFromRerunGeographyStep(
  chosen: "" | MarketGeographyValue,
  stored: MarketGeographyValue | null,
  reason: string,
): boolean;

export type RerunGeographyRequest =
  | { ok: false; reason: "geography_required" | "reason_required" }
  | { ok: true; mode: RerunGeographyMode; payload: Record<string, unknown> };

/** 재분석 본문 지리 필드를 단일 규칙으로 만든다(D-7). */
export function resolveRerunGeographyRequest(input: {
  chosen: "" | MarketGeographyValue;
  stored: MarketGeographyValue | null;
  reason: string;
}): RerunGeographyRequest;
```

`resolveRerunGeographyRequest` 판정:

| 조건 | 결과 |
|---|---|
| `chosen === ""` | `{ ok: false, reason: "geography_required" }` |
| `stored === null` (레거시) | `{ ok: true, mode: "declare", payload: { market_geography: chosen } }` — 사유 불필요(기존 D-16 명시 선언) |
| `chosen === stored` | `{ ok: true, mode: "inherit", payload: {} }` — 범위 필드 미전송(상속) |
| `chosen !== stored` && `reason.trim() === ""` | `{ ok: false, reason: "reason_required" }` |
| `chosen !== stored` && 사유 있음 | `{ ok: true, mode: "change", payload: { market_geography_change: chosen, confirm_scope_change: true, reason: reason.trim() } }` |

`LinkModalState` (`link-candidates-client.ts`) 추가 필드:

```ts
/** 재분석 1단계에서 저장 범위와 다른 범위를 고를 때 입력하는 변경 사유. */
geographyReason: string;
```

초기값 `geographyReason: ""`.

**상태 전이표**

| 현재 상태 | 동작 | 다음 상태 | 비고 |
|---|---|---|---|
| 닫힘 | `openLinkModal(name, null, { marketGeography })` (신규) | 기존과 동일: `step="candidates"`, 즉시 후보 조회, `geographyReason=""` | 신규 분석 변경 없음 |
| 닫힘 | `openLinkModal(name, analysisId, { propagationItemId? })` (재분석) | lookup 후 `step="geography"`, `candidatesLoaded=false`, `loading=false`, `storedGeography`, `marketGeography = storedGeography ?? ""`, `geographyReason=""` | 저장 범위 있으면 select에 그 값이 미리 선택됨. 후보 조회 없음. 조회 실패는 `storedGeography=null` fail-safe(레거시와 동일: 빈 값 필수) |
| 1단계(재분석 공통) | 범위 select(`rerun-geography-selector`) 변경 | `marketGeography = "" \| domestic \| global` | `isRerunGeographyChange`가 true면 경고·사유 입력란 표시. 레거시(빈 값)는 사유 입력란 없음 |
| 1단계(재분석 공통, 변경 모드) | 사유 입력 | `geographyReason = 입력값` | 입력할 때마다 상태 갱신. `geographyReason.trim() !== ""`이면 `다음` 활성 |
| 1단계(재분석 공통) | `다음` (`nextFromGeographyStep`) | `step="candidates"`; `candidatesLoaded=false`면 `candidatesLoaded=true, loading=true` + `fetchCandidates(primaryName, epoch)` 1회 | `canProceedFromRerunGeographyStep(...)` 미통과·`running`이면 무시. `geographyReason`·`marketGeography` 보존 |
| 2단계(모든 재분석) | `이전` (`backToGeographyStep`) | `step="geography"` (후보·선택·`candidatesLoaded`·`loading`·`marketGeography`·`geographyReason` 보존) | `rerunAnalysisId !== null`이면 항상 허용. `running`이면 비활성. 신규 분석에는 버튼 없음 |
| 2단계 | 후보 체크·재도출 | 기존과 동일 | D-4·D-5 기존 규칙 유지 |
| 2단계 | 제출(`runWithSelections`) | D-7·D-8 | `running` 동안 범위·닫기·이전·체크 비활성. `resolveRerunGeographyRequest`가 `ok:false`면 제출하지 않고 오류 표시(정상 UI에서는 1단계 게이트로 도달 불가 — 방어) |
| 어느 상태 | 닫기/취소/배경 클릭/Escape | 초기 상태 리셋(`geographyReason` 포함) | `running`이면 무시. `epochRef` 증가로 늦은 응답 무시 |

- **후보·선택 보존 규칙(D-6)**: 2단계에서 `이전`으로 돌아가 범위를 바꾼 뒤 다시 `다음`을 눌러도 후보 목록·선택(`selected`)·`substitutes`는 **지우지 않는다**(재조회 없음). 2단계 상단 `confirmedGeography`는 `storedGeography ?? marketGeography`가 아니라 항상 `marketGeography`(현재 선택값)를 표시한다. `isRerunGeographyChange`가 true이면 2단계 상단에 `scopeChangeNotice`(변경된 범위가 새 버전에 적용됨)를 추가 표시한다. 신규 분석의 `confirmedGeography`도 `marketGeography`로 동일하게 동작한다.
- **`geographyReason` 초기화**: 모달을 새로 열 때/닫을 때 빈 문자열. 범위를 저장값으로 되돌리면 변경 모드가 아니므로 사유 입력란·경고는 숨겨지고 게이트에서 사유를 요구하지 않으며 제출 본문에도 사유가 들어가지 않는다(입력 중이던 텍스트는 상태에 남겨 두어 다시 바꿀 때 재입력 부담을 없앤다).

### D-7 · D-8 — 재분석 제출 계약과 응답 처리

`runWithSelections()` 재분석 분기 개념 코드:

```ts
if (linkModal.rerunAnalysisId) {
  const req = resolveRerunGeographyRequest({
    chosen: linkModal.marketGeography,
    stored: linkModal.storedGeography,
    reason: linkModal.geographyReason,
  });
  if (!req.ok) {
    setError(
      req.reason === "reason_required"
        ? t("scopeChangeReasonRequired")
        : ts("geography.required"),
    );
    return;
  }
  const rerunRes = await api.post<{
    analysis_id: string;
    status: string;
    reused?: boolean;
    market_geography?: string | null;
  }>(`/api/market-overview/analyses/${encodeURIComponent(linkModal.rerunAnalysisId)}/rerun`, {
    ...req.payload,
    ...(linkModal.propagationItemId ? { propagation_item_id: linkModal.propagationItemId } : {}),
  });
  anchorId = rerunRes.data.analysis_id;
  effectiveGeography =
    rerunRes.data.market_geography === "domestic" || rerunRes.data.market_geography === "global"
      ? rerunRes.data.market_geography
      : (linkModal.marketGeography as MarketGeographyValue);
}
```

- **세 요청 형태**

```jsonc
// 1) 상속 (chosen === stored)
{ "propagation_item_id": "optional" }

// 2) 레거시 NULL 최초 선언 (stored === null) — 사유 없음, "global"도 저장
{ "market_geography": "domestic | global", "propagation_item_id": "optional" }

// 3) 저장 범위 변경 (stored !== null && chosen !== stored) — 사유 필수
{
  "market_geography_change": "domestic | global",
  "confirm_scope_change": true,
  "reason": "non-empty trimmed reason",
  "propagation_item_id": "optional"
}
```

- **`confirm_scope_change: true`의 의미**: 사용자가 UI에서 1단계에 경고를 보고 사유를 직접 입력하고 `다음` → `재분석 시작`을 눌렀다는 확인이다. 서버는 `confirm === true && reason.trim() !== ""`일 때만 변경을 허용한다(기존 계약 그대로).
- **백엔드 계약(변경 없음, 확인된 현재 동작)**
  - 요청 지리는 `market_geography_change` 우선, 없으면 `market_geography`. 파싱 실패(`both`·배열 등) → 400 `invalid_market_geography`, 명시 빈 값/null → 400 `market_geography_required`.
  - 저장 범위 보유 + 다른 범위 + 확인/사유 누락 → 400 `scope_change_requires_confirmation`.
  - 성공 시 한 트랜잭션에서 상태 변경 + 지리 UPDATE + 감사(`scope_changed` 또는 `scope_declared_explicit`) + (있으면) 전파 항목 전이 + `market_sizing_analysis.rerun` 감사.
  - 성공 응답 200 `{ analysis_id, status: "completed"|"in_progress", market_geography: chosen ?? stored }`, `meta: { rerun, rerunInProgress }`.
  - early-return(in_progress/pending/rerun_in_progress=1) 경로: 요청 지리가 없거나 저장값과 같으면 200 `{ analysis_id, status, reused: true, market_geography: stored }`; 요청 지리가 저장값과 다르거나 저장값이 NULL이면 409 `active_analysis_geography_mismatch`(details: `analysis_id`, `stored_market_geography`, `requested_market_geography`, `status`), 쓰기 없음.
- **클라이언트 오류 처리**: 대상 `/rerun` 실패(400/409 포함)는 `catch`에서 `setError(err.message)`, 모달 유지(2단계), `running=false` → 사용자는 `이전`으로 1단계 복귀해 범위를 저장값으로 되돌리거나 원인을 수정해 재시도할 수 있다. 연계 산업 POST는 대상 성공 뒤에만 순차 실행하며(기존 D-6/D-9), 모든 연계 payload의 `market_geography`는 응답 기반 `effectiveGeography`다.
- **전파 패널 "반영"**: 모달로 열린 경우에도 제출 시 `propagation_item_id`가 함께 전송되어야 한다(`openLinkModal(..., { propagationItemId: id })` → `runWithSelections` 본문). 서버가 항목을 `rerun_started`로 전이하므로 모달 제출 성공 후 `refreshOverview()`로 항목 상태가 갱신된다.

### D-9 — 모든 단건 재분석 진입점을 모달로 통일

| # | 진입점 | 현재(저장 범위) | 변경 후 |
|---|---|---|---|
| 1 | `IndustryTable` 행 `재분석` → `rerunAnalysis` | 모달 2단계 | 모달 1단계(저장 범위 미리 선택) |
| 2 | `MarketAnalysisStage` 리포트 CTA "연계 산업 이어서 분석" → `openLinkModal(name, analysisId)` | 모달 2단계 | 모달 1단계(저장 범위 미리 선택) |
| 3 | `MarketReport` `IncompleteMatrixNotice` `재분석` | `legacyGeography`면 모달, 저장이면 직접 POST | 항상 `onRequestRerun(analysisId)` → 모달 1단계. 직접 POST 제거 |
| 4 | `UniformFallbackNotice` `재분석` | 같음 | 항상 `onRequestRerun(analysisId)`. 직접 POST 제거 |
| 5 | `SizingGrowthTabs` / `GrowthBannerViews` 성장 탭 CTA | `legacyGeography`면 모달, 저장이면 직접 POST | 항상 `onRequestRerun(analysisId)`(내부 `openRerunPopup`). `directRerunHandler`·`legacyGeography` prop 제거 |
| 6 | `PropagationPanel` "반영" | `legacyGeography`면 모달(`propagationItemId`), 저장이면 직접 POST | 항상 `onRequestRerun(analysisId, { propagationItemId: id })`. 직접 POST 제거 |
| 7 | `PropagationBatchPanel` 일괄 반영 → `POST /propagation-batches` | 저장 범위는 작업 큐로 상속, 레거시는 409 | **변경 없음(범위 밖)** |
| 8 | `calibration-cycle/route.ts` | 같음 | **변경 없음(범위 밖)** |
| 9 | MCP `in-process-port.ts`·직접 API 호출자 | `/rerun` 본문 선택 | **API 계약 변경 없음** |

- `onRequestRerun?: (analysisId: string, opts?: { propagationItemId?: string }) => void` 시그니처는 유지한다. `MarketReport`는 `MarketAnalysisStage`가 항상 콜백을 넘기지만, prop이 없는 렌더(방어)에서는 재분석 버튼을 렌더하지 않는다(직접 POST로 몰래 빠지지 않는다).
- `MarketReport`의 `legacyGeography` 계산(`currentAnalysis?.market_geography === null`)과 하위 컴포넌트 전달은 리팩터링으로 제거한다. `MarketReport`/`UniformFallbackNotice`/`SizingGrowthTabs`/`GrowthBannerViews`/`PropagationPanel`에서 `api.post(.../rerun)` 호출을 없앤다.
- `GrowthBannerViews`의 `RerunAction`은 `onRequestRerun`만 호출한다(`onRerun`/`legacyGeography` prop 제거). `SizingGrowthTabs`의 `rerunStarted` 로컬 상태·`directRerunHandler`·`rerunError` 직접 POST용 상태는 제거하거나 모달 알림으로 일원화한다. `IncompleteMatrixNotice`·`UniformFallbackNotice`의 `started`/오류 로컬 상태는 직접 POST 제거와 함께 정리한다.

---

## 3. UI 구조·문구·접근성

### 3.1 1단계(재분석 공통) 렌더

```
제목: 시장 범위 확인 — {산업명}
[1/2단계]  (저장 범위 있음: storedRerunGeographyNote(p1=저장 범위 라벨)
            저장 범위 없음: legacyRerunGeographyNote)
시장 범위 *  [ select: 시장 범위 선택이 필요합니다 / 국내(한국) / 국외(세계) ]
              (힌트: domesticHint | globalHint | required)
— 변경 모드일 때만 —
[경고] scopeChangeWarning(p1=저장 범위, p2=선택 범위)
변경 사유 (필수) *
[ textarea / text input: scopeChangeReasonPlaceholder ]
(비어 있으면) scopeChangeReasonRequired
[취소] [다음]
```

- `data-testid="rerun-geography-selector"`는 기존처럼 label 래퍼에 둔다.
- 사유 입력 컨트롤: `<textarea>`(2행, `maxLength={500}`, `rows={2}`) 또는 단일 `<input type="text">`. 긴 사유를 위해 `textarea`로 한다. `id="rerun-geography-reason"`, `<label htmlFor>` 연결.
- `다음` 버튼: `disabled={!canProceedFromRerunGeographyStep(marketGeography, storedGeography, geographyReason) || loading || running}`.
- 2단계 상단: `confirmedGeography(p1=현재 선택 범위 라벨)` + `selectLinkedStepIndicator`; 변경 모드이면 `scopeChangeNotice(p1=선택 범위 라벨)` 추가(경고 색이 아닌 muted 안내). `이전` 버튼은 `rerunAnalysisId !== null`이면 항상 렌더(`running` 동안 비활성), 신규 분석은 미렌더.

### 3.2 i18n 키 (ko / en)

권역 합계(D-1·D-2)

| 키 | ko | en |
|---|---|---|
| `stages.s1.sizingCharts.total` | `총합` | `Total` |
| `stages.s1.sizingScenarioCharts.total` | `총합` | `Total` |
| `stages.s1.sizingScenarioCharts.totalMarket` | `총합 ($B)` | `Total ($B)` |
| `stages.s1.sizingScenarioCharts.regionalShareByYearAnd` | `연도별 권역 점유율 및 총합` | `Regional share by year and total` |

(구 키 `stages.s1.sizingCharts.global`, `stages.s1.sizingScenarioCharts.global`, `stages.s1.sizingScenarioCharts.globalTotalMarket`는 삭제.)

재분석 지리 단계 — `stages.s1.linkCandidatesModal` 추가/유지

| 키 | ko | en |
|---|---|---|
| `geographyStepTitle` (유지) | `시장 범위 확인` | `Confirm market geography` |
| `geographyStepIndicator` (유지) | `1/2단계` | `Step 1 of 2` |
| `legacyRerunGeographyNote` (유지) | `이 분석은 시장 범위(국내/국외)가 지정되지 않은 기존 분석입니다. 재분석 전에 시장 범위를 확인해 주세요.` | `This analysis predates market geography and has no domestic/overseas designation. Confirm the market geography before re-analysis.` |
| `storedRerunGeographyNote` (신규, `{p1}`) | `현재 저장된 시장 범위는 {p1}입니다. 그대로 재분석하거나 국내/국외를 바꿀 수 있습니다.` | `The stored market geography is {p1}. Keep it for re-analysis or change it to domestic/overseas.` |
| `scopeChangeWarning` (신규, `{p1}`, `{p2}`) | `저장된 시장 범위({p1})와 다른 범위({p2})로 변경합니다. 재분석을 시작하면 새 버전의 시장 범위가 바뀌고 사유가 기록됩니다.` | `This changes the stored market geography ({p1}) to {p2}. Starting re-analysis changes the new version's market geography and records the reason.` |
| `scopeChangeReasonLabel` (신규) | `변경 사유 (필수)` | `Reason for change (required)` |
| `scopeChangeReasonPlaceholder` (신규) | `시장 범위를 바꾸는 이유를 입력하세요` | `Enter why the market geography is changing` |
| `scopeChangeReasonRequired` (신규) | `시장 범위를 변경하려면 사유를 입력해야 합니다.` | `A reason is required to change the market geography.` |
| `scopeChangeNotice` (신규, `{p1}`) | `재분석 시작 시 변경된 시장 범위({p1})가 새 버전에 적용됩니다.` | `The changed market geography ({p1}) applies to the new version when re-analysis starts.` |
| `next` (유지) | `다음` | `Next` |

`stages.s1.useMarketLinking` 신규

| 키 | ko | en |
|---|---|---|
| `scopeChangeReasonRequired` | `시장 범위를 변경하려면 사유를 입력해야 합니다.` | `A reason is required to change the market geography.` |

- 기존 `errors.codes.scope_change_requires_confirmation`, `errors.codes.active_analysis_geography_mismatch`, `market.sizing.geography.*`는 그대로 재사용한다.
- ICU 보간은 문장 단위로 조립하고, ko/en 키 집합을 완전히 같게 유지한다.

### 3.3 접근성 (WCAG 2.1 AA)

- **레이블·필수 표시**: 범위 `<select>`는 `<label>`로 감싼 기존 구조 유지, `aria-required="true"`, `aria-describedby="geo-hint-link-modal geo-change-warning"`(변경 모드일 때 경고 연결). 사유 `<textarea>`는 `<label htmlFor="rerun-geography-reason">`와 명시적 연결, `aria-required="true"`, `aria-describedby`(힌트 `scopeChangeReasonRequired`), 사유가 비어 `다음`이 비활성인 상태에서는 `aria-invalid="true"`를 적용한다(오류 텍스트는 색만 아니라 텍스트로 표시).
- **키보드·포커스**: 기존 `useModalFocus` 포커스 트랩·Escape 닫기 유지. 단계 전환 시 1→2는 2단계 제목으로, 2→1은 select로 포커스 이동(기존 effect 유지). 변경 모드에서 사유는 Tab 순서로 select 다음에 온다. `다음`·`이전`·`재분석 시작`은 네이티브 `<button type="button">`이며 키보드로 조작 가능하다.
- **비활성 사유 노출**: `다음`이 비활성인 이유(범위 미선택 또는 사유 미입력)가 항상 인라인 텍스트로 보인다. `disabled` 버튼 옆에 이유를 함께 렌더해 색·비활성만으로 판단하게 하지 않는다.
- **알림**: 경고는 `role="alert"` 남발을 피하고 `id` 연결 문단으로 두며, 서버 오류(400/409)는 기존 `role="alert"` 오류 문단에 표시한다. 성공 알림(`linkNotice`)은 `role="status"` 유지.
- **표 합계 행**: 라벨은 텍스트로만 제공되고 색 의존 없음. 기존 표 구조·대비 토큰 변경 없음. 390px 폭에서 경고·사유 입력란이 가로 스크롤 없이 줄바꿈되도록 `flex-col`·`w-full`을 사용한다.
- **터치 타깃**: 기존 `btn-ghost`/`btn-primary`/`sizing-new-input` 토큰 크기 준수(최소 24×24 CSS px, 모바일 목표 44px).

### 3.4 Preview Verification (ADR-0070)

구현 PR에 다음 증거를 첨부한다:
1. ko/en 각각 권역 구성 표·시나리오 권역 표·연도별 점유율 표에서 합계 행 라벨이 "총합"/"총합 ($B)"/"Total"/"Total ($B)"로 보이는 스크린샷.
2. 저장 범위(`domestic`) 분석 재분석: 목록 `재분석` → 1단계에 국내(한국) 미리 선택 → `다음` → 2단계 → `이전` → 범위 `global` 선택 시 경고·사유 입력란 표시, 사유 비면 `다음` 비활성, 사유 입력 후 활성 → `다음` → 2단계 변경 안내 → `재분석 시작` → DB `market_geography='global'` + `market_sizing_analysis.scope_changed` 감사 확인.
3. 저장 범위 그대로 유지(`다음` → `재분석 시작`): 요청 본문에 지리 필드 없음(상속), 감사 `scope_changed` 없음.
4. 레거시 NULL 분석: 기존 `legacyRerunGeographyNote`, 빈 값 필수, 명시 선택 후 `scope_declared_explicit` 감사.
5. 저장 범위 직접 POST였던 진입점(불완전 매트릭스·균등 폴백 배너·성장 탭 CTA·전파 패널 "반영") → 모두 모달 1단계 경유, 전파 패널 제출 시 `propagation_item_id` 전송·항목 `rerun_started` 확인.
6. 390px·1440px 폭, 키보드-only 경로(Tab/Shift+Tab/Escape/Enter), axe 검사 심각·치명 0건.
7. 신규 분석 경로 4클릭 wayfinding 유지(1단계 없음).

---

## 4. 파일 변경 목록

| 파일 | 변경 |
|---|---|
| `app/web-next/components/stages/market/SizingCharts.tsx` | 339행 `t("global")` → `t("total")` |
| `app/web-next/components/stages/market/SizingScenarioCharts.tsx` | 86행 `t("global")` → `t("total")`; 228행 `t("globalTotalMarket")` → `t("totalMarket")` |
| `app/web-next/locales/ko.json`, `en.json` | 합계 키 이름·값 변경 + 캡션 값, `stages.s1.linkCandidatesModal.*` 신규 키, `stages.s1.useMarketLinking.scopeChangeReasonRequired` |
| `app/web-next/lib/link-analysis-queue.ts` | `initialLinkModalStep` 재분석 항상 `"geography"`; `isRerunGeographyChange`, `canProceedFromRerunGeographyStep`, `resolveRerunGeographyRequest` 추가 |
| `app/web-next/components/stages/market/link-candidates-client.ts` | `LinkModalState.geographyReason` 추가·`emptyLinkModal()` 초기값·주석 갱신 |
| `app/web-next/components/stages/market/useMarketLinking.ts` | 재분석 오픈 시 항상 1단계 + 저장 범위 미리 선택; `geographyReason` setter 노출; `nextFromGeographyStep` 새 게이트; `backToGeographyStep` 모든 재분석 허용; `runWithSelections` `resolveRerunGeographyRequest` 사용 |
| `app/web-next/components/stages/market/LinkCandidatesModal.tsx` | 1단계 저장/레거시 문구 분기, 경고·사유 입력란, `다음` 게이트, `canGoBack` 모든 재분석, 2단계 `confirmedGeography`=`marketGeography`, 변경 안내, 접근성 속성 |
| `app/web-next/components/stages/market/MarketReport.tsx` | `legacyGeography` prop·`IncompleteMatrixNotice` 직접 POST 제거, 항상 `onRequestRerun` |
| `app/web-next/components/stages/market/UniformFallbackNotice.tsx` | `legacyGeography`·직접 POST 제거, 항상 `onRequestRerun` |
| `app/web-next/components/stages/market/SizingGrowthTabs.tsx` | `directRerunHandler`·`legacyGeography` 제거, CTA 모두 `onRequestRerun` |
| `app/web-next/components/stages/market/GrowthBannerViews.tsx` | `RerunAction`/`GrowthStalenessCard`의 직접 `onRerun`·`legacyGeography` 제거, `onRequestRerun` 단일 경로 |
| `app/web-next/components/stages/market/PropagationPanel.tsx` | `legacyGeography` 분기·직접 POST 제거, 항상 `onRequestRerun(analysisId, { propagationItemId: id })` |
| `app/web-next/components/stages/market/MarketAnalysisStage.tsx` | (변경 없음 확인) `onRequestRerun`이 `openLinkModal`로 연결, 모달 마운트 |
| `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts` | 변경 없음(기존 계약 확인만) |

## 5. 테스트 계획

### 5.1 순수 경계 (`tests/unit/link-analysis-queue.test.ts`)

- `initialLinkModalStep`: 신규(null, null/domestic) → `"candidates"`; 재분석은 저장 `domestic`/`global`/NULL 모두 → `"geography"`.
- `isRerunGeographyChange`: 선택 빈 값·stored NULL·같은 값 → false; stored `domestic` + `global` → true.
- `canProceedFromRerunGeographyStep`: 빈 선택 false; 레거시 NULL + 선택 → true(사유 무관); stored 동일 선택 → true; stored 다른 선택 + 빈/공백 사유 → false; 사유 있음 → true.
- `resolveRerunGeographyRequest`: 빈 선택 `geography_required`; 레거시 → `mode:"declare"` payload `{ market_geography }`(사유 없음); 동일 → `mode:"inherit"` payload `{}`; 변경 + 빈 사유 → `reason_required`; 변경 + 사유 → `mode:"change"` payload `{ market_geography_change, confirm_scope_change: true, reason: trim }`.
- 기존 `buildLinkedQueuePayloads` 테스트 유지(모든 payload가 `effectiveGeography` 사용).

### 5.2 UI 렌더·소스 배선 (`tests/unit/s1-s2-ui-render.test.ts`, `tests/unit/s1-legacy-reference-retirement-ui.test.ts`)

- `modalState` fixture에 `geographyReason: ""` 추가.
- 저장 범위 재분석 1단계: `rerun-geography-selector` 렌더, select 값이 저장 범위로 미리 선택, `storedRerunGeographyNote` 문구, 후보·체크박스 없음, 사유 입력란 없음, `다음` 활성.
- 저장 범위 재분석 + 다른 범위 선택: 경고·사유 입력란 표시, 사유 비면 `다음` disabled + `scopeChangeReasonRequired`, 사유 입력 시 활성.
- 레거시 NULL 재분석 1단계: 기존 `legacyRerunGeographyNote`, 빈 값 → `다음` disabled, 사유 입력란 없음.
- 2단계: 저장·레거시 모두 `이전` 존재; 신규 분석은 `이전` 없음; 2단계 `confirmedGeography`가 현재 선택값; 변경 모드면 `scopeChangeNotice` 표시.
- i18n: 신규 키 ko/en 존재, 구 `sizingCharts.global`/`sizingScenarioCharts.global`/`globalTotalMarket` 부재, `total`="총합"/"Total", `totalMarket`="총합 ($B)"/"Total ($B)", `regionalShareByYearAnd` 값 갱신, ko/en 키 집합 일치.
- 소스 배선: `useMarketLinking`이 재분석 오픈 시 `step`을 `"geography"`로 초기화하고 `marketGeography`를 `storedGeography ?? ""`로 두며 후보를 즉시 조회하지 않는다(기존 legacy-reference-retirement-ui의 `initialLinkModalStep` 호출 위치 단언 갱신). `runWithSelections`이 `resolveRerunGeographyRequest`를 쓰고 `market_geography_change`/`confirm_scope_change`/`reason`을 전송한다. `MarketReport`/`UniformFallbackNotice`/`SizingGrowthTabs`/`PropagationPanel`에서 `/rerun` 직접 `api.post`가 제거되고 `onRequestRerun`만 사용한다. `PropagationPanel`이 `propagationItemId`를 전달한다.
- `SizingCharts`/`SizingScenarioCharts` 소스 또는 렌더 검사: `t("total")`·`t("totalMarket")` 사용, `t("global")`·`t("globalTotalMarket")` 미사용.

### 5.3 E2E 시나리오 (`tests/scenarios/wayfinding.test.ts`)

- 기존 저장 범위 스킵 테스트 대체: 저장 범위(`domestic`) 행 `재분석` → 모달 1단계 열림, `rerun-geography-selector` select 값 `domestic`, 후보 요청 0건 → `다음` → 2단계 → `이전`으로 1단계 복귀(후보 재조회 없음) → 닫기.
- 저장 범위 변경 시나리오: `재분석` → `global` 선택 → 경고·사유 표시 → 사유 입력 전 `다음` disabled → 사유 입력 → `다음` → `재분석 시작` → DB `market_geography='global'`, 감사 `market_sizing_analysis.scope_changed` target `…<id>#market-geography:domestic->global` 확인.
- 저장 범위 유지 시나리오: 1단계 그대로 `다음` → `재분석 시작` → 저장 범위 유지, `scope_changed` 감사 없음.
- 기존 레거시 NULL 시나리오·신규 분석 4클릭 시나리오 유지.

### 5.4 회귀

- `tests/unit/s1-pinning-routes.test.ts`의 `/rerun` 계약 테스트(상속·변경 400/감사·레거시 선언·early-return 409)는 백엔드 무변경이므로 그대로 통과해야 한다.
- `tests/unit/linked-analysis-chaining.test.ts`, `tests/unit/sizing-propagation*.test.ts` 회귀 유지.
- UI·i18n 테스트(키 집합 일치) 전체 통과.

## 6. 위험·범위 밖·열린 이슈

- **위험**: 저장 범위 재분석이 1단계를 추가로 거치면서 클릭 수가 1회 늘어난다. 이는 사용자 요구("재분석 시에도 국내와 국외를 선택할 수 있어야")에 따른 의도된 변경이며 신규 분석 4클릭 예산·E2E 클릭 수와는 별개다(wayfinding은 신규 분석 경로만 측정).
- **위험**: 진행 중/대기 중인 분석에 다른 범위를 골라 재분석하면 서버가 409 `active_analysis_geography_mismatch`로 거절한다. UI는 오류를 표시하고 모달 2단계에 머무르며 `이전`으로 저장 범위를 선택해 다시 시도하거나 완료 후 재시도하도록 유도한다(문구는 기존 오류 카탈로그).
- **위험**: 2단계에서 `이전`으로 돌아가 범위를 바꿔도 후보 목록은 유지된다(D-6). 후보 목록은 산업명 기준이라 범위와 무관하므로 재조회하지 않는다. 연계 산업에는 변경 후 범위가 일관되게 전송된다.
- **범위 밖**: batch 일괄 재분석(`PropagationBatchPanel`·`propagation-batches`)과 보정 사이클(`calibration-cycle`)의 범위 선택 UI, `/rerun` 백엔드 계약·스키마 변경, 저장 범위가 아닌 다른 화면의 "글로벌" 용어(시장 범위 "국외(세계)", 글로벌 CAGR 비교 등), 권역 표의 행 헤더 시맨틱 리팩터링.
- **열린 이슈**: 없음. 구현 중 i18n 키 이름은 기존 규칙(네임스페이스 내 camelCase)을 따르되 의미·문구는 본문을 유지한다.
