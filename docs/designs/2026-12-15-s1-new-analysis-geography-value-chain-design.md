---
title: "S1 산업 분석 — 시장 범위(국내/국외) 확인과 가치사슬 연계 산업 선택·큐잉, 레거시 재분석 범위 확인, SECTION_SCOPE 원인 수정"
status: implemented (2026-12-15)
lang: ko
lang_reason: source-material
spec: 2026-12-15-s1-new-analysis-geography-value-chain-design
date: 2026-12-15
last_updated: 2026-12-15
related: app/web-next/components/stages/market/useMarketLinking.ts, app/web-next/components/stages/market/LinkCandidatesModal.tsx, app/web-next/components/stages/market/IndustryListSection.tsx, app/web-next/components/stages/market/useMarketData.ts, app/web-next/components/stages/market/MarketAnalysisStage.tsx, app/web-next/components/stages/market/MarketReport.tsx, app/web-next/components/stages/market/UniformFallbackNotice.tsx, app/web-next/components/stages/market/SizingReport.tsx, app/web-next/components/stages/market/SizingGrowthTabs.tsx, app/web-next/components/stages/market/GrowthBannerViews.tsx, app/web-next/components/stages/market/useSizingReport.ts, app/web-next/components/stages/market/PropagationPanel.tsx, app/web-next/components/stages/market/PropagationBatchPanel.tsx, app/web-next/components/stages/market/types.ts, app/web-next/app/api/market-overview/analyses/route.ts, app/web-next/app/api/market-overview/analyses/[id]/route.ts, app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts, app/web-next/app/api/market-overview/related-candidates/route.ts, app/web-next/app/api/market-overview/propagation-batches/route.ts, app/web-next/app/api/market-overview/industry/[industryId]/calibration-cycle/route.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/section-scope.ts, app/web-next/lib/link-analysis-queue.ts, app/web-next/lib/mcp/in-process-port.ts, app/web-next/locales/ko.json, app/web-next/locales/en.json, tests/unit/link-analysis-queue.test.ts, tests/unit/s1-s2-ui-render.test.ts, tests/unit/s1-market-scope.test.ts, tests/unit/s1-pinning-routes.test.ts, tests/unit/s1-single-source-pinning.test.ts, tests/unit/linked-analysis-chaining.test.ts, tests/unit/sizing-propagation.test.ts, tests/unit/sizing-propagation-batch.test.ts, tests/unit/execution-job-rerun-lock.test.ts, tests/scenarios/wayfinding.test.ts, docs/designs/2026-09-13-value-chain-linkage-queue-design.md, docs/designs/2026-12-14-s1-single-source-pinning-design.md
---

# S1 산업 분석 — 시장 범위 확인, 가치사슬 연계 산업 선택·큐잉, 레거시 재분석 팝업, SECTION_SCOPE 수정 (최종 개정)

- **Status**: implemented (2026-12-15, DEC-20261215-02; PR #1189 merge `485d027a`)
- **요구 1(구속, 사용자 2026-12-15)**: "S1 산업분석을 시작하려고 할 때 국내 / 국외 선택을 먼저 확인한 뒤 가치사슬을 선택할 수 있도록 하면 좋을 듯 해. 더불어 가치사슬 산업을 선택할 수 없는 문제가 발생하고 있어."
- **요구 2(구속, 사용자 2026-12-15)**: "기존에 분석했던 S1의 시장분석의 경우 재분석 시 국내/국외 지정이 안되어 있기 때문에 해당 영역에 대한 확인을 팝업을 통해 확인하도록 하면 좋을 듯 한데 어떻게 생각해. 그렇게 하면 시장분석 시 실패하는 문제가 해결될 듯 해."
- **최종 사용자 확정 결정**:
  - **Q-1 (확정)**: "연계 산업도 분석해야 해." — 대상 분석 POST가 `reused:true`(진행 중·대기 중·재분석 중)여도 선택한 연계 산업은 **반드시** 큐에 등록해 분석한다. "건너뛰고 안내" 동작·문구는 설계에서 제거한다.
  - **Q-2 (확정)**: **신규 분석은 4클릭을 유지한다.** 신규 분석 모드에서는 모달 1단계를 쓰지 않고, **최초 신규 분석 폼(`IndustryListSection`)에 시장 범위(국내/국외) 선택을 둔다**(`data-testid="market-geography-selector"`를 이 컨트롤에 유지). 범위를 고른 뒤 "분석 범위 선택"을 눌러야 후보 모달이 **바로 2단계(가치사슬 연계 산업 선택)**로 열린다. 모달의 시장 범위 단계는 **레거시 재분석(`market_geography IS NULL`) 전용 팝업**으로만 사용한다.
  - **Q-3 (확정)**: 잠금 후보는 5건 대기 큐 상한을 소모하지 않는다. 상한은 이번 제출에서 실제로 새로 큐잉되는 비잠금·관계 화이트리스트 후보만 센다. 버튼 문구의 건수도 같은 수를 쓴다.

### 최종 설계 요지

1. **신규 분석**: 인라인 폼에서 산업명·(선택) KSIC·**시장 범위(필수)**를 입력/선택한다. 범위 미선택이면 제출 버튼 비활성 + 사유 힌트. 제출 시 후보 조회(관련 후보 GET → 비면 LLM POST)를 시작하면서 모달이 **후보 선택 단계**로 바로 열린다 — 범위 확인 전 LLM 호출은 없다(폼 제출이 확인). 2단계에서는 신규·재분석 모두 체크박스로 연계 산업을 선택하고, 선택분은 대상 분석 생성/재사용 뒤 `after_analysis_id` 직렬 대기 큐에 등록한다.
2. **대상 재사용(Q-1)**: `reused:true`여도 연계를 모두 큐잉한다. 서버는 재사용 응답에 저장 범위를 싣고 불일치(저장 NULL 포함)는 409로 막으며, `pending` 앵커는 큐 루트로 펼쳐 `pending` 등록한다. `completed + rerun_in_progress=1` 앵커도 진행 중으로 본다.
3. **레거시 재분석 팝업(Q-2)**: `market_geography IS NULL` 분석의 재분석은 모달 1단계(시장 범위 확인, `rerun-geography-selector`) → 2단계(연계 선택) 순서로 연다. 저장 범위 보유 분석은 1단계 없이 기존처럼 2단계로 연다. 모든 UI 재분석 진입점이 레거시에서 이 팝업을 경유한다.
4. **재분석 라우트 영속화**: 레거시 NULL + 명시 범위는 `"global"`이어도 행에 저장하고 `declared_at/by` + 감사 `market_sizing_analysis.scope_declared_explicit`를 남긴다. 저장 범위 변경은 기존 확인+사유+`scope_changed` 유지.
5. **SECTION_SCOPE 원인 수정**: `jurisdictions: []`일 때 단일 `jurisdiction`을 버리던 파서·정규화기를 고치고(순수 헬퍼 추출), 동일 규제 행 중복을 제거한다. 둘 다 없는 관할은 지어내지 않고 기존 fail-closed를 유지한다.

| # | 결정 | 한 줄 요지 |
|---|---|---|
| D-1 | 모달 상태 기계 | `linkModal.step: "geography" \| "candidates"`. **신규 분석은 항상 `"candidates"`로 연다**(범위는 폼에서 이미 확정). 저장 범위 보유 재분석도 `"candidates"`. `"geography"`는 **레거시 NULL 재분석(D-15)에만** 쓰고, 확인 후 `"candidates"`로 간다. |
| D-2 | 후보 조회 시점 | 후보 GET/LLM POST는 시장 범위가 확정된 뒤에만 시작한다: 신규는 모달을 여는 순간(폼 제출 = 범위 확정), 레거시 재분석은 1단계 `다음` 클릭 시, 저장 범위 재분석은 모달을 여는 순간. `epoch` 가드로 늦은 응답이 새 상태를 덮지 않게 한다. |
| D-3 | 시장 범위 입력 위치(신규) | 신규 분석 폼(`IndustryListSection`)에 필수 select(`data-testid="market-geography-selector"`, 옵션 `""`/`domestic`/`global`, 힌트 `domesticHint`/`globalHint`/`required`)를 둔다. 폼 상태 `newGeography`(`"" \| domestic \| global`, `useMarketData`). 제출 버튼은 `newName.trim()` && `newGeography !== ""`일 때만 활성, 미선택 사유는 인라인 힌트로 표시. 취소/제출 성공 시 범위 초기화. |
| D-4 | 2단계 = 연계 산업 선택(양 모드 공통) | 신규·재분석 모두 비잠금 후보에 체크박스를 렌더한다. `locked`는 미리 선택된 비활성 체크박스. substitutes 섹션 그대로. 신규 모드 "미리보기 전용" 분기·문구 제거. |
| D-5 | 선택 상한 계산 규칙 | `MAX_QUEUE_SELECTIONS = 5`는 **이번 제출에서 실제로 새로 큐잉되는 후보(비잠금 + `primaryName` 제외 + `linked_relation` 화이트리스트 통과)** 수에 적용한다. 잠금 후보는 상한을 소모하지 않는다(Q-3 확정). 상한 도달 시 추가 선택만 막고 해제는 항상 허용. 버튼 라벨의 N은 이 queueable 수다. |
| D-6 | 신규 모드 제출 = 대상 먼저, 연계 큐잉 | 대상 POST(`name_ko`, `ksic_code`, `market_geography: newGeography`) 성공(201 신규 또는 200 `reused:true`) 뒤, 선택 후보를 후보 목록 순서대로 POST(`name_ko`, `after_analysis_id: <대상 analysis_id>`, `linked_relation`, `market_geography: <같은 범위>`). |
| D-7 | 재사용 대상도 연계 큐잉(Q-1 확정) | 대상 `reused:true`여도 **모든** 선택 연계를 POST한다. 서버가 범위 일치를 보장(불일치 409, D-18)하고 `pending` 앵커는 루트로 펼쳐 등록(D-19). "건너뛰고 안내" 로직·문구 없음. |
| D-8 | 관계 화이트리스트 | `linked_relation`은 서버 허용 4값(`전방`·`전전방`·`후방`·`후후방`)만 대기열 대상. 그 외 후보는 체크박스 비활성 + 사유 툴팁, payload 제외. |
| D-9 | 실패 처리 | 대상 실패(범위 불일치 409 포함) → 모달 유지·`running=false`·`setError`(레거시 재분석이면 `이전`으로 1단계 복귀 가능). 대상 성공 후 연계 단건 실패 → 중단·모달 닫기·`refreshOverview()`·성공 건 `setLinkNotice`·`setError`(실패 대상명·성공 건수). |
| D-10 | 폼 초기화·알림 | 대상 POST 성공 시 신규 폼 초기화(`setNewName("")`, `setNewCode("")`, `setNewGeography("")`, `setKsicResults(null)`, `setShowNewForm(false)`). 연계까지 성공하면 모달 닫고 `refreshOverview()` 후 `extraCount > 0`이면 `p1LinkedIndustryIesQueued`. |
| D-11 | 레거시 재분석 `이전` | `step==="candidates"`이고 레거시 재분석(`rerunAnalysisId !== null && storedGeography === null`)일 때만 `이전`(공통 `back`) 버튼으로 1단계로 돌아간다(실행 중 비활성). 후보·선택·`candidatesLoaded`·`marketGeography` 보존 → 재`다음` 시 재조회 없음. 신규 모드에는 `이전` 없음. |
| D-12 | 재분석 모드 범위 해석·상속 | 저장 범위 있으면 `storedGeography` 상속(본문에 범위 미전송), NULL(레거시)이면 1단계에서 고른 범위를 본문 `{ market_geography }`로 전송(D-16). 연계 POST에는 두 경우 모두 그 유효 범위를 보낸다(하드코딩 `"global"` 제거). 백엔드 job 경유 경로는 D-17 가드. |
| D-13 | 기존 결정 대체 | `2026-09-13-value-chain-linkage-queue-design.md`의 "First analysis = target only / 신규 모달 미리보기 전용"과 "`pending` 앵커 409" 결정을 이 설계로 대체한다(직렬 큐 자체는 유지). |
| D-14 | 테스트·접근성·호환 | **신규 분석은 wayfinding 4클릭 유지(Q-2 확정)** — 지리 선택은 select 조작(버튼 클릭 아님), 클릭은 `분석 범위 선택`(3) → `이 산업만 분석`/`분석 시작`(4). 레거시 재분석 팝업은 별도 시나리오로 같은 모달 접근성 기준 적용. Preview Verification(ADR-0070) 증거 PR 첨부. |
| D-15 | 레거시 재분석 시장 범위 팝업 | 재분석 대상의 저장 `market_geography`가 NULL이면 모달 1단계(시장 범위 확인, `data-testid="rerun-geography-selector"`, `legacyRerunGeographyNote`) → `다음` → 2단계(연계 선택). 저장 범위가 있으면 1단계를 건너뛴다. |
| D-16 | 재분석 라우트 레거시 선언 영속화 | `market_geography IS NULL` + 명시 범위(예: `"global"`)를 저장(`market_geography_declared_at/by` 포함) + 감사 `market_sizing_analysis.scope_declared_explicit`(target `${id}#market-geography:null->${chosen}`, actor 요청 사용자). 저장 범위 변경은 기존 확인+사유+`scope_changed`. 생략은 하위 호환(파이프라인 레거시 전역 선언). 조기 반환 reuse에서 명시 지리가 저장값과 불일치/NULL이면 409 `active_analysis_geography_mismatch`. |
| D-17 | 재분석 UI 진입점 전수 커버 | 목록 행, 리포트 CTA, 불완전 매트릭스, 균등 폴백 배너, 성장 탭 CTA, 전파 패널 "반영"이 레거시면 모달 1단계를 경유한다. 배치·보정 사이클 라우트는 대상에 레거시가 있으면 409 `geography_confirmation_required`. MCP는 같은 라우트의 선택 필드로 참여. `GET analyses/[id]`에 `market_geography` 추가. |
| D-18 | 재사용 대상 범위 검증 + 연계 큐잉 | 재사용 후보 3종(in_progress/pending/completed+rerun_in_progress). 응답에 `market_geography`. 요청 범위와 불일치(저장 NULL 포함) → 409 `active_analysis_geography_mismatch`(상세 `stored_market_geography`, `requested_market_geography`, `analysis_id`, `status`), 쓰기 없음. 일치 시 200 `reused:true` + `market_geography`, 클라이언트는 연계 POST 진행. |
| D-19 | pending·재분석중 앵커 루트 해석 | `after_analysis_id`가 `pending` 행을 가리키면 `after_analysis_id` 체인을 따라 큐 루트로 펼쳐 `pending` 형제로 등록(기존 409 대체). `completed + rerun_in_progress=1` 앵커도 busy. 루트 failed → 409, 순환/깊이 50 초과 → 400 `anchor_cycle`, 대상 산업이 앵커/루트와 같으면 400 `anchor_self`. claim/release/cancel SQL·스키마 무변경. |
| D-20 | 규제 관할 파서 수정 | `jurisdictions: []`이면 단일 `jurisdiction`을 분리·정규화한다(`"EU"`→`["EU"]`, `"미국"`→`["US"]`, `"한국"`→`["KR"]`). `normalizeJurisdictions`도 같은 폴백. 순수 헬퍼 `parseRegulatoryJurisdictions`로 추출. 비국가 지역 라벨은 대문자 토큰 유지(발명 금지). 양쪽 미기재는 빈 배열로 두고 기존 fail-closed SECTION_SCOPE 유지(재시도 없음). |
| D-21 | 중복 규제 행 제거 | 동일 `(scope, jurisdictions 집합, item 정규화)` 행을 `dedupeRegulatoryComparison`으로 1행화(첫 행 유지, `confirmedDirectly` OR, `sourceUrl` 채움). 파이프라인 매핑 직후 적용. |

---

## 1. 문제와 확인된 현재 상태

### 1.1 신규 분석 폼·모달

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 신규 분석 폼 | `IndustryListSection`의 "＋ 신규 산업 분석" 인라인 폼이 산업명·선택 KSIC·`분석 범위 선택` 제출 버튼을 렌더한다. 제출 시 `openLinkModal(newName.trim())`. 폼에 시장 범위 입력은 없다. | `IndustryListSection.tsx:64–126` (제출 65) |
| 신규 분석 상태 | `showNewForm`/`newName`/`newCode`/`ksicResults`가 `useMarketData`에 있다. `newGeography` 상태는 없다. | `useMarketData.ts:25–27` |
| 모달 상태 | `linkModal`은 `{ open, primaryName, rerunAnalysisId, candidates, industryKnown, selected, loading, running, substitutes, marketGeography }`. `marketGeography` 초기값 `""`. | `useMarketLinking.ts:44–67` |
| 열자마자 후보 조회 | `openLinkModal()`이 모달을 연 직후 관련 후보 GET, 비어 있으면 LLM 제안 POST를 호출한다. | `useMarketLinking.ts:78–129`; `app/api/market-overview/related-candidates/route.ts` GET(95~)·POST(112~) |
| 신규 모드 = 선택 불가 | `LinkCandidatesModal`은 `linkModal.rerunAnalysisId`일 때만 체크박스를 렌더한다. 신규 모드는 정보성 행 + "가치사슬 연계 산업 미리보기" 제목 + `theFirstAnalysisRunsFor` + 기본 버튼 `이 산업만 분석`이다(사용자 보고 "가치사슬 산업을 선택할 수 없는 문제"의 직접 원인). | `LinkCandidatesModal.tsx:31–41, 88–101, 194–198` |
| 범위 선택기 위치 | 시장 범위 `<select>`(`data-testid="market-geography-selector"`)가 신규 모드에서 후보 목록과 같은 화면에 렌더된다(폼에 없음). | `LinkCandidatesModal.tsx:42–73` |
| 신규 모드 제출 | `runWithSelections()`은 신규 모드에서 대상 POST만 하고 `selected`를 무시한다. 연계 POST 루프는 재분석 모드에만 있고 `market_geography: linkModal.marketGeography \|\| "global"`로 하드코딩(재분석 모달은 범위 선택기가 없어 항상 `global`). | `useMarketLinking.ts:172–233` (신규 185–194, 연계 203–214) |
| 선택 상한 | `MAX_QUEUE_SELECTIONS = 5`. `selected`는 `preselectLocked`로 잠금 후보를 포함하고 `selected.size >= 5`로 막는다(잠금도 상한 소모). | `useMarketLinking.ts:71–76, 157–170` |
| 분석 목록 조회 | `GET /api/market-overview/analyses`는 분석별 `market_geography`를 포함한다(재분석 모달 범위 판정에 사용 가능). | `app/api/market-overview/analyses/route.ts:16–34` |
| 분석 상세 조회 | `GET /api/market-overview/analyses/[id]`는 `market_geography`를 반환하지 않는다(SELECT 컬럼 목록에 없음). | `app/api/market-overview/analyses/[id]/route.ts:28–35` |
| 대체 대상 결정 | 2026-09-13 설계가 "신규 모달 미리보기 전용 / 체크박스는 재분석만 / 첫 분석 대상만", "`pending` 앵커 → 409"를 결정했다. | `docs/designs/2026-09-13-value-chain-linkage-queue-design.md:38, 43–45` |

### 1.2 재분석·범위·큐

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 범위 의미 | `domestic` = 한국(KR) 시장만, `global` = 세계 시장. 신규 분석 필수, 재분석 상속. | `docs/designs/2026-12-14-s1-single-source-pinning-design.md` D-P14(117), D-P17(120), R-14(1542–1570); `lib/market-geography.ts` |
| 레거시 NULL 해석 | 파이프라인은 `resolveAnalysisGeography`로 NULL을 `global`로 읽고 1회성 `declared_at/by` + 감사 `market_sizing_analysis.scope_declared`(target `${id}#market-geography:legacy_default_global`)를 남긴다. | `lib/market-geography.ts:63–111`; `lib/market-sizing-pipeline.ts:1608–1612` |
| 재분석 라우트 결함 | `effectiveChange = geographyChange && geographyChange !== inheritedGeography ? geographyChange : null`. `inheritedGeography = stored ?? "global"`이므로 **레거시 NULL + `"global"` 선택은 쓰지 않는다**(NULL 유지 → 파이프라인 재선언). 저장 범위 변경만 `confirm_scope_change`+`reason` 요구, `scope_changed` 감사. | `app/api/market-overview/analyses/[id]/rerun/route.ts:26–47, 65–93, 145–172` |
| 재분석 조기 반환 | `status==='in_progress'`·`'pending'`·`rerun_in_progress=1`이면 항목 전이 후 `{ analysis_id, status, reused: true }` 반환(범위 쓰기·비교 없음). | `rerun/route.ts:114–129` |
| 보호 모드 재분석 | 완료 분석 재분석은 `status='completed'` 유지, `rerun_in_progress=1`. 완료 시 `releaseQueueNext(db, analysis.id)` 호출. | `rerun/route.ts:142–159`; `lib/market-sizing-pipeline.ts:1779–1800, 1856–1875, 4375–4378` |
| 큐 루트/해제 | `releaseQueueNext(analysisId)`: `rootId = row.after_analysis_id ?? analysisId` → `claimNextPendingDependent(rootId)`. claim SQL: `pending AND after_analysis_id = rootId`, 루트 `completed`, 그룹 내 `in_progress` 없음, `전방/전전방` 우선 → `created_at, id`. `cancelPendingDependents(rootId)`는 `after_analysis_id = rootId AND pending`만 실패 처리. 복구 패스도 1홉 구조 전제. | `lib/market-sizing-pipeline.ts:182–271, 282–328` |
| 큐 스키마 | `after_analysis_id` 자기 FK, `linked_relation` CHECK(4값), `started_at`, 부분 유니크 `uq_msa_one_active(industry_id) WHERE status IN ('in_progress','pending')`. 추가 마이그레이션 불필요. | `db/migrations/0094_market_sizing_analysis_queue.sql:55–66` |
| 재분석 UI 진입점 | ① `IndustryTable.tsx:324` `rerunAnalysis` → 모달. ② `MarketAnalysisStage.tsx:160` 리포트 CTA `onAddLinked` → 모달. ③ `MarketReport.tsx:217` 불완전 매트릭스 → 직접 POST. ④ `UniformFallbackNotice.tsx:55` → 직접 POST. ⑤ `SizingGrowthTabs.tsx:88` 성장 탭 → 직접 POST. ⑥ `PropagationPanel.tsx:343` "반영" → 직접 POST `{propagation_item_id}`. ⑦ `PropagationBatchPanel.tsx` → `POST /propagation-batches` → 작업 큐(`kind='market-sizing.rerun'`). ⑧ `calibration-cycle/route.ts:35` → 같은 작업 큐(UI 호출자 없음). ⑨ MCP `lib/mcp/in-process-port.ts:93–95`가 `/rerun` 라우트 노출. | ①–⑥ 직접 확인; `lib/sizing-propagation-batch.ts:253–290`; `lib/execution-job-handlers.ts:81–170` |
| 직접 POST 경로 | ③–⑥은 본문 없이 `/rerun`을 호출한다 → 레거시 NULL 분석이면 확인 없이 전역 재실행. | 각 파일 위 행 |
| 신규 분석 라우트 재사용 | 대상 산업에 `in_progress`/`pending` 행이 있으면 `{ analysis_id, reused: true }` 200(meta.status). **저장 `market_geography`는 응답에 없고 요청 범위와 비교하지 않는다.** `completed + rerun_in_progress=1` 행은 재사용 가드에 걸리지 않아 새 행이 생긴다. | `app/api/market-overview/analyses/route.ts:148–159, 165–180` |
| `pending` 앵커 | `anchor.status==='pending'` → 409 `anchor_not_ready`. `in_progress` → `pending` 202 deferred, `completed` → 즉시 실행. `anchor.rerun_in_progress` 미검사. | `app/api/market-overview/analyses/route.ts:123–146, 161–195` |
| 응답 봉투/오류 | OK `{data, meta, error}`. `api.post`는 실패 시 `ApiError(code, message, meta, details)`, `errors.codes.<code>`가 사용자 문구를 해석하고 `details`의 문자열 값이 ICU 보간에 전달된다. | `app/web-next/lib/api.ts:17–42, 97–119`; `lib/error-messages.ts:1–50` |

### 1.3 SECTION_SCOPE 실패 원인

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 파서 결함 | Step 6-D의 `parseJurisdictionsFromRow`는 `Array.isArray(r.jurisdictions)`이면 **빈 배열이라도** 그대로 정규화해 `[]`를 반환하고 단일 `jurisdiction`("EU", "한국")을 무시한다. `{"jurisdiction":"EU","jurisdictions":[]}` → `jurisdictions=[]`·`jurisdiction="EU"` 행 → `checkSectionScope`가 다시 `[]` → 전역 하드 블록 `global regulatory row has no jurisdiction`. | `lib/market-sizing-pipeline.ts:3915–3934, 3936–3960`; `lib/section-scope.ts:100–112, 276–305` |
| 정규화기 같은 결함 | `normalizeJurisdictions(entry)`도 `Array.isArray(entry.jurisdictions)`이면 빈 배열에서 단일 `jurisdiction` 폴백을 타지 않는다(R-12 단일 폴백 위반). | `lib/section-scope.ts:98–112` |
| 라벨 정규화 | `normalizeJurisdictionToken`: 2자 대문자 그대로(`EU`), `normalizeCountryLabel`로 ISO 매핑(`한국`/`South Korea`→`KR`, `미국`→`US`), 그 외 대문자 유지(`multi`→`MULTI`, `EMEA`). 단일 문자열 경로만 `[/,|·]`·` and `(i)로 분리한다. | `lib/section-scope.ts:86–96`; `lib/country-taxonomy.ts`; `lib/market-sizing-pipeline.ts:3921–3933` |
| 중복 규제 행 | 파이프라인은 `regJson.items`를 매핑만 하고 동일 행 중복 제거가 없다(`slice(0, 10)`만). `OT·SCADA 감사 및 시험 요건` 이중 표출 보고. | `lib/market-sizing-pipeline.ts:3936–3960` |
| 하드 블록 | 전역 `jurisdictions.length===0` → `global regulatory row has no jurisdiction`; 한국 전용 → `global regulatory row is Korean-only`. 파이프라인은 `recordFailureRow("SECTION_SCOPE", …)` 후 저장 차단. | `lib/section-scope.ts:300–304`; `lib/market-sizing-pipeline.ts:4213–4229` |
| 기존 테스트 | `tests/unit/s1-market-scope.test.ts`(section scope + `normalizeJurisdictions` 232–236), `s1-single-source-pinning.test.ts`(482–490), `s1-pinning-routes.test.ts`(rerun 범위 208–238, 레거시 선언 340–371, seed SECTION_SCOPE 372–400). 파서 단위 테스트 없음. | 직접 읽음 |
| wayfinding 테스트 | 4클릭 경로: `새 검토 시작`(1) → `요청 기록하고 시작`(2) → `분석 범위 선택`(3) → 지리 select `global`(selectOption, 클릭 아님) → `이 산업만 분석`(4). | `tests/scenarios/wayfinding.test.ts:58–96` |
| UI 렌더 테스트 | `LinkCandidatesModal.tsx`에 `data-testid="market-geography-selector"` 존재 확인. | `tests/unit/s1-s2-ui-render.test.ts:437–445` |
| i18n | `stages.s1.linkCandidatesModal.*`(미리보기 문구 `linkedIndustryPreviewValueChain`, `theFirstAnalysisRunsFor`, `analyzeThisIndustryOnly` 등), `market.sizing.geography.{label,domestic,global,required,domesticHint,globalHint}`, `errors.codes.{market_geography_required, invalid_market_geography, scope_change_requires_confirmation, anchor_not_ready}` 존재. 공통 `cancel`/`analysisStarting`/`back` 존재(`next` 없음). | `app/web-next/locales/ko.json`, `en.json` |

---

## 2. 결정 상세 — 신규 분석 폼·모달·큐잉 (D-1~D-14, D-18/D-19)

### D-3 — 신규 분석 폼의 시장 범위 선택

`IndustryListSection`의 신규 분석 폼에 시장 범위 컨트롤을 추가한다.

```tsx
// useMarketData: const [newGeography, setNewGeography] = useState<"" | "domestic" | "global">("");
<label className="text-[length:var(--fs-caption)]" data-testid="market-geography-selector">
  <span className="block mb-1">{ts("geography.label")} *</span>
  <select
    aria-label={ts("geography.label")}
    aria-required="true"
    aria-describedby="new-analysis-geo-hint"
    value={newGeography}
    onChange={(e) => setNewGeography(e.target.value as "" | "domestic" | "global")}
    className="sizing-new-input sizing-new-input-sm"
    required
  >
    <option value="">{ts("geography.required")}</option>
    <option value="domestic">{ts("geography.domestic")}</option>
    <option value="global">{ts("geography.global")}</option>
  </select>
  <span id="new-analysis-geo-hint" className="block text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
    {newGeography === "domestic" ? ts("geography.domesticHint")
      : newGeography === "global" ? ts("geography.globalHint")
      : ts("geography.required")}
  </span>
</label>
<button type="submit" className="btn-ghost" disabled={!newName.trim() || !newGeography}>
  {t("selectAnalysisScope")}
</button>
```

(`ts = useTranslations("market.sizing")`; `newGeography`/`setNewGeography`를 `useMarketData`가 보유·반환, `IndustryListSection` 폼 취소 버튼도 `setNewGeography("")` 추가.)

- **제출 게이트**: 산업명이 비었거나 시장 범위가 비면 `분석 범위 선택` 비활성. 사유는 힌트(`geography.required`)가 항상 보이게 표시(비활성 사유를 화면에 노출). `data-testid="market-geography-selector"`는 **이 폼 컨트롤**에 둔다(이동).
- **제출 액션**: `onSubmit` → `openLinkModal(newName.trim(), null, { marketGeography: newGeography })`. 모달은 **후보 선택 단계로 바로 열리고** 그때부터 후보 조회를 시작한다(D-2). 폼은 모달 실행 성공 시까지 유지(취소 시 폼 그대로).
- **4클릭 유지(Q-2)**: 지리 선택은 `<select>` 조작(Playwright `selectOption`, 버튼 클릭 아님). wayfinding 클릭 순서: `새 검토 시작`(1) → `요청 기록하고 시작`(2) → 산업명 입력 → 폼 `market-geography-selector`에서 `global` 선택 → `분석 범위 선택`(3) → 모달이 후보 단계로 열림 → `이 산업만 분석`(4). `clicks <= 4` 유지.

### D-1 · D-2 · D-11 — 모달 상태 기계

```ts
type LinkModalStep = "geography" | "candidates";
type MarketGeographyValue = "domestic" | "global";

interface LinkModalState {
  open: boolean;
  primaryName: string;
  rerunAnalysisId: string | null;
  /** 신규: 항상 "candidates". 재분석: 저장 범위 있으면 "candidates", NULL(레거시)이면 "geography". */
  step: LinkModalStep;
  /** 후보 조회 완료 여부(1회만 조회). */
  candidatesLoaded: boolean;
  /** 재분석 앵커의 저장 범위(상속). null = 레거시 NULL·lookup 실패·신규 모드. */
  storedGeography: MarketGeographyValue | null;
  /** 재분석 전파 패널 "반영"으로 열린 경우 항목 id — /rerun 본문에 함께 보낸다. */
  propagationItemId: string | null;
  candidates: RelatedCandidate[];
  industryKnown: boolean;
  selected: Set<string>;
  loading: boolean;
  running: boolean;
  substitutes: Array<{ name_ko: string; relation: string; note: string | null }>;
  /** 확정된/입력 중인 시장 범위. 신규: 폼에서 전달된 값(비어 있으면 모달이 열리지 않는다). 레거시 재분석: 1단계 select 값. */
  marketGeography: "" | MarketGeographyValue;
}
```

| 현재 상태 | 동작 | 다음 상태 | 비고 |
|---|---|---|---|
| 닫힘 | `openLinkModal(name, null, { marketGeography })` (신규) | `open=true, step="candidates", marketGeography=opts.marketGeography, candidatesLoaded=false, loading=true, storedGeography=null, propagationItemId=null, candidates=[], selected=∅` + **즉시** `fetchCandidates(name, epoch)` | `marketGeography`가 비면 모달을 열지 않고 `setError(ts("geography.required"))` (폼 게이트로 정상 도달 불가 — 방어) |
| 닫힘 | `openLinkModal(name, analysisId, { propagationItemId? })` (재분석) | 먼저 `GET /api/market-overview/analyses`로 `id===analysisId` 행의 `market_geography` 조회 → `storedGeography`. 저장 범위 있음: `step="candidates", candidatesLoaded=true, loading=true` + 즉시 `fetchCandidates`. NULL/행 없음/조회 실패: `step="geography", marketGeography="", candidatesLoaded=false, loading=false` (후보 미조회) | lookup은 모달 열기 전 await(로컬 GET 1회). 조회 실패 시 fail-safe로 1단계 노출 |
| 1단계(레거시 재분석만) | 범위 select(`rerun-geography-selector`) 변경 | `marketGeography = "" \| domestic \| global` | "다음" 활성 = `marketGeography !== ""` |
| 1단계 | `다음` (`nextFromGeographyStep`) | `step="candidates"`; `candidatesLoaded=false`면 `candidatesLoaded=true, loading=true` + `fetchCandidates(primaryName)` 1회 | 범위 미선택이면 무시 |
| 2단계(레거시 재분석만) | `이전` (`backToGeographyStep`) | `step="geography"` (후보·선택·`candidatesLoaded`·`marketGeography` 보존) | `running`이면 비활성. 다시 `다음` → 재조회 없음. 신규 모드에는 이 버튼 없음(1단계 미사용) |
| 2단계 | 후보 체크 | `toggleCandidate(name, locked)` | D-5 |
| 2단계(양 모드) | 후보 다시 도출(`rerunProxyAnalysis`) | 기존 최신 후보로 교체, `selected = 기존 선택 ∪ 잠금 후보`, `candidatesLoaded=true` | 기존 구현 유지 |
| 2단계 | 제출(`runWithSelections`) | D-6/D-12/D-18 | `running` 동안 범위·닫기·이전·체크 비활성 |
| 어느 상태 | 닫기/취소/배경 클릭/Escape | 초기 상태(`open=false`) 리셋 | `running`이면 무시. `epochRef` 증가로 늦은 응답 무시 |

- **후보 조회 구현**: 기존 `openLinkModal` try 블록을 `fetchCandidates(primaryName, epoch)`로 추출. `epochRef`는 열 때/닫을 때 증가, 응답 적용 전 epoch 일치 확인.
- **1단계 렌더(레거시 재분석 전용)**: 제목(`geographyStepTitle`)·설명(`legacyRerunGeographyNote`)·1/2단계 표시·select(`data-testid="rerun-geography-selector"`)·힌트·취소/`다음` 버튼만. 후보·체크박스·재도출·상한 안내는 2단계에만.
- **2단계 상단 문구**: `confirmedGeography`("시장 범위: {국내(한국)|국외(세계)}") + 2/2단계 표시. 신규 모드는 `linkedIndustrySelectDescription`, 재분석은 `candidatesRelatedToTheIndustry`(기존).

### D-4 · D-5 — 2단계 후보 목록(양 모드 공통)과 상한

- 체크박스는 모드 구분 없이 항상 렌더한다. 체크 가능: `!c.locked && c.name_ko !== primaryName && isQueueableRelation(c.relation)`.
- `locked`: `checked` + `disabled`, `등록됨 · 고정` 칩 유지(별도 분석 스폰 안 함 — 파이프라인이 DB에서 재도출). 비허용 관계: `disabled` + `title={t("relationNotQueueable", { p1: c.relation })}`(D-8).
- 대체 위협 섹션·배지·note 변경 없음. `alreadyRegisteredLinkedIndustriesAre`(locked≥1), `upTo5ItemsCan`(queueable≥5, `role="status"`)는 양 모드 공통으로 2단계 하단에 표시.

순수 헬퍼 `app/web-next/lib/link-analysis-queue.ts`(React 비의존, 단위 테스트 대상):

```ts
export const LINKED_RELATIONS = ["전방", "전전방", "후방", "후후방"] as const;
export type LinkedRelation = (typeof LINKED_RELATIONS)[number];
export const MAX_QUEUE_SELECTIONS = 5;
export type MarketGeographyValue = "domestic" | "global";
export type LinkModalStep = "geography" | "candidates";

export function isQueueableRelation(r: string): r is LinkedRelation;
/** 신규(null) → "candidates". 재분석 → 저장 범위 있으면 "candidates", NULL(레거시)이면 "geography". */
export function initialLinkModalStep(rerunAnalysisId: string | null, storedGeography: MarketGeographyValue | null): LinkModalStep;
/** 신규 분석 폼 제출 가능 여부(이름 필수 + 범위 선택 필수). */
export function canSubmitNewAnalysisForm(name: string, geography: "" | MarketGeographyValue): boolean;
export function canProceedFromGeographyStep(geo: "" | MarketGeographyValue): boolean;
export function queueableLinkedNames(
  selected: ReadonlySet<string>,
  candidates: ReadonlyArray<{ name_ko: string; locked: boolean; relation: string }>,
  primaryName: string,
): string[];
/** 이미 선택된 항목은 true(해제). 새 항목은 queueableLinkedNames(...).length < 5일 때만 true. */
export function canToggleQueueSelection(
  selected: ReadonlySet<string>,
  candidates: ReadonlyArray<{ name_ko: string; locked: boolean; relation: string }>,
  primaryName: string,
  name: string,
): boolean;
export function buildLinkedQueuePayloads(input: {
  primaryName: string;
  anchorAnalysisId: string;
  marketGeography: MarketGeographyValue;
  candidates: ReadonlyArray<{ name_ko: string; locked: boolean; relation: string }>;
  selected: ReadonlySet<string>;
}): Array<{ name_ko: string; after_analysis_id: string; linked_relation: LinkedRelation; market_geography: MarketGeographyValue }>;
```

- 상한은 `queueableLinkedNames(...).length < 5`. 잠금 후보를 `selected`에 미리 채워 두되 계산에서 제외한다(Q-3 확정). 추가 불가 시 state 유지, 해제는 항상 허용.
- 버튼 라벨의 N도 `queueableLinkedNames(...).length`(잠금 제외 — 실제 새로 큐잉되는 수).
- payload 순서 = 후보 목록 순서(`candidates.filter(...)`), `Set` 삽입 순서 비의존.

### D-6 · D-18 — 제출: 대상 생성/재사용 → 연계 큐잉 (Q-1 확정)

`runWithSelections()` 개념 코드(신규 모드):

```ts
const geography = linkModal.storedGeography ?? linkModal.marketGeography;
if (!geography) { setError(ts("geography.required")); return; }
setLinkModal((p) => ({ ...p, running: true }));
setError(null);
try {
  let anchorId: string;
  let effectiveGeography: MarketGeographyValue = geography;
  if (linkModal.rerunAnalysisId) {
    // 재분석: 저장 범위 보유면 본문에 범위 미전송(상속), 레거시 NULL이면 명시 선언 전송(D-16)
    const rerunRes = await api.post<{ analysis_id: string; status: string; reused?: boolean; market_geography?: string | null }>(
      `/api/market-overview/analyses/${encodeURIComponent(linkModal.rerunAnalysisId)}/rerun`,
      {
        ...(linkModal.storedGeography === null ? { market_geography: geography } : {}),
        ...(linkModal.propagationItemId ? { propagation_item_id: linkModal.propagationItemId } : {}),
      },
    );
    anchorId = rerunRes.data.analysis_id;
    effectiveGeography = (rerunRes.data.market_geography as MarketGeographyValue | null) ?? geography;
  } else {
    const res = await api.post<{ analysis_id: string; reused: boolean; market_geography: string }>(
      "/api/market-overview/analyses",
      { name_ko: linkModal.primaryName, ksic_code: newCode.trim() || undefined, market_geography: geography },
    );
    // D-10: 대상 생성/재사용 성공 시 폼 초기화
    setNewName(""); setNewCode(""); setNewGeography(""); setKsicResults(null); setShowNewForm(false);
    anchorId = res.data.analysis_id; // reused:true여도 연계를 모두 큐잉한다(Q-1, D-18)
  }
  const payloads = buildLinkedQueuePayloads({
    primaryName: linkModal.primaryName,
    anchorAnalysisId: anchorId,
    marketGeography: effectiveGeography,
    candidates: linkModal.candidates,
    selected: linkModal.selected,
  });
  let extraCount = 0;
  for (const payload of payloads) {
    try {
      await api.post("/api/market-overview/analyses", payload);
      extraCount++; // 신규 생성(202/201)과 대상 산업 재사용(200 reused) 모두 성공으로 센다
    } catch (err) {
      await refreshOverview();
      closeLinkModal();
      if (extraCount > 0) setLinkNotice(t("p1LinkedIndustryIesQueued", { p1: extraCount, p2: linkModal.primaryName }));
      setError(t("linkedQueuePartialFailure", {
        p1: extraCount, p2: payload.name_ko,
        p3: err instanceof Error ? err.message : tc("analysisStartFailed"),
      }));
      return;
    }
  }
  await refreshOverview();
  closeLinkModal();
  if (extraCount > 0) setLinkNotice(t("p1LinkedIndustryIesQueued", { p1: extraCount, p2: linkModal.primaryName }));
} catch (err) {
  // 대상 POST 실패 — 범위 불일치 409(active_analysis_geography_mismatch) 포함.
  // 모달 유지(2단계), running=false. 레거시 재분석이면 "이전"으로 1단계 복귀 가능.
  setError(err instanceof Error ? err.message : tc("analysisStartFailed"));
  setLinkModal((p) => ({ ...p, running: false }));
}
```

- **순서**: 대상 POST 성공(201 신규 또는 200 `reused:true` 또는 재분석 200) 뒤에만 연계 POST를 순차 실행한다. 연계 POST의 `after_analysis_id`는 대상 응답의 `analysis_id`.
- **대상 `reused:true`(Q-1 확정)**: `in_progress`면 연계 POST가 앵커 `in_progress` → `pending` 202. `pending`이면 연계 POST가 앵커 `pending` → D-19가 큐 루트로 펼쳐 `pending` 202. `completed + rerun_in_progress=1`이면 D-19가 busy로 보아 `pending` 202. **어느 재사용 상태에서도 선택한 연계 산업은 모두 큐에 들어간다.** 재사용 시 건너뛰기·안내 분기는 존재하지 않는다.
- **같은 범위**: 모든 연계 payload의 `market_geography`는 대상의 실제 범위(`effectiveGeography`)와 같다. 신규 모드는 1단계 지리 선택값과 대상 저장 범위의 일치는 서버가 검증(D-18). 재분석은 상속/명시 선언된 대상 범위를 그대로 쓴다.
- **연계 대상 산업 재사용(`reused:true`)**: 그 산업에 이미 활성/대기 분석이 있어 서버가 중복 생성하지 않은 것 — 성공으로 집계(사용자 목표 충족). 범위 불일치면 409 → 부분 실패(D-9) 경로.
- **범위 불일치 409(대상)**: 오류 카탈로그 문구가 표시되고 모달은 2단계에 머문다. 레거시 재분석은 `이전`으로 1단계에서 범위를 바꿔 재시도, 신규 모드는 취소 후 폼에서 범위를 바꿔 다시 제출한다.
- **부분 실패(D-9)**: 첫 실패에서 중단, 모달 닫기(대상은 이미 생성/재사용됨), `await refreshOverview()` → `setLinkNotice`(성공 건) → `setError`(실패 후보명·서버 메시지·성공 건수) 순서(`refreshOverview`가 `setError(null)`을 부르므로 마지막에 setError).
- **재분석 조기 반환 `reused:true`**: 응답 범위가 요청/저장과 일치하면(서버 D-16이 보장) 그대로 연계 큐잉을 진행한다. 불일치·레거시 NULL 명시 시도면 서버가 409 `active_analysis_geography_mismatch`로 거절하고 catch 경로로 간다.

### D-12 · D-15 · D-16 — 재분석 범위 해석과 라우트 계약

**모달/UI 동작**
- 저장 범위 보유(`storedGeography !== null`): 1단계 없음. `/rerun` 본문에 범위 필드를 넣지 않는다(상속). 연계 POST에는 `storedGeography`를 보낸다.
- 레거시 NULL(`storedGeography === null`): 1단계 팝업(`rerun-geography-selector`, `legacyRerunGeographyNote`)에서 범위를 고른 뒤 `다음` → 2단계. 제출 시 `/rerun` 본문에 `market_geography: chosen`을 넣는다. **선택이 `"global"`이어도 저장된다**(D-16). 연계 POST에도 같은 `chosen`을 보낸다.

**요청 본문** (기존 필드 유지, 선택 필드):

```jsonc
{
  "propagation_item_id": "optional",
  "market_geography": "domestic | global",         // 축약 허용(기존 38–47행)
  "market_geography_change": "domestic | global",  // 정본
  "confirm_scope_change": true,                    // 저장 범위 "변경" 시에만 필수
  "reason": "non-empty string"                     // 저장 범위 "변경" 시에만 필수
}
```

- 파싱은 기존 그대로: `market_geography_change` 우선, 없으면 `market_geography`; `both`·배열·그 외 → 400 `invalid_market_geography`; 명시 `""`/`null` → 400 `market_geography_required`. 생략(필드 없음)은 아래 표.

**지리 처리 표** (라우트 조기 반환 검사보다 먼저 판정; 조기 반환은 별도):

| 저장 `market_geography` | 요청 지리 | 결과 | DB 쓰기 / 감사 |
|---|---|---|---|
| `domestic`/`global` | 없음 | 상속(기존) | 없음 |
| `domestic`/`global` | 같음 | 변화 없음(기존) | 없음 |
| `domestic`/`global` | 다름 | `confirm_scope_change === true` && `reason.trim() !== ""` 아니면 **400 `scope_change_requires_confirmation`**; 충족 시 변경 | `market_geography = chosen`; 감사(기존) `action: "market_sizing_analysis.scope_changed"`, `target: "${id}#market-geography:${stored}->${chosen}"`, `actor: ctx.userId` |
| `NULL`(레거시) | `domestic`/`global` | **명시 선언 — `confirm_scope_change`·`reason` 불필요**(기록된 범위의 변경이 아니라 최초 선언, 본문의 명시 값이 사람의 확인). **`"global"`이어도 저장한다.** | `market_geography = chosen`, `market_geography_declared_at = now`, `market_geography_declared_by = ctx.userId`; 감사(신규) `action: "market_sizing_analysis.scope_declared_explicit"`, `target: "${id}#market-geography:null->${chosen}"`, `actor: ctx.userId` |
| `NULL`(레거시) | 없음 | **하위 호환**: 쓰기 없음, 파이프라인이 오늘처럼 `global`로 읽고 1회성 `market_sizing_analysis.scope_declared`(`legacy_default_global`)를 남긴다. UI는 레거시에서 항상 명시 범위를 보낸다. | 없음(파이프라인 기존 선언만) |

- 쓰기·감사는 상태 변경·`market_sizing_analysis.rerun` 감사와 같은 트랜잭션(`rerun/route.ts:145–172`): 상태 UPDATE → 지리 UPDATE + 지리 감사 → 항목 전이 → `rerun` 감사.
- `market_geography_declared_by`에는 **요청 사용자 id**를 기록(파이프라인 선언의 `"legacy_default_global"`/`"market-sizing-pipeline"`과 구분).
- **조기 반환(reuse) 경로** (`in_progress` / `pending` / `rerun_in_progress=1`):
  - 요청에 지리가 **없거나 저장값과 같으면** 기존처럼 200 `{ analysis_id, status, reused: true, market_geography: <stored> }` (`meta` 기존 `alreadyRunning`/`alreadyQueued` 유지). 클라이언트는 연계 큐잉을 계속 진행한다(앵커 busy → D-19 queued).
  - 요청에 지리가 있고 **저장값과 다르거나 저장값이 NULL**이면 **409 `active_analysis_geography_mismatch`** (`details: { analysis_id, stored_market_geography, requested_market_geography, status }`). 진행 중인 분석의 범위를 바꾸지 않고, 레거시 실행/대기에 명시 범위를 조용히 무시하지도 않는다. 클라이언트는 오류 표시(연계 미전송).
- **성공 응답**(200): `{ analysis_id, status: protectPriorVersion ? "completed" : "in_progress", market_geography: chosen ?? stored }`, `meta: { rerun: true, rerunInProgress: protectPriorVersion }`. 기존 키 유지(하위 호환).
- 기존 호출자(본문 없음, `propagation_item_id`만)는 동작 변경이 없다(레거시는 하위 호환 경로·작업 큐는 D-17 가드).

### D-17 — UI 재분석 진입점 전수 매핑

**레거시 판정 소스**: `GET /api/market-overview/analyses/[id]` 응답에 `a.market_geography`(nullable)를 추가(공개 SELECT 컬럼 추가, 비파괴). `types.ts` `AnalysisDetail`에 `market_geography?: "domestic" | "global" | null` 추가. 목록에서 여는 모달(`rerunAnalysis`)은 `GET /api/market-overview/analyses` lookup으로 판정한다. **행 값이 NULL인 것만 레거시다**(저장 버전 payload의 `matrix.marketGeography` 부재는 판단 근거로 쓰지 않는다).

| # | 진입점 | 현재 | 변경 |
|---|---|---|---|
| 1 | `IndustryTable.tsx:324` 행 `재분석`(stale/failed/completed 공통 버튼) → `rerunAnalysis(a.id, ind.name_ko)` | 모달 바로 열림(2단계, 범위 상속 `global` 하드코딩) | `rerunAnalysis` async화: 목록 lookup으로 `storedGeography` 확인 → 있으면 `step="candidates"`(+즉시 후보 조회), NULL이면 `step="geography"`(D-15). 제출 시 NULL이면 `{market_geography}` 전송(D-16) |
| 2 | `MarketAnalysisStage.tsx:160` 리포트 CTA "연계 산업 이어서 분석" → `openLinkModal(name, analysisId)` | 모달 2단계(재분석) | 같은 lookup·분기. 저장 범위 보유면 기존 2단계, 레거시면 1단계→2단계 |
| 3 | `MarketReport.tsx:217` `IncompleteMatrixNotice` `재분석` | 직접 `POST /rerun`(본문 없음) | `currentAnalysis.market_geography === null`이면 직접 POST 대신 `onRequestRerun(analysisId)`(→ 모달 1단계). 저장 범위 있으면 기존 직접 POST 유지 |
| 4 | `UniformFallbackNotice.tsx:55` 균등 폴백 배너 `재분석` | 직접 `POST /rerun` | `legacyGeography`/`onRequestRerun` prop 전달. 레거시 → 모달, 저장 → 기존 직접 POST |
| 5 | `SizingGrowthTabs.tsx:88` 성장 탭 `rerunHandler`(C/F CTA) | 직접 `POST /rerun` | `MarketReport → SizingReport → SizingGrowthTabs`/`GrowthBannerViews`(useSizingReport 경유)로 prop 전달. 레거시 → 모달, 저장 → 기존 직접 POST |
| 6 | `PropagationPanel.tsx:343` "반영" → `POST /rerun {propagation_item_id}` | 직접 POST | 레거시 → `openLinkModal(name, analysisId, { propagationItemId: id })` 1단계→2단계, 제출 본문 `{ market_geography, propagation_item_id }`. 저장 → 기존 직접 POST |
| 7 | `PropagationBatchPanel.tsx` 일괄 반영 → `POST /propagation-batches` → 작업 큐 | 서버 작업 핸들러가 `/rerun` 미경유로 파이프라인 실행 | **서버 가드**: `propagation-batches/route.ts`에서 대상 분석에 `market_geography IS NULL`이 있으면 409 `geography_confirmation_required` (`details.analysis_ids`). UI는 기존 오류 alert(오류 카탈로그 문구). 작업 핸들러/배치 페이로드 변경 없음 |
| 8 | `calibration-cycle/route.ts:35` 보정 사이클 작업 제출(UI 호출자 없음) | 완료 분석 전부 작업 제출 | 같은 가드: 완료 분석 중 레거시 NULL 존재 시 409 `geography_confirmation_required` (`details.analysis_ids`). |
| 9 | MCP `lib/mcp/in-process-port.ts:93` (`/api/market-overview/analyses/:id/rerun`) | 라우트 그대로 노출 | 코드 변경 없음. MCP 호출자는 본문에 `market_geography`를 선택적으로 보내 레거시를 명시 선언할 수 있다. 생략 시 D-16 하위 호환 |

- **`openLinkModal` 시그니처**: `openLinkModal(primaryName, rerunAnalysisId = null, opts?: { marketGeography?: MarketGeographyValue; propagationItemId?: string | null })`.
- **prop 배선**: `MarketAnalysisStage` → `MarketReport`에 `onRequestRerun?: (analysisId: string, opts?: { propagationItemId?: string }) => void`(hook의 모달 열기 호출, 업종명은 `detail?.industry.name_ko`). `MarketReport`는 `legacyGeography = currentAnalysis?.market_geography === null`(로딩 중에는 CTA 비활성/보수적 처리 — 로딩 완료 후 판정)을 하위 컴포넌트·`PropagationPanel`에 전달. 저장 범위 분석의 직접 POST 경로는 기존 로컬 성공/오류 상태 처리를 그대로 유지한다.

### D-18 — 재사용 대상의 범위 검증과 연계 큐잉

`POST /api/market-overview/analyses`의 대상 산업 재사용 경로(`route.ts:148–159`)를 확장한다.

1. **재사용 후보 3종** (대상 산업 `industry_id` 기준, 기존 순서 유지):
   - `in_progress` — `status = 'in_progress'`.
   - `pending` — `status = 'pending' ORDER BY created_at ASC LIMIT 1`.
   - **신규** `completed + rerun_in_progress = 1` — 보호 모드 재분석 중(현재는 가드 누락으로 새 행 생성). 응답 meta `{ status: "completed", rerunInProgress: true }`.
2. **범위 일치 검증**: 재사용 행의 `market_geography`를 SELECT하고 요청 `geography.value`와 비교.
   - 같음 → `200 { analysis_id, reused: true, market_geography: rowGeog }`, `meta.status`(in_progress|pending|completed + rerunInProgress). 클라이언트는 이 `analysis_id`로 연계 POST 진행(D-6).
   - 다름 **또는 저장 NULL**(활성인데 레거시) → **409** `active_analysis_geography_mismatch`:
     ```
     error.code = "active_analysis_geography_mismatch"
     error.message = "An active analysis for this industry already exists with a different market_geography."
     error.details = { analysis_id, stored_market_geography: rowGeog, requested_market_geography: geography.value, status: <existing status> }
     ```
     새 행 생성 없음, 범위 변경 없음. 레거시 활성 행의 범위를 미리 바꾸거나 다른 범위 연계를 섞지 않는다. 사용자는 완료 후 재분석 팝업(D-15)으로 명시 선언한다.
3. **신규 생성 응답**: `201 { analysis_id, reused: false, market_geography: geography.value }`(기존 키 유지 + `market_geography` 추가).
4. **미존재/다른 필드**: 응답 키·상태코드는 위 외 변화 없음.

### D-19 — pending·재분석중 앵커의 큐 루트 해석

`releaseQueueNext`/`claimNextPendingDependent`/`cancelPendingDependents`는 `after_analysis_id`가 루트를 직접 가리키는 1홉 구조를 전제한다(`releaseQueueNext`: `rootId = row.after_analysis_id ?? analysisId`; claim SQL: `after_analysis_id = rootId`). 새 행을 `pending` 행 아래에 다는 대신 **큐 루트에 형제로 붙인다(flatten)**. 스키마·claim/release/cancel SQL 무변경.

**루트 해석 헬퍼** (`lib/market-sizing-pipeline.ts` export):

```ts
/** after_analysis_id 체인을 따라 루트(체인 끝)까지 올라간다. 순환·깊이 초과면 null. */
export function resolveQueueRoot(
  db: Database,
  anchorId: string,
): { rootId: string; rootStatus: string; rootRerunInProgress: number; rootIndustryId: string; depth: number } | null;
```

- 각 노드에서 `SELECT id, status, rerun_in_progress, industry_id, after_analysis_id FROM market_sizing_analysis WHERE id = ?`. 방문 id 집합으로 순환 감지, 깊이 상한 50.
- **검증 순서** (기존 순서 유지):
  1. `after_analysis_id` 행 없음 → 400 `anchor_not_found`(기존).
  2. `resolveQueueRoot` 실패(순환·깊이 초과) → 400 `anchor_cycle`.
  3. 자기 참조: 대상 `industry.id`가 요청 앵커의 `industry_id` 또는 루트의 `industry_id`와 같으면 400 `anchor_self`(기존 검사 확장).
  4. `anchor.status === 'failed'` 또는 `root.status === 'failed'` → 409 `anchor_not_ready`(기존). **`anchor.status === 'pending'` 409는 제거**(이 설계로 대체).
  5. 재사용 가드(D-18) → 삽입.
- **`queued` 판정**: "루트 그룹이 아직 바쁜가?" — 다음 중 하나라도 참이면 `queued=true`:
  - 루트가 `status IN ('in_progress','pending')` 또는 `status='completed' AND rerun_in_progress=1`.
  - 루트 그룹(루트 제외: `after_analysis_id = rootId`인 행)에 `status IN ('pending','in_progress')` 또는 `status='completed' AND rerun_in_progress=1`이 존재.
  - 아니면 `queued=false`(루트 completed·재분석 중 아님·활성 그룹원 없음) — 기존 "완료 앵커 연계는 즉시 실행" 유지, `after_analysis_id`에는 **`rootId`** 기록.
- **삽입**: `after_analysis_id = rootId`, `linked_relation`, `market_geography = geography.value`, `status = queued ? 'pending' : 'in_progress'`.
  - `queued=true` → `202 { analysis_id, reused: false, deferred: true, after_analysis_id: rootId }`, `meta.status='pending'`, 파이프라인 미기동.
  - `queued=false` → `201`, `meta.status='in_progress'`, 파이프라인 기동(기존).
- **정합 근거**: (a) 루트 완료 시 `releaseQueueNext(root)`→`claimNextPendingDependent(root)`가 `after_analysis_id=root` 대기 중 1건만 claim(그룹 내 `in_progress` 0건) → 직렬성 유지. (b) 루트 실패·루트 재분석 시작 시 `cancelPendingDependents(root)`가 flatten 형제도 함께 취소. (c) `recoverQueuePass`의 `DISTINCT after_analysis_id` 복구도 flatten 행을 처리. (d) 중첩 체인은 1홉 `releaseQueueNext`에서 영원히 시작되지 않는 행을 만들므로 flatten이 안전하다.
- **보호 모드 재분석중 앵커**: `completed + rerun_in_progress=1` 앵커는 `queued=true`. 보호 모드 재분석 완료 시 파이프라인이 `releaseQueueNext(db, analysis.id)`를 호출(`market-sizing-pipeline.ts:1858`)해 루트/루트 자식 기준으로 flatten pending을 claim한다.
- **순서 주의(기존 정책 유지)**: 같은 루트 그룹의 claim 순서는 기존 `전방/전전방` 우선 → `created_at, id`다. 재사용된 pending 대상과 새로 붙인 연계의 관계 우선순위에 따라 연계가 먼저 시작될 수 있다(직렬성은 유지 — §15 Q-5).
- **기존 테스트**: `tests/unit/linked-analysis-chaining.test.ts`의 진행 중 앵커 202, 중복 재사용, missing/self/failed, claim/cancel/recover는 그대로 통과. 헤더 주석의 "pending anchors" 계약을 갱신한다.

### D-20 — SECTION_SCOPE 관할 파서 수정

**헬퍼 위치**: `app/web-next/lib/section-scope.ts`(순수 모듈). 파이프라인의 로컬 `parseJurisdictionsFromRow`는 삭제하고 import한다.

```ts
/** 규제 행의 관할 목록을 정규화한다. jurisdictions 배열이 비면 단일 jurisdiction 문자열로 폴백. */
export function parseRegulatoryJurisdictions(row: {
  jurisdiction?: unknown;
  jurisdictions?: unknown;
}): string[] {
  const out: string[] = [];
  const push = (raw: unknown) => {
    if (typeof raw !== "string") return;
    for (const part of raw.split(/[/,|·]| and /i)) {
      const n = normalizeJurisdictionToken(part);
      if (n && !out.includes(n)) out.push(n);
    }
  };
  if (Array.isArray(row.jurisdictions)) for (const x of row.jurisdictions) push(x);
  if (out.length === 0 && typeof row.jurisdiction === "string") push(row.jurisdiction);
  return out;
}
```

- **요구 케이스**: `{jurisdictions: [], jurisdiction: "EU"}` → `["EU"]`; `jurisdictions` 없음 + `{jurisdiction: "미국"}` → `["US"]`; `{jurisdictions: ["KR","US"]}` → `["KR","US"]`; 둘 다 없음/빈 값 → `[]`.
- **분리자**: 단일 문자열은 `[/,|·]` 또는 ` and `(대소문자 무시)로 분리 후 토큰 정규화·중복 제거(`"EU/UK"` → `["EU","GB"]`, `"KR and US"` → `["KR","US"]`). 배열 원소도 같은 토큰 정규화(문자열이 아닌 원소는 무시).
- **라벨 정규화 규칙**: ISO 매핑 가능한 국가명/별칭은 `country-taxonomy.normalizeCountryLabel`을 통해 alpha-2(`한국`/`South Korea`→`KR`, `미국`→`US`; 기존 `normalizeJurisdictionToken`). 2자 대문자 토큰은 그대로(`EU`). 비국가·지역 라벨(`EMEA`, `multi`, `ASEAN`)은 추측·발명 없이 대문자 토큰 유지. `"—"`/공백은 버림.
- **`normalizeJurisdictions` 수정**: 구현을 `parseRegulatoryJurisdictions(entry)` 위임으로 통일한다. 기존 계약(`{jurisdiction:"South Korea"}`→`["KR"]`, `{jurisdiction:"미국"}`→`["US"]`, `{jurisdiction:"legacy", jurisdictions:["KR","US"]}`→`["KR","US"]`) 유지 + 빈 배열 폴백(`{jurisdiction:"EU", jurisdictions: []}`→`["EU"]`). `checkSectionScope`도 이 함수를 쓰므로 저장/시드/보정/파이프라인 행 모두 혜택.
- **파이프라인 반영**: Step 6-D 매핑 `const jurisdictions = parseRegulatoryJurisdictions(r);`(`market-sizing-pipeline.ts:3915–3934` 로컬 함수 삭제, 3937 치환). 표시 `jurisdiction` 필드 규칙 유지(1개→코드, 2개 이상→`"multi"`, 0개→`str(r.jurisdiction,"—")`).
- **둘 다 없는 경우**: LLM 재호출·보정 없음(이번 범위). `jurisdictions=[]`으로 남고 기존 fail-closed `checkSectionScope`가 전역에서 `global regulatory row has no jurisdiction`(domestic은 한국 미포함) 하드 블록, 파이프라인은 `SECTION_SCOPE` 실패 행 기록 후 저장 차단 — 관할을 지어내지 않는다.
- **프롬프트 변경 없음**(기존 프롬프트가 `jurisdictions` 배열 기록을 이미 지시 — `market-sizing-pipeline.ts:3909–3913`).

### D-21 — 중복 규제 행 제거

- `section-scope.ts`에 순수 헬퍼 export:

```ts
export function dedupeRegulatoryComparison<T extends {
  scope?: string; jurisdictions?: string[]; item?: string;
  confirmedDirectly?: boolean; sourceUrl?: string; status?: string;
}>(rows: readonly T[]): T[];
```

- **키**: `${scope ?? ""}|${[...(jurisdictions ?? [])].sort().join("+")}|${(item ?? "").trim().toLowerCase()}`.
- **병합**: 키가 같으면 첫 행 유지 + `confirmedDirectly = a.confirmedDirectly === true || b.confirmedDirectly === true`, `sourceUrl = a.sourceUrl || b.sourceUrl`. 그 외 필드(특히 `status`)는 첫 행 유지(문장 합성 없음).
- **적용 위치**: 파이프라인 `regulatoryComparison` 매핑 직후(매트릭스 조립 전) `dedupeRegulatoryComparison(mapped)`. `checkSectionScope`는 원 matrix 검증(중복은 위반 아님). 저장/시드/보정 입력은 사람 검토분이므로 자동 적용하지 않는다.
- 결과: `OT·SCADA 감사 및 시험 요건`처럼 동일 항목·관할이 중복된 행이 1행으로 표시·저장된다.

---

## 3. UI 구조 (변경 후)

### 3.1 신규 분석 인라인 폼 — 시장 범위 필수

```
[＋ 신규 산업 분석] 토글 폼 (IndustryListSection)
  label 산업명 *          input#market-new-name (required)
  label KSIC 코드(선택)   input + [검색]
  label[data-testid="market-geography-selector"]  시장 범위 *
    select aria-label="시장 범위" aria-required="true" aria-describedby="new-analysis-geo-hint"
      option "" {geography.required} | domestic 국내(한국) | global 국외(세계)
    span#new-analysis-geo-hint  domesticHint | globalHint | geography.required
  [분석 범위 선택]  ← disabled: !newName.trim() || !newGeography
  [취소]
```

- 제출: `openLinkModal(newName.trim(), null, { marketGeography: newGeography })` → 모달이 **후보 단계**로 바로 열리며 후보 조회 시작(범위 확정 후에만).
- 기존 KSIC 검색·AI 상태 안내 문구·취소 동작 유지(취소 시 `setNewGeography("")` 추가).

### 3.2 모달 1단계 — 시장 범위 확인 (레거시 재분석 전용 팝업)

```
[대화상자: role="dialog" aria-modal="true" aria-labelledby="link-modal-title"]
  h2#link-modal-title   {geographyStepTitle} — {primaryName}
  p   {legacyRerunGeographyNote}
  span  1/2단계
  label[data-testid="rerun-geography-selector"]
    span  시장 범위 *
    select aria-label={geography.label} aria-required="true" aria-describedby="geo-hint-link-modal"
      option "" {geography.required} | domestic | global
    span#geo-hint-link-modal  domesticHint | globalHint | geography.required
  [취소]                         [다음]   ← disabled: !marketGeography || loading || running
```

- "다음" → `step="candidates"` + 후보 조회 1회. 1단계에서 `setError(geography.required)` 호출 없음(비활성 사유는 힌트 문구).

### 3.3 모달 2단계 — 가치사슬 연계 산업 선택 (신규·재분석 공통)

```
[대화상자 동일]
  h2#link-modal-title  {rerun ? selectLinkedIndustriesValueChain2 : selectLinkedIndustriesValueChain} — {primaryName}
  p confirmedGeography("시장 범위: {국내(한국)|국외(세계)}") + span 2/2단계
  p  {신규: linkedIndustrySelectDescription | 재분석: candidatesRelatedToTheIndustry}
  (로딩) p role="status" derivingLinkedIndustryCandidatesTakes
  (빈 결과) p failedToDeriveRelatedIndustry
  (후보 목록) ul[aria-label]  li: label > input[type=checkbox]
      checked=selected.has(name)  disabled=locked || !isQueueableRelation(relation)
      onChange=toggleCandidate(name, locked) + 기존 배지·note + 비허용 관계 title=relationNotQueueable
  (substitutes 기존 그대로)
  (locked ≥ 1) alreadyRegisteredLinkedIndustriesAre
  (queueable ≥ 5) p role="status" upTo5ItemsCan
  (canCurate) 후보 다시 도출
  푸터: [취소] [(레거시 재분석만) 이전] [주 버튼]
```

- 주 버튼:
  - `running` → `tc("analysisStarting")`, 비활성.
  - 재분석: queueable 0 → `start`("재분석 시작"), N>0 → `startP1LinkedIndustriesStart`({p1:N}).
  - 신규: queueable 0 → `analyzeThisIndustryOnly`("이 산업만 분석"), N>0 → `startWithP1LinkedQueued`({p1:N}).
  - `이전` 버튼은 `linkModal.rerunAnalysisId !== null && linkModal.storedGeography === null`일 때만 렌더, `running`이면 비활성.
  - 후보 로딩 중에도 queueable 0 기준 라벨로 클릭 가능("이 산업만 분석" 즉시 진행, LLM 대기 강요 없음).
- `aria-labelledby="link-modal-title"`로 제목 연결(단계별 이름).

---

## 4. 카피 / i18n

ko/en 둘 다 비어 있지 않은 값으로 추가·수정. `bun run lint:i18n` 통과가 완료 조건.

### 4.1 `stages.s1.linkCandidatesModal` — 추가

| 키 | ko | en |
|---|---|---|
| `geographyStepTitle` | 시장 범위 확인 | Confirm market geography |
| `legacyRerunGeographyNote` | 이 분석은 시장 범위(국내/국외)가 지정되지 않은 기존 분석입니다. 재분석 전에 시장 범위를 확인해 주세요. | This analysis predates market geography and has no domestic/overseas designation. Confirm the market geography before re-analysis. |
| `geographyStepIndicator` | 1/2단계 | Step 1 of 2 |
| `selectLinkedStepIndicator` | 2/2단계 | Step 2 of 2 |
| `next` | 다음 | Next |
| `confirmedGeography` | 시장 범위: {p1} | Market geography: {p1} |
| `linkedIndustrySelectDescription` | 대상 산업({p1})과 함께 분석할 가치사슬 연계 산업 후보입니다. 선택한 산업은 대상 분석이 완료된 뒤 한 건씩 자동으로 시작되는 대기열에 등록됩니다. 마스터에 없는 산업은 시작 시 자동 등록됩니다. | Candidates to analyze together with {p1}. Selected industries are queued and start one by one automatically after the primary analysis completes. Industries missing from the master are registered automatically at start. |
| `startWithP1LinkedQueued` | 분석 시작 (연계 {p1}건은 완료 후 자동 시작) | Start analysis ({p1} linked industries start automatically after completion) |
| `alreadyRegisteredLinkedIndustriesAre` | 이미 등록된 연계 산업은 자동으로 반영됩니다 — 위 목록에서 제외할 수 없습니다. | Already registered linked industries are reflected automatically — they cannot be excluded from the list above. |
| `relationNotQueueable` | 이 후보의 관계({p1})는 연계 대기열에 등록할 수 있는 전방·전전방·후방·후후방이 아닙니다. | This candidate's relation ({p1}) is not one of forward, forward-plus-forward, backward, backward-plus-backward, so it cannot be queued. |

### 4.2 `stages.s1.useMarketLinking` — 추가

| 키 | ko | en |
|---|---|---|
| `linkedQueuePartialFailure` | 연계 산업 '{p2}' 대기 등록에 실패했습니다: {p3}. {p1}건은 등록되었습니다. | Failed to queue linked industry '{p2}': {p3}. {p1} item(s) were queued. |

> "대상 재사용 시 연계 건너뛰기" 안내 문구는 두지 않는다(Q-1 확정). 재분석 조기 반환도 불일치면 409 오류, 일치하면 연계 큐잉을 계속하므로 재분석 전용 건너뛰기 문구도 두지 않는다.

### 4.3 `errors.codes` — 추가 (ko/en)

| 코드 | ko | en |
|---|---|---|
| `active_analysis_geography_mismatch` | 이 산업에 이미 다른 시장 범위로 진행·대기 중이거나 시장 범위가 지정되지 않은 기존 분석이 있어 요청한 범위로 등록할 수 없습니다. 기존 분석이 끝난 뒤 재분석에서 시장 범위를 확인하세요. | An active analysis for this industry already exists with a different market geography or without a market geography, so the requested scope cannot be applied. Confirm the market geography in a re-analysis after the existing analysis finishes. |
| `geography_confirmation_required` | 국내/국외가 지정되지 않은 기존 분석은 일괄 반영할 수 없습니다. 해당 분석의 '반영'에서 시장 범위를 먼저 확인하세요. | Legacy analyses without a market geography cannot be batch-reflected. Confirm the market geography first from that analysis's "apply" action. |
| `anchor_cycle` | 선행 분석 연결이 순환하거나 너무 깊어 연계 산업을 추가할 수 없습니다. | The preceding-analysis link is cyclic or too deep; linked industries cannot be added. |

### 4.4 기존 키 — 유지/재사용/은퇴

| 키 | 처리 | 비고 |
|---|---|---|
| `market.sizing.geography.{label,domestic,global,required,domesticHint,globalHint}` | 유지·확장 사용 | **신규 분석 폼**(`IndustryListSection`, `useTranslations("market.sizing")`) select·힌트 + 레거시 재분석 1단계 + 2단계 `confirmedGeography` 값. 신규 키 추가 없음 |
| `stages.s1.industryListSection.selectAnalysisScope` 등 기존 폼 키 | 유지 | 제출 버튼 라벨 그대로(wayfinding `분석 범위 선택` 셀렉터 유지) |
| `selectLinkedIndustriesValueChain` / `selectLinkedIndustriesValueChain2` | 유지 | 2단계 제목 |
| `candidatesRelatedToTheIndustry` | 유지 | 재분석 2단계 설명 |
| `analyzeThisIndustryOnly`, `start`, `startP1LinkedIndustriesStart` | 유지 | 주 버튼 |
| `upTo5ItemsCan`, `alreadyRegisteredDemandIndustriesAre`, `alreadyRegisteredLinkedIndustryReflected`, `registeredPinned`, `derivingLinkedIndustryCandidatesTakes`, `failedToDeriveRelatedIndustry`, `candidates`, substitutes 키 | 유지 | |
| `stages.s1.useMarketLinking.p1LinkedIndustryIesQueued` | 유지 | 큐 알림({p1} 건수, {p2} 대상명) |
| `linkedIndustryPreviewValueChain`, `theFirstAnalysisRunsFor` | **은퇴(삭제)** | 미리보기 전용 문구 |

---

## 5. 테스트

### 5.1 단위 — 순수 헬퍼 (`tests/unit/link-analysis-queue.test.ts` 신규)

1. `initialLinkModalStep(null, null) === "candidates"`(**신규 모드는 지리 단계 없음**); `initialLinkModalStep("a1", "domestic") === "candidates"`; `initialLinkModalStep("a1", null) === "geography"`(레거시 재분석만).
2. `canSubmitNewAnalysisForm`: `("", "global") === false`, `("로봇", "") === false`, `("로봇", "global") === true`, `("로봇", "domestic") === true`.
3. `canProceedFromGeographyStep("") === false`, `"domestic"`/`"global"` → `true`.
4. `queueableLinkedNames`: 잠금·primary·비허용 관계 제외, 후보 목록 순서 유지.
5. 상한(Q-3): 잠금 2건이 미리 선택돼 있어도 비잠금 5건까지 선택 가능, 6번째 `canToggleQueueSelection === false`; 잠금 후보 자체는 `false`(고정); 해제는 항상 `true`; 버튼 건수 = queueable 수(잠금 미포함).
6. `buildLinkedQueuePayloads`: 선택 0 → `[]`; `after_analysis_id = anchorAnalysisId`; 모든 payload `market_geography` = 입력 범위; 순서 = 후보 목록 순서.
7. `isQueueableRelation`: 4값만 true, `"대체"`·`"연관"`·`""`는 false.

### 5.2 단위 — 폼/모달 렌더·소스 배선 (`tests/unit/s1-s2-ui-render.test.ts` 확장)

`renderToStaticMarkup` + `NextIntlClientProvider`로 `LinkCandidatesModal`을 스텁 ctx로 렌더하고, 소스 배선 검사로 폼을 확인한다.

1. 소스 배선(폼): `IndustryListSection.tsx`에 `data-testid="market-geography-selector"` 존재, `newGeography`·`setNewGeography` 사용, 제출 버튼 `disabled` 조건에 `!newGeography`, `openLinkModal(newName.trim(), null, { marketGeography: newGeography })` 호출. **기존 모달의 `market-geography-selector` 검사는 `IndustryListSection.tsx`로 이동.**
2. 소스 배선(모달): `LinkCandidatesModal.tsx`에 `data-testid="rerun-geography-selector"`(레거시 재분석 1단계), `theFirstAnalysisRunsFor`/`linkedIndustryPreviewValueChain` 미참조, 체크박스가 `rerunAnalysisId` 분기 밖.
3. 모달 2단계(신규, 후보 2 + 잠금 1): 체크박스 3(비잠금 활성 2, 잠금 checked+disabled 1), `linkedIndustrySelectDescription`·`confirmedGeography`, 선택 0 → `이 산업만 분석`, 선택 1 → `분석 시작 (연계 1건은 완료 후 자동 시작)`, `이전` 버튼 없음.
4. 모달 1단계(레거시 재분석: `rerunAnalysisId:"a1", storedGeography:null, step:"geography"`): `rerun-geography-selector`·`legacyRerunGeographyNote`·`다음` 버튼(범위 미선택 disabled)·체크박스 0·후보 목록 없음.
5. 모달 2단계(재분석): 범위 select 없음, 저장 범위 보유면 `이전` 없음, 레거시면 `이전` 존재, 기존 문구·체크박스 활성.
6. i18n: 신규 키 ko/en 비어 있지 않음, 은퇴 키 제거, `errors.codes` 신규 3키 존재, `stages.s1.useMarketLinking`에 건너뛰기 키 없음.

### 5.3 단위 — 재분석 라우트 (`tests/unit/s1-pinning-routes.test.ts` 확장)

기존 `rerun — geography inheritance / change confirmation (R-14)` 옆에 추가:

1. **레거시 NULL + `market_geography:"global"`** → 200; 행 `market_geography='global'`, `market_geography_declared_at`·`declared_by` = 요청 사용자 id; 감사 `market_sizing_analysis.scope_declared_explicit` target `${aid}#market-geography:null->global` actor 사용자; `scope_changed` 없음; `confirm_scope_change`/`reason` 없이 허용.
2. **레거시 NULL + `"domestic"`** → `domestic` 저장 + 감사 `null->domestic`.
3. **레거시 NULL + 생략** → 하위 호환: NULL 유지, `scope_declared_explicit` 없음.
4. **저장 `domestic` + `global` confirm/reason 없음** → 400 `scope_change_requires_confirmation`(기존 유지); confirm+reason → 기존 `scope_changed` `domestic->global`(기존 유지).
5. **저장 `domestic` + 생략/같은 값** → 쓰기·감사 없음(기존).
6. **조기 반환(reuse)**: `in_progress`/`pending`/`rerun_in_progress=1` 분석에 (a) 지리 생략 또는 저장값과 같은 지리 → 200 `reused:true` + `market_geography` 저장값, 쓰기·감사 없음. (b) 저장값과 다른 지리 또는 저장 NULL + 명시 지리 → **409 `active_analysis_geography_mismatch`**, 상세 `{analysis_id, stored_market_geography, requested_market_geography, status}`, 쓰기·감사 없음.
7. 기존 레거시 선언 테스트(340–371)·seed SECTION_SCOPE 테스트(372–400) 통과.

### 5.4 단위 — 신규 분석 라우트/큐 (`tests/unit/linked-analysis-chaining.test.ts` 확장)

1. **재사용 in_progress + 연계**: 대상 산업에 `in_progress` 행(`global`) → 대상 POST 200 `{reused:true, market_geography:"global"}`; 연계 POST(`after_analysis_id=대상 id, market_geography:"global"`) → 202 `pending`, `after_analysis_id=대상 id`.
2. **재사용 pending + 연계(Q-1 핵심)**: 루트(`in_progress`) 아래 대상 pending 행 → 대상 POST 200 `{reused:true, market_geography:"global"}`; 연계 POST(`after_analysis_id=대상 pending id`) → 409가 아니라 **202 deferred**, 새 행 `after_analysis_id = 루트 id`(flatten), `status='pending'`.
3. **재사용 completed + rerun_in_progress=1**: 대상 POST 200 `{reused:true, market_geography:<범위>}`, `meta.status="completed"`, `meta.rerunInProgress=true`; 연계 POST → 202 `pending`, `after_analysis_id = 대상 id`.
4. **범위 불일치 409**: 활성 `domestic` 행 + 요청 `global` → 409 `active_analysis_geography_mismatch` details `stored_market_geography="domestic"`, `requested_market_geography="global"`, `status`; 행 수 변화 없음. 활성 레거시(NULL) + 요청 `global` → 같은 409 (`stored_market_geography: null`).
5. **신규 생성 응답**: 201 `{reused:false, market_geography: <요청값>}`.
6. **pending 앵커 루트 펼침과 직렬성**: 루트 `in_progress`, 대기 자식 P(`후방`), 새 연계 L(`전방`) → L `pending`, `after_analysis_id=루트`. 루트 완료 → `claimNextPendingDependent(루트)`가 1건만 claim(전방 우선이므로 L 먼저일 수 있음 — 기존 우선순위 계약), L 완료 후 `releaseQueueNext(L)`가 P를 claim. (기존 "pending 앵커 409" 계약은 이 테스트로 대체.)
7. **실패 앵커/루트**: `failed` 앵커 → 409 `anchor_not_ready`; 루트 `failed` + pending 자식 앵커 → 409.
8. **순환/깊이**: `after_analysis_id` 체인이 순환하도록 UPDATE한 뒤 앵커로 사용 → 400 `anchor_cycle`.
9. **자기 참조**: 대상 산업이 앵커 또는 루트와 같으면 400 `anchor_self`.
10. **취소**: flatten된 연계 pending이 루트 재분석 시작(`cancelPendingDependents(root)`)·루트 실패로 함께 실패 처리.
11. **배치/보정 가드**: `propagation-batches`·`calibration-cycle`에 레거시 NULL 대상 → 409 `geography_confirmation_required` (`details.analysis_ids`); 전부 저장 범위 보유면 기존 동작.
12. 기존 테스트(진행 중 앵커 202, 중복 pending 재사용, missing/self, failed/relation, claim/cancel/recover) 유지.

### 5.5 단위 — 관할 파서·중복 (`tests/unit/s1-market-scope.test.ts` 확장)

1. `parseRegulatoryJurisdictions({jurisdictions: [], jurisdiction: "EU"})` → `["EU"]`.
2. `parseRegulatoryJurisdictions({jurisdiction: "미국"})` → `["US"]`.
3. `parseRegulatoryJurisdictions({jurisdictions: ["KR","US"]})` → `["KR","US"]`.
4. 둘 다 없음/빈 값 → `[]`; 이 행을 전역 matrix에 넣으면 `checkSectionScope`가 `SECTION_SCOPE` `global regulatory row has no jurisdiction` 유지.
5. `"한국"` → `["KR"]`; `"EU/UK"` → `["EU","GB"]`; `"KR and US"` → `["KR","US"]`; 중복 토큰 제거.
6. `normalizeJurisdictions({jurisdiction: "EU", jurisdictions: []})` → `["EU"]`; 기존 계약(`South Korea`→`KR`, `미국`→`US`, `{jurisdiction:"legacy", jurisdictions:["KR","US"]}`) 유지.
7. `checkSectionScope`: 전역 `{jurisdiction:"EU", jurisdictions: []}` 행이 더 이상 `has no jurisdiction`을 내지 않음; domestic `{jurisdiction:"KR", jurisdictions: []}`가 한국 포함으로 인정.
8. `dedupeRegulatoryComparison`: 동일 `(scope, jurisdictions, item)` 2행 → 1행, `confirmedDirectly` OR·`sourceUrl` 채움; 관할 순서 다른 동일 집합(`["KR","US"]` vs `["US","KR"]`) 중복; item 공백/대소문자 정규화; 다른 item·관할·scope 유지.
9. 파이프라인 소스 배선: 로컬 `parseJurisdictionsFromRow` 없음, `parseRegulatoryJurisdictions`·`dedupeRegulatoryComparison` import·사용.
10. 기존 `s1-market-scope.test.ts`·`s1-single-source-pinning.test.ts:482–490` 통과.

### 5.6 시나리오 — `tests/scenarios/wayfinding.test.ts`

- **신규 분석 4클릭 유지(Q-2)**:
  1. `새 검토 시작` 클릭(1) → `요청 기록하고 시작` 클릭(2) → `/market?new=1` 폼.
  2. `#market-new-name` 입력, 폼의 `getByTestId("market-geography-selector").locator("select").selectOption("global")` (**클릭 아님**).
  3. `분석 범위 선택` 클릭(3) → 모달이 **후보 단계**로 직접 열림(1단계 없음) → `이 산업만 분석` 클릭(4).
  4. `expect(clicks).toBeLessThanOrEqual(4)` 유지. DB에서 산업 등록·분석 행 `market_geography='global'` 확인.
  - 보강: 범위 미선택 상태에서 `분석 범위 선택` 버튼이 disabled인지 확인; 범위 확정 전 `related-candidates` 요청 0건(네트워크 리스너).
- **레거시 재분석 팝업 시나리오 추가**: 레거시 `market_geography IS NULL` 분석 시드 → 목록 `재분석` 클릭 → 1단계 팝업(`rerun-geography-selector`, `legacyRerunGeographyNote`) → `domestic`/`global` 선택 → `다음` → 2단계(연계 0건이면 `재분석 시작`) → DB에서 `market_geography`가 선택값으로 저장되고 감사 `scope_declared_explicit` `null-><값>` 존재 확인. 저장 범위 보유 분석은 `재분석` 클릭 시 1단계 없이 2단계 바로 표시.
- 모달 열린 상태(2단계 신규, 1단계 레거시) axe 스캔 심각/치명 0건.

### 5.7 회귀 확인

- `bun test tests/unit/linked-analysis-chaining.test.ts tests/unit/s1-market-scope.test.ts tests/unit/s1-pinning-routes.test.ts tests/unit/s1-single-source-pinning.test.ts tests/unit/sizing-propagation.test.ts tests/unit/sizing-propagation-batch.test.ts tests/unit/execution-job-rerun-lock.test.ts tests/unit/market-growth-banner-render.test.ts tests/unit/sizing-propagation-render.test.ts`
- 기존 픽스처 다수가 `market_geography` 없이 분석을 삽입한다(`sizing-propagation.test.ts`, `execution-job-rerun-lock.test.ts:106–112`). `/rerun` 생략 하위 호환·작업 핸들러 무변경으로 그대로 통과해야 하며, 실패하면 계약 위반으로 취급한다.
- `tests/unit/market-growth-banner-render.test.ts`(GrowthStalenessCard/RerunAction props)는 새 `legacyGeography`/`onRequestRerun` prop과 호환되도록 픽스처를 갱신(필수 prop이면 기본값 처리).

---

## 6. 접근성 (ADR-0065, WCAG 2.1 AA)

- **신규 분석 폼**: 시장 범위 select는 보이는 label 래핑 + `aria-label`, `aria-required="true"`, 힌트 `aria-describedby`. 제출 버튼 비활성 사유는 인라인 힌트로 항상 보인다(색상 단독 금지).
- **대화상자 이름**: `role="dialog" aria-modal="true" aria-labelledby="link-modal-title"` — 2단계는 연계 산업 선택 제목 + 대상명, 1단계(레거시 재분석)는 `geographyStepTitle` + 대상명.
- **포커스 관리**: `useModalFocus` 적용(열 때 첫 포커서블로, Tab/Shift+Tab 순환, Escape 닫기, 닫힐 때 트리거로 복원). `running` 동안 Escape/배경 닫기 무시. 레거시 1→2단계 전환 시 포커스 2단계 제목(`tabIndex={-1}`) 또는 첫 체크박스로, `이전` 시 select로.
- **체크박스·상태**: label 래핑, 잠금 disabled+칩+title, 비허용 관계 disabled+title 사유, 상한 안내 `role="status"`. 오류(`setError`)는 기존 `role="alert"` 표시 경로.
- **키보드**: 폼에서 select 키보드 선택 → Tab → `분석 범위 선택`(Enter) → 2단계 체크(Space) → 주 버튼(Enter) → Esc. 레거시 재분석도 select → Tab → `다음` → 2단계 → `재분석 시작` → Esc.
- **axe**: 2단계(신규)·1단계(레거시 재분석)·2단계(재분석) 열린 상태 각각 심각/치명 0건.
- 신규 아이콘 없음(네이티브 input/select).

---

## 7. Preview Verification (ADR-0070)

- 임시 서버 free port(7748·7749 제외), 새 임시 DB(스크래치 마이그레이션), API로만 시드(analyst 로그인). 개발·운영 DB 미사용.
- **브레이크포인트 ≥2**: 데스크톱 1280×800, 모바일 390×844(또는 640 밴드) — 폼에 추가된 시장 범위 컨트롤과 모달 패널이 가로 스크롤·겹침 없이 표시되는 스크린샷.
- **상호작용 1 — 신규 분석(4클릭·재사용 포함)**: ① 폼에 산업명 입력, 범위 미선택 시 `분석 범위 선택` 비활성 스크린샷 → `국외(세계)` 선택 → `분석 범위 선택` → 모달이 후보 단계로 바로 열림(네트워크: 이 시점에만 `related-candidates` 요청) → 후보 2건 선택(주 버튼 "연계 2건...") → `분석 시작` → 대상 `in_progress`, 연계 2건 `pending` 확인. ② 같은 산업명을 다시 신규 분석(대상이 이미 `in_progress`/`pending`인 상태) → 같은 범위로 제출 → 대상 `reused:true` 확인, 연계 1건 선택 → 연계가 `pending`으로 등록(pending 앵커면 루트로 flatten된 `after_analysis_id`)됨을 DB로 확인. 다른 범위로 제출 → 409 `active_analysis_geography_mismatch` 오류 표시(모달 유지, 취소 후 폼에서 범위 변경).
- **상호작용 2 — 레거시 재분석 팝업**: 레거시 NULL 분석 리포트/목록에서 `재분석` → 1단계 팝업(`legacyRerunGeographyNote`) → `국외(세계)` → `다음` → 2단계 → 실행 → DB `market_geography='global'`, `declared_by=<사용자>`, 감사 `scope_declared_explicit` `null->global`. 저장 범위 보유 분석은 1단계 없이 2단계 진입 확인. 전파 패널 `반영`(레거시)도 1단계 경유 + `propagation_item_id` 전이 확인.
- **상호작용 3 — SECTION_SCOPE/중복 회귀**: `{"jurisdiction":"EU","jurisdictions":[]}` 규제 행이 하드 블록 없이 저장/표시되는지(또는 단위 테스트로 대체), 중복 `OT·SCADA 감사 및 시험 요건`이 1회만 표시되는지 확인.
- **증거 첨부**: PR 본문에 스크린샷(폼·모달 2단계·레거시 1단계·모바일), 네트워크(지연 조회)·DB/감사 확인, axe 결과.

---

## 8. 디자인 리뷰 체크리스트 (`docs/designs/DESIGN-CHECKLIST.md`)

- [x] **1. 사용 패턴**: P4 Execution(인라인 실행 폼 → 범위 확정·연계 선택 모달 → 실행 시작 / 기존 리포트 CTA·전파 패널 동작 재사용). 신규 패턴·ADR 없음.
- [x] **2. 토큰·컴포넌트**: 기존 토큰(`--fs-caption`, `--fs-body`, `--muted-fg`, `--green-fg`)과 기존 클래스(`modal-backdrop`, `modal-panel`, `sizing-new-input`, `sizing-new-input-sm`, `sizing-note-list`, `sizing-new-form`, `status-chip`, `control-chip`, `btn-primary`, `btn-ghost`, `btn-sm`)만 사용. **신규 토큰·컴포넌트 없음**(폼 select는 기존 `sizing-new-input-sm` 재사용). `useModalFocus` 재사용.
- [x] **3. CRUD 상호작용 표준**: 기존 "＋ 신규 산업 분석" 인라인 폼 유지·확장. 삭제/수정 UI 변경 없음. `window.confirm` 미사용(R5).
- [x] **4. 아이콘 어휘표**: 신규 아이콘 없음.
- [x] 구현 PR 게이트: `cd app/web-next && bun scripts/design-lint.ts` 통과(R1–R6).

---

## 9. 변경 파일

| 파일 | 변경 내용 |
|---|---|
| `app/web-next/lib/link-analysis-queue.ts` | **신규** — 순수 헬퍼: `LINKED_RELATIONS`, `MAX_QUEUE_SELECTIONS`, `initialLinkModalStep(rerunAnalysisId, storedGeography)`, `canSubmitNewAnalysisForm`, `canProceedFromGeographyStep`, `isQueueableRelation`, `queueableLinkedNames`, `canToggleQueueSelection`, `buildLinkedQueuePayloads`, 타입들 |
| `app/web-next/lib/section-scope.ts` | `parseRegulatoryJurisdictions` 신규 export, `normalizeJurisdictions` 위임 수정(빈 배열 폴백), `dedupeRegulatoryComparison` 신규 export(D-20/D-21) |
| `app/web-next/components/stages/market/useMarketData.ts` | `newGeography`/`setNewGeography` 상태 추가·반환(초기 `""`) |
| `app/web-next/components/stages/market/IndustryListSection.tsx` | 신규 분석 폼에 시장 범위 select(`data-testid="market-geography-selector"`, `market.sizing.geography.*` 문구·힌트, `aria-required/describedby`) 추가. 제출 버튼 `disabled={!newName.trim() \|\| !newGeography}`, 제출 시 `openLinkModal(newName.trim(), null, { marketGeography: newGeography })`, 취소 시 `setNewGeography("")`(D-3) |
| `app/web-next/components/stages/market/useMarketLinking.ts` | `linkModal`에 `step`·`candidatesLoaded`·`storedGeography`·`propagationItemId` 추가, `marketGeography` 유지. `openLinkModal(primaryName, rerunAnalysisId, opts)` — 신규는 후보 단계 즉시 열기+즉시 조회, 재분석은 목록 lookup 후 저장 범위 있으면 후보 단계+즉시 조회, NULL이면 `geography` 단계. `fetchCandidates` 추출 + epoch 가드. `rerunAnalysis` async화 + lookup. `nextFromGeographyStep`·`backToGeographyStep`. `toggleCandidate` 헬퍼 기반(Q-3). `runWithSelections`을 신규/재분석 공통 대상→연계 큐잉 경로로 리팩터링(대상 `reused:true`도 연계 모두 큐잉, 재분석 레거시 `{market_geography}` 전송, 부분 실패·폼 초기화·`newGeography` 초기화) |
| `app/web-next/components/stages/market/LinkCandidatesModal.tsx` | 1단계(레거시 재분석 전용, `rerun-geography-selector`) / 2단계 렌더 분리, 양 모드 체크박스, 잠금·비허용 관계 비활성, 버튼 라벨(queueable 기준), 레거시 재분석에만 `이전`, `useModalFocus`+`aria-labelledby`, 단계 전환 포커스, `role="status"` 안내. 신규 모드에서 범위 select 렌더 제거(폼으로 이동) |
| `app/web-next/components/stages/market/MarketAnalysisStage.tsx` | `MarketReport`에 `onRequestRerun` prop 배선(`openLinkModal`), `onAddLinked` 유지 |
| `app/web-next/components/stages/market/MarketReport.tsx` | `AnalysisDetail.market_geography`로 `legacyGeography` 판정, `IncompleteMatrixNotice`·`UniformFallbackNotice`·`SizingReport`·`PropagationPanel`에 `legacyGeography`/`onRequestRerun` 전달(D-17) |
| `app/web-next/components/stages/market/UniformFallbackNotice.tsx` | `legacyGeography`/`onRequestRerun` prop, 레거시면 직접 POST 대신 콜백 |
| `app/web-next/components/stages/market/SizingReport.tsx`, `SizingGrowthTabs.tsx`, `GrowthBannerViews.tsx`, `useSizingReport.ts` | `legacyGeography`/`onRequestRerun` prop 관통, 성장 탭 재분석 CTA 레거시 분기 |
| `app/web-next/components/stages/market/PropagationPanel.tsx` | `legacyGeography`/`onRequestRerun(itemId)` prop, "반영" 레거시 분기(저장 범위면 직접 POST 유지) |
| `app/web-next/components/stages/market/PropagationBatchPanel.tsx` | 409 `geography_confirmation_required` 오류 표시(기존 오류 alert 경로로 충분 — 추가 로직 최소) |
| `app/web-next/components/stages/market/types.ts` | `AnalysisDetail.market_geography?: "domestic" \| "global" \| null` 추가 |
| `app/web-next/app/api/market-overview/analyses/[id]/route.ts` | GET SELECT에 `a.market_geography` 추가(D-17) |
| `app/web-next/app/api/market-overview/analyses/route.ts` | 재사용 3경로(in_progress/pending/completed+rerun_in_progress) + `market_geography` 응답 필드 + 불일치 409 `active_analysis_geography_mismatch`(D-18), `pending` 앵커 루트 flatten + `completed+rerun_in_progress` 앵커 busy 처리(D-19), 신규 생성 응답에 `market_geography` 추가 |
| `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts` | 레거시 NULL 명시 선언 영속화·`declared_at/by`·감사 `scope_declared_explicit`(D-16), 저장 범위 변경 규칙 유지, 조기 반환 reuse에서 불일치/NULL 명시 지리 → 409, 응답 `data.market_geography` 추가 |
| `app/web-next/lib/market-sizing-pipeline.ts` | `resolveQueueRoot` export(D-19). 로컬 `parseJurisdictionsFromRow` 삭제 → `parseRegulatoryJurisdictions` import(D-20). `regulatoryComparison` 매핑 후 `dedupeRegulatoryComparison` 적용(D-21) |
| `app/web-next/app/api/market-overview/propagation-batches/route.ts` | 대상 분석 중 레거시 NULL 존재 시 409 `geography_confirmation_required`(D-17) |
| `app/web-next/app/api/market-overview/industry/[industryId]/calibration-cycle/route.ts` | 완료 분석 중 레거시 NULL 존재 시 409 `geography_confirmation_required`(D-17) |
| `app/web-next/locales/ko.json`, `en.json` | §4 신규 키, §4.3 오류 코드 3개, 은퇴 키 삭제 |
| `tests/unit/link-analysis-queue.test.ts` | **신규** §5.1 |
| `tests/unit/s1-s2-ui-render.test.ts` | §5.2 |
| `tests/unit/s1-pinning-routes.test.ts` | §5.3 |
| `tests/unit/linked-analysis-chaining.test.ts` | §5.4 |
| `tests/unit/s1-market-scope.test.ts` | §5.5 |
| `tests/scenarios/wayfinding.test.ts` | §5.6 (4클릭 유지 + 폼 지리 선택 + 레거시 재분석 팝업 시나리오) |
| `tests/unit/sizing-propagation-batch.test.ts` / calibration-cycle 테스트 | 레거시 가드 테스트 추가 |
| `tests/unit/market-growth-banner-render.test.ts` | GrowthStalenessCard/RerunAction 새 prop 호환 픽스처 갱신 |
| `docs/designs/2026-09-13-value-chain-linkage-queue-design.md` | (구현 PR에서) "First analysis = target only"·"pending 앵커 409" 절에 이 설계로 대체됨을 상호참조 |
| `docs/designs/2026-12-14-s1-single-source-pinning-design.md` | 변경 없음(참조만). 구현 PR에서 R-14·D-P17 관련 문장에 D-16 연결 주석 선택 |

DB 마이그레이션·스키마 변경은 **없다**(0212 컬럼 그대로 사용). `lib/mcp/in-process-port.ts`·`lib/execution-job-handlers.ts`는 변경 없음(기존 라우트/핸들러 그대로).

---

## 10. 범위 밖 (Out of scope)

- 재분석 모달에서 **저장된** 범위를 사용자가 바꾸는 UI(기존 `confirm_scope_change`+`reason` 별도 확인 절차 — D-P17/R-14 소관).
- 레거시 NULL 재분석에서 지리 생략을 400으로 강제하는 fail-closed 계약(현재 하위 호환 유지 — §15 Q-4).
- `execution-job-handlers.ts`의 `market-sizing.rerun` 핸들러 로직 변경(배치·보정 사이클은 진입 라우트 가드로 레거시를 차단).
- LLM 관할 라벨 누락 시 자동 재시도·프롬프트 개정(D-20은 파서 수정과 fail-closed 유지까지). 누락된 관할을 추정·발명하지 않는다.
- 저장/시드/보정 입력의 규제 행 자동 중복 제거(파이프라인 산출 전용).
- 신규 분석 폼의 KSIC 검색 UX 변경, 연계 산업 후보 외 추가 입력 항목.
- 큐 상한(5) 변경, `claimNextPendingDependent` 우선순위 규칙 변경, `after_analysis_id` 다단 체인 스키마 변경.
- 국내/국외 선택을 S2·S8로 확장.

---

## 11. 검증 계획

1. `bun test tests/unit/link-analysis-queue.test.ts tests/unit/s1-s2-ui-render.test.ts tests/unit/s1-pinning-routes.test.ts tests/unit/linked-analysis-chaining.test.ts tests/unit/s1-market-scope.test.ts tests/unit/s1-single-source-pinning.test.ts tests/unit/sizing-propagation.test.ts tests/unit/sizing-propagation-batch.test.ts tests/unit/execution-job-rerun-lock.test.ts tests/unit/market-growth-banner-render.test.ts`
2. `bun run lint:i18n` + `cd app/web-next && bun scripts/design-lint.ts`.
3. `bun run test:unit` 전체 회귀 + 타입체크(`tsc --noEmit`).
4. 시나리오 `tests/scenarios/wayfinding.test.ts` 통과(4클릭 유지 + 레거시 재분석 팝업).
5. Preview Verification(§7) 증거 첨부 + 모달 열린 상태 axe 심각/치명 0건.
6. §5.4 큐 동작은 `CO_NEWBIZ_QUEUE_NO_SPAWN=1` 테스트 시임으로 상태 전이만 검증(기존 방식 유지).

---

## 12. 위험과 완화

| 위험 | 완화 |
|---|---|
| 신규 분석에서 범위 확인 전 LLM 호출 | D-2/D-3: 폼 제출(범위 확정) 시에만 모달이 후보 단계로 열리고 조회 시작; 시나리오에서 요청 0건 확인 |
| 신규 분석 클릭 예산이 4를 넘음 | D-3/Q-2: 지리 선택은 select 조작(클릭 아님), 클릭은 `분석 범위 선택`(3)+주 버튼(4)로 유지; wayfinding 시나리오가 계약 |
| 재사용 대상 연계가 409로 실패(pending 앵커) | D-19 루트 flatten 202 + `completed+rerun_in_progress` busy 처리; 단위 테스트 §5.4 |
| 재사용 대상과 다른 범위로 연계가 섞임 | D-18 서버 409 `active_analysis_geography_mismatch`(저장 NULL 포함) + 응답 `market_geography`; 조용한 변경·혼합 없음 |
| 레거시 재분석에서 `"global"` 선택이 저장되지 않아 매번 미선언으로 남음 | D-16 명시 선언 영속화(NULL→명시는 값 무관하게 쓰기), 감사 `scope_declared_explicit` |
| 레거시 재분석 UI 경로 누락(배너·전파 패널 등) | D-17 전수 표 + `GET analyses/[id]` `market_geography` 추가; 배치/보정 409 가드; 시나리오·axe 검증 |
| 기존 API 호출자·작업 큐가 깨짐 | `/rerun` 생략 필드 하위 호환, 작업 핸들러 무변경, 배치/보정은 레거시만 409; 기존 테스트 픽스처 통과 |
| `pending` 앵커 409 계약 변경이 기존 호출자에 영향 | 기존에 409를 받던 호출은 대기열 등록 성공으로 바뀜(더 관대). 409를 기대하던 테스트만 새 계약으로 갱신 |
| flatten 형제가 기존 우선순위로 pending 대상보다 먼저 시작 | 기존 claim 우선순위(전방 우선) 유지 — §15 Q-5. 직렬성(동시 1건) 유지 |
| SECTION_SCOPE 파서가 여전히 관할을 잃음 | `parseRegulatoryJurisdictions`·`normalizeJurisdictions` 이중 폴백 + §5.5 요구 4케이스 테스트. 둘 다 없을 때만 fail-closed(지어내지 않음) |
| 중복 규제 행 제거가 다른 내용을 합침 | 키는 동일 scope·관할 집합·item에만, 첫 행 유지 + `confirmedDirectly` OR·`sourceUrl` 채움만. status 합성 없음 |
| 접근성 회귀 | §6 지정 + axe·키보드 Preview 검증 |

---

## 13. 남은 열린 질문

- **Q-4 (D-16)**: 레거시 NULL 재분석에서 API/작업 호출자가 범위를 **생략**할 때의 하위 호환(파이프라인이 global로 읽고 `legacy_default_global` 선언)을 유지했다. UI는 항상 명시 범위를 보내므로 사용자 경로에서는 발생하지 않지만, MCP·API 호출자가 생략하면 미선언으로 남는다. 이를 400 `market_geography_required`로 fail-closed 강제할지 — 그렇게 하려면 작업 핸들러·배치/보정 페이로드·기존 테스트 픽스처 개정이 필요하다.
- **Q-5 (D-19)**: 재사용된 `pending` 대상 아래에 연계를 붙일 때 기존 큐 우선순위(전방·전전방 먼저 → 생성 시각) 때문에 연계가 대상 pending보다 먼저 시작될 수 있다(직렬성은 유지). "항상 대상 다음에"를 원하면 큐 우선순위/체인 깊이 변경이 필요하다.
- **Q-6 (D-15)**: 레거시 재분석에서 연계 산업 없이 "재분석만" 할 때도 2단계(연계 선택)를 거치는 현재 결정. 1단계 확인 직후 바로 실행하는 단축 버튼이 필요하면 알려 달라.
