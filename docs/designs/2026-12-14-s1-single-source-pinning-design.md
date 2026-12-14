---
title: "S1 단일 출처 고정 — 하나의 최근접 출처가 앵커·권역·세그먼트·성장률·외부 전망을 정하고, 국가 단위 값은 내부에 보존해 재사용한다"
status: implemented (2026-12-15)
lang: ko
lang_reason: source-material
spec: 2026-12-14-s1-single-source-pinning-design
date: 2026-12-14
last_updated: 2026-12-15
related: docs/decisions/DEC-20261214-09.md, docs/adr/0217-s1-single-source-pinning.md, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/market-sizing.ts, app/web-next/lib/region-prior.ts, app/web-next/lib/market-calibration.ts, app/web-next/lib/target-scope.ts, app/web-next/lib/country-taxonomy.ts, app/web-next/lib/region-taxonomy.ts, app/web-next/lib/segment-taxonomy.ts, app/web-next/lib/geo-bridge.ts, app/web-next/app/api/market-overview/industry/[industryId]/external-reference/route.ts, app/web-next/app/api/opportunities/[id]/target-scope/route.ts, app/web-next/app/api/admin/master-data/route.ts, app/web-next/components/stages/market/SizingGrowthTabs.tsx, app/web-next/components/stages/market/SizingCharts.tsx, app/web-next/components/TargetScopeEditor.tsx, db/migrations/0001_master_data.sql, db/migrations/0003_fact_and_assumptions.sql, db/migrations/0151_entry_market_tables.sql, db/migrations/0184_master_data_reference_seed.sql, db/migrations/0205_fx_rate_snapshot.sql, docs/designs/2026-12-12-s1-consistency-design.md, docs/designs/2026-12-14-region-share-benchmark-prior-design.md, docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md
---

# S1 단일 출처 고정 — 최근접 출처 하나가 모든 수치의 기준이다

- **Status**: implemented (2026-12-15)

> **설계 개정 2026-12-15 (리뷰 R-1–R-20 반영 — 본문 전체 개정, 코드·테스트·마이그레이션 없음)**.
> 승인된 결정(D-1–D-26, D-P1–D-P26 계열)의 방향은 유지하고, 구현 착수 전 발견된 모호·모순·누락을
> 본문 해당 절에 직접 반영했다. 주요 변경:
> - **R-1/R-2/R-3**: 출처 정합 게이트는 **합성(composition) CAGR** `g_comp(Y)`를 `c_P`와 비교한다
>   (`|g_comp(Y) − c_P| ≤ 1.5pp/yr`, 선택적으로 `g_implied`와도 비교). 수준 밴드는 `c_P` 의존·비대칭
>   (`((1+c_P±0.015)/(1+c_P))^(Y−2026)−1`)이며 `(1.015)^n−1` 등가식은 폐기했다. 게이트 입력·상태
>   결정표(§2.2 (5))와 상태 유니온(`pinned|degraded|unpinned|failed`, `legacy_default|primary|fallback|domestic_kr`)을
>   확정하고 `taxonomyVersion`·`countryCapture`를 페이로드 타입에 추가했다.
> - **R-4/R-5/R-6/R-7/R-8**: `target_scope` 저장은 0151 테이블(`opportunity_target_scope`/
>   `target_scope_region`/`target_scope_segment`) + `target_scope_country` 추가 마이그레이션이 정본이며
>   `target_scope_json`은 동결 폴백이다. R0/D-7의 hard block은 `captured_from='user'` 참조에만 적용한다.
>   권역 가중치는 채택 출처 분배값을 직접 `w_r`로 쓴다(LLM 제안은 분해가 없을 때만 narrative/constraint).
>   peer-median 풀·거리식·`n<3`·이상치 tier·`compareCandidates` 순서를 명시했다. `segment-taxonomy.ts`,
>   `geoBucket` 어휘, `AxisCodeCoverage` 작성·버전 위치, `national_uniform` 축·믹스 유도를 정의했다.
> - **R-9–R-17**: `md_unit` DDL·시드·`value_real` 제거·FK 보강, 레거시 범위 선언 기록과 감사 action/payload,
>   균일 waiver 레코드와 전용 저장소/엔드포인트/재실행 참조, 외국 규제 `affectsKorea` 메모 분리·carve-in
>   작성자·`unknown` 증거·`jurisdiction`→`jurisdictions` 매핑, `ConsistencyViolationCode` 확장·`warnings`·
>   라우트별 422 봉투·"무-import" 주장 정정, 엔드포인트 계약·마이그레이션 순서·"both"/배열 거부, 실패
>   저장소 동시성/`version_attempt`·오류 카탈로그, 레거시 target-scope 코드 규칙·KR 네임스페이스 충돌,
>   FX/단위 정규화·GET 인증/리댁션·관측성·마이그레이션 가역성·커버리지 인덱스·i18n 키를 확정했다.
> - **R-18–R-20**: §7.4 중복 블록 제거·중복 캡처 문장 수정·GET 응답 coverage 필드 정렬, 오래된 줄 번호/기호
>   주장 정정(`market-sizing.ts`는 import-free가 아님, `ExternalReferenceRow` 범위, 저장 줄 번호,
>   `TargetScopeEditor.tsx` 경로, `deriveGrowthProposal` 문구), 실제 테스트 파일/픽스처 이름으로 교체.
> - **DEC/ADR/SPEC**: `DEC-20261214-09`에 "2026-12-15 revision" 반영(accepted 유지), `ADR-0217`가
>   `ADR-0212` 결정 1·4를 수정/축소함을 명시, `ADR-0212`에 상호참조 노트 추가, spec 엔트리
>   `review_notes` 갱신.
>
> **상태**: **구현 완료(implemented) 2026-12-15**. 소유자가 패널 권고를 수용해 §12의
> D-1–D-26을 전부 결정했고(상세는 `docs/decisions/DEC-20261214-09.md`), 마이그레이션 0211–0217,
> 모듈·API·UI 구현과 단위 테스트(9230/9230 통과)가 완료되었다. 구현 전 반드시 반영할 필수 보완
> 12건은 §14(F-1–F-12)에 정리했고, 각 항목은 본문 해당 절에 함께 접어 두었다(본문과 §14가 서로
> 어긋나지 않는다). 아래 설계 개정 이력은 설계 단계의 기록으로 보존한다. ADR-0217 구현 기록 참조.
>
> **줄 번호 기준**: 2026-12-14 작업 트리의 `app/web-next/lib/market-sizing-pipeline.ts`,
> `market-sizing.ts`, `region-prior.ts`, `market-calibration.ts`, `external-reference/route.ts`,
> `target-scope/route.ts`, `SizingGrowthTabs.tsx`, 그리고 `db/migrations/0001_master_data.sql`,
> `0003_fact_and_assumptions.sql`, `0184_master_data_reference_seed.sql` 중 이 문서가 직접 인용한
> 구간을 read로 확인했다. 경로는 특별히 적지 않으면 `app/web-next/` 기준이다. 구현자는 줄 번호가
> 아니라 인용한 코드 형태를 위치의 기준으로 삼는다.
>
> **검증 범위**: 인용한 코드 줄은 직접 읽었다. v13 수치(`bottomUpCagr=10.0%`, `topDownCagr=11.0%`,
> `externalForecast.marketSize=$14.73B @2035`, `ourMarketSize=$2.88B`, `gapPct=+411.6%`,
> 앵커 `$1.20B`, 합의 소스 `$0.84B`·`$1.56B`, 제외 소스 `$5.19B`, 참조 자체 기준 2026 역산
> `~$5.76B @11%`)는 작업 지시에 적힌 관측값을 그대로 인용한 것이며 이 문서에서 새로 계산하지 않았다.
> 이 문서의 수치 예시는 모두 **형식 예시**다. 테스트는 실행하지 않았다(설계 단계).
>
> **구속력 있는 입력**: 소유자 결정 1–6, **국가 단위 데이터 보존·S2 소비·S1 권역 어휘 정본화**,
> **시장 범위(국내/국외)**, **정성 섹션의 범위 규제와 국내 성장 단순화**는 재심의하지 않는다(§2.1에
> 그대로 옮긴다). 이 문서가 새로 내린 설계 판단(§3의 순위 키, §5.2의 분류체계 레지스트리, §6.4의
> 국가 저장 세부, §7의 범위 세부)은 2026-12-14 소유자 승인으로 **확정**되었다 — D-1–D-26의 결정값은
> §12의 결정 표와 `docs/decisions/DEC-20261214-09.md`에 있다.
>
> **명칭 구분(한 줄)**: `market_geography` ≠ `opportunity.market_scope`(업종명 문자열) ≠
> `payload.scope`/`matrix.scope`(섹션 축 선언) ≠ `target_scope`(S2 권역 어휘).

## 결론 (먼저)

v13은 "성장률은 맞아 보이는데 규모는 4.8배 다르다"고 말한다. 성장률 두 개(바텀업 10.0%, 탑다운
11.0%)는 서로 비교됐지만, 외부 전망의 규모($14.73B @2035)는 우리 앵커($1.20B)로 외삽한 값
(`ourMarketSize=$2.88B`)과 비교돼 **+411.6% 크기 격차**가 났다. 원인은 산술 오류가 아니라 **출처
분열**이다: step 2 앵커는 합의 소스 평균($1.20B), step 5-B는 별도로 입수한 전망($14.73B), 그
전망의 11% 자체 기준은 2026년 `~$5.76B`다. 어느 코드도 "참조의 함의 기준(base)이 앵커와 같은
시장인가"를 확인하지 않는다.

이 설계는 **출처 하나를 고정한다**. step 2가 최근접 자격 출처 1건을 `primarySource`로 채택하고,
`anchor.total`·권역 축·세그먼트 배분·세그먼트 CAGR·top-down 컨센서스·step 5-B 외부 전망을 모두 그
출처(분해가 없으면 "다음 최근접 분해 출처")로부터만 유도한다. 저장 직전 **출처 정합 게이트**가
"같은 기준에서 출발한 전망"이 맞는지 검사하고, 어긋나면 조용히 계속하지 않고 저장을 막고 사유를
기록한다.

여기에 **국가 단위 데이터 보존**이 추가된다. 출처가 국가별 규모·점유율·CAGR을 말하면 step 2(및
해당되는 경우 step 5/5-B) 추출이 그 값을 원문 라벨·단위·연도·기준·stated/derived 구분과 함께 읽고,
ISO 3166-1 alpha-2 코드에 매핑해 내부 테이블에 출처 추적과 함께 저장한다. 국가 합계가 출처의 총액
또는 권역 분해와 어긋나면 같은 불변식 방식으로 저장을 막고 사유를 기록한다. 소비처(S2·S8 등)는 이
저장소를 읽고, S2는 저장된 국가 데이터가 있으면 국가 수준 진입시장 도출에 그것을 소비한다.
전용 국가 화면은 연기한다 — 데이터 흐름·검증은 범위 안, 화면은 범위 밖이다(§6·§10.4·§13).

마지막으로 **시장 범위**가 추가된다. S1은 **국내(domestic = 한국, KR)**와 **국외(global = 세계 시장)**
를 구분한다. 국내 분석은 한국 시장만을 대상으로 하며 **KR 단일 권역 축**(1×세그먼트 매트릭스)을
쓴다. 세계 총액은 국내 앵커가 될 수 없고, 국내 전용 수치는 세계 앵커가 될 수 없다 — 시장 범위는
순위 키가 아니라 **자격 필터**이며, 출처 정합 게이트와 외부 참조 비교에도 적용된다. 범위가 기록되지
않은 레거시 분석은 오늘의 세계(global) 동작을 유지하고 명시적 안내를 붙인다(§7, D-P14–D-P20).
"국내 = 한국"은 홈 시장(DART·KRW·한국 법령) 가정이며 확인 대상이다(§7.1). 시장 범위는 정성
S1 섹션(경쟁 구조·수요 파이프라인·규제 비교)도 지배하고, 국내 성장은 전국 CAGR 하나로 단순화된다
(§7.8–7.11, D-P18–D-P20).

| # | 결정 | 한 줄 요지 |
|---|---|---|
| D-P1 | 단일 앵커 출처 | step 2는 평균 대신 **최근접 자격 출처 1건**(`primarySource`)을 앵커로 채택한다. 앵커 총액은 그 출처의 자기 연도 크기를 자기 CAGR로 2026에 역투영(또는 `y_P>2026`이면 동일 식으로 back-cast)한 값이다. |
| D-P2 | 같은 출처만 | step 5(top-down)와 step 5-B(외부 전망)는 **오직 `primarySource`의 수치만** 쓴다. 다른 출처에서 CAGR·전망을 다시 검색·추출하지 않는다. |
| D-P3 | 분해 대체 출처 | `primarySource`에 권역/세그먼트 분해가 없으면 **다음 최근접 분해 출처** 1건의 점유율·CAGR을 빌린다. 총액은 `primarySource` 것을 유지하고, 대체 출처의 총액은 절대 쓰지 않는다. 채택 출처가 분배를 제공하면 그 분배값을 직접 `w_r`로 쓴다(§2.2 (4), R-6). |
| D-P4 | 세그먼트 CAGR의 출처 | 세그먼트 CAGR은 외부 세그먼트 출처의 발표값을 직접 쓴다. step 4 LLM 셀은 이 값을 대체하지 못하고 명시적 기록 없이 조정하지도 못한다. |
| D-P5 | 동적 권역 축 | 권역 축은 채택 출처의 자체 분류(라벨 매핑 기록, `taxonomyVersion`·`sourceLabel` 포함)를 쓴다. 고정 6코드는 폴백·레거시 읽기 전용으로만 남는다. |
| D-P6 | 정합 게이트 | 합성 CAGR `g_comp(Y) = (T(Y)/A)^(1/(Y−2026)) − 1` (`T(Y)=Σ_{r,s} cell(2026)(1+cagr)^(Y−2026)`)을 `\|g_comp(Y) − c_P\| ≤ 1.5pp/yr`로 대조한다(선택적으로 `g_implied`와도). `F=P` 실패는 **저장 차단 + 사유 기록**, `F≠P`는 **degraded + 라벨**(waiver 선택·기록). |
| D-P7 | 최근접 순위(확정) | 사전식 순서는 **R0 기록 참조 > R2 시점 거리 > R3 정의 거리 > R4 공표 계층 > R1 합의 계층 > R5 동일성 → 라벨**이다(D-4). 합의 계층은 정의 거리 뒤로 내려간다 — 중앙값 근접이 좋은 출처를 앞세우지 않는다. |
| D-P8 | 임계값(확정) | 정합 게이트는 **CAGR 공간**에서 `\|g_comp(Y) − c_P\| ≤ 1.5 pp/yr`(D-1), 정의 거리는 소프트 `≤ 0.50`(D-2), 국가 점유율 합은 `min(n×0.5pp, 3.0pp)`·금액 합은 `max(0.005×S_total, $0.06B)`(D-11)다. 표시용 수준 밴드는 `c_P` 의존·비대칭이다(§2.2 (5), R-2). 값은 확정이며 재량 조정은 사람 기록으로만 한다. |
| D-P9 | 국가 단위 데이터 보존 | 출처가 국가별 규모·점유율·CAGR을 주면 step 2(및 관련 step 5/5-B) 추출이 값·단위·연도·기준·stated/derived를 캡처하고, 원문 라벨 매핑을 기록해 **내부 테이블**(`md_country.iso_code` 키, 출처 추적 포함)에 저장한다. 매트릭스 페이로드에는 `countryCapture` 요약만 둔다 — 매트릭스 버전에 갇히면 S2·S8이 재사용할 수 없다. 스냅샷 불변성과 재사용성을 분리한다. |
| D-P10 | 국가 라벨 정규화와 정합 | 라벨은 ISO 3166-1 alpha-2로만 매핑하고 매칭 규칙 id를 기록한다. 미매핑·모호 라벨은 추측하지 않고 기록한다. 국가 합계가 출처 총액과 어긋나면 `COUNTRY_RECONCILIATION`으로 저장을 차단한다(허용치는 확정 — D-11). 국가 분류체계를 새로 만들지 않는다(소유자 요구). 같은 기준·같은 합계 불변식 유지. |
| D-P11 | S2 국가 소비 | 연결된 S1 버전에 국가 행이 있으면 S2 진입시장 도출이 국가 단위로 동작한다. 국가 옵션은 **저장 데이터가 있는 국가만**, 값은 저장소에서 직접 읽어 stated/derived·출처를 라벨링한다. CAGR 누락 시 권역 대체는 `source_level: "region"` 명시, 부분 커버리지는 `partial` 라벨/기존 권역 값 유지. 데이터 없으면 오늘의 권역 동작 불변. 읽기 이음새만이 아니라 S2가 실제로 소비해야 한다. |
| D-P12 | 어휘 다리와 선택 검증 | 국가 정규 키는 ISO 3166-1 alpha-2. `target_scope`에 선택 `countries`를 추가하고 `entry_market_step.country_tags_json`으로 전달한다. 국가→S1 권역·`TARGET_SCOPE_REGIONS` 매핑은 명시적 레지스트리로만 하며 미매핑은 기록(추측 금지). 국가 선택도 기존 도달 범위 검사(권역 축·세그먼트 축)를 우회하지 못한다. 저장은 `target_scope_country`(R-4)다. 세 어휘(ISO·S1 동적 권역·target-scope 11코드)를 섞지 않는다. |
| D-P13 | S1 권역 축이 S2의 정본 어휘 | **S1의 채택(동적) 권역 축**이 S1·S2 목표 범위·진입시장 도출의 단일 권역 어휘다. 허용 권역 집합은 **항상 `S1 채택 축 ∪ TARGET_SCOPE_REGIONS`(레거시 11코드, 하위 호환으로 항상 허용)**이다 — 축이 없으면 11코드만 남는다(R-16). 라우트·라이브러리 파서·저장/읽기 경로는 **하나의 검증기**를 공유하고, 기존 저장 스코프 중 새 축에 없는 코드는 읽기 시점 규칙으로 해소·기록한다. `deriveGrowthProposal`·도달 범위 검사도 11코드 목록이 아니라 S1 축(필요 시 국가 경로)으로 해석한다. S1-only 권역 코드가 PUT은 통과하고 읽기 파서에서 거절되는 분열(§1.5)을 없앤다. |
| D-P14 | S1 시장 범위 파라미터 | S1 분석은 `market_geography: "domestic" \| "global"`을 가진다. **domestic = 한국(KR) 시장만**, **global = 세계 시장**. 분석 행(`market_sizing_analysis`)과 매트릭스 페이로드에 저장하고 UI에 표시하며 S2로 전달한다. 레거시(범위 없음)는 오늘의 global 동작 + 명시적 안내다. | "국내 vs 국외"는 시장 정의의 빠진 축이다; 가정: 국내 = 한국(홈 시장) — 확인 대상(§7.1) |
| D-P15 | 범위 자격과 범위 게이트 | 국내 primary는 **한국 시장 수치**, 세계 primary는 **세계 수치**여야 한다. 범위 불일치는 순위 페널티가 아니라 **자격 탈락(H-P7)**이며 검색 질의도 범위별로 분리한다. 세계 총액을 국내 앵커로, 국내 수치를 세계 앵커로 쓰지 않는다. 출처·참조 정합 게이트에 `SCOPE_COHERENCE` 검사를 더한다. | v13의 4.8× 기준 불일치와 같은 부류(정의 불일치)의 재발을 막는다 |
| D-P16 | 범위별 권역 축 | 국내는 **KR 단일 권역 축**(1×세그먼트 매트릭스, 권역 분할 불필요), 세계는 §5의 채택 동적 글로벌 축을 쓴다. 국내 실행의 국가 저장소는 `KR` 행만 저장하며 KR 총액 = 앵커 총액이다(발명한 국내 총액 금지). | 범위가 축의 모양을 정한다; 고정 6·동적 글로벌 축과 하위 호환 |
| D-P17 | 시장 범위의 외부 참조·S2 전파 | `market_external_reference`에 `market_geography`를 추가해 세계 참조가 국내 비교에 쓰이지 않게 한다. 국내 범위 S1에 연결된 S2 목표 범위·진입시장 도출은 KR만 허용하고, 세계 범위는 기존 권역/국가 선택을 유지한다. 범위 없는 레거시 버전은 global 동작 + 명시적 안내다. | 참조·S2까지 같은 정의 축을 관통시킨다 |
| D-P18 | 정성 섹션의 범위 규칙 | 시장 범위가 `competitive`·`demandPipeline`·`regulatoryComparison`을 지배한다. 국내: 한국 시장 구조·한국 내 존재 플레이어·한국 프로젝트·한국 규제만. 국외: 한국 전용 프로젝트·규제 행 제외(한국이 세계 프로그램의 일부면 `global` + 한국 역할 기록; 다관할 체계는 한국이 유일 대상일 때만 제외). 각 섹션/행에 `scope`를 기록한다. | 범위가 정성 섹션에도 관통해야 "국내 분석에 세계 경쟁자/규제"가 남지 않는다 |
| D-P19 | 국내 성장 단순화 | 국내는 전국 CAGR 하나(또는 세그먼트 수준만)를 쓴다. 권역×세그먼트 복리 합성·권역 prior를 쓰지 않고, 기존 1권역×세그먼트 페이로드에 매핑해 읽기 소비처를 깨지 않는다. `bottomUpCagr`·`topDownCagr`·격차 계산식은 §7.9. | 국내에는 권역 축이 하나뿐이라 복합 권역 성장을 계산할 이유가 없다 |
| D-P20 | 섹션 범위 검증(`SECTION_SCOPE`) | 국내 페이로드의 비-KR 관할·비한국 수요 프로젝트, 세계 페이로드의 한국 전용 규제·수요 행은 섹션 범위 위반이다. 규제·수요 누출은 **저장 차단(422 `matrix_inconsistent`)**, 경쟁 구조 판정은 **경고+기록**으로 확정했다(D-23). | 정성 섹션도 정합 게이트의 검사 대상이다; 조용한 교차 범위 혼입 금지 |

---

## 1. 문제

### 1.1 v13 관측 증거

분석 `데이터센터 비상전원 시험서비스` v13(생성 2026-12-14T13:51:25.458Z)에서 같은 버전 안에
서로 다른 두 시장이 공존했다.

| 항목 | 값 | 어디서 나왔나 |
|---|---|---|
| `consistency.bottomUpCagr` | `10.0%` | step 4 셀 CAGR 롤업 |
| `consistency.topDownCagr` | `11.0%` | 참조/전망에서 온 성장률 — 바텀업과 일치해 보인다 |
| `externalForecast.marketSize` | `$14.73B @ 2035` | step 5-B가 따로 입수·저장한 전망 |
| `externalForecast.ourMarketSize` | `$2.88B @ 2035` | 우리 매트릭스(앵커 `$1.20B`)를 셀 CAGR로 외삽 |
| `externalForecast.gapPct` | `+411.6%` | 같은 연도 두 크기의 차이 |
| 참조 자체의 2026 기준 | `~$5.76B` (`$14.73B @11%` 역산) | 참조 자신의 연도·성장률 |
| step 2 앵커 | `$1.20B` | 합의 소스 `$0.84B`·`$1.56B`의 평균 |
| 제외된 소스 | `$5.19B` (Research and Markets) | 중앙값 `±3×` 기계 제외 |
| 앵커 대비 참조 기준 | `4.8×` | 아무 코드도 비교하지 않는다 |

**무엇이 결함인가**: 성장률은 10.0% vs 11.0%로 거의 같아 "정합"처럼 보이지만, 두 성장률은
서로 다른 기준 시장(base)에 얹혀 있다. `$14.73B @11%`의 2026 기준은 `~$5.76B`이고 앵커는
`$1.20B`다. 그리고 `$5.19B` 소스는 중앙값 규칙으로 기계적으로 제외됐다. **평균 앵커·우선순위
사다리·기계적 이상치 제외**가 각각 독립적으로 "그럴듯한" 숫자를 만들고, 아무도 세 숫자가 같은
시장을 말하는지 확인하지 않는다.

### 1.2 코드 위치 (직접 확인)

| 결함 | 코드 | 하는 일 |
|---|---|---|
| 앵커가 평균 | `market-sizing-pipeline.ts:1424–1442` | 중복 패배 제외 → 정렬 → 중앙값 → `median*3`/`median/3` 밖 소스 `excluded` → 합의 소스 평균 `anchorTotal` (합의 0건이면 `r2(median \|\| 1.0)`). |
| 이상치 기계 제외 | 같은 파일 `:1428–1436` | v13의 `$5.19B`가 여기서 앵커 산입에서 빠졌다. |
| step 2에만 있는 분해 스키마 | 같은 파일 `:1332`, `:1336–1343`, `:691–699` | `region_split`(6권역 %) 추출. `readRawRegionSplit`은 `PRIOR_REGION_CODES` 6개 키만 읽는다. |
| 분해는 prior로만 소비 | 같은 파일 `:1443–1462`; `region-prior.ts:163–220`, `:383–459`, `:485–561` | `selectRegionPrior`가 증거 풀에서 자격 출처 하나를 내려 고른다. 결과는 step 3 가중치 제약용 `anchor.regionPrior`이고, 앵커 총액·성장률에는 쓰이지 않는다. |
| 탑다운 우선순위 사다리 | `market-sizing-pipeline.ts:540–630` (`resolveTopDownConsensus`) | 기록 참조 > step 5-B 전망 > 웹 추출 > LLM 선험을 **독립적으로** 고른다. |
| step 5-B가 별도 출처 입수 | 같은 파일 `:1933–2026`, 스키마 `:1974` | 기록 참조가 없으면 웹 검색으로 `target_year`·`size_b`만 추출(`:1974`)하고, 실패 시 LLM 선험(`:2002–2025`)으로 폴백한다. 참조를 자동 저장한다(`:1989–1998`, `:2014–2022`). |
| 크기→CAGR 변환이 우리 앵커 사용 | 같은 파일 `:2047–2048` | `implied = (externalSize / anchorTotal)^(1/(fy-2026)) − 1` — 참조 자신의 기준 크기가 아니라 **우리 앵커**를 분모로 쓴다. |
| step 5가 별도 CAGR 입수 | 같은 파일 `:2076–2111`, 스키마 `:2090` | 전망 컨센서스가 없으면 웹에서 `cagr`만 추출·LLM 선험 폴백. |
| 크기 격차를 성장 격차처럼 표시 | 같은 파일 `:2138–2151`; `SizingGrowthTabs.tsx:210–310` | `gapPct = sizeGapPct ?? cagrGap`, `cagrBasis`로 구분하지만 카드 문구는 크기 격차를 "성장이 높다/낮다"로 서술한다. |
| 고정 6 권역 | `market-sizing-pipeline.ts:273–280`; `region-prior.ts:84–95` | `REGIONS` 상수 6개, `PRIOR_REGION_CODES` 6개가 추출·순위·프롬프트·검증에 하드코딩. |
| 데이터 계약(이미 있는 필드) | `market-sizing.ts:30–61`, `:398–408` | `AnchorSource`에 `sourceType`·`year`·`regionSplit`·`regionSplitBasis`·`regionSplitMap`·`regionSplitCheck`가 이미 있다. 새 스키마 없이 확장 가능한 접합점이다. |

### 1.3 왜 기존 정합 설계가 못 잡았나

`docs/designs/2026-12-12-s1-consistency-design.md`의 결정 3(`checkMatrixConsistency`,
`market-sizing.ts:753–882`)은 **매트릭스 내부**의 합계(가중치 합·셀 합·권역 점유율)만 본다. 외부
전망과 앵커의 기준 일치는 점검 대상이 아니다. `:2027–2029`의 "single-source rule" 주석은 step 5
안에서 전망 출처를 재사용하게 했을 뿐, **step 2 앵커 출처와의 동일성**은 요구하지 않았다.

### 1.4 국가 단위 데이터가 저장되지 않는다 (신규 구속 요구의 배경)

직접 확인한 저장 구조:

| 사실 | 근거 |
|---|---|
| `md_country`는 `(id, iso_code, created_at)`만 가진 코드 마스터다 | `db/migrations/0001_master_data.sql:45–49` |
| ISO 2자리 시드 행이 24개 있다(KR·US·CN·JP·GB·HK·TW·IN·DE·FR 등) | `db/migrations/0184_master_data_reference_seed.sql:33`부터 |
| `fact_market_observation`은 시리즈·기간 기반이며 **국가 차원이 없다** | `db/migrations/0003_fact_and_assumptions.sql:16–27` (`series_id`, `period_id`, `revision_no`, `value`, `unit_id`, `source_id`…) |
| 국가별 시장규모·점유율·CAGR을 담는 테이블이나 페이로드 필드가 없다 | S1 앵커/권역 분해는 권역 전용(`region_split`, 6코드 — `market-sizing-pipeline.ts:1332`·`market-sizing.ts:30–61`). `entry_market`·`target_scope` 작업도 권역 단위다(`target-scope/route.ts:82–107`) |

출처가 "북미 $4.2B 중 미국 $3.1B"처럼 국가별 값을 제시해도 오늘은 권역 값만 남고 국가 값은 버려진다.
뒤에서 국가 단위가 필요할 때 다시 물어야 하고, 같은 출처·같은 연도의 값을 재현할 수 없다. 이 설계는
**수집 시점에 보존**해 두고 소비처가 읽을 수 있는 저장·읽기 이음새까지 정의한다(§6).

### 1.5 S2 권역 어휘 분열 — S1 권역을 S2가 쓸 수 없는 결함 (신규 구속 결정의 배경)

S2 목표 범위의 권역 어휘가 두 곳에서 서로 다르게 검증된다:

| 위치 | 하는 일 | 허용 어휘 |
|---|---|---|
| `app/api/opportunities/[id]/target-scope/route.ts:99` | PUT 라우트 인라인 검사: `allowed = new Set([...TARGET_SCOPE_REGIONS, ...matrixCodes])` — `matrixCodes`는 연결된 S1 페이로드의 `readSizingRegions(...).map(r => r.code)` (`:96`) | 11개 고정 코드 ∪ S1 권역 코드 |
| `lib/target-scope.ts:13` | `TARGET_SCOPE_REGIONS = ["kr","we","ee","ru","na","cn","sea","sa","af","me","worldwide"]` | 11개 고정 |
| `lib/target-scope.ts:86` | `isTargetScopeRegion` — **11개만** 검사 | 11개 고정 |
| `lib/target-scope.ts:90` (`parseTargetScopeJson`), `:128` (`normalizeTargetScopeInput`) | 읽기·쓰기 라이브러리 파서가 `isTargetScopeRegion` 사용 | 11개 고정 |

**순 효과**: S1에만 있는 동적 권역 코드(예: S1 채택 출처의 `emea` 또는 `north_america`)를 S2 목표
범위에 적으면 PUT 라우트의 인라인 검사는 통과하지만, 저장된 JSON을 읽는 라이브러리 파서
(`parseTargetScopeJson`)가 그 코드를 11개 밖으로 보고 거절한다 — **S2가 S1 권역을 사용할 수 없는
바로 그 결함**이다. 라우트와 라이브러리가 같은 검증기를 공유하지 않는 것이 원인이다. 이 설계는
S1의 채택 권역 축을 S2 권역 어휘의 정본으로 삼고 검증을 한 경로로 합친다(§6.6 (a)·(c), D-P13).

### 1.6 시장 범위(국내/국외) 축이 없다 — 정의 불일치 결함 (신규 구속 요구의 배경)

오늘 S1에는 분석이 **국내 시장**을 대상으로 하는지 **세계 시장**을 대상으로 하는지 기록하는 축이
없다. S1은 고정 6권역의 세계 산업 규모를 계산하고 그 안에 한국이 `apac_ex_china`로 들어 있다
(`market-sizing-pipeline.ts:273–280`). `market_sizing_analysis` 생성 테이블에는 범위 열이 없다
(`db/migrations/0046_market_sizing_analysis.sql:7–16`; 이후 추가 열 `0094`·`0095`·`0152`에도 없다).
`market_external_reference`에도 시장 정의·범위 필드가 없다(`db/migrations/0113_s1_calibration.sql:14`
부터, `0191_external_reference_supersede.sql`). 그래서 **세계 참조가 국내 앵커와 비교되는 오류**가
구조적으로 가능하다 — v13의 4.8× 기준 불일치(§1.1)와 정확히 같은 부류의 정의 축 결함이다.

새 국가 저장소는 ISO 3166-1 alpha-2로 키가 잡혀 있고(§6), S2 `TARGET_SCOPE_REGIONS`에는 `kr`이
있으며 S1 권역 축에 바인딩된다(D-P13). 시장 범위는 이 셋(앵커·참조·국가 저장소·S2)을 관통하는
**빠진 정의 축**이다: 같은 산업이라도 국내 분석과 세계 분석은 서로 다른 모집단(population)이며,
범위가 다른 출처를 섞으면 숫자는 정합해 보이지만 다른 시장을 비교하게 된다.

---

## 2. 결정과 불변 사슬

### 2.1 소유자 결정 (구속력 있음 — 재심의 금지)

1. step 2는 **최근접 1개 출처**를 primary/base로 채택한다. step 5와 step 5-B는 **오직 같은 출처**만
   쓴다. 다른 출처를 쓰는 것이 결함이다.
2. primary에 세그먼트/권역 분해가 없으면 **다음 최근접 분해 출처**를 찾아 그 점유율로 primary 총액을
   배분하고, 그 세그먼트 CAGR을 각 세그먼트에 적용한다. 대체 출처의 총액으로 갈아치우지 않는다.
3. 세그먼트 CAGR은 외부 세그먼트 출처에서 직접 온다(step 4 LLM 셀에서 오지 않는다; LLM은 명시적
   기록이 있을 때만 서술·조정).
4. 권역 축을 현재 6코드에 강제로 맞추지 않는다. 채택 출처의 자체 권역 분류를 라벨 매핑 기록과 함께
   채택한다. 레거시 6권역 페이로드는 계속 읽힌다.
5. 최근접 출처 순위는 **R0 기록 참조 > R2 시점 거리 > R3 정의 거리 > R4 공표 계층 > R1 합의 계층 >
   R5 동일성 → 라벨**로 확정했다(D-4). 합의 계층은 정의 거리 뒤에 온다.
6. 임계값(정의 허용 오차, 정합 허용 오차)은 **risk-officer·quant-methodologist 소유**이며 값은
   2026-12-14 소유자 승인으로 확정되었다 — 정합 게이트는 합성 CAGR과 `c_P`의 CAGR 공간 차이
   ±1.5 pp/yr(D-1; 표시용 수준 밴드는 `c_P` 의존·비대칭, §2.2 (5)), 정의 거리 소프트 한도 0.50(D-2),
   국가 합 허용치는 D-11(§12). "통과"가 아니라 `not_applicable`인 경우를 정직하게 기록한다.
7. **국가 단위 데이터 보존(구속)**: 출처가 국가별 정보를 담고 있으면 시스템은 그 정보를 내부에
   보존해 이후 국가 단위 데이터가 필요할 때마다 재사용할 수 있어야 한다. 값·단위·연도·기준과
   stated/derived 구분을 캡처하고, 라벨은 ISO 3166-1 alpha-2로만 매핑하며 미매핑은 기록하고
   추측하지 않는다. 국가 합계는 출처 총액과 정합해야 한다(§6).
8. **S2 소비(구속)**: S1 국가 저장소에 연결된 사이징 버전의 국가 행이 있으면 S2 진입시장 도출은
   국가 단위로 동작할 수 있어야 한다. 국가 선택지는 저장된 데이터가 있는 국가만 제공하고,
   국가→S1 권역 매핑은 명시적이며, 부분 커버리지·열화는 정직하게 표시한다. 저장된 데이터가 없으면
   오늘의 권역 단위 동작을 그대로 유지한다(§6.6).
9. **S1 권역 어휘가 S2의 정본(구속)**: S1의 채택(동적) 권역 축이 S2 목표 범위(`target_scope`)와
   진입시장 도출의 단일 권역 어휘다. `TARGET_SCOPE_REGIONS` 11코드는 **하위 호환 레거시 규칙으로
   항상 허용**된다 — 허용 권역은 항상 `S1 채택 축 ∪ 레거시 11코드`이며, 연결된 축이 없으면 11코드
   집합만 남는다(R-16). 라우트 인라인 검사와 라이브러리 파서는 하나의 검증기를 공유한다(§6.6, D-P13).
10. **시장 범위 구분(구속)**: S1은 **국내(domestic)**와 **국외(global)**를 구분한다. 국외는 세계
    시장, 국내는 **한국(KR) 시장만** 대상으로 한다. 범위는 분석 파라미터·페이로드·UI·S2로 전달되고,
    출처 자격 필터와 정합 게이트·외부 참조·국가 저장소·정성 섹션에 반영된다(§7, D-P14–D-P20).
11. **국내 = 한국(확정)**: 이 문서는 "국내"를 워크스페이스 홈 시장인 **한국(KR)**으로 해석한다(DART·
    KRW·한국 법령). 홈 시장은 단일 상수 `HOME_MARKET_ISO = "KR"`로 고정하며(D-18), 다른 해석이
    필요하면 소유자가 상수를 바꾸는 새 결정을 기록해야 한다(§7.1).
12. **범위 없는 레거시**: 범위가 기록되지 않은 기존 분석·버전은 **오늘의 세계(global) 동작을
    유지**하고 명시적 안내를 표시한다. 국내 실행이 세계 출처만 가진 경우 세계로 조용히 폴백하지 않고
    사유와 함께 차단한다(§7.7).
13. **정성 섹션도 시장 범위를 따른다(구속)**: 시장 범위는 사이징 매트릭스만이 아니라 **정성 S1
    섹션**(경쟁 구조 `competitive`, 수요 파이프라인 `demandPipeline`, 규제 비교 `regulatoryComparison`)을
    지배한다. 국내는 한국만, 국외는 한국 전용 콘텐츠를 제외한다. 각 섹션은 자신을 만든 범위를
    기록한다(§7.8, D-P18·D-P20).
14. **국내 성장 단순화(구속)**: 국내 분석은 권역 분해가 필요 없고 성장도 단순화한다 — 하나의 전국
    CAGR(또는 세그먼트 수준만), 권역×세그먼트 행렬 복리 합성 없음, 권역 prior 없음(§7.9, D-P19).

### 2.2 목표 불변 사슬 (수식)

기준 연도 `Y0 = 2026`(매트릭스 `baseline2026`이 고정한 연도). `primarySource = P`라 하자.

**(1) primary → anchorTotal (역투영)**

`P`가 크기 `S_P`를 기준 연도 `y_P`에, 자체 CAGR `c_P`를 발표했다면:

```
same year (y_P = Y0):        A = anchorTotal = S_P
reverse/forward projection:  A = S_P × (1 + c_P)^(Y0 − y_P)      (분수 CAGR)
```

- 역투영은 반드시 **`P` 자신의 `c_P`**로 한다. 다른 출처의 성장률이나 LLM CAGR로 역투영하지
  않는다(발표되지 않은 2026 수치를 만드는 일이다).
- **시점 창(확정, D-10)**: `y_P = 2026`이면 상한이 없다(같은 해 발표를 굳이 배제하지 않는다).
  `y_P ≠ 2026`인 역투영은 `|y_P − 2026| ≤ 4`년일 때만 자격이 있고, 4년을 넘으면 `period_too_far`로
  탈락한다. **연도 미상은 자격 없음**이다(추정 연도로 역투영하지 않는다).
- `y_P ≠ Y0`이고 `c_P`가 없으면 `P`는 primary 자격이 없다(§8 "역투영 불가"). 다음 순위 후보로
  내려간다.
- 기존 이상치 제외(`:1428–1436`)는 primary 후보 **자격 필터가 아니라 기록 표식·순위 키**로
  격하한다(§3.3). v13의 `$5.19B`가 기계적으로 사라지지 않게 하는 이유다.

**(2) anchorCagr → top-down**

`P`의 성장률 `c_P`가 있으면:

```
topDownCagr = c_P  (1자리 반올림 표시)
```

`P`가 두 시점 크기 `S_P(y1)`, `S_P(y2)`만 있으면 (우리 앵커가 아니라 **참조 자신의 두 점**):

```
impliedCagr = ( S_P(y2) / S_P(y1) )^(1 / (y2 − y1)) − 1
```

`:2048`의 수정: `(externalSize / anchorTotal)^(1/(fy−2026))`에서 `anchorTotal`을 참조 자신의 기준
크기로 바꾼다. `y1 = 2026`이고 `P`의 2026 기준이 `A`와 같을 때만(즉 역투영 결과가 일치할 때만)
`A`를 분모로 쓸 수 있다. 그 일치는 식 (1)이 보장한다. `P`에 성장률도 두 시점도 없으면 top-down은
**미입력**이다 — 다른 출처·웹·LLM 선험으로 채우지 않는다(결정 1).

**(3) primary {size, year, cagr} → step 5-B**

step 5-B의 외부 전망은 `P` 하나에서만 나온다:

```
externalForecast.sourceLabel = P.label
externalForecast.targetYear  = Y_P  (P가 전망 크기를 발표한 연도)
externalForecast.marketSize  = S_P(Y_P)
externalForecast.cagr        = c_P   (있으면)
우리 외삽 ourMarketSize       = Σ_{r,s} cell_{r,s}(2026) × (1 + cagr_{r,s})^(Y_P − 2026)
```

- `:1956–2025`의 독립 검색·추출·LLM 선험 폴백과 자동 참조 저장은 **primary 출처에 대해서만**
  수행한다. 별도 출처가 나오면 쓰지 않고 건너뛴다. step 5-B 추출 스키마 `:1974`에는
  `source_label`·`url`과 함께 `year`/`base_year`·`base_size_b`·`cagr`(있으면)를 추가해 참조 자신의
  기준을 기록한다.
- step 5의 `:2080–2111` CAGR 전용 검색·LLM 선험 경로는 신규 실행에서 폐기한다(레거시 버전은 §9).
- `resolveTopDownConsensus`의 `forecast > ref > web > llm` 사다리(`:559–613`)는 **primary 단일
  입력**으로 축소된다: `P`의 CAGR, 없으면 `P`의 두 점 함의 CAGR, 없으면 미입력. 기존 사다리는
  레거시 페이로드 해석에만 남는다.

**(4) 세그먼트 배분과 CAGR — 가중치 계약은 하나다 (R-6)**

`P`에 분해가 없거나 부족하면 다음 최근접 분해 출처 `F`를 채택한다(§4). `A`는 **항상 `P`의
총액**이며 `F`의 총액 `S_F`는 쓰지 않는다. 권역 가중치 `w_r`는 **채택 출처가 제공한 분배값을 직접**
쓴다 — LLM 제안이 숫자를 정하지 않는다.

```
ŝ_s = share_s(F) / Σ_u share_u(F)                  (세그먼트 출처 F — 발표 원문 그대로 보존)
w_r = share_r(R) / Σ_u share_u(R)                  (권역 출처 R — 아래 선택 규칙, 결정론적·정규화)
cell_{r,s}(2026) = A × w_r × m_{r,s}               (m_{r,s} = ŝ_s, 지역×세그먼트 교차 분해가 있으면 그 값)
cagr_{r,s} = g_s(F)                                (세그먼트 CAGR — 외부 출처 직접값)
Σ_{r,s} cell_{r,s}(2026) = A                       (배분 항등식)
```

- **권역 출처 `R` 선택 규칙(확정, R-6)**: 정렬된 자격 후보(§3) 순서에서
  1. `P` 자신이 자격 통과한 권역 분해(같은 시장 범위·같은 하드 필드·합계 허용치·라벨 매핑 완료)를
     가지면 `R = P`, `regionAxis.source = "primary"`.
  2. 아니면 정렬 순서상 다음 자격 통과 권역 분해 출처를 `R`로 채택(`R = F`일 수 있음),
     `regionAxis.source = "fallback"`.
  3. 자격 통과 권역 분해 출처가 없으면 세계(global)는 레거시 6코드(`regionAxis.source = "legacy_default"`),
     국내(domestic)는 `KR` 단일 축(`regionAxis.source = "domestic_kr"`). 이때는 명시적 열화로 기록한다(§8).
  채택한 권역 출처의 라벨을 `sourcePinning.regionAxis.sourceLabel`에 기록한다(§3.5).
- **step 3 LLM 가중치 제안의 지위(확정, R-6)**: 채택 출처가 분배를 제공하면 LLM 가중치 제안은
  **숫자가 되지 못한다** — narrative/제약(constraint) 기록으로만 남기고 어떤 `w_r`도 덮지 못한다.
  출처 분배가 어디에도 없을 때(`no_split_anywhere` 열화 경로)에만 step 3 LLM 제안이 legacy 축의
  명시적 열화 가중치로 쓰일 수 있고, 그 경우 `sourcePinning.state = "degraded"`,
  `degradation.code = "no_split_anywhere"`, `anchor.regionPrior.state = "none"/"not_applicable"`,
  `regionAxis.source = "legacy_default"`를 함께 기록한다. "LLM 제안이 숫자를 대체한다"는 이전 서술은
  폐기한다.
- `g_s(F)`는 `F`의 발표 세그먼트 CAGR이다. step 4 LLM 셀이 이 값을 대체하지 못한다(결정 3).
  LLM은 `narrative`/`adjustment`를 쓸 수 있지만, 사람이 기록한 보정(`corrections`)이 아닌 한
  숫자를 바꾸지 못한다. LLM 조정을 허용하려면 별도 필드에 명시 기록하고, 그 경우 정합 게이트
  결과를 함께 저장한다.
- **세그먼트 축**은 `F`의 taxonomy를 채택하고(§4.1), 라벨·별칭·버전 해석은 순수 모듈
  `segment-taxonomy.ts`가 맡는다(§5.2.1, R-8). `national_uniform`(국내)의 세그먼트 축·믹스는 §7.9에
  정의한다.

**(5) 출처 정합 게이트 — 합성(composition) CAGR 판정 (D-1 확정, R-1·R-2·R-3)**

**측정 대상은 `P`의 전망 `S_P(Y)` 그 자체가 아니라, 우리가 실제로 저장할 합성(composition)이다.**
`P`가 연도 `Y > 2026`의 크기 `S_P(Y)`를 발표했으면(예: v13의 2035 `$14.73B`), 게이트는 저장될
매트릭스의 합성 성장률과 `P` 자신의 성장률 `c_P`를 CAGR 공간에서 비교한다:

```
T(Y)  = Σ_s A × ŝ_s × (1 + g_s)^(Y − 2026)
      = Σ_{r,s} cell_{r,s}(2026) × (1 + cagr_{r,s})^(Y − 2026)   (권역×세그먼트 합과 동일; cagr_{r,s}=g_s(F))
g_comp(Y) = ( T(Y) / A )^(1/(Y − 2026)) − 1                       (합성 CAGR — 저장될 매트릭스가 실제로 함의하는 성장률)
g_implied(Y) = ( S_P(Y) / A )^(1/(Y − 2026)) − 1                  (P의 전망이 함의하는 성장률; 참조용)

주 판정:   | g_comp(Y) − c_P | ≤ 1.5 pp/yr
보조 기록: | g_comp(Y) − g_implied(Y) |          (통과/실패 판정에 추가; 화면·기록에 함께 싣는다)
```

- **왜 합성 CAGR인가**: 저장되는 것은 `S_P(Y)`가 아니라 `T(Y)`다. `P`의 전망과 `c_P`가 같아도
  `F`의 세그먼트 CAGR로 만든 합성이 `c_P`와 어긋나면 저장될 매트릭스는 자기 앵커 성장률과 모순된다
  (v13 회귀: `P` 총액 성장률 11% vs 세그먼트 합성 8% → `|8%−11%| = 3.0pp > 1.5pp` → 실패). 반대로
  `T(Y)`와 `S_P(Y)`만 비교하면 `P` 자신의 `c_P`와의 모순을 놓칠 수 있다.
- **왜 CAGR 공간인가**: 크기 상대 오차는 호라이즌이 길수록 같은 성장률 오차를 증폭한다. 연 단위
  성장률 오차(`pp/yr`)는 호라이즌과 무관하게 같은 뜻을 가진다.
- **표시용 수준 밴드 — `c_P` 의존·비대칭 (R-2 확정)**: 사람이 읽는 화면·기록에는 같은 판정을
  `A × (1+c_P)^(Y−2026)` 대비 상대 수준 밴드로 표현한다. `g_comp ∈ [c_P−0.015, c_P+0.015]`는
  `(1+c_P−0.015)^n ≤ T(Y)/A ≤ (1+c_P+0.015)^n` (`n = Y−2026`)과 동치이므로:

  ```
  upperLevelBandPct(Y) = ((1 + c_P + 0.015) / (1 + c_P))^(Y − 2026) − 1
  lowerLevelBandPct(Y) = ((1 + c_P − 0.015) / (1 + c_P))^(Y − 2026) − 1
      단, 1 + c_P − 0.015 ≤ 0 이면 하한은 floor(−1 = −100%)로 고정한다.
  ```

  이 밴드는 **`c_P`에 의존하고 비대칭**이다 — `(1.015)^(Y−2026)−1`과 같지 않다(그 식은 `c_P=0`
  특수한 경우에만 우연히 같다). 저장 필드는 `gapPpPerYear`·`tolerancePp`·`levelBand: { upperPct,
  lowerPct }`이며 `(1.015)^n−1` 등가식은 폐기한다.
- **게이트 입력·상태 결정표 (R-3 확정)** — 아래 표가 `§3.5`·`§8`·`§10.3`·D-8·D-19의 단일 기준이다:

  | # | 입력 상태 | `c_P`/판정 기준 | 게이트 결과 | 저장 동작 |
  |---|---|---|---|---|
  | a | `y_P = 2026` + 미래 `S_P(T)` 있음 + `c_P` 없음 | `P`의 두 점에서 `g_implied(T) = (S_P(T)/S_P(2026))^(1/(T−2026))−1`을 구하고 이를 `c_P`로 쓴다(함의 CAGR) | `|g_comp(T) − g_implied(T)| ≤ 1.5pp` 판정 | 통과면 저장, 실패면 아래 F=P/F≠P 갈래 |
  | b | `c_P`만 있고 미래 `S_P(T)` 없음 | 비교할 미래 전망이 없다 | **`not_applicable`, `basis: "cagr_only"`** — 통과(`pass`)로 기록하지 않는다 | 저장(게이트 면제 아님 — 미적용 사유 기록) |
  | c | 미래 `S_P(T)`가 여러 해 | **하나의 T**를 고른다: 활성 기록 참조에 `target_year`가 있으면 그 해, 없으면 `S_P(T)`가 있는 **가장 큰 T**(최장 호라이즌) | 그 T에서만 `g_comp(T)` vs `c_P` 판정(다른 해는 `coherence.alternateYears[]`에 참고 기록) | 판정 결과대로 |
  | d | `y_P > 2026` (역투영 창 `\|y_P−2026\| ≤ 4` 안) | `A = S_P × (1 + c_P)^(2026 − y_P)`로 **back-cast**(같은 식, 음의 지수 — 투영이 아니라 역산임을 기록) | 식 (1)의 `method: "projected"` + `backCast: true` | 정상 후보 자격 |
  | e | `F ≠ P`(합성이 다른 출처 세그먼트 CAGR에서 유도) | 위 판정이 실패해도 **저장 차단이 아니다** | `degraded` + 라벨(`segment_source_divergence`) | **저장**: `state = "degraded"`, `coherence.status = "fail"`, `degradation.code = "segment_source_divergence"`. waiver는 선택(기록 시 `waived` 표식)이며 **저장 선행조건이 아니다**. waiver 기록은 `{ actor, reason, at, decId, scope, expiresAt? }`(§8.1·§8.3) |
  | f | `F = P`(합성이 `P` 자신) + 판정 실패 | 위 판정 실패 | **hard block** | 저장하지 않음 + `SOURCE_COHERENCE` 위반 + 실패 저장소 1행(§8.2) |

  상태 유니온(확정, R-3): `sourcePinning.state = "pinned" | "degraded" | "unpinned" | "failed"`;
  `sourcePinning.regionAxis.source = "legacy_default" | "primary" | "fallback" | "domestic_kr"`.
  `failed`는 저장 페이로드에 존재하지 않고(버전 미저장) 실패 저장소·감사 기록에만 남는다.

- **v13 회귀 케이스(필수 테스트)**: `P`의 발표 성장률 `c_P = 11.0%`, 세그먼트 점유율·CAGR 합성이
  `g_comp(2035) = 8.0%` → `|8.0 − 11.0| = 3.0pp > 1.5pp`. `F = P`면 저장 차단
  (`SOURCE_COHERENCE`), `F ≠ P`면 `degraded` + 라벨로 저장된다(`waived` 표식은 waiver 기록 시에만).
  "성장률이 11%로 비슷해 보인다"는 이유로 통과시키지 않는다.

**실패 동작 — 출처 동일성에 따라 두 갈래 (D-1·F-2, R-1 확정)**:

| 조건 | 동작 | 기록 |
|---|---|---|
| 합성이 `P` **자신**에서 나왔다 (`F = P`: 세그먼트 점유율·CAGR 모두 `P` 발표) | **저장 차단**(hard block). 같은 출처의 조성이 자기 `c_P`·전망과 어긋나면 버전을 만들지 않는다 | `SOURCE_COHERENCE` 위반 + `gapPpPerYear`·`tolerancePp`·`gComp`·`gImplied`·`cP`·`T(Y)`·`S_P(T)`·`compositionYear` |
| 합성이 **다른 출처** `F ≠ P`에서 왔다(§4 분해 대체) | **저장하되 열화(degraded)**: `sourcePinning.state = "degraded"`, `coherence.status = "fail"`, `degradation.code = "segment_source_divergence"` + 사람이 읽는 라벨("세그먼트 출처 성장률과 primary 전망/성장률이 어긋남")을 붙인다. 정합을 주장하지 않는다. **waiver는 선택이며 저장 선행조건이 아니다** — 기록하면 `sourcePinning.waiver`에 균일 레코드가 붙고 `waived: true`가 표시된다 | 비차단 위반 목록 + `compositionOrigin: "segment_source"` + `F` 라벨·순위 위치. waiver는 §8.3의 append-only 저장소에도 남는다 |

- `F ≠ P`를 무조건 차단하면 **교착**이 생긴다: `P`는 분해가 없고 `F`만 세그먼트 CAGR을 발표하는
  정상 경로(소유자 결정 2)에서 게이트가 항상 실패할 수 있다. 그래서 차단 여부는 **누가 합성을
  만들었는가**(출처 동일성)로 결정하고, 불가능한 잔차는 degraded + 라벨로 저장하되 사람의 waiver를
  선택적으로 기록할 수 있게 한다(waiver 없는 통과를 `pass`라고 부르지는 않는다).
- 실패·열화는 기존 `ConsistencyViolation` 목록에 `SOURCE_COHERENCE`로 실린다(순수 함수
  `checkPrimarySourceCoherence`; `market-sizing.ts`는 import-free가 아니다 — `region-prior.ts`에서
  `hasGroundedEqualShare`·`type RegionPrior`를 import한다. R-19. 새 순수 함수는 DB/IO/LLM import 없이
  순수 모듈(taxonomy 포함)만 import한다).
- 파이프라인(차단 갈래): `ConsistencyError`처럼 실행을 실패로 종료하고 **버전을 저장하지 않는다**.
  상세는 append-only 실패 저장소에 남긴다(F-1, §8.2). "조용히 계속"은 없다. 화면은 재분석을 안내한다.
- 보정 경로(`corrections`): 같은 함수를 재실행하고 위반이면 422 + 위반 목록(`violations[]`,
  `warnings[]`), 저장 안 함(§10.3, R-13).
- `seed`: `sourcePinning`이 있는 매트릭스에 같은 게이트를 적용한다(`seed`가 출처 고정을 우회하지
  못한다). 레거시 매트릭스(`sourcePinning` 없음)는 게이트 대상이 아니다(§9).

**(6) 국가 단위 캡처와 정합 (보조 불변식)**

같은 출처 `P`(및 채택된 분해 출처)가 국가별 값을 발표하면 그 값은 원문 라벨·단위·연도·기준·
`stated|derived`와 함께 캡처되어 내부 국가 저장소에 `iso_code`(ISO 3166-1 alpha-2) 키로 저장된다.
출처가 같은 연도·같은 단위·같은 기준으로 국가 합계를 제시하면(허용치는 **확정** — D-11):

```
share split:   |Σ_c share_c − 100| ≤ min(n × 0.5pp, 3.0pp)          (n = 캡처된 국가 수)
size split:    |Σ_c size_c − S_total| ≤ max(0.005 × S_total, $0.06B)
derived rows:  유도식 재계산 결과와 저장값의 차이 ≤ 1e-6
```

어긋나면 `COUNTRY_RECONCILIATION` 위반으로 저장을 막고 사유를 기록한다(§6.5). 국가 값은 S1
매트릭스 셀을 바꾸지 않는다 — 같은 출처에서 파생된 별도 저장 층이며, S2 소비 계약(§6.6)의
읽기 이음새로 노출된다.

---

## 3. 최근접 출처 선택 (D-P1, D-P7 — 순위 확정: D-4)

### 3.1 후보 풀

- step 2 증거 풀: `anchorSources`(LLM 선험 최대 4 + 웹 추출 최대 3, `:1354–1383`) 전량 —
  중복 통합·이상치 제외 **이전** 전 출처. 현재 `priorPool`(`:1449–1461`)과 같은 철학(제외된 출처도
  후보로 남아 왜 탈락했는지 재계산 가능).
- 활성 기록 외부 참조 1건(`resolveExternalReference`, `market-calibration.ts:91–99`,
  `superseded_at IS NULL`) — 있으면 후보에 합류한다(§3.3 R0).
- **R0·D-7 hard-block은 `captured_from = 'user'`인 기록 참조에만 적용한다(R-5 확정)**. 파이프라인이
  자동 저장한 `web_research`/`llm_prior` 참조(`:1989–1998`, `:2014–2022`의 과거 저장분 포함)는
  hard-block 대상이 아니라 **일반 후보 풀 항목**으로 합류한다. 자격 필터(§3.2)에서 탈락하면
  `skipped`에 사유(`auto_captured_reference` 또는 해당 H-P 코드)를 남기고 다른 후보 선택을 막지
  않는다. 레거시 행도 마이그레이션 없이 같은 규칙으로 읽는다(행 수정·삭제 없음).
- **peer-median 동료 풀(R-7 확정)**: R3 정의 거리와 R1 합의 계층의 기준점을 만들 때 쓰는 집합은
  (a) 분석의 `market_geography`와 같은 범위, (b) 하드 필드(H-P9: 시장 지리·매출 기준·크기 지표·USD
  명목)가 모두 같은 후보, (c) 중복 통합(dedup-collapsed)으로 승자만 1표(중복 패배 후보 제외),
  (d) 2026 표현 가능(2026-expressible: `y=2026`이거나 자체 `c_P`로 2026 환산 가능 — H-P2와 같은
  조건으로 2026 크기를 만들 수 있는 후보), (e) **H-P4 소프트 정의 거리 필터를 적용하기 전** 후보
  전원의 2026 크기다. 풀 밖 임의 웹 출처는 후보가 아니다. `retiredExternalSources`
  (`market-calibration.ts:118–126`)로 사람이 폐기한 출처는 자격이 없다.
- **R0 사용자 참조와 일반 후보의 비교 규칙**: 사용자 참조는 R0 키로 최우선이되, 자격 필터(H-P1–H-P10)를
  통과해야 한다. 자격을 못 갖추면 사용자 참조만 D-7 hard block의 대상이 되고, 일반 후보는 계속 평가된다(§8.1).

### 3.2 자격 필터 (eligibility — 순위 페널티가 아니다)

`region-prior.ts:11–16`의 원칙(자격은 순위가 아니다)을 따른다. 하나라도 어긋나면 후보 **제외**와
사유 기록:

| 코드 | 필터 | 근거/비고 |
|---|---|---|
| H-P1 | 크기가 유한·양수이고 기준 연도가 확정됨 (`size_b`+`year`, 또는 외부 참조의 `external_size_b`+`target_year`+`cagr`) | 앵커를 만들 수 있어야 한다 |
| H-P2 | 2026 기준을 만들 수 있음: `y_P = 2026` 또는 자체 `c_P` 있음(역투영 가능) | 발표 외 CAGR로 역산 금지 |
| H-P3 | 통화·기준이 매출·글로벌(분해를 쓸 때는 `regionSplitBasis = revenue`) | 기존 H1과 동일(`region-prior.ts:399–409`) |
| H-P4 | 정의 적합도가 소프트 허용 오차 `≤ 0.50` 안 (D-2). **하드 필드**(시장 지리·매출 기준·크기 지표·USD 명목)가 어긋나면 거리 계산 전에 자격 탈락이다. 단, peer-median 동료 풀의 후보 수 `n < 3`이면 정의 거리를 계산하지 않고 **H-P4는 탈락시키지 않는다** — `definitionFit: "unassessable_small_pool"`, R3 키 생략(§3.3, R-7) | 거리 측정법·기준점은 D-3(§3.3): `definitionGap(c) = \|size2026(c) − m\| / m`, `m` = peer-median(§3.1). 기존 `REGION_PRIOR_DEFINITION_GAP_PCT = 0.5`(`region-prior.ts:46`)와 같은 값이지만 자격 의미는 별개다 |
| H-P5 | 폐기되지 않음(`notRetired`/`retiredExternalSources`), 중복 패배로 취소되지 않음 | 사람이 폐기한 출처는 부활 금지 |
| H-P6 | 풀 소속: step 2 풀 또는 활성 기록 참조 | H4와 동일(`region-prior.ts:396–398`) |
| H-P7 | **시장 범위 일치**: 분석의 `market_geography`와 후보 수치의 범위가 같아야 한다. domestic은 한국 시장 수치만, global은 세계 수치만 통과한다. 세계 총액은 국내 후보가 아니고 국내 전용 수치는 세계 후보가 아니다 | §7.2. 시장 정의의 일부 — 정의 적합(H-P4·D-2/D-3)의 첫 필터 |
| H-P8 | 국내 소스는 **한국 시장 수치**가 그 출처에서 발표·표시된 값이어야 한다(세계 총액 × 한국 점유율로 우리가 만든 값은 앵커 후보 불가) | §7.2·§7.5 "발명한 국내 총액 금지" (D-21·F-3: 유도된 총액×점유율은 크기 후보가 될 수 없다) |
| H-P9 | **하드 필드 일치**(D-2): 시장 지리(market geography), 매출 기준(revenue basis), 크기 지표(size metric), USD 명목(nominal) — 하나라도 어긋나면 **자격 없음**. 하드 필드는 거리·순위로 완화하지 않는다 | D-2. 정의 거리는 하드 필드가 모두 같은 후보 사이에서만 계산한다 |
| H-P10 | **시점 창**(D-10): `y_P = 2026`은 상한 없음, 그 외는 `\|y_P − 2026\| ≤ 4`, 연도 미상은 자격 없음 | §2.2 (1). R2는 자격을 통과한 후보 사이의 순위 키다 |

**분해/세그먼트 자격(별도)**: 분해 출처로 쓰이려면 자기 taxonomy의 모든 라벨을 매핑하고(매핑 기록
필수), 합계가 허용치(기존 `±3.0%p`, `region-prior.ts:49`) 안이며, 시점 거리가 허용 범위(기존 2년,
`:44`) 안이어야 한다. 세그먼트 출처는 발표 세그먼트 점유율과 각 세그먼트 CAGR이 모두 있어야 한다.
자체 총액 대조는 가능하면 수행하고 불가능하면 `sum_only`로 정직하게 기록한다(기존 철학 유지).

### 3.3 순위 키 (사전식, 결정론적 — D-4 확정)

**확정 순서**: `R0 기록 참조 → R2 시점 거리 → R3 정의 거리 → R4 공표 계층 → R1 합의 계층 →
R5 동일성 → 라벨 사전순`. 합의 계층(R1)은 정의 거리(R3) **뒤**로 내려간다 — "중앙값 근처"가 정의가
맞는 출처를 앞세우지 않게 하는 것이 v13 결함(D-P7)의 직접 교정이다.

| 순서 | 키 | 비교 | 출처·근거 |
|---|---|---|---|
| 1 | R0 | 활성 기록 사용자 참조(0) > 그 외(1) | 소유자 결정 5의 "recorded user reference" 우선 |
| 2 | R2 | 시점 거리 `\|year − 2026\|` (작을수록 우선; 연도 미상은 H-P10에서 이미 탈락) | `region-prior.ts:352–353` |
| 3 | R3 | 정의 적합 거리(작을수록 우선) — 기준점은 **D-3 peer median**(아래) | `definitionGapPct` 재사용, 기준점만 교체 |
| 4 | R4 | 공표 계층: company_filing 0 < trade_association 1 < commissioned_research 2 < trade_press 3 < generic_web 4 < llm_prior 5 | `region-prior.ts:100–107` |
| 5 | R1 | `consensusTier`: **D-3 peer median 대비** 0(중앙값 부근) / 1(중복 패배) / 2(이상치 거리) — 0/1/2 세 값만 쓰고 **자격은 건드리지 않는다** | `region-prior.ts:113–117` 재정의 |
| 6 | R5 | 동일성 순서: 웹(0)/LLM(1) × 1000 + 풀 인덱스, 마지막은 라벨 사전순 | `region-prior.ts:456`, `:376` |

**R3 정의 거리의 기준점과 공식(D-3 확정, R-7 확정)**: peer-median 동료 풀(§3.1 정의: 같은 시장
범위 + 같은 하드 필드 + dedup-collapsed + 2026-expressible, H-P4 적용 **이전**)의 2026 크기 값을
정렬한 중앙값을 `m`이라 하자(짝수 개면 두 중간값의 산술평균; 후보 수 `n<3`이면 계산 불가).
각 후보의 2026 크기는 `size2026(c) = y=2026이면 S, 아니면 S × (1+c_P)^(2026−y)`(같은 식 (1))이다.

```
definitionGap(c) = | size2026(c) − m | / m        (단위 없는 상대 거리; 0.50 = 50%와 비교)
H-P4: definitionGap(c) ≤ 0.50                      (n ≥ 3일 때만)
n < 3: definitionFit = "unassessable_small_pool", R3 키 생략, H-P4 미적용(탈락 아님)
```

`anchorTotal`은 절대 기준점이 될 수 없다(순환: 앵커는 아직 primary의 결과다). `n < 3`이면 정의
거리는 계산하지 않고 `definition_fit = "unassessable_small_pool"`로 기록하며 R3 키를 **생략**한다
(다음 키로 넘어간다 — 0으로 접거나 통과로 꾸미지 않는다). 거리 기준점 `m`과 풀 크기 `n`을
`definitionFitMethod: "peer_median_dedup_2026_expressible"`와 함께 기록한다.

**R1 합의 계층 재정의 — peer median 상대 이상치 tier(D-4·R-7 확정)**: `consensusTier`는 같은
peer-median `m` 대비 위치로만 매기고 세 값만 쓴다:
- `0` = 중앙값 부근(정상 후보),
- `1` = 중복 패배(dedup loser — 승자와 같은 출처의 통합 패배 항목),
- `2` = **이상치 거리**(`size2026(c) > 3×m` 또는 `size2026(c) < m/3` — 기존 기계 제외 기준과 같은
  3배 경계를 peer median에 적용).

이상치 판정을 받은 출처도 **자격을 유지한 채** R1=2로 뒤에 놓인다. 기존처럼 중앙값 규칙이 후보를
앵커 산입에서 기계적으로 삭제하지 않는다. `n < 3`이면 이상치 tier도 판정 불가이므로 R1은 `1`(중복
패배) 또는 `0`으로만 두고(이상치 tier=2 부여 안 함) 그 사실을 기록한다.

**`compareCandidates` 순서(확정, R-7)**: 새 비교기는 아래 순서로만 비교하고, 코드(`region-prior.ts`
의 `compareCandidates`)가 같은 순서를 쓰도록 바꾼다 — 기존 R1 우선 비교는 폐기한다:

```
R0 기록 참조(사용자 참조 0 > 그 외 1)
→ R2 시점 거리 |year − 2026| (작을수록)
→ R3 정의 거리 definitionGap (작을수록; n<3으로 생략되면 이 키는 건너뛴다)
→ R4 공표 계층 (company_filing 0 < trade_association 1 < commissioned_research 2 < trade_press 3 < generic_web 4 < llm_prior 5)
→ R1 합의 계층 consensusTier (0 < 1 < 2)
→ R5 동일성 (웹 0 / LLM 1 × 1000 + 풀 인덱스)
→ 라벨 사전순
```

수용 테스트: 같은 입력 후보 집합에서 `compareCandidates`가 위 순서를 정확히 따르며, R1이 R3·R4보다
뒤에 있고, R3 생략(`null`) 후보가 R4로 넘어가는 것을 고정한다(§11).

**결정론**: 모든 키는 저장된 후보 필드와 풀 인덱스에서만 계산되고, 완전 동점은 라벨 사전순이
끊는다. 시계·난수·호출 순서에 의존하지 않는다. 같은 풀 → 같은 선택(기존 T8과 같은 성질).

**시장 범위와의 상호작용(§7)**: 시장 범위 일치(H-P7)는 **H-P 자격 필터**이지 R1–R5 순위 키가
아니다. 범위가 다른 출처는 순위를 매길 대상에서 아예 빠진다 — 예를 들어 국내 분석에서 세계 총액
출처가 `consensusTier=0`이어도 자격이 없다. 같은 이유로 R3 기준점·합의 계층 계산의 동료 집합
(peer pool)도 **같은 시장 범위·같은 하드 필드의 후보로 한정**한다(범위가 다른 출처의 총액이 중앙값을
흔들어 같은 범위의 좋은 출처를 이상치로 밀어내지 않게 한다). 범위가 일치하는 후보들 사이에서만
R0–R5가 돈다. 범위 일치 후보가 0건이면 다른 범위로 대체하지 않고 §7.7의 차단 사유로 끝난다.

### 3.4 결정 경위 — 채택안과 기각된 대안

- **채택(D-4)**: `R0 → R2 → R3 → R4 → R1 → R5 → 라벨`. 기존 `region-prior`의 키·저장 필드를
  재사용해 설명 가능하고, R1을 뒤로 내려 중앙값 편향을 없앤다.
- **기각 — 대안 B(합의 계층 폐기)**: v13 편향은 줄지만 기존 prior 선택과 순서가 갈라져 두 개의 순위
  체계를 유지해야 한다. 합의 계층은 순위 키로 남기되 뒤로 내리는 것으로 충분하다.
- **기각 — 대안 C(정의 범위 분류로 거리 정렬 대체)**: 정확하지만 추출 스키마·프롬프트 비용이 늘고
  LLM 판정 의존이 커진다. 하드 필드(D-2)로 이진 판정하고 소프트 거리(D-3)로 순위를 매기는 조합이
  같은 목적을 더 싸게 달성한다.
- **기각 — 평균 앵커·출처 사다리·기존 기계적 이상치 제외**: v13의 4.8× 기준 불일치를 만든 장치이며
  소유자 결정 1과 충돌한다(§1.1·§13).

### 3.5 페이로드에 기록하는 것

새 필드는 모두 **선택(optional) 추가**다 — 레거시 페이로드에 없어도 읽힌다.

```ts
// SizingMatrix에 추가 (market-sizing.ts) — 2026-12-15 개정(R-1·R-2·R-3·R-8·R-11) 반영
marketGeography?: "domestic" | "global"; // 선택(레거시 부재 = global 동작 + 안내). §7

primarySource?: {
  label: string;
  url?: string | null;
  origin: "recorded_reference" | "pool";
  raw: { sizeB: number; year: number; cagr?: number; sourceType?: string };
  toAnchor2026: {
    anchorTotal: number;
    method: "same_year" | "projected";
    factor: number;            // (1+c_P)^(2026−y_P) — same_year면 1; y_P>2026이면 back-cast
    backCast?: boolean;        // y_P > 2026 역산이면 true (R-3(d))
  };
  rankKeys: {
    recordedReference: 0 | 1;  // 0 = 활성 사람 기록 참조(R-5: captured_from='user')
    consensusTier: 0 | 1 | 2;  // 0 정상, 1 중복 패배, 2 peer median 대비 이상치(R-7)
    periodDistance: number;
    definitionFit: number | "unassessable_small_pool"; // n<3이면 문자열(R-7)
    publicationTier: number;
    identityOrder: number;
  };
  definitionFitMethod?: string;      // "peer_median_dedup_2026_expressible" (D-3)
};

sourcePinning?: {
  // R-3 상태 유니온(확정). failed는 저장 페이로드에 없다(버전 미저장, 실패 저장소·감사만).
  state: "pinned" | "degraded" | "unpinned" | "failed";
  selected?: { label: string; url?: string | null; origin: "recorded_reference" | "pool" };
  /** 자격·순위에서 건너뛴 전 후보 — 재계산 가능성 보존 (region-prior §3.7 철학). */
  skipped: Array<{
    label: string;
    url?: string;
    reason: "no_size" | "no_year" | "reverse_projection_impossible" | "definition_far"
      | "outside_pool" | "retired" | "outranked" | "no_split" | "no_segment_cagr" | "unmapped_regions"
      | "sum_out_of_tolerance" | "self_inconsistent" | "auto_captured_reference"
      | "geography_ambiguous" | "scope_mismatch" | "not_stated_domestic" | string;
    detail?: string;
    rankKeys?: Record<string, unknown>;
  }>;
  regionAxis?: {
    // R-3·R-6 유니온(확정): domestic_kr(국내 단일 축) · primary(P 분해) ·
    // fallback(다른 분해 출처) · legacy_default(고정 6 폴백)
    source: "legacy_default" | "primary" | "fallback" | "domestic_kr";
    sourceLabel?: string;              // 채택한 권역 분해 출처 라벨 (R-6)
    taxonomy: string;                  // 채택 분류 식별자 (legacy_6 | domestic_kr | taxonomy key)
    taxonomyVersion: string;           // REGION_TAXONOMY_VERSION (R-3·§5.2)
    labelMap?: Record<string, string>; // 원문 라벨 → 내부 코드
  };
  segmentAxis?: {
    source: "primary" | "fallback" | "national_uniform" | "legacy_fallback";
    sourceLabel?: string;
    taxonomy: string;
    taxonomyVersion: string;           // SEGMENT_TAXONOMY_VERSION (R-8)
    labelMap?: Record<string, string>;
  };
  segmentSource?: {
    label: string;
    url?: string | null;
    rankPosition: number;              // 몇 번째 최근접인가
    sharesRaw: Record<string, number>;
    sharesNormalized: Record<string, number>;
    cagrs: Record<string, number>;
    sumPct: number;
    taxonomyVersion?: string;          // R-8
    map?: Record<string, string>;
  } | null;
  coherence?: {
    status: "pass" | "fail" | "not_applicable";
    checkYear?: number;                // 판정에 쓴 T (R-3(c))
    alternateYears?: Array<{ year: number; gComp: number; gImplied?: number }>;
    primarySizeAtY?: number;           // S_P(T)
    projectedAtY?: number;             // T(Y) = 합성 규모 (R-1 주 판정 대상)
    gComp?: number;                    // g_comp(T) = (T(T)/A)^(1/(T−2026))−1
    gImplied?: number;                 // g_implied(T) = (S_P(T)/A)^(1/(T−2026))−1
    primaryCagr?: number;              // c_P
    gapPpPerYear?: number;             // |g_comp(T) − c_P|, 단위 pp/yr (R-1 주 판정 필드)
    impliedGapPpPerYear?: number;      // |g_comp(T) − g_implied(T)| (보조 기록)
    tolerancePp?: number;              // 1.5
    // R-2: c_P 의존·비대칭 수준 표시 밴드. (1.015)^n−1 등가식은 폐기.
    levelBand?: {
      upperPct: number;                // ((1+c_P+0.015)/(1+c_P))^(Y−2026)−1
      lowerPct: number;                // ((1+c_P−0.015)/(1+c_P))^(Y−2026)−1, floor −1
      clampedFloor?: boolean;          // 1+c_P−0.015 ≤ 0으로 −100% 고정 시 true
    };
    basis?: "composition" | "cagr_only"; // cagr_only면 not_applicable 사유(R-3(b))
    compositionOrigin?: "primary" | "segment_source"; // F=P / F≠P 갈래
    reason?: string;                   // not_applicable 사유 등
  };
  waiver?: {                           // 균일 waiver 레코드(§8.3, R-11) — F≠P degraded의 선택 기록
    actor: string;
    reason: string;
    at: string;
    decId: string;                     // DEC-YYYYMMDD-NN
    scope: "source_coherence" | "reference_conflict" | "country_reconciliation";
    expiresAt?: string;                // ISO 시각, 선택
  } | null;
  waived?: boolean;                    // waiver 레코드가 붙었음을 표시(두 번째 진실 원천 아님)
  degradation?: { code: string; detail: string };
  // R-3: 국가 캡처 요약(§6.3). 원시 행은 fact_market_country_observation이 단일 원천.
  countryCapture?: {
    status: "captured" | "not_applicable" | "failed";
    capturedRows: number;
    mappedLabels: number;
    unresolvedLabels: number;
    reconciliation: "pass" | "fail" | "not_applicable";
    capturedVersionId?: string;        // 캡처를 만든 matrix_version_id (§9.4)
    capturedAt?: string;
  } | null;
  asOf: string;
};
```

`anchor.sources`의 기존 `AnchorSource` 구조는 유지한다. primary로 채택된 항목과 제외된 항목은
`status`·`note`로 추적 가능하고, 새 `primarySource.label`과 같은 라벨로 연결된다. `anchor.total`은
`A`다. `anchor.regionPrior`는 축이 동적인 경우에도 남기되, `regionPrior.selected.share`의 키가
동적 코드가 된다(§5).

### 3.6 자격 출처가 하나도 없을 때 (D-6 확정)

**저장하지 않고 실패로 종료한다(hard block).** 기존 `r2(median || 1.0)`의 `$1.0B` 날조
(`:1440–1442`)와 합의 평균으로 되돌아가지 않는다. 실패는 `primary_source_unavailable` 코드로
종료되고, **후보별 거절 표**(라벨·URL·탈락 H-P 코드·사유·순위 키)를 append-only 실패 저장소에
영속한다(F-1, §8.2). `sourcePinning.state = "failed"`는 버전이 저장되지 않므로 저장 페이로드 대신
실패 저장소·감사 기록에 남는다.

- `seed`·재실행(rerun)·보정(corrections)도 **같은 게이트로 막힌다** — 어떤 입력 경로도 자격 0건을
  평균·`$1.0B`·직전 버전으로 우회하지 못한다.
- 후보 풀이 비어 있는 경우와, 후보는 있지만 전원 탈락한 경우를 구분해 기록한다(전자는 추출 실패,
  후자는 자격 실패다 — 같은 코드로 뭉개지 않는다).

---

## 4. 분해 대체 알고리즘 (결정 2·3)

### 4.1 알고리즘

1. 정렬된 후보 목록에서 primary `P`를 고른다(§3).
2. `P`의 권역/세그먼트 분해를 검사한다.
   - 부족하면 정렬 순서를 따라 **다음 자격 통과 분해 출처** `R`(권역)/`F`(세그먼트)를 찾는다.
     `R` 선택 규칙은 §2.2 (4) — `P`가 자격 통과 권역 분해를 가지면 `R=P`(`source: "primary"`),
     아니면 다음 최근접 분해 출처(`source: "fallback"`), 없으면 `legacy_default`/`domestic_kr`.
     `F` 선택도 같은 정렬 순서로 하며 `P`보다 먼 출처를 쓰면 그 선택을 `sourcePinning.skipped`와
     `segmentSource.rankPosition`에 기록한다.
   - `F`의 총액 `S_F`는 **버리지 않고 기록만 한다**. 셀 합계는 `A`여야 한다.
   - **세그먼트 축도 `F`의 taxonomy를 채택한다(D-9 확정)** — 세그먼트 점유율·CAGR 키가 그 출처의
     분류다. 라벨·별칭 해석은 `segment-taxonomy.ts`의 버전별 해석을 따르고(§5.2.1, R-8),
     `sourcePinning.segmentAxis.taxonomyVersion`에 기록한다. step 1 LLM 축을 유지하고 매핑만
     기록하는 대안은 기각한다(세그먼트 코드와 CAGR 출처가 서로 다른 분류를 말하면 조용한 불일치가
     생긴다).
3. `F`의 세그먼트 점유율 `share_s`가 합 허용치를 통과하면 정규화 `ŝ_s`로 배분하고, 원문 값은
   그대로 보존한다. 권역 가중치 `w_r`는 채택 권역 출처 `R`의 분배값을 직접 정규화한다(§2.2 (4) —
   LLM 제안은 숫자가 되지 못한다; R-6). 각 `r`에 대해 `cell_{r,s} = A × w_r × ŝ_s`(교차 분해가
   있으면 교차값).
4. 각 셀 CAGR은 `F`의 발표 `g_s`를 그대로 저장한다. step 4 LLM의 CAGR 제안은 이 저장값을
   덮지 않는다. LLM이 서술·조정하려면 `corrections` 기록과 같은 명시적 사유 필드가 필요하다.
5. `P`의 `c_P`(또는 `y_P=2026`+미래 `S_P(T)`의 두 점 함의 CAGR, §2.2 (5) 결정표 a)와 `F`의
   `g_s`가 있으면, `A`·`ŝ_s`·`g_s`로 계산한 **합성 CAGR `g_comp(T)`**가 `c_P`와 정합 게이트
   (§2.2 (5), 결정표의 T 선택 규칙에 따른 하나의 `T`)에서 비교된다. `|g_comp(T) − c_P| ≤ 1.5pp/yr`
   이 주 판정이며, `|g_comp(T) − g_implied(T)|`는 보조 기록이다.

### 4.2 "구성상 일치한다"의 범위 — 합성 CAGR 증명

```
T(Y)  = Σ_s A × ŝ_s × (1 + g_s)^(Y − 2026)
      = Σ_{r,s} cell_{r,s}(2026) × (1 + cagr_{r,s})^(Y − 2026)
g_comp(Y) = ( T(Y) / A )^(1/(Y − 2026)) − 1
```

- `Σ_s ŝ_s = 1`이므로 `T(2026) = A`가 **항등식**으로 성립한다(배분 항등식). 앵커와 셀 합은
  구성상 어긋날 수 없다. `A`는 `P`의 `S_P`를 `P`의 `c_P`로 역투영(또는 `y_P>2026`이면 back-cast)한
  값이므로 2026 기준도 `P` 자신의 것이다.
- **게이트가 판정하는 것은 `T(Y)`와 `S_P(Y)`의 직접 크기 비교가 아니라 `g_comp(Y)`와 `c_P`의
  CAGR 공간 비교다(R-1 정정)**. 저장될 매트릭스의 합성 성장률이 `P`의 성장률과 `±1.5pp/yr` 안에
  있으면 저장된다. 같은 출처가 전망과 성장률을 모두 발표한 경우(`F=P`)에는 그 셋이 일관되어야
  하며, 실패하면 차단된다. 따라서 저장된 매트릭스에서 "우리 외삽 크기"와 "같은 출처 전망 크기"는
  같은 기준·같은 세그먼트 성장률에서 출발하고, `externalForecast.gapPct`는 더 이상 4.8× 같은 기준
  불일치 크기 격차를 만들 수 없다(남는 격차는 같은 기준의 합성 CAGR 차이, 즉 `≤1.5pp/yr` 허용치
  안의 잔차 또는 `F≠P`의 명시적 degraded 잔차뿐이다).
- **표시용 수준 밴드는 `c_P` 의존·비대칭이다(R-2 정정)**: `g_comp ∈ [c_P−0.015, c_P+0.015]`를
  `A×(1+c_P)^n` 대비 상대 비율로 바꾼
  `upper = ((1+c_P+0.015)/(1+c_P))^n − 1`, `lower = ((1+c_P−0.015)/(1+c_P))^n − 1`(하한 바닥 −1)이
  맞는 수준 밴드다. `tau_coh(Y)=(1.015)^n−1`은 `c_P=0` 특수 경우에만 같으므로 사용하지 않는다.
- `F ≠ P`인 경우에도 `F`의 총액을 쓰지 않으므로 `A`는 `P`로 유지되고, 정합성은 `P`의 `c_P`·전망을
  기준으로 검사한다. "대체 출처의 총액으로 갈아치우기"가 구조적으로 불가능하다.
- **`F ≠ P` 게이트 실패는 차단이 아니라 열화다(D-1·F-2, R-1)**: 합성이 `P` 자신에서 나온 경우에만
  hard block이고, 세그먼트 출처 `F`의 성장률이 `P`의 `c_P`·전망과 어긋나는 경우는 `degraded` +
  라벨로 **저장한다**. waiver는 선택적으로 기록하는 감사 산출물이며 **저장 선행조건이 아니다**
  (§2.2 (5) 결정표 e). 이 구분이 없으면 "분해가 없는 `P` + 세그먼트 CAGR만 가진 `F`"라는 정상
  경로가 영구 교착된다.

---

## 5. 권역 축 재설계 (결정 4)

### 5.1 동적 축과 내부 코드

- 권역 축은 **채택 출처의 자체 세분(분류)**에서 나온다. 원문 라벨(예: `NA`, `EMEA`, `Greater China`)은
  중간 코드 `NA`, `EMEA` 등으로 추출되고, 레지스트리를 통해 내부 정규 코드(`north_america`,
  `emea`, `greater_china` 등)로 매핑된다. 매핑은 반드시 기록한다(`regionLabelMap` 또는 기존
  `regionSplitMap` 문자열과 병행).
- **강제 병합 금지**: 원문이 `EMEA`를 하나로 발표하면 6코드의 `europe`+`mea`로 쪼개지 않는다.
  `emea`를 하나의 권역으로 채택한다. 쪼개기는 출처에 없는 숫자를 만드는 일이다.
- 매트릭스의 `regions[]`는 이미 `{code,label,weight,mix,...}` 배열이고(`market-sizing.ts:108–137`),
  모든 소비처(charts, `regionTotal` `:974–984`, `global2026` `:1034–1045`)는 이 배열을 순회한다.
  축을 바꿀 때 하드코딩 6을 전제하는 곳만 고친다.
- `RegionPrior`/`RegionPriorCandidate`는 `codes` 축을 인자로 받는다(기본값은 레거시 6코드 유지).
  `PRIOR_REGION_CODES` 6개는 **기본 레거시 축**으로만 남는다.

### 5.2 라벨 매핑 레지스트리 (D-5 확정 · F-8)

- **위치·형식(확정)**: 순수 모듈 `app/web-next/lib/region-taxonomy.ts` 하나다. **DB 테이블을 만들지
  않는다** — 분류체계는 코드 리뷰·버전 관리 대상이고, DB 행이면 코드 배포와 taxonomy 버전이 갈라진다.
  모듈은 `REGION_TAXONOMY_VERSION` 상수로 버전을 노출하고, 채택 분해는 매핑 시점의 버전을
  `regionAxis.taxonomyVersion`에 기록한다.
- **소유**: `region-lead`. 새 코드·별칭 등록은 사람 검토 PR 경로로만 한다(LLM이 런타임에 코드를
  만들지 않는다).
- 레지스트리 항목: `{ code, labels: { ko, en }, aliases: string[], kind: "legacy" | "adopted",
  since: string }`.
- **초기 시드(확정)**: 기존 6코드(`china`, `apac_ex_china`, `north_america`, `europe`, `mea`,
  `latam_row`) + `KR`(국내 단일 권역 축, §7.4). 그 이상의 코드는 채택 출처가 실제로 요구할 때 사람이
  추가한다.
- **중복 라벨 출처 폐기(F-8)**: 오늘 권역 라벨이 세 곳에 흩어져 있고, 그대로 두면 이 모듈이 **네 번째
  출처**가 된다. 다음 셋은 레지스트리로 이관하고 **삭제하거나 레지스트리를 참조하도록 재지정**한다:
  - `REGIONS` 상수(`market-sizing-pipeline.ts:273–280`) — 레거시 기본 축 값으로만 남기고 라벨·코드의
    원천으로 쓰지 않는다.
  - `PRIOR_REGION_LABELS_KO`(`region-prior.ts`) — 삭제하고 레지스트리 라벨을 읽는다.
  - `REGION_LABEL`(`components/TargetScopeEditor.tsx` — 실제 경로, R-19) — 컴포넌트 로컬 라벨 맵을
    삭제하고 레지스트리(또는 서버가 내려주는 라벨)를 쓴다.
    수용 테스트: 세 파일 어디에도 권역 라벨 리터럴 테이블이 남지 않는다(§14 F-8).
- **레지스트리에 승인되지 않은 원문 라벨**은 LLM이 임의로 새 코드를 만들지 않는다 — 그 분해 출처는
  `unmapped_regions`로 자격 탈락한다.

### 5.2.1 세그먼트 taxonomy 모듈과 지리 버킷 어휘 (R-8 확정)

- **세그먼트 레지스트리**(신규): 순수 모듈 `app/web-next/lib/segment-taxonomy.ts`. `SEGMENT_TAXONOMY_VERSION`
  상수, 항목 `{ code, labels: { ko, en }, aliases: string[], since: string }`, 버전별 해석 함수
  `resolveSegmentLabels(version, rawLabel)`·`parseSegmentTaxonomyVersion(version)`. 소유: `industry-lead`
  (구조) + `quant-methodologist`(semantic). LLM은 런타임에 세그먼트 코드를 만들지 못하며, 미등록
  라벨은 `unmapped_segments`로 기록한다(추측 금지). 기존 `SEGMENTS`/`GENERIC_SEGMENTS`
  (`market-sizing.ts:12–27`)는 레거시 기본값으로만 남기고 라벨·코드의 원천으로 쓰지 않는다.
  채택한 세그먼트 출처의 taxonomy 버전을 `sourcePinning.segmentAxis.taxonomyVersion`과
  `segmentSource.taxonomyVersion`에 기록한다. 기존 버전과 새 버전의 라벨이 다르면 버전별 해석으로
  과거 페이로드를 그대로 읽는다.
- **`geoBucket` 어휘(확정)**: 국가→권역 다리의 1층 버킷은 자유 문자열이 아니라 아래 초기 집합의
  안정 코드다(소유 `region-lead`, `app/web-next/lib/geo-bridge.ts`의 `GEO_BUCKETS` 상수로 정의):
  `north_america`, `latin_america`, `europe`, `middle_east`, `africa`, `cis`, `east_asia`,
  `south_asia`, `southeast_asia`, `oceania`. 초기 시드만 코드에 두고 새 버킷 추가는 사람 검토 PR로만
  한다(DB 테이블 없음). `CountryGeoBucket.geoBucket`은 이 집합의 원소여야 하며 아니면
  `unresolved(reason: "unknown_geo_bucket")`로 거절한다.
- **`AxisCodeCoverage` 작성·버전 위치(확정)**: 2층 `AxisCodeCoverage` 항목은 `app/web-next/lib/geo-bridge.ts`
  의 순수 상수 레지스트리(`AXIS_CODE_COVERAGE`, `GEO_BRIDGE_VERSION` 상수)에 사람이 작성한다 —
  S1 버전별 `matrix.regions[].code`가 taxonomy(`region-taxonomy.ts`)의 코드와 다를 수 있으므로
  기본 커버리지는 `region-taxonomy.ts`의 코드별로 선언하고, 출처 고유 축 코드는 그 버전의
  `sourcePinning.regionAxis.labelMap`/`taxonomy`에서 해석한다. 버전은 `GEO_BRIDGE_VERSION`으로
  기록하고 `ResolvedBridge.registryVersion`에 `region-taxonomy`+`geo-bridge` 버전을 함께 남긴다.
  소유 `region-lead` + `data-architect`. 컴파일 타임에 버킷·관계(`exact|contained_in|superset_of|overlap`)
  유효성을 검사하고, 미선언 축 코드는 `unresolved(reason: "axis_coverage_missing")`로 남긴다.

### 5.3 고정 6의 역할 — 폴백·레거시 전용

- 자격 통과한 분해 출처가 하나도 없으면(기존 `regionPrior.state = "none"`, `region-prior.ts:504–511`)
  권역 축은 고정 6코드를 쓰되, `sourcePinning.regionAxis.source = "legacy_default"`로 명시 기록하고
  UI에 "권역 분해 근거 없음(기본 6권역)" 표시를 붙인다(기존 `ungrounded` 철학).
- 레거시 페이로드(2026-12-12 이전·이전 규칙 버전)는 `regions[]`·`regionPrior`에 6코드가 들어 있어도
  그대로 읽는다. 읽기 경로는 동적 축과 레거시 축을 구분하지 않고 `matrix.regions`와 `matrix.segments`를
  신뢰한다. 기존 `readRegionSplit`이 6코드를 강제하는 것은 **새 분해 자격 판정에만** 문제이므로 축
  인자를 받게 고친다.
- **시장 범위가 국내(domestic)인 경우**: 채택 출처의 권역 분류를 쓰지 않고 축을 **KR 단일 권역**으로
  접는다(1×세그먼트 매트릭스). 고정 6 폴백도 적용하지 않는다. 상세 모양·하위 호환은 §7.4다.

### 5.4 영향 범위

| 소비처 | 현재 | 변경 |
|---|---|---|
| 추출 스키마 | `:1332`·`:1339–1342`가 6코드 맵을 요구. `readRawRegionSplit` `:691–699`이 6키만 읽음 | 스키마를 `region_labels: {원문 라벨: %}`, `region_split_map`, `region_split_basis`로 바꾸고, `readRawRegionSplit`은 임의 키를 보존 + 레지스트리 매핑 |
| `region-prior.ts` | `PRIOR_REGION_CODES` 전역 의존(`:84`, `:176`, `:190`, `:203`, `:538`, `:688`, `:706`, `:790–791`) | `codes` 축 매개변수화. 기본값은 레거시 6. `applyRegionPrior`는 `share[code]` 대신 축에 맞는 코드로 조회(`:640–647`). `hasGroundedEqualShare`도 축 사용(`:787–796`) |
| step 3 프롬프트 | `:1503` 코드 목록 고정, `:1518` `REGIONS.map` | 동적 축의 코드·라벨로 생성 |
| step 4 / step 5 / 저장 | `:1878`, `:1921`, `:2143`이 `REGIONS` 상수 사용 | 매트릭스 축(동적) 변수 사용. `REGIONS`(`:273–280`)는 레거시 기본값 상수로만 |
| `regionTotal`·차트 | 이미 `matrix.regions` 순회(`SizingCharts.tsx:143`, `:169`, `:262`; `SizingCharts.growth.tsx:26`) | 코드 변경 최소. 라벨은 레지스트리 i18n 키가 있으면 번역, 없으면 출처 원문 라벨 표시 |
| i18n | 6권역 라벨이 로케일·코드에 분산 | 내부 코드별 ko/en 라벨 키를 레지스트리와 함께 등록. 미등록 코드는 원문 라벨 폴백. `i18n-catalog-gaps` 회귀 방지 |
| `target-scope` API·`sizing-payload` 읽기 | 라우트 인라인 검사(`target-scope/route.ts:99`)는 `TARGET_SCOPE_REGIONS ∪ matrixCodes`를 쓰지만 `lib/target-scope.ts:85–86·:94–123·:126–144` 파서는 11코드만 허용 — S1-only 코드가 쓰기 통과·읽기 거절(§1.5). 저장은 0151 FK 테이블(`opportunity_target_scope`/`target_scope_region`/`target_scope_segment`) + 신규 `target_scope_country`, `target_scope_json`은 동결 폴백(R-4) | S1 채택 권역 축을 정본 어휘로 삼고 **단일 검증기**로 통합(허용 = 항상 S1 채택 축 ∪ 레거시 11코드; R-16). PUT 라우트·`parseTargetScopeJson`·`writeTargetScope`·`readTargetScope`·정규화 읽기(`resolveTargetScopeForAxis`)·FK 읽기(`entry-market.repository.ts`)가 같은 검증기를 호출한다(§6.6 (a)·(c), R-4). GET은 `readSizingSegments`(표시용), PUT은 `readSizingSegmentAxis`(쓰기 게이트)를 쓴다 |
| `seed`·`corrections` | `checkMatrixConsistency`·`checkSegmentAxis`가 축 사용 | 이미 `matrix.regions`/`matrix.segments` 기반이라 동적 축을 그대로 받는다. `REGION_SHARE` 허용치(`market-sizing.ts:629–632`)는 `regionCount`를 축 길이로 계산 — 이미 동적 |

---

## 6. 국가 단위 데이터 수집·재사용과 S2 권역 정본 (D-P9–D-P13 — 구속 요구)

> 이 절은 소유자 요구 두 가지를 함께 만족시킨다: (가) 출처가 국가 단위 정보를 담으면 내부에
> 보존해 두고 이후 국가 단위가 필요할 때 재사용한다(§6.1–6.5, §6.7). (나) S2는 저장된 국가
> 데이터가 있으면 실제로 그것을 소비해 국가 수준 진입시장 도출을 할 수 있어야 한다(§6.6).
> 이 변경은 **데이터 흐름·검증·읽기 계약**을 범위에 넣고, **전용 국가 화면**은 연기한다(§13).

### 6.1 현재 상태와 설계 원칙

- `md_country`는 `(id, iso_code UNIQUE, created_at)` 코드 마스터이고 24개 ISO 시드만 있다
  (`db/migrations/0001_master_data.sql:45–49`, `0184_master_data_reference_seed.sql:33`부터).
  `fact_market_observation`은 시리즈·기간 기반으로 국가 차원이 없다(`0003_fact_and_assumptions.sql:16–27`).
  S1 권역 분해와 S2 `target_scope`는 권역 단위다(§1.4).
- 원칙:
  1. **같은 출처**: 국가 값도 `primarySource`(또는 채택된 분해 출처)의 원문에서만 캡처한다. 새 출처를
     따로 찾지 않는다.
  2. **원문 값 불변**: 발표값을 정규화·날조하지 않는다. 단위 변환(예: `usd_m`→`usd_b`)은 결정론적
     환산이고 환산 사실을 기록한다.
  3. **국가 분류체계는 ISO 3166-1 alpha-2뿐**이다. 권역·집계 라벨(EMEA, CIS, RoW 등)은 국가가
     아니므로 국가 코드로 매핑하지 않는다.
  4. **stated/derived 구분**: 출처가 직접 발표한 값은 `stated`, 같은 출처의 발표값에서 산술로 만든
     값(예: 국가 점유율 × 출처 총액 = 국가 규모)은 `derived`이며 유도식과 입력을 기록한다. 유도값을
     `stated`로 저장하지 않는다.
  5. **정직한 결측**: 데이터가 없으면 빈 결과다. 국가 행을 만들어내지 않는다.

### 6.2 추출 — step 2·step 5/5-B 스키마 확장

step 2 추출 호출 1회(`market-sizing-pipeline.ts:1327–1343`, 현재 `region_split` 스키마)의 스키마에
국가 필드를 **선택**으로 더한다. 새 LLM 호출·새 검색 질의를 만들지 않는다(R7 비용 상한 유지).
step 5(같은 primary의 CAGR)와 step 5-B(같은 primary의 미래 전망) 추출에도 동일 선택 필드를 둔다 —
**primary 출처가** 국가별 성장률·미래 규모를 발표한 경우에만 채운다(:1956–2025, :2080–2111의
primary 단일 출처 규칙과 같은 경계).

```jsonc
// step 2 추출 스키마에 추가되는 선택 필드 (형식 예시)
{
  "country_split": [
    { "country_label": "South Korea", "share_pct": 4.2 },
    { "country_label": "United States", "size_b": 3.1 }
  ],
  "country_split_basis": "revenue",
  "country_split_year": 2026,
  "country_split_unit": "share_pct|usd_b|usd_m",
  // §7 시장 범위 — 이 수치가 국내(KR) 시장인지 세계 시장인지 원문 근거와 함께 기록
  "market_geography": "domestic|global",
  "market_geography_evidence": "원문 표제·정의 근거(예: 'South Korea market size', 'global market size')",
  "country_figures": [
    {
      "country_label": "United States",
      "metric": "size|share|cagr",
      "value": 3.1,
      "unit": "usd_b|usd_m|pct",
      "year": 2026,
      "basis": "revenue",
      "value_status": "stated|derived",
      "derivation": "stated이면 생략; derived면 유도식과 입력"
    }
  ]
}
```

- 캡처 의무 필드: **값, 단위, 연도, 기준(basis), stated/derived**. `value_status = derived`이면
  `derivation`(유도식·입력값)이 필수다. 누락된 값은 캡처하지 않는다(0으로 접지 않는다).
- 추출은 **원문 라벨**(`country_label`)을 그대로 낸다. 추출 LLM이 ISO 코드를 지어내게 하지 않는다 —
  ISO 매핑은 파이프라인의 결정론적 정규화기(§6.4)가 한다. LLM이 ISO 코드를 함께 내더라도 레지스트리
  검증을 통과한 것만 쓰고, 아니면 원문 라벨 기준으로 미해결 기록한다.
- `country_split`(총액의 국가 분할: 점유율 또는 금액)과 `country_figures`(국가별 개별 규모/점유율/
  CAGR) 둘 다 받되, 같은 값이 양쪽에 중복되면 `capture_batch` 안에서 하나의 `stated` 행으로
  합친다(중복 행 생성 금지).
- step 5-B에서 primary가 국가별 미래 규모/성장률을 발표하면 `year`가 미래 연도인 행으로 캡처한다.
  **중요**: 국가 값은 S1 매트릭스 셀·앵커·top-down 계산을 바꾸지 않는다. 별도 저장 층이다.

### 6.3 저장소 — 테이블 설계와 페이로드의 역할

**테이블에 저장한다(매트릭스 페이로드 단독 아님).** 이유:

1. **재사용**: 매트릭스 버전 페이로드는 분석 1건의 불변 스냅샷(ADR-0005)이라 다른 분석·다른
   사이징 버전·S8 모델이 국가 값을 찾으려면 무거운 JSON을 분석별로 뒤져야 하고, 새 분석이 이전
   분석의 국가 값을 알 방법이 없다. 테이블은 업종·국가·연도·지표로 질의 가능한 단일 저장소다.
2. **참조 무결성**: `md_country.iso_code`에 외래 키로 결합해 국가 코드가 마스터에 있는지 DB가
   보장한다. 라벨 매핑의 미해결 항목도 별도 테이블/행으로 보존할 수 있다.
3. **출처 추적**: `source_label/url/captured_from/source_year/unit/stated·derived`를 행 단위
   속성으로 보존해 어떤 버전이 어떤 출처에서 만들어진 값인지 재계산·감사할 수 있다.
4. **페이로드의 역할**: 매트릭스 페이로드에는 `sourcePinning.countryCapture` 요약(캡처 행 수, 매핑
   성공/미해결 라벨 수, 정합 게이트 결과, 캡처를 만든 버전·출처)만 둔다. 원시 값은 테이블이 단일
   원천이다. 버전 스냅샷과 테이블 행은 같은 트랜잭션에서 저장하고, 행에 `analysis_id`·
   `matrix_version_id`를 남겨 어느 버전의 캡처인지 고정한다.

**테이블 형태** (확정안 — D-12·D-14, 2026-12-15 R-9·R-17 개정. 열거·제약의 최종 DDL은 data-architect가 검토):

```sql
-- ── md_unit 완전 형태 (0001_master_data.sql + 0215 확장) ──────────────────
-- 기존: id TEXT PK, code TEXT UNIQUE NOT NULL, dimension TEXT NOT NULL,
--       si_coefficient REAL NOT NULL, created_at TEXT NOT NULL
-- 추가(0215): currency(ISO 4217, 선택) · scale(선택, 기본 1)
ALTER TABLE md_unit ADD COLUMN currency TEXT
  CHECK (currency IS NULL OR (length(currency) = 3 AND currency = upper(currency)));
ALTER TABLE md_unit ADD COLUMN scale REAL NOT NULL DEFAULT 1 CHECK (scale > 0);
-- dimension/si_coefficient 의미(확정): dimension IN ('currency_amount','ratio','count').
--   currency_amount: si_coefficient = 같은 통화 기준 단위로의 배율(USD=1, USD_m=1e6, USD_b=1e9;
--                    KRW=1, KRW_m=1e6, KRW_b=1e9). currency 컬럼이 유일한 통화 원천이다.
--   ratio: si_coefficient = 0.01 (pct), currency NULL, scale 0.01.
-- 시드 행(id 규칙 seed_unit_<code>, INSERT OR IGNORE):
--   ('seed_unit_usd',   'usd',   'currency_amount', 1,    'USD', 1,   now)
--   ('seed_unit_usd_m', 'usd_m', 'currency_amount', 1e6,  'USD', 1e6, now)
--   ('seed_unit_usd_b', 'usd_b', 'currency_amount', 1e9,  'USD', 1e9, now)
--   ('seed_unit_krw',   'krw',   'currency_amount', 1,    'KRW', 1,   now)
--   ('seed_unit_krw_m', 'krw_m', 'currency_amount', 1e6,  'KRW', 1e6, now)
--   ('seed_unit_krw_b', 'krw_b', 'currency_amount', 1e9,  'KRW', 1e9, now)
--   ('seed_unit_pct',   'pct',   'ratio',           0.01, NULL,  0.01, now)
-- 통화의 단일 원천(single currency source): md_unit.currency. 관측 테이블에 currency를 중복 저장하지 않는다.
-- FX/단위 정책(§6.3.1, R-17): 캡처 시 FX 없음. 통화 간 비교·환산은 fx_policy(scope='market_sizing',
-- rate_type='transaction_date')와 기록된 rate(fx_rate_snapshot 또는 entry_market_fx 사람 기록)가
-- 있을 때만 허용하고, 기록 없는 교차 통화 비교는 422 fx_rate_required로 거절한다(암묵 환산 금지).

-- ── 국가별 시장 관측값 — md_country.iso_code에 키로 결합 ────────────────────
CREATE TABLE fact_market_country_observation (
  id TEXT PRIMARY KEY,
  industry_id TEXT NOT NULL REFERENCES md_industry(id),
  analysis_id TEXT NOT NULL REFERENCES market_sizing_analysis(id),   -- R-9 FK 보강
  matrix_version_id TEXT NOT NULL REFERENCES market_sizing_version(id), -- R-9 FK 보강
  iso_code TEXT NOT NULL REFERENCES md_country(iso_code),
  metric TEXT NOT NULL CHECK (metric IN ('size', 'share', 'cagr')),
  value REAL NOT NULL,                      -- 항상 REAL. value_real 컬럼은 제거(R-9 모순 해소):
                                            -- 단위를 모르는 값은 주 저장소에 넣지 않고 unresolved에 보존한다
  unit_code TEXT NOT NULL REFERENCES md_unit(code),  -- usd/usd_m/usd_b/krw/krw_m/krw_b/pct (currency는 md_unit에서 파생)
  basis TEXT NOT NULL,                      -- 예: revenue (매출 기준만 시장규모 자격)
  year INTEGER NOT NULL,
  market_geography TEXT NOT NULL CHECK (market_geography IN ('domestic', 'global')), -- §7
  value_status TEXT NOT NULL CHECK (value_status IN ('stated', 'derived')),
  derivation TEXT,                          -- derived일 때 유도식·입력 (stated면 NULL)
  source_label TEXT NOT NULL,
  source_url TEXT,
  captured_from TEXT NOT NULL CHECK (captured_from IN ('user', 'web_research', 'llm_prior')),
  source_type TEXT,
  source_year INTEGER,
  raw_country_label TEXT NOT NULL,          -- 출처 원문 라벨 그대로
  label_map TEXT NOT NULL,                  -- 원문 라벨 → ISO 매칭 규칙 id (country-taxonomy)
  label_map_version TEXT,
  capture_batch TEXT NOT NULL,              -- 같은 발표 묶음(총액 대조 단위)
  created_at TEXT NOT NULL
);
CREATE INDEX idx_fmco_industry_iso ON fact_market_country_observation(industry_id, iso_code, metric, year);
CREATE INDEX idx_fmco_version ON fact_market_country_observation(matrix_version_id);
CREATE INDEX idx_fmco_analysis ON fact_market_country_observation(analysis_id);
CREATE INDEX idx_fmco_unit ON fact_market_country_observation(unit_code);
CREATE INDEX idx_fmco_coverage ON fact_market_country_observation(industry_id, market_geography, basis, metric, year, iso_code);
CREATE INDEX idx_fmco_batch ON fact_market_country_observation(capture_batch);

-- 미매핑·미해결 라벨 — 추측하지 않고 원문 값까지 보존해 사람 검토 대상으로 남긴다
CREATE TABLE market_country_label_unresolved (
  id TEXT PRIMARY KEY,
  industry_id TEXT NOT NULL REFERENCES md_industry(id),
  analysis_id TEXT NOT NULL REFERENCES market_sizing_analysis(id),
  matrix_version_id TEXT REFERENCES market_sizing_version(id),  -- 선택(nullable) FK
  source_label TEXT NOT NULL,
  raw_country_label TEXT NOT NULL,
  capture_batch TEXT NOT NULL,
  reason TEXT NOT NULL,                     -- no_alias | ambiguous | not_country | iso_not_in_master
  payload_json TEXT NOT NULL,               -- 원문 캡처 값(값·단위·연도·기준·stated/derived)
  created_at TEXT NOT NULL
);
CREATE INDEX idx_mclu_industry ON market_country_label_unresolved(industry_id, created_at);
```

- **통화·단위(확정, D-12·R-9)**: `unit_code`는 `md_unit` FK다. `md_unit`에 `currency`·`scale`을
  추가하고 `usd/usd_m/usd_b/krw/krw_m/krw_b/pct` 7행을 시드한다(위 DDL, `seed_unit_<code>` id 규칙).
  **통화의 단일 원천은 `md_unit.currency`**이며 관측 행에 별도 `currency` 컬럼을 두지 않는다.
  `value`는 항상 REAL이고, 단위·통화를 모르는 값은 주 저장소에 쓰지 않고 `market_country_label_unresolved`
  (`reason: "no_unit"` 등)에 원문 payload로 보존한다(`value_real` 불리언은 폐기 — "REAL 값은 FK 있을
  때만" 규칙과 모순이었다). `basis = revenue` **그리고** `metric = size`인 쌍만 S2 규모 자격이다.
  국내(KR)는 KRW가 관례이며 기존 `market_sizing_analysis.unit_basis`를 재사용한다.
- **FX·단위 정규화 정책(확정, R-17)**: 캡처 시점에 FX 환산을 하지 않는다 — 발표 통화·단위를 그대로
  보존한다. 통화 간 비교·합산이 필요하면 기존 `fx_policy`와 기록된 환율 소스만 쓴다:
  `fx_policy`에 `('fxp-market-sizing', 'market_sizing', 'transaction_date')` 행을 추가하고(0215),
  적용 환율은 `fx_rate_snapshot`(run-scoped, ADR-0041) 또는 사람이 기록한 `entry_market_fx` 참조
  환율(ADR-0041 amendment, S1→S8 seam)에서 가져와 응답·기록에 `rate_type`·`rate`·`source`·
  `source_ref`를 남긴다. **기록된 환율이 없는 교차 통화 비교는 금지**하며 요청은 422
  `fx_rate_required`로 거절한다(암묵 기본 환율·LLM 환산 없음). 같은 통화·같은 단위 안에서는
  `md_unit.si_coefficient`/`scale`로만 결정론적 스케일 변환한다.
- 키/결합: 주 저장소의 모든 행은 `iso_code`(대문자 ISO 3166-1 alpha-2)로 `md_country`에 결합한다.
  **`md_country` 시드는 공식 배정 ISO 3166-1 alpha-2 전체 집합(약 249개)으로 확장한다(D-14)** —
  manifest 기반 추가 전용 시드이며 기존 시드 행은 그대로 둔다. **id 규칙**: 기존 시드와 같은
  `seed_cty_<ISO2대문자>`(예: `seed_cty_KR`)이며, 신규 행도 같은 규칙으로 `INSERT OR IGNORE`한다
  (기존 id 유지). 그 결과 `iso_not_in_master`는 정상 경로에서 사라지고, 남는다면 시드 누락 결함이다.
- **중복 캡처 규칙(R-18 문장 정정)**: 같은 `capture_batch` 안에서 같은
  `(iso_code, metric, year, basis, unit_code)`가 두 번 나오면 `stated`/`derived` 구분을 보존한 채
  **하나의 행으로 합친다**(§6.2 — `country_split`과 `country_figures` 중복 포함). **버전 간**에는
  같은 키가 다시 나와도 삭제·덮어쓰기 없이 `analysis_id`/`matrix_version_id`별로 누적한다(버전별
  이력 보존 — "중복을 허용하지 않고 그대로 누적"이라는 모순 문장 폐기). 읽기 조회는
  `matrix_version_id`로 고정한다.
- 저장 시점: 매트릭스 버전 저장 트랜잭션(`:2713–2760` 근처 — `payload` 생성 `:2694`, 버전 `INSERT`
  `:2715–2733`, R-19) 안에서 캡처 행을 함께 기록한다. 정합 게이트 실패·실행 실패 시 행도 쓰지 않는다.
  레거시 버전은 행이 없다.
- **시장 범위별 저장(§7.5)**: `market_geography = domestic`인 실행은 `iso_code = 'KR'` 행만 저장하고
  KR 총액은 앵커 총액 A와 같다(범위 일치 primary에서 나온 값 — stated 또는 recorded projection이면
  derived로 유도식 기록). global 실행은 출처가 발표한 국가 행을 저장한다. 국내 실행에서 세계 총액을
  한국 비중으로 곱해 국내 총액을 만드는 것은 금지다(그런 행을 만들지 않는다).

### 6.4 라벨 정규화 — ISO 3166-1 alpha-2

- 국가 정규 키: **ISO 3166-1 alpha-2 대문자 2자리**(KR, US, CN, JP, ...). 이 외의 국가 분류체계·
  하위 행정구역·지역 그룹 코드는 만들지 않는다.
- **레지스트리 위치·형식(확정, D-13)**: 순수 모듈 `app/web-next/lib/country-taxonomy.ts` 하나다.
  `COUNTRY_TAXONOMY_VERSION` 상수를 노출하고, 매칭에 쓴 **규칙 id**를 `label_map`에, 버전을
  `label_map_version`에 기록한다. 소유: `data-architect`(구조) + `region-lead`(별칭 승인).
- 결정론적 정규화기(파이프라인 소유, 순수 함수)의 절차:
  1. 원문 라벨을 NFKC·대소문자·공백/구두점 정규화.
  2. 레지스트리(ISO alpha-2 + 공식 영문명·한국어명·일반 별칭)에서 **유일 일치**만 채택한다.
     예: `South Korea`/`대한민국`→`KR`, `United States`/`USA`→`US`, `UK`→`GB`.
     매칭은 규칙 id(예: `alias:united_states_of_america`)를 돌려주고 그 id를 `label_map`에 남긴다 —
     "매핑했다"가 아니라 "어느 규칙으로 매핑했나"가 감사 근거다.
  3. 일치 없음 → `no_alias`; 둘 이상 일치 → `ambiguous`; 국가가 아닌 집계/지역 라벨(`EMEA`, `CIS`,
     `Europe`, `RoW` 등) → `not_country`; 유효 ISO지만 `md_country`에 없음 → `iso_not_in_master`.
     **어떤 경우에도 추측하지 않는다** — 모두 기록하고 주 저장소에는 쓰지 않는다.
  4. `md_country` 시드가 전체 ISO 집합으로 확장되므로(D-14) `iso_not_in_master`는 정상 경로에서
     발생하지 않아야 한다. 발생하면 시드 결함으로 간주해 운영 알림 대상이다.
  5. 모호한 라벨을 기계적으로 추측하지 않는다(예: `China`와 `Greater China`는 서로 다른 라벨이고
     후자는 국가 하나로 매핑하지 않는다). LLM이 제안한 매핑은 레지스트리 유일 일치를 통과해야만
     채택된다.
- **미매핑 기록 경로(F-12)**: 새 테이블(`market_country_label_unresolved`)에만 쓰고 끝내지 않고,
  기존 운영 큐 `staging_unmapped`(`attempted_master_table = 'md_country'`)에도 적재한다 — 운영자가
  이미 보는 표면이 미매핑 국가 라벨을 함께 처리하게 한다. 미해결 테이블은 리치 payload(값·단위·연도·
  기준)를 보존하는 보조 기록으로 남긴다(이중 기록은 허용, 누락은 금지).
- **자유 텍스트 쓰기 구멍 봉인(F-7)**: `md_country`는 런타임에서 자유 텍스트로 쓸 수 있다
  (`app/api/admin/master-data/route.ts`). 이 경로에 ISO 3166-1 alpha-2 검증을 넣어 **마스터에 없는
  코드·형식 위반 라벨을 거부**한다(400, `invalid_iso_code`). 정규화기의 FK가 성립하려면 마스터 자체가
  오염되지 않아야 한다.
- 기존 권역 라벨 매핑(§5)과 국가 라벨 매핑은 별개다. 국가 라벨을 권역 코드로 직접 쓰지 않고,
  국가→권역 매핑은 §6.6의 별도 다리(bridge) 레지스트리로 한다.

### 6.5 국가 합계 정합 게이트 — `COUNTRY_RECONCILIATION`

같은 출처·같은 기준(`basis`)·같은 연도·같은 단위(또는 결정론적 환산 후)의 캡처 묶음
(`capture_batch`)에 대해, 출처가 국가 분할과 총액(또는 권역 분해)을 함께 제시하면:

```
국가 점유율 분할:  |Σ_c share_c − 100| ≤ min(n × 0.5pp, 3.0pp)      (n = 캡처 국가 수, D-11)
국가 금액 분할:    |Σ_c size_c − S_total| ≤ max(0.005 × S_total, $0.06B)   (D-11)
권역별 교차 대조(출처가 국가→권역 소속을 함께 제시한 경우에만):
                   |Σ_{c∈r} size_c − S_region(r)| / S_region(r) ≤ tau_country_total
derived 행 재계산:  유도식 결과와 저장값 차이 ≤ 1e-6
```

- `S_total`은 같은 출처의 같은 연도 총액이다(§2.2 (1)의 `S_P(y)` 또는 권역 분해 합). **다른 출처의
  추정치나 우리 앵커를 대조 기준으로 쓰지 않는다** — 같은 출처 자기 일관성 검사다.
- 출처가 국가→권역 소속을 제시하지 않으면 권역별 교차 대조는 **`not_applicable`**로 기록한다. ISO
  코드에서 S1 권역을 추측해 분할하지 않는다(국가→권역 다리는 §6.6의 명시적 레지스트리다).
- `value_status = derived` 행은 `derivation`의 입력·식으로 재계산 가능해야 하며, 재계산 차이가
  `1e-6`을 넘으면 같은 게이트 위반으로 기록한다.
- **허용치(확정, D-11)**: 점유율 합은 캡처 국가 수에 비례하는 `min(n×0.5pp, 3.0pp)`다(국가가 많을수록
  반올림 잔차가 커지는 사실을 반영하고, 상한 3.0pp는 기존 권역 prior의 ±3.0%p와 같은 크기다). 금액
  합은 절대 하한 `$0.06B`를 두어 소액 시장에서 상대 임계가 지나치게 좁아지지 않게 한다. 허용치를
  넘기려면 사람이 기록한 균일 waiver 레코드 `{ actor, reason, at, decId, scope: "country_reconciliation",
  expiresAt? }`(§8.3, R-11)가 필요하며 조용한 완화는 없다.
- **실패 동작**: 위반은 기존 `ConsistencyViolation` 목록에 `COUNTRY_RECONCILIATION` 코드로 실리고
  (순수 함수 `checkCountryReconciliation` — `market-sizing.ts`는 import-free가 아니다, 순수 모듈
  import만 허용, R-19), 경고는 `consistency.warnings[]`에 둔다(R-13). 파이프라인은 다른 정합
  위반과 같은 방식으로 **실행 실패·버전 미저장**이고, 상세(캡처 배치·기준·합계·허용치·어긋난 라벨·
  후보별 표)는 append-only 실패 저장소에 남긴다(F-1, §8.2 — `audit_log`에는 metadata 열이 없고
  `error_message`는 덮어써진다; `version_attempt` 파생·원자성·동시성은 §8.2, R-15).
  seed·corrections의 422도 같은 실패 저장소에 1행을 남긴다(§10.3, R-13·R-15).
  위반 국가 행 일부만 버리고 계속 저장하지 않는다(조용한 부분 저장 금지). 출처에 국가 데이터가 아예
  없으면 게이트는 **`not_applicable`**로 기록한다(통과한 척 금지).
- 보정·`seed` 경로: 국가 캡처를 새로 만들지 않고, `seed`가 `countryCapture`를 포함하면 같은 게이트를
  적용한다.

### 6.6 S2 소비 계약 — S1 권역 정본·국가 수준 진입시장 도출 (D-P11–D-P13)

**현재 S2의 확인된 사실**: `entry_market`은 `id, opportunity_id, sizing_version_id, market_brief,
currency, growth_rate, set_by, set_at`만 저장하고 권역/국가/세그먼트 열이 없다
(`db/migrations/0151_entry_market_tables.sql:52–65`, R-19 정정). 권역/세그먼트 태그는 도출 단계
(`entry_market_step`, 같은 파일 `:78–93`)에 있고 사람의
`target_scope`에서 온다. `target_scope`의 권역 어휘는 `TARGET_SCOPE_REGIONS = kr, we, ee, ru, na,
cn, sea, sa, af, me, worldwide` 11개(`lib/target-scope.ts:13`)로 S1 고정 6권역과 **다른 어휘**다.
S2 초안 라우트(`app/api/opportunities/[id]/entry-market-derivation/draft/route.ts:124–131`,
`:161–181`)는 `regions/segments`를 도출하고 `deriveGrowthProposal`이 선택 권역×세그먼트의 S1
`cagrBase`를 읽는다. 국가 경로는 오늘 없다.

#### (a) 어휘 정본과 다리 — S1 채택 축이 정본, `TARGET_SCOPE_REGIONS`는 하위 호환 레거시

| 어휘 | 예 | 정체 |
|---|---|---|
| **S1 권역 축(정본)** | `north_america`, `emea`, `europe`, … (연결된 S1 버전의 동적 축) | §5의 채택 출처 taxonomy 내부 코드. **S1·S2 목표 범위·진입시장 도출의 단일 권역 어휘**다(소유자 구속 결정) |
| 국가 정규 키 | `KR`, `US`, `CN`, `JP` | ISO 3166-1 alpha-2 대문자 — **S1 권역 축 아래에** 놓이는 국가 단위 키 |
| `TARGET_SCOPE_REGIONS` 11코드 | `kr, we, ee, ru, na, cn, sea, sa, af, me, worldwide` | **하위 호환 레거시** — 허용 집합 = 항상 `S1 채택 축 ∪ 11코드`(R-16). 연결된 축이 없으면 11코드만 남는다(폴백이 아니라 합집합의 자연 결과) |

- **정본 권역 어휘**: 연결된 기회의 고정(pinned) S1 버전 `matrix.regions[].code`(동적 축)가 S1과
  S2의 단일 권역 어휘다. 새 목표 범위·도출은 이 코드를 쓴다. `TARGET_SCOPE_REGIONS`는 연결된 S1
  페이로드에 읽을 수 있는 축이 없거나(비연결·빈 축) 레거시 저장값을 읽을 때만 의미를 가진다.
  기존 11코드 코드 중 S1 축 코드와 이름이 같은 것은 그대로 유효하고, 다른 것은 아래 다리 규칙으로
  해석한다.
- **정규 국가 키는 ISO alpha-2다.** `target_scope`에 선택적 `countries?: string[]`(ISO alpha-2 배열)을
  추가하고, 기존 `regions`는 유지한다. 국가 선택은 `countries`에만 적는다(기존 `kr`/`cn` 같은
  target-scope 코드를 국가 ISO로 재해석하지 않는다).
- **저장 구조는 0151 FK 테이블이 정본이다(R-4 확정)**: `opportunity_target_scope`(scope 헤더) +
  `target_scope_region`(권역 코드) + `target_scope_segment`(세그먼트 코드)가 실제 저장소이고
  `opportunity.target_scope_json`은 **동결 폴백(frozen fallback)**이다(0151 백필 이후 링크 없는 행만
  읽음). 여기에 **추가 전용 마이그레이션 `0211_target_scope_country.sql`**로
  `target_scope_country(id, scope_id REFERENCES opportunity_target_scope(id) ON DELETE CASCADE,
  code, position, UNIQUE(scope_id, code))`를 더한다. `target_scope_json`에는 새 쓰기가 쓰지 않는다
  (읽기 폴백만). `writeTargetScope`/`readTargetScope`(`db/repositories/entry-market.repository.ts`)는
  `target_scope_country`를 함께 읽고 쓰며 **단일 검증기**를 호출한다.
- **하나의 검증기, 모든 검증 경로(R-4·R-16, F-6 개정)**: `lib/target-scope.ts`에 공용 검증 함수
  `validateTargetScopeInput(body, { axisCodes | null, segmentAxis, countryInfo })`와 정규화 읽기
  `resolveTargetScopeForAxis(raw, axisCodes, bridge)`를 둔다. 검증이 흩어져 있던 경로를 **전부** 같은
  함수로 모은다:
  1. PUT 라우트 인라인 검사(`target-scope/route.ts:99` 제거 — 공용 검증기 호출),
  2. `parseTargetScopeJson`(`lib/target-scope.ts:94–123`) — 동결 JSON 폴백 파서,
  3. `normalizeTargetScopeInput`(`:126–144`) — 쓰기 본문 정규화,
  4. `writeTargetScope`(`entry-market.repository.ts:73–101`) — 저장 직전 검증·정규화(국가 포함),
  5. `readTargetScope`(`:39–71`) — 저장·폴백 읽기 검증(정규화된 형태 반환),
  6. 정규화 리더 `resolveTargetScopeForAxis` — 읽기 시점 축 해석·별칭 방출(초안 라우트·FK 읽기),
  7. **FK 읽기 경로** (`db/repositories/entry-market.repository.ts`의 소비 경로) — 오늘 아무것도
     검증하지 않는 결함을 닫는다.
  허용 권역 집합은 **항상 `S1 채택 축 코드 ∪ TARGET_SCOPE_REGIONS`**(R-16 확정 — 레거시 11코드는
  하위 호환으로 항상 허용하며 "축이 없을 때만 fallback"이라는 모순 규칙은 폐기). 축이 없으면
  자연히 11코드만 남는다. `worldwide`는 기존 상호 배제 규칙을 유지한다. 수용 테스트: 위 경로들에
  같은 입력을 넣어 같은 결과(통과/거절 코드)가 나온다(§14 F-6).
- **국가 저장 검증과 지역-국가 교차 규칙(R-4·R-16)**:
  - `regions`는 비어 있을 수 있으나 **`countries`가 비어 있지 않아야 한다**(`regions=[] ⇒ countries≠[]`;
    둘 다 비면 400 `scope_required`). 기존 `regions`만 있는 요청은 그대로 통과한다.
  - `countries`는 대문자 ISO 3166-1 alpha-2 배열로 정규화·중복 제거한다. 소문자·형식 위반은
    400 `invalid_country_code`(국가 코드를 target-scope 권역 코드처럼 소문자로 쓰지 않는다).
  - **KR 네임스페이스 충돌 검증**: `regions` 코드와 `countries` ISO 코드는 별개 네임스페이스지만,
    문자열이 겹치는 토큰(대소문자 무시 — 레거시 `kr`·국내 축 `KR`·국가 `KR`)은 충돌 검사 대상이다.
    `countries`에 `KR`이 있고 `regions`에 `kr`/`KR`이 함께 있으면 같은 시장(KR)으로 해석해 허용하고
    `aliases[]`에 명시 레코드를 남긴다. 겹치는 토큰이 서로 다른 매핑 권역/국가를 가리키면 400
    `region_country_namespace_collision`으로 거절한다(추측 해석 금지).
  - **교차 검증 규칙**: 선택 국가의 매핑 S1 권역이 유효 권역 집합(선택 권역 + 국가에서 파생된 권역)에
    속하지 않으면 400 `country_not_in_region`; `worldwide`는 다른 권역·국가와 배제; 국가가 저장
    데이터를 갖지 않으면 400 `country_not_backed_by_sizing_data`; 매핑이 없으면 400
    `country_unmapped`. 이 교차 검증은 `validateTargetScopeInput` 안의 단일 순수 함수
    `crossCheckScope(input, { axisCodes, bridge })`가 수행한다.
  - **레거시 국가 읽기 폴백**: `target_scope_country` 행이 없고 동결 `target_scope_json`에 `countries`가
    있으면 그 값을 읽는다(마이그레이션 없음). 국가 행도 JSON 국가도 없으면 `countries: []`로 읽는다.
- **읽기 시점 마이그레이션 규칙(기존 저장 스코프)**: 저장된 `target_scope_json`(또는 0151 테이블)을 읽을 때는
  `resolveTargetScopeForAxis(raw, axisCodes, bridge)`가 코드별로 판정한다.
  1. 코드가 고정 S1 축에 있으면 그대로 쓴다.
  2. 축에 없지만 레거시 11코드이고 명시적 다리 레지스트리(bridge)가 S1 축 코드로 매핑하면, 읽기
     모델에서 축 코드로 해석하고 `{ from, to }` 별칭 쌍을 응답에 남긴다(`legacyRegionAliases`). 읽기
     자체는 DB 행을 재작성하지 않는다(다음 쓰기에서 정본 축 코드로 저장). 도출·크기 조회는 매핑된
     축 코드를 쓴다.
  3. 레거시·미지 코드가 축에도 없고 매핑도 없으면 **버리거나 500을 내지 않는다** — 원문 코드를
     `unresolvedRegions`에 보존하고, 크기·성장 도출에서 제외하며 사람의 재선택을 요구한다. 추측 매핑은
     금지다.
  4. 읽을 수 있는 축이 없으면(비연결·빈 축) 규칙 2·3을 적용하지 않고 오늘의 11코드 동작을 그대로
     유지한다.
- **명시적 매핑 레지스트리(다리) — 2층 구조로 교체(D-15 확정, F-9)**: 기존 제안 형태
  `{ iso_code, s1_region_code, target_scope_region, source, version }`는 **11코드→축 매핑과 포함관계
  (containment)를 표현할 수 없어** 폐기한다. 다리는 두 층이다:

  ```ts
  // 1층: 국가 → 지리 버킷 (ISO alpha-2 → 안정 지리 버킷)
  // geoBucket 어휘(확정, R-8): app/web-next/lib/geo-bridge.ts의 GEO_BUCKETS 상수
  //   north_america | latin_america | europe | middle_east | africa | cis |
  //   east_asia | south_asia | southeast_asia | oceania
  type CountryGeoBucket = {
    isoCode: string;                 // ISO 3166-1 alpha-2
    geoBucket: string;               // GEO_BUCKETS 원소 (자유 문자열 금지)
    source: "published_by_source" | "registry";  // 어느 근거로 정해졌나
    registryVersion: string;         // COUNTRY_TAXONOMY_VERSION / REGION_TAXONOMY_VERSION
  };

  // 2층: 축 코드 → 커버하는 버킷 + 포함관계
  // 작성·버전 위치(확정, R-8): app/web-next/lib/geo-bridge.ts의 AXIS_CODE_COVERAGE
  //   상수 레지스트리(사람 검토 PR로만 작성) + GEO_BRIDGE_VERSION. region-taxonomy 코드별
  //   기본 커버리지를 선언하고, 출처 고유 축 코드는 regionAxis.labelMap/taxonomy로 해석한다.
  type AxisCodeCoverage = {
    axisCode: string;                // 그 S1 버전의 matrix.regions[].code
    coveredBuckets: Array<{
      bucket: string;                // GEO_BUCKETS 원소
      relation: "exact" | "contained_in" | "superset_of" | "overlap";
    }>;
  };

  // 다리 = 버전별 해석 결과: 고정 S1 버전의 축에 대해 매번 계산한다 (버전별 resolution)
  type ResolvedBridge = {
    sizingVersionId: string;
    axisCodes: string[];
    countryToAxis: Record<string, string[]>;   // iso → 그 버전에서 유효한 축 코드들
    axisToCountries: Record<string, string[]>;
    unresolved: Array<{ isoCode?: string; legacyCode?: string; reason: string }>;
    registryVersion: string;          // COUNTRY_TAXONOMY_VERSION + REGION_TAXONOMY_VERSION + GEO_BRIDGE_VERSION
    geoBridgeVersion: string;
  };
  ```

  - **관계 의미**: `exact`(축 = 버킷), `contained_in`(버킷 ⊂ 축, 예: `east_asia` ⊂ `apac_ex_china`),
    `superset_of`(버킷 ⊃ 축), `overlap`(부분 교집합). **자동 해석은 `exact`와 `contained_in`만**
    한다. `superset_of`는 축이 버킷보다 작으므로 그 축에 버킷 전체를 넣을 수 없고, `overlap`은
    구성상 부분 교집합이라 **거절**(`region_overlap_unresolved`)한다 — 추측으로 채우지 않는다.
  - **버전별 해석**: 다리는 전역 상수가 아니라 **연결된 고정 S1 버전의 축에 대해 계산한 결과**다.
    같은 국가라도 S1 버전의 축이 다르면 다른 축 코드로 해석되거나 미해결로 남는다.
  - 국가→S1 권역 매핑 우선순위: (1) 저장된 국가 행의 출처가 국가→권역 소속을 함께 발표한 값,
    (2) 1층 레지스트리 버킷 + 2층 관계 판정. 어느 쪽도 없으면 미해결로 기록하고 추측하지 않는다.
    `geoBucket`이 `GEO_BUCKETS` 밖이면 `unknown_geo_bucket`, 축 코드 커버리지가 없으면
    `axis_coverage_missing`으로 unresolved에 남긴다.
  - 레거시 11코드→S1 축도 같은 2층 구조로 해석한다(11코드가 곧 버킷이 아니다 — `we`/`ee` 같은
    코드가 버킷으로 먼저 번역되고, 그 버킷이 축 코드와의 관계로 판정된다).
- **국내 별칭은 명시 기록한다(F-10, D-19, R-19 문구 정정)**: 오늘 `deriveGrowthProposal`
  (`entry-market-derivation/draft/route.ts:169–190`)은 입력을 변형하지는 않지만 권역·세그먼트 코드를
  양쪽에서 `toLowerCase()`로 비교해 `KR`과 `kr`을 암묵적으로 동일시한다 — 대소문자 변환에 의존해
  축 코드와 레거시 코드의 구분을 숨기는 경로다. 축 코드 매칭 전에 **명시 별칭 레코드**
  (`{ from: "kr", to: "KR", reason: "legacy_target_scope_code" }`)를 방출하고 응답 `aliases[]`에
  싣는다. 수용 테스트: `kr` → `KR` 별칭이 기록되고 성장 제안이 `KR` 축 코드로 읽힌다(대소문자 변환에
  의존하지 않는다).
- **국가의 권역 소속(containment)과 부분 커버리지**: 모든 국가 관측값은 **S1 권역 축 코드 하나에
  속한다**(`s1_region_code`; 출처가 소속을 발표했거나 다리 레지스트리가 명시). S2는 S1 권역 코드를
  선택하고, 그 권역의 국가 저장소 행이 존재할 때 **그 권역 안의 국가**를 선택할 수 있다.
  - 선택 국가의 `s1_region_code`가 선택된 권역(또는 국가 선택으로 파생된 유효 권역)에 속하지 않으면
    거절한다(`country_not_in_region`). 국가를 선택하면 그 국가의 매핑 권역이 유효 권역에 포함된다.
  - 국가가 선택되지 않은 권역 선택은 §6.6 (b) 3의 부분 커버리지 규칙을 따른다: 완전 커버리지는
    `rollup: "complete"`, 부분 커버리지는 오늘의 S1 권역 값 유지(기본) 또는 명시 opt-in
    `allow_partial_rollup`일 때 `partial` 라벨 롤업.
  - S1 축에 매핑되지 않는 국가는 그 버전의 국가 옵션에 나오지 않는다(조용히 임의 권역에 넣지 않음).

#### (b) 국가 옵션과 값 읽기

- **S2가 국가 옵션을 제시할 수 있는 조건**: 연결된 `sizing_version_id`의 국가 저장소에 그 국가의
  행(매출 기준 `size` 또는 `share` 또는 `cagr`)이 **존재하고**, 명시적 국가→S1 권역 매핑이 있을 때만
  옵션으로 노출한다. 저장 데이터가 없는 국가는 **절대 옵션으로 제시하지 않는다**(추측·빈 행 생성 금지).
- **값 얻는 법**:
  1. **직접 읽기**: 연결된 버전의 `fact_market_country_observation`에서 선택 국가의 `size`(2026,
     `basis = revenue`, `unit` 환산 기록)와 `cagr`을 읽는다. 응답에는 각 값의 `value_status`
     (`stated|derived`), `unit`, `year`, `source_label/url`, `captured_from`, `derivation`을 함께
     실어 S2가 "출처가 말한 값"과 "우리가 유도한 값"을 구분해 표시할 수 있게 한다.
  2. **부분값**: 국가에 `cagr`만 있고 `size`가 없으면 그 국가는 성장률만 데이터 있는 옵션으로
     표시하고, 규모 값은 만들지 않는다. `size`만 있고 `cagr`가 없으면 크기만 데이터 있는 옵션으로
     표시하고, 성장률은 S1 권역×세그먼트 CAGR을 **명시적 대체(`source_level: "region"`,
     `fallback: "country_cagr_missing"`)로 라벨을 붙여** 제안할 수 있다(국가 CAGR인 척하지 않는다).
     `share`만 있으면 출처 총액으로 유도의 근거가 있을 때만 `derived`로 계산하고 유도식을 기록한다
     (총액이 없으면 계산하지 않는다).
  3. **부분 커버리지와 권역 롤업(D-16·F-5 확정)**: 선택 범위가 권역인데 국가 데이터가 일부 국가만
     덮으면,
     - 레지스트리의 권역 소속 국가 집합과 저장된 국가 행 집합을 비교해 `covered`, `missing`,
       `coverage_pct`를 계산한다.
     - **기본값은 롤업 없음(no rollup)**이다. 권역 선택은 오늘의 S1 권역 값(`cagrBase`·권역 셀)을
       그대로 쓰고, 국가 행으로 만든 롤업을 조용히 대신 쓰지 않는다.
     - **부분 롤업은 명시적 opt-in**(`allow_partial_rollup: true`)일 때만 제공하며, 그때도
       `rollup: "partial"` + `covered/missing` + `coverage_pct`를 응답에 실어 "일부 국가만의 값"임을
       밝힌다.
     - **`rollup: "complete"`의 조건은 두 가지를 모두 만족할 때뿐이다**: (가) 레지스트리 상 그 권역의
       국가 **집합이 완전히 덮였고**, (나) 롤업 합계가 출처가 발표한 그 권역 총액과 `tau_country_total`
       안에서 **정합**한다. 집합만 덮고 합이 안 맞으면 `complete`가 아니라 `partial`이다(부분 집합을
       합쳐 "권역 전체"라고 부르지 않는다).
     - **`coverage_pct`는 `registry_relative` 라벨**을 붙인다 — 분모가 출처의 발표 커버리지가 아니라
       우리 레지스트리이므로 "출처가 말한 커버리지"로 읽히면 안 된다. 계산에 쓴
       `registry_version`도 응답에 기록한다.
     - **커버리지 조회·인덱스 계획(R-17)**: 커버리지 계산은
       `SELECT DISTINCT iso_code FROM fact_market_country_observation WHERE industry_id = ? AND
       matrix_version_id = ? AND market_geography = ? AND basis = 'revenue' AND metric IN ('size','share','cagr')
       AND year = ?`로 저장 국가 집합을 얻어 레지스트리 국가 집합과 비교한다.
       `idx_fmco_coverage(industry_id, market_geography, basis, metric, year, iso_code)`와
       `idx_fmco_version(matrix_version_id)`가 이 조회를 인덱스 스캔으로 받는다(버전 고정 시 `matrix_version_id`
       조건 추가). 응답 계산은 행 전량을 읽지 않고 distinct iso_code만 읽는다(상한: 국가 집합 ≤ 249).
     - 사람이 명시적으로 커버된 국가만 선택하면 그 부분 집합에 대해 국가 수준 도출이 가능하다(같은
       라벨 규칙).
- **읽기 이음새(API 계약)**: 소비처는 테이블을 직접 읽지 않고 순수 조회 함수(예:
  `readCountryMarketData(db, { industryId, sizingVersionId, isoCode?, metric?, year? })`)와 그 HTTP
  래퍼를 쓴다.

```
GET /api/market-overview/industry/[industryId]/country-data
    ?version_id=<market_sizing_version.id>&iso_code=KR&metric=size&year=2026&region=KR

200 {
  industry_id, sizing_version_id,
  market_geography: "domestic" | "global" | null,   // 버전의 범위(§7.5; 레거시 null=global 안내)
  state: "available" | "none",
  rows: [{
    iso_code, metric, value, unit: { code, currency, scale }, basis, year,
    value_status: "stated" | "derived", derivation: string | null,
    provenance: { source_label, source_url, captured_from, source_type, source_year },
    raw_country_label, label_map
  }],
  unresolved: [{ raw_country_label, reason }],
  mapping: [{ iso_code, s1_region_code, target_scope_region }],
  // R-18: GET 응답도 초안 응답과 같은 coverage 필드 계약을 싣는다
  coverage: {
    rollup: "none" | "partial" | "complete",
    covered: string[], missing: string[],
    coverage_pct: number, coverage_basis: "registry_relative", registry_version: string
  } | null
}
```

- `version_id`가 없거나 그 버전에 국가 행이 없으면 `state: "none"`, `rows: []`, `coverage: null`이다.
  **행을 만들어내지 않는다**(§6.7). `region` 질의가 있으면 그 S1 권역의 국가 집합과 저장 행을 비교해
  `coverage`를 계산하되 기본 롤업은 `"none"`이다(D-16).
- **인증·권한(R-17 확정)**: 기존 market-overview read 라우트와 같은 `authenticate` +
  `requireBusinessActor(ctx, "read")`를 쓴다(비로그인 401, 권한 없음 403; 산업/버전이 없으면
  404-not-403). 응답은 읽기 전용이며 쓰기 권한을 요구하지 않는다.
- **응답 리댁션(R-17 확정)**: 내부 ID(`row.id`, `analysis_id`, `matrix_version_id`, `capture_batch`)와
  `created_by`/감사 주체는 응답에서 제외한다. `source_url`은 `http://`/`https://` 스킴만 허용하고
  그 외 스킴은 `null`로 낸다. `unresolved[].payload_json`(원문 캡처 payload)은 응답에 싣지 않고
  `raw_country_label`·`reason`만 노출한다. `derivation`은 유도식·입력값만 담고 내부 경로·비밀을
  포함하지 않는다.
- S2 초안 응답은 이 조회 결과에서 `country_options`를 파생한다(데이터 있는 국가만). 이 설계는 S2
  기능 자체(화면·점수·추천 문구)를 설계하지 않고 저장·읽기·선택 유효성 검증 이음새만 정의한다.
- **시장 범위 전파(§7.6)**: S2는 연결된 S1 버전의 `market_geography`를 읽어 초안 응답에 `market_geography`로
  싣는다. `domestic`이면 목표 범위 권역은 KR 단일 축만 허용되고 국가 선택도 KR만 가능하다(다른 권역·
  국가 선택은 400). `global`이면 위 권역/국가 선택을 유지한다. 범위가 없는 레거시 버전은 global
  동작 + `scopeNotice: "legacy_default_global"` 안내를 싣는다.

#### (c) S2 초안 라우트·PUT 검증 변경 (국가 선택 허용 + 도달 범위 검사 유지)

- `target_scope` 쓰기·읽기 검증(`lib/target-scope.ts`의 단일 검증기·리졸버,
  `app/api/opportunities/[id]/target-scope/route.ts`):
  - **단일 경로(R-4·R-16 개정)**: 라우트는 인라인 `allowed` 집합(`target-scope/route.ts:99`)과 자체
    세그먼트 검사를 버리고, 고정 S1 페이로드에서 읽은 권역 축(`readSizingRegions`)과 **쓰기 게이트용**
    세그먼트 축(`readSizingSegmentAxis` — PUT만), 국가 저장 상태를 `lib/target-scope.ts`의
    `validateTargetScopeInput(body, { axisCodes, segmentAxis, countryInfo })`에 넘긴다. **GET**은
    표시용 `readSizingSegments`를 쓴다(`readSizingSegmentAxis`가 아님 — R-4 정정).
    `parseTargetScopeJson`·`normalizeTargetScopeInput`·`writeTargetScope`·`readTargetScope`·
    `resolveTargetScopeForAxis`·FK 읽기(`entry-market.repository.ts`)도 같은 검증기를 쓴다(저장은
    0151 FK 테이블 + `target_scope_country`, `target_scope_json`은 동결 폴백).
  - 허용 권역 = **항상 S1 채택 축 ∪ `TARGET_SCOPE_REGIONS`**(레거시 11코드는 하위 호환으로 항상
    허용; 축 없으면 11코드만 남음 — R-16). 선택 필드 `countries?: string[]` 추가 — 대문자 ISO
    alpha-2로 정규화·중복 제거, 형식 위반 400 `invalid_country_code`. `regions=[]`는 `countries`가
    비어 있지 않을 때만 허용(둘 다 비면 400 `scope_required`).
  - 각 국가는 **연결된 S1 버전의 국가 저장소 행이 있고 명시적 국가→S1 권역 매핑이 그 버전의 축
    코드 안에 있어야** 유효하다. 행 없음/매핑 없음은 400(`country_not_backed_by_sizing_data` /
    `country_unmapped`)으로 거부하고 조용히 권역으로 바꾸지 않는다. 선택 국가가 선택된 권역 밖이면
    400(`country_not_in_region`). **KR 네임스페이스 충돌**은 400 `region_country_namespace_collision`,
    교차 검증은 `crossCheckScope` 단일 함수가 수행한다(§6.6 (a), R-16).
  - `worldwide`는 기존처럼 다른 `regions`와 함께 쓸 수 없고 `countries`와도 배제한다. `countries`만
    선택한 경우 `regions`는 비어 있을 수 있으나 국가의 매핑 권역을 유효 권역으로 파생한다. 기존
    `regions`만 있는 요청·11코드 레거시 요청은 그대로 동작한다(하위 호환).
  - 저장 시 축이 읽히고 레거시 코드가 다리로 축 코드에 매핑되면 정본 축 코드로 정규화해 저장하고
    응답에 `normalizedRegions: [{from,to}]`를 싣는다. 축이 없으면 오늘의 11코드 원문 저장 그대로다.
  - **감사·기록(R-10 확정)**: `opportunity_target_scope.write`(기존) + 범위 변경/선언은 §7.1·§7.3의
    감사 action과 payload를 따른다.
- 초안 라우트(`app/api/opportunities/[id]/entry-market-derivation/draft/route.ts`):
  - 요청/대상 범위의 권역을 11코드 목록이 아니라 고정 S1 버전의 권역 축으로 해석한다
    (`resolveTargetScopeForAxis`; 레거시 코드는 다리 매핑, 미해석은 `unresolvedRegions`로 표시하고
    도출에서 제외). **S1-only 권역 코드가 PUT → 읽기 → 초안 → 성장 제안까지 왕복한다.**
  - 요청/대상 범위에서 `countries`를 받으면 선택 국가마다 저장된 국가 `size`·`cagr`를 읽어 제안에
    쓰고, 각 국가를 `country_tags`(ISO)로 기록한다. 도출 단계에 국가 태그를 싣기 위해
    `entry_market_step`에 선택 열 `country_tags_json TEXT NULL`을 추가한다(마이그레이션은 추가 전용).
  - `region_tags`는 `target_scope.regions`(해석된 S1 축 코드) 또는 선택 국가의 매핑 권역에서
    파생한다. **도달 범위 검사**는 선택 권역(및 국가 매핑 권역)이 연결된 S1 버전의 권역 축에
    있는지, 선택 세그먼트가 S1 세그먼트 축에 있는지, 선택 국가가 그 권역에 속하는지를 검사한다.
    오늘의 11코드 목록을 기준으로 하지 않고 S1 축을 기준으로 한다. 축 밖 권역·세그먼트·`country_not_in_region`은
    거절한다.
  - `deriveGrowthProposal`: 선택 권역×세그먼트는 해석된 **S1 축 코드**로 `cagrBase[axisCode][segment]`를
    읽는다(현재 첫 `targetScope.regions` 문자열을 그대로 키로 쓰던 경로를 대체). 선택 국가에 저장된
    `cagr`가 있으면 그것을 사용하고 `basis`에 `S1 국가 저장값 (KR, stated|derived)`처럼 출처·구분을
    밝힌다. 없고 권역 대체를 쓰면 `source_level: "region"`으로 명시한다. 국가 데이터가 없으면 국가
    경로를 쓰지 않고 오늘의 S1 축 권역×세그먼트 경로로 돌아간다.
  - 응답에 `country_options`(데이터 있는 국가와 각 값의 stated/derived·출처), `resolvedRegions`,
    `legacyRegionAliases`, `unresolvedRegions`, 선택 결과의 `country_values`·`coverage`(부분 커버리지
    시 covered/missing)를 추가한다.
- `SizingCorrection`·읽기 도우미: `lib/sizing-payload.ts`의 권역/세그먼트/국가 읽기 도우미와
  `lib/sizing-correction.ts`·보정 미리보기/저장 경로, `components/stages/market/SizingCorrectionPanel.tsx`
  등 보정 UI의 라벨·코드 조회는 `matrix.regions`의 S1 축 코드를 그대로 쓴다(11코드 고정 목록이나
  별도 파싱으로 축을 다시 만들지 않는다). 기존에 고정 6/11 가정이 있으면 축-aware 읽기 도우미로
  바꾼다.

#### (d) 정직한 열화

- 연결된 사이징 버전에 국가 행이 없으면(S1 구버전·국가 데이터 미발견): `state: "none"`,
  `country_options: []`, 국가 선택은 400(데이터 없는 국가는 옵션이 아니다) — **오늘의 권역 단위 S2
  동작은 완전히 그대로**다. UI에 빈 국가 목록을 보여주거나 국가 행을 발명하지 않는다.
- 부분 커버리지: §6.6 (b) 3의 라벨 규칙에 따라 오늘의 권역 값을 유지하거나, 명시적·부분 라벨이
  붙은 롤업만 제공한다. 침묵 대체 금지.
- 미매핑 국가 라벨: 저장되지 않고 미해결 목록에 원문과 함께 기록된다. S2 옵션에 나오지 않는다.
- **비연결 기회 또는 S1 페이로드에 읽을 수 있는 권역 축이 없는 경우**: S2 목표 범위·도출은 **오늘의
  `TARGET_SCOPE_REGIONS` 11코드 동작을 그대로 유지**한다. 허용 집합은 항상 `축 ∪ 11코드`이므로
  축이 비면 11코드만 남는다(R-16). 국가 선택(국가 저장소가 없으므로)은 제공되지 않는다.

### 6.7 국가 데이터 하위 호환

- 기존 매트릭스 페이로드에는 `countryCapture`가 없다 → 읽기 경로는 "국가 데이터 없음"으로 정직하게
  귀결한다(빈 배열, `state: "none"`). 기존 저장 버전에 국가 행을 소급 생성하지 않는다(백필 없음).
- 기존 `entry_market`·`entry_market_step` 행은 `country_tags_json = NULL`로 읽히며 오늘의 권역/세그먼트
  도출이 그대로 유지된다. `target_scope_json`에 `countries`가 없는 기존 행·요청은 유효하다.
- 레거시 `md_country` 시드는 그대로 두고, 새 국가 저장소 테이블은 추가 전용 마이그레이션으로 만든다.
- 국가 데이터가 없다고 S1 저장을 거부하지 않는다(국가 캡처는 선택 필드). 국가 데이터가 **있는데**
  정합이 깨진 경우에만 §6.5에 따라 저장을 막는다.

### 6.8 영향 파일 목록 (국가·S2 권역 어휘 관련 — 설계 범위)

| 파일 | 변경 성격 |
|---|---|
| `app/web-next/app/api/admin/master-data/route.ts` | 자유 텍스트 `md_country` 쓰기 경로에 ISO 3166-1 alpha-2 검증 추가(F-7) |
| `db/migrations/0213_market_sizing_run_failure.sql` (신규) | append-only 실패 상세 저장소 `market_sizing_run_failure`(F-1, §8.2, R-15) |
| `db/migrations/0214_market_sizing_waiver.sql` (신규) | append-only 균일 waiver 저장소 `market_sizing_waiver`(§8.3, R-11) |
| `db/migrations/0211_target_scope_country.sql` (신규) | `target_scope_country` 테이블 + 동결 JSON 국가값 추가 이관(R-4) |
| `app/web-next/lib/market-sizing-pipeline.ts` | step 2/5/5-B 추출 스키마 요청·캡처 파싱, 국가 정규화·정합 호출, 저장 트랜잭션에 국가 행 기록, `staging_unmapped` 적재(F-12), 합성 게이트(`g_comp`)·게이트 입력 결정표(R-1·R-3) |
| `app/web-next/lib/country-taxonomy.ts` (신규, 위치 확정 — D-13) | ISO alpha-2·별칭 레지스트리 + `COUNTRY_TAXONOMY_VERSION`, 결정론적 `normalizeCountryLabel`(매칭 규칙 id 반환) |
| `app/web-next/lib/region-taxonomy.ts` (신규, 위치 확정 — D-5) | 권역 코드·라벨·별칭 레지스트리 + `REGION_TAXONOMY_VERSION`; `REGIONS`/`PRIOR_REGION_LABELS_KO`/`REGION_LABEL` 3중 라벨 출처 폐기(F-8) |
| `app/web-next/lib/segment-taxonomy.ts` (신규, R-8) | 세그먼트 코드·라벨·별칭 레지스트리 + `SEGMENT_TAXONOMY_VERSION`, 버전별 라벨 해석 |
| `app/web-next/lib/geo-bridge.ts` (신규 후보, R-8) | 2층 다리: `GEO_BUCKETS` 어휘, 국가→지리 버킷, `AXIS_CODE_COVERAGE`(축 코드→커버 버킷 relation) + `GEO_BRIDGE_VERSION`, 버전별 `ResolvedBridge` 계산(D-15·F-9) |
| `app/web-next/lib/market-sizing.ts` | `countryCapture`·`segmentAxis`·확장 coherence 타입, `checkCountryReconciliation`·`checkPrimarySourceCoherence`·`checkSectionScope` 순수 함수(import-free 아님 — pure module import만), `ConsistencyViolationCode` 5종 확장·`ConsistencyWarning`·`consistency.warnings` |
| `app/web-next/lib/country-market-data.ts` (신규 후보) | `readCountryMarketData` 읽기 이음새, stated/derived·coverage 계산, FX 금지·환율 근거 검증 |
| `db/migrations/0215_md_unit_currency_scale.sql` (신규) | `md_unit`에 `currency`/`scale` + 단위 7종 `seed_unit_*`, `fx_policy` `market_sizing` 행(R-9·R-17) |
| `db/migrations/0216_md_country_full_iso_seed.sql` (신규) | `md_country` 전체 ISO 3166-1 alpha-2 manifest 시드(기존 `seed_cty_<ISO>` id 유지, D-14) |
| `db/migrations/0217_country_market_observations.sql` (신규) | `fact_market_country_observation`(FK·인덱스 보강), `market_country_label_unresolved`, `entry_market_step.country_tags_json` 추가(R-9·R-17) |
| `app/web-next/app/api/market-overview/industry/[industryId]/country-data/route.ts` (신규) | 국가 데이터 GET 읽기 API (§6.6 b; 인증·리댁션·coverage, R-17·R-18) |
| `app/web-next/lib/target-scope.ts` | **단일 검증기** `validateTargetScopeInput`·교차 검증 `crossCheckScope`·해석기 `resolveTargetScopeForAxis`: 허용 = 항상 S1 채택 축 ∪ 레거시 11코드(R-16), `isTargetScopeRegion` 11코드 단독 술어 흡수, 읽기 시점 마이그레이션, 선택 `countries` 검증·정규화, KR 네임스페이스 충돌, `worldwide` 상호 배제, 미backed/미매핑/권역 밖 거부 |
| `app/web-next/app/api/opportunities/[id]/target-scope/route.ts` | 인라인 `allowed` 검사(:99) 제거, 고정 S1 권역/세그먼트 축·국가 상태를 로드해 `lib/target-scope.ts` 공용 검증기 호출, GET은 `readSizingSegments`/PUT은 `readSizingSegmentAxis`, 정본 축 정규화 응답 |
| `db/repositories/entry-market.repository.ts`·`target_scope_country` | `readTargetScope`/`writeTargetScope`가 `target_scope_country`와 공용 검증기를 사용(R-4) |
| `app/web-next/app/api/opportunities/[id]/entry-market-derivation/draft/route.ts` | 권역을 11코드가 아닌 고정 S1 축으로 해석, `country_options`·국가 집계·`country_tags`, `deriveGrowthProposal`의 축 코드·국가 경로, 도달 범위 검사 |
| `app/web-next/app/api/opportunities/[id]/entry-market-derivation/route.ts` | `matrix_regions` 등 읽기 응답이 고정 S1 축 코드·국가 옵션을 그대로 쓰도록 정렬 |
| `app/web-next/lib/sizing-payload.ts` | 축-aware 읽기 도우미(권역·세그먼트·국가 상태를 고정 버전에서 읽는 단일 경로; `readSizingRegions`·`readSizingSegmentAxis`와 호환) |
| `app/web-next/lib/sizing-correction.ts`·`app/api/market-overview/analyses/[id]/corrections/preview/route.ts`·`.../corrections/route.ts` | SizingCorrection 미리보기·저장 계약이 `matrix.regions`의 S1 축 코드·라벨을 그대로 쓰도록 축-aware 읽기 도우미 사용(고정 6/11 가정 제거) |
| `app/web-next/components/stages/market/SizingCorrectionPanel.tsx`·`useSizingCorrection.ts` | 보정 패널의 권역 코드·라벨 조회를 고정 목록이 아닌 매트릭스 축에서 읽음 |
| `db/migrations/0151_entry_market_tables.sql` 이후 추가 마이그레이션 | `entry_market_step.country_tags_json` (기존 행 NULL) |
| `tests/unit/...` | §11 테스트 계획의 국가·권역 어휘 케이스들 |

---

## 7. 시장 범위 — 국내(한국) vs 국외(세계) (D-P14–D-P20 — 구속 요구)

> **분리 설계 문서 권고 여부**: 이 범위는 단일 출처 고정의 **정의 축(definition axis)**이므로 같은
> 문서에 통합해 불변 사슬을 완결한다(현재 이 절로 충분). 다만 국내 전용 소스 인벤토리·검색 전략,
> KRW 표시·환산 파이프라인, 국내 전용 리포트 화면이 본격화되면 **후속 상세 설계 문서로 분리**할 것을
> 권고한다. 분리하더라도 D-P14–D-P20의 계약(범위 자격·KR 축·참조 범위·S2 전파·정성 섹션 규칙·국내
> 성장 단순화)은 이 문서가 SSOT다.
> 해외 기업 재무제표 수집은 `docs/designs/2026-12-15-overseas-financial-sourcing-design.md`(ADR-0218, 구현됨 — 2026-12-15) 참조.

### 7.1 가정과 파라미터 (D-17·D-18·D-20 확정)

**가정(확정)**: 이 문서는 **"국내" = 한국(KR)**으로 해석한다 — 워크스페이스의 홈 시장(DART 공시,
KRW 회계, 한국 법령)이라는 근거다. 홈 시장은 단일 상수 `HOME_MARKET_ISO = "KR"`(D-18)로만 표현하고,
다른 국가를 "국내"로 정의하려면 상수를 바꾸는 새 결정을 기록해야 한다.

**파라미터(확정 이름·위치 — D-17)**:

```ts
// 분석 파라미터 — 필드명 확정(D-17). opportunity.market_scope(업종명)와 이름이 겹치지 않게 한다.
export const HOME_MARKET_ISO = "KR";           // D-18: 국내 = KR, 단일 상수
export type MarketGeography = "domestic" | "global";

// SizingMatrix에 선택 필드로 저장(불변 스냅샷) — market-sizing.ts
marketGeography?: MarketGeography | null;      // 부재/null = 레거시 global 동작 + 안내
// market_sizing_analysis에도 열로 저장(질의·검증용). 신규 분석은 필수(D-17):
// ALTER TABLE market_sizing_analysis ADD COLUMN market_geography TEXT
//   CHECK (market_geography IS NULL OR market_geography IN ('domestic', 'global'));
// ALTER TABLE market_sizing_analysis ADD COLUMN country_iso TEXT NULL;  -- D-17: 예약(nullable)
```

| 구분 | `domestic` (국내) | `global` (국외) |
|---|---|---|
| 대상 시장 | **대한민국(KR) 시장만** | **세계(global) 시장** |
| 권역 축 | KR 단일 권역(1×세그먼트) — §7.4 | 채택 동적 글로벌 축(§5) |
| 출처 자격 | 한국 시장 수치만(H-P7·H-P8) | 세계 시장 수치만(H-P7) |
| 외부 참조 | `market_geography = domestic` 참조만 | `market_geography = global` 참조만 |
| 국가 저장소 | `KR` 행만, KR 총액 = 앵커 총액 | 출처가 발표한 국가 행(§6) |
| S2 | 목표 범위·도출이 **KR만** 허용 | 권역/국가 선택 유지(§6.6) |
| 레거시 부재 | — | **global 동작 + 명시적 안내** |

- **저장**: `market_sizing_analysis.market_geography`(분석 단위)와 매트릭스 페이로드
  `marketGeography`(버전 불변 스냅샷)에 함께 둔다. 두 값이 다르면 저장을 거부한다(버전은 분석의
  범위를 따른다). `country_iso`는 예약 열이며 이번 구현에서 채우지 않는다(D-17). 마이그레이션:
  `0212_market_geography.sql`에서 `market_geography TEXT NULL CHECK (market_geography IN
  ('domestic','global'))`, `country_iso TEXT NULL`, `market_geography_declared_at TEXT NULL`,
  `market_geography_declared_by TEXT NULL`을 추가한다(추가 전용).
- **입력(확정, R-14)**: 분석 생성 API(`POST /api/market-overview/analyses`)는 **신규 분석에서
  `market_geography: "domestic" | "global"`을 필수**로 받는다.
  - 누락/`null`/빈 문자열 → **400 `market_geography_required`**.
  - `"both"`·배열·그 외 값 → **400 `invalid_market_geography`**(D-20; 모든 엔드포인트 동일).
  - 저장: `INSERT market_sizing_analysis`에 `market_geography`를 함께 기록하고 감사
    `market_sizing_analysis.create` target은 기존 그대로 `${analysisId}`.
  신규 분석 UI는 국내/국외를 명시 선택하게 하고, 선택된 범위를 분석 헤더·보고서 배지로 표시한다.
- **"both" 없음(확정, D-20)**: 한 분석·한 버전은 하나의 지형만 가진다. `analyses` POST, `rerun`
  범위 변경, `external-reference` PUT(및 GET 질의), `target-scope` PUT, 초안 도출 응답의 모든
  지형 입력은 `"both"`·배열·다중값을 **400 `invalid_market_geography`**로 거절한다. 결합 리포트는
  별도 요구가 생길 때까지 비목표다(§13).
- **레거시(D-18, R-10 확정)**: `market_geography IS NULL`인 기존 분석은 **global로 읽고**, 그
  해석을 조용히 가정하지 않는다. **전용 레거시 범위 선언 레코드**를 남긴다:
  - 분석 행의 두 열 `market_geography_declared_at TEXT NULL`, `market_geography_declared_by TEXT NULL`
    (0212)을 최초 읽기 시 1회 채우고(`declared_by = "legacy_default_global"` 또는 시스템 주체 id),
  - 동시에 감사 행을 남긴다: action `market_sizing_analysis.scope_declared`, target
    `${analysisId}#market-geography:legacy_default_global`. `audit_log`에는 metadata 열이 없으므로
    구조화 payload(`{ analysis_id, declared_market_geography: "global", prior_value: null, reason:
    "legacy_null_read_global", declared_at, declared_by }`)는 **분석 행의 선언 열**(declared_at/by + reason은
    `declared_by`/감사 target으로 축약)과 감사 행(append-only, ADR-0012)으로 남긴다.
  **저장된 버전 페이로드를 다시 쓰지 않는다**(불변 스냅샷 유지).
- **재분석·범위 변경(확정, R-14)**: `POST /api/market-overview/analyses/[id]/rerun`은 기본적으로
  **기존 분석의 `market_geography`를 상속**한다. 범위를 바꾸는 것은 시장 정의를 바꾸는 일이므로
  명시적 플래그가 있을 때만 허용한다:
  - 요청 본문 `{ propagation_item_id?, market_geography_change?: "domestic" | "global", reason?: string }`.
  - `market_geography_change`가 있고 상속값과 다르면 `confirm_scope_change: true`와 비어 있지 않은
    `reason`을 함께 요구한다(누락 시 400 `scope_change_requires_confirmation`). `"both"`·배열은 400
    `invalid_market_geography`.
  - 허용 시 분석 행의 `market_geography`를 갱신하고 감사 `market_sizing_analysis.scope_changed`
    target `${id}#market-geography:${from}->${to}` + payload `{ from, to, reason, changed_by, changed_at }`를
    남긴다. **기존 저장 버전의 `marketGeography`는 재작성하지 않는다**(새 버전부터 새 범위).
  - `market_geography_change`가 없으면 오늘과 동일하게 상속하고 범위 감사 행도 쓰지 않는다.

### 7.2 출처 자격과 추출 (D-P15, D-21·F-3 확정)

**범위는 자격 필터다(순위 키가 아니다).** §3.2에 H-P7(범위 일치)·H-P8(국내는 발표된 한국 시장
수치)을 추가한다. R0–R5 순위는 **같은 범위의 자격 후보 사이에서만** 적용하고, R3 기준점·합의 계층의
동료 집합도 같은 범위로 한정한다(§3.3). 범위가 다른 후보는 `skipped`에 사유와 함께 남는다.

- **범위는 배치가 아니라 값마다 판정한다(F-3, D-21)**: 한 출처가 한 문서에서 세계 총액과 "South
  Korea market size"를 함께 말할 수 있다. 그래서 `market_geography`는 **후보 값(candidate value)
  단위**로 붙는다 — 배치·문서·발행인 단위가 아니다. 같은 출처 행의 두 값이 서로 다른 범위를 가질 수
  있고, 후보 등록도 값 단위로 한다.
- **국내(domestic)**: 후보 수치 자체가 **한국 시장**으로 표시·발표된 값이어야 한다. 세계 총액은
  국내 앵커가 될 수 없다(H-P7). **"한국 시장"이라고 명시된 문장(예: 표·표제의 `South Korea` 국가
  행)**은 국내 후보가 될 수 있다 — 국가 라인은 국내 후보의 정당한 원천이다. 반면 **세계 총액 ×
  한국 점유율처럼 우리가 곱해 만든 유도값은 절대 크기 후보가 아니다**(H-P8·D-21, §7.5).
- **국외(global)**: 후보 수치가 **세계 시장**으로 표시된 값이어야 한다. 한국 전용(KR-only) 수치는
  세계 앵커가 될 수 없다(H-P7). 한국 수치를 세계로 확대 추정(scale-up)하지 않는다.
- **범위 판정(확정, D-21)**: 후보 값마다 세 상태 중 하나다 — `stated_domestic`, `stated_global`,
  `ambiguous`. 판정은 **저장된 증거 텍스트**(`market_geography_evidence`: 원문 표제·정의 문구·표
  캡션)에 대한 **결정론적 토큰 규칙**으로 한다(예: `global`/`worldwide`/`세계` 토큰 vs
  `South Korea`/`대한민국`/`국내` 토큰). 규칙 결과는 `geographyRuleId`로 기록한다.
  - **정확히 일치(exact match)만 자격이 있다.** 분석 지형과 판정 결과가 같아야 통과한다.
  - `ambiguous`는 **자격 없음**이다(추측·다수결·LLM 판정 금지). `skipped`에 `geography_ambiguous`로
    남긴다.
  - 한국 시장 문장을 세계 후보로, 세계 총액을 국내 후보로 승격하는 규칙은 없다.
- **검색 질의의 범위 분리**: 기존 step 2 검색 질의(`market-sizing-pipeline.ts:1322–1326`)와
  step 5-B·step 5 검색 질의(`:1960–1965`, `:2080–2081`)는 범위 중립("global"을 암시)이므로 범위별
  질의 집합으로 바꾼다.
  - domestic: 한국 시장 질의(예: `국내 {industry} 시장 규모`, `한국 {industry} 시장 전망`,
    `{industry} South Korea market size`). 해외 "global market" 질의는 보내지 않는다.
  - global: 세계 시장 질의(예: `global {industry} market size`, `{industry} worldwide market forecast`).
    한국 전용 질의는 보내지 않는다.
  - step 3 권역 배분 발췌(`:1489–1492`)와 step 4 성장 전망 발췌(`:1713–1716`)도 같은 범위로
    스코프한다. domestic은 권역 분할이 필요 없으므로 권역 배분 발췌를 건너뛰고, 성장 발췌는 한국 시장
    질의만 보낸다.
- **대체 불가**: 범위가 일치하는 자격 후보가 0건이면 다른 범위로 폴백하지 않고 §7.7의 차단으로
  끝난다. 분해·세그먼트 대체 출처(§4)도 같은 범위의 출처여야 한다(국내 실행에 글로벌 분해 출처를
  쓰지 않는다).

### 7.3 범위 정합 게이트 — `SCOPE_COHERENCE` (D-P15·D-P17, D-P6 확장)

출처 정합 게이트(§2.2 (5))와 외부 참조 비교에 **범위 일치 검사**를 먼저 추가한다. 숫자 정합을
보기 전에 같은 시장을 말하는지 확인한다.

```
1) primary scope:        market_geography(primarySource) = market_geography(analysis)
2) 분해 출처 scope:      유효한 모든 분해·세그먼트 출처(§4)의 market_geography = analysis.market_geography
3) 외부 참조 scope:      market_external_reference.market_geography = analysis.market_geography
4) 위 넷이 모두 같을 때만 기존 수식(§2.2 (5))과 국가 게이트(§6.5)를 실행
```

- 하나라도 어긋나면 `ConsistencyViolation`에 **`SCOPE_COHERENCE`** 코드로 실린다. 파이프라인은
  **저장을 차단**하고 실패 기록·감사에 기대 범위·실제 범위·출처 라벨·참조 id를 남긴다. 국내 분석에서
  세계 참조를 비교하거나 세계 분석에서 국내 참조를 비교하는 것은 조용히 계속할 수 없다.
- **`market_external_reference`에 `market_geography` 추가(R-14 확정)**: `0212_market_geography.sql`에서
  `market_geography TEXT NULL CHECK (market_geography IN ('domestic','global'))`, `base_year INTEGER
  NULL`, `base_size_b REAL NULL`을 추가한다(추가 전용; 기존 행 NULL 허용). `ExternalReferenceRow`
  (`market-calibration.ts:40–56`, R-19 정정)에 대응 선택 필드를 더한다.
  **PUT `.../external-reference` 계약**:
  - 본문: `source_label`(필수), `market_geography`(**필수**), `target_year`(>2026), `external_cagr_pct`,
    `external_size_b`, `base_year?`, `base_size_b?`.
  - 400 코드: `source_required`(label 없음) / `market_geography_required`(누락) /
    `invalid_market_geography`(`both`·배열·그 외 값) / `year_required`(target_year ≤ 2026) /
    `size_or_cagr_required`(크기·CAGR 어느 쪽도 기준을 구성할 수 없음) / `invalid_base_year`
    (base_year 범위 밖 또는 > target_year).
  - 422 `reference_incoherent`: `base_year`·`base_size_b`·`external_size_b`·`target_year`·
    `external_cagr_pct`가 모두 있을 때 함의 CAGR과 표시 CAGR 차이가 1.5pp/yr 초과(§10.1).
  - 201 응답: `{ reference }`(market_geography 포함). **GET 계약**: 질의
    `?market_geography=domestic|global` 필터를 지원하고(없으면 둘 다), 응답은 기존 `{ reference,
    latest }` + 각 참조의 `market_geography`·`base_year`·`base_size_b`·`primaryEligible`·유도 정보를
    싣는다. 기존 행 NULL은 `"unspecified"`로 표시한다 — 국내 참조로 절대 해석하지 않는다.
    GET 질의의 `both`·배열은 400 `invalid_market_geography`.
  - 범위가 있는 분석(global 포함)에서 `unspecified` 참조는 primary·비교에 쓰지 않으며, 사람이
    범위를 지정한 새 참조를 기록해 대체(supersede)해야 한다(범위 불일치는 `SCOPE_COHERENCE`로 차단,
    범위 미지정은 `reference_scope_unspecified`). 레거시 범위 없는 분석은 오늘의 동작을 유지하되
    `scopeNotice`로 알린다(D-18: 레거시 NULL=global + 분석 행에 1회성 범위 선언 기록).
- **자동 저장 외부 참조(R-14 확정)**: 파이프라인의 자동 `appendExternalReference`(`:1989–1998`,
  `:2014–2022`)는 **`primarySource`로 채택된 출처에 대해서만** 수행하고, 그때 `market_geography`와
  `base_year`/`base_size_b`(참조 자신의 기준)를 함께 기록한다. 별도 출처 전망을 자동 저장해 다음
  재분석의 참조로 굳히지 않는다. 자동 저장 행은 `captured_from`이 `web_research`/`llm_prior`이므로
  R-5에 따라 hard-block 대상이 아니라 일반 풀 후보(`skipped.reason = "auto_captured_reference"`)로
  취급된다. 사람이 PUT으로 기록한 행만 `captured_from = 'user'`이며 R0/D-7 대상이다.

### 7.4 범위별 권역 축과 매트릭스 모양 (D-P16, D-19 확정)

**국내(domestic) — KR 단일 권역 축 (1 × 세그먼트)**

- `regions`는 길이 1이다: `[{ code: "KR", label: "한국", weight: 100, mix: { seg_s: ŝ_s } }]`
  (표현 코드 **확정 — D-19**: `"KR"` 대문자 ISO alpha-2. `"kr"`(S2 레거시 코드)·`"domestic_kr"`(내부
  네임스페이스)는 기각). `segments`는 기존처럼 채택 세그먼트 축(§4, 외부 세그먼트 출처)을 쓴다.
- `baseline2026["KR"][s] = A × ŝ_s` (국내 앵커 A = 한국 시장 크기의 2026 역투영, §2.2 (1)).
  `cagrBase["KR"][s] = g_s` (외부 세그먼트 출처의 세그먼트 CAGR, §4). `weight = 100`.
- **권역 분할 불필요**: 국내 실행은 권역 분해 출처(`region_split`)를 요구하지 않고 `selectRegionPrior`를
  실행하지 않는다. `sourcePinning.regionAxis = { source: "domestic_kr", sourceLabel: null,
  taxonomy: "domestic_kr", taxonomyVersion: REGION_TAXONOMY_VERSION }`,
  `anchor.regionPrior`는 **`not_applicable`**로 기록한다(통과·선택으로 꾸미지 않는다). §6.5 권역별
  교차 대조도 `not_applicable`다. 국가 게이트는 KR 행(§7.5)에 대해 같은 합계 불변식을 적용한다.
- **`kr` → `KR` 별칭은 명시 기록한다(D-19·F-10, R-19 문구 정정)**: S2 `TARGET_SCOPE_REGIONS`의 레거시
  코드 `kr`은 국내 축 코드 `KR`의 별칭이다. 오늘 `deriveGrowthProposal`은 양쪽 코드를
  `toLowerCase()`로 비교해 `KR`과 `kr`을 암묵적으로 동일시한다(입력 변형은 아니다). 축 매칭 전에
  명시 별칭 레코드를 만들고 `{ from: "kr", to: "KR", reason: "legacy_target_scope_code" }`를 응답
  `aliases[]`에 싣는다. 수용 테스트: `kr` 입력이 `KR` 축 코드로 해석되고 그 별칭이 기록된다
  (대소문자 변환에 의존 금지).
- 정합 스키마: 기존 `checkMatrixConsistency`의 `n=1`(권역 1개) 경로가 그대로 성립한다 —
  `WEIGHT_SUM |Σw−100|`, `MIX_SUM`(세그먼트 축), `CELL_SUM`(Σ cells = A), `REGION_SHARE`(n=1 허용치
  `regionShareTolerancePct(1, s, A)`), `CAGR_RANGE`(§7.9의 소싱 CAGR carve-out 포함). 새 코드가 아니라
  기존 불변식의 `n=1` 사례다.
- **국내 출처가 세계 분해만 가진 경우**: 이는 범위 불일치다 — 세계 분해 출처의 점유율을 한국 시장에
  적용하지 않는다. 국내 분해·세그먼트 출처가 없으면 `no_split_anywhere`/`no_segment_source`의 명시적
  열화(§8)로 기록하고, 세계 출처로 대체하지 않는다.

**국외(global)**

- §5의 채택 동적 글로벌 축을 그대로 쓴다(권역 분해가 없으면 고정 6 폴백, `legacy_default`). 기존
  레거시 매트릭스(범위 없음)도 이 축 모양을 그대로 읽는다.

**페이로드/하위 호환 모양**

```jsonc
// domestic 예시 (형식 예시)
{
  "marketGeography": "domestic",
  "regions": [{ "code": "KR", "label": "한국", "weight": 100, "mix": { "segmentA": 100 } }],
  "baseline2026": { "KR": { "segmentA": 12.0 } },
  "cagrBase": { "KR": { "segmentA": 0.08 } },
  "sourcePinning": { "state": "pinned", "regionAxis": { "source": "domestic_kr", "taxonomy": "domestic_kr", "taxonomyVersion": "<REGION_TAXONOMY_VERSION>" }, "countryCapture": { "status": "captured", "capturedRows": 1, "mappedLabels": 1, "unresolvedLabels": 0, "reconciliation": "pass" } }
}
// global 예시 (형식 예시)
{ "marketGeography": "global", "regions": [ /* 채택 동적 글로벌 축 또는 레거시 6 */ ] }
// 레거시 (범위 없음) — 오늘의 global 동작 + 명시적 안내
{ "regions": [ /* 기존 6권역 */ ], "marketGeography": null }
```

- 기존 읽기 소비처는 `matrix.regions`를 순회하므로 1권역 매트릭스를 그대로 읽는다. `regionTotal`·
  `global2026`·차트(`SizingCharts`·`SizingCharts.growth`·`SizingScenarioCharts`)는 1개 권역을
  처리할 수 있어야 한다(파이 차트 단일 조각, 시리즈 1개 — 회귀 테스트 대상). `target-scope`와 S2는
  S1 축으로 `["KR"]`을 읽는다.

### 7.5 국가 저장소와 범위 (D-P16)

- `fact_market_country_observation.market_geography`에 실행 범위를 기록한다(§6.3 표에 열 추가).
- **domestic**: `iso_code = 'KR'` 행만 저장한다. **KR 총액 = 앵커 총액 A**다. 출처가 2026 한국
  크기를 직접 발표했으면 `value_status = "stated"`, 다른 연도 발표값을 출처 자신의 CAGR로 2026에
  역투영했으면 `value_status = "derived"` + `derivation` 기록이다. 세계 총액을 한국 점유율로 곱해
  KR 행을 만드는 것은 **금지**다(그런 행을 생성하지 않는다). `s1_region_code = "KR"`(국내 단일 축).
- **global**: §6의 캡처 규칙대로 출처가 발표한 국가 행을 `market_geography = 'global'`로 저장한다(KR이
  포함되면 함께 저장).
- 읽기 API(`GET .../country-data`)와 S2 소비는 `version_id`의 `market_geography`에 속한 행만 돌려준다
  (국내 버전이 세계 국가 행을 섞어 보여주지 않는다). 국가 합계 게이트(§6.5)도 같은 범위 안에서
  대조한다.

### 7.6 S2 소비와 범위 전파 (D-P17)

- **전파 경로**: 연결된 `sizing_version_id` → 매트릭스 페이로드 `marketGeography`(또는 분석 행) →
  S2 초안 응답 `market_geography`와 저장 스냅샷(`entry_market_step.market_geography` 선택 열 — 추가 전용 마이그레이션).
  `marketGeography`가 없는 레거시 버전은 **global 동작 + `scopeNotice: "legacy_default_global"`**다.
- **domestic S1에 연결된 S2**:
  - 목표 범위의 권역은 S1 국내 축(`KR` 단일 코드)만 허용한다(공용 검증기 D-P13의 S1 축이 KR 하나).
    `worldwide`·다른 권역·다른 국가는 400. 국가 선택은 `KR`만, 그리고 KR 국가 행이 있을 때만 허용한다.
  - 진입시장 도출은 KR × 세그먼트만 계산한다(§6.6 c 경로가 KR 행·KR 셀을 읽는다). 기존 저장
    스코프에 비-KR 권역이 남아 있으면 읽기 시 `outOfScopeRegions`로 표시하고 도출에서 제외·재선택을
    요구한다(조용히 재해석하지 않는다).
- **global S1에 연결된 S2**: §6.6의 권역/국가 선택 규칙을 그대로 유지한다.
- **범위 없는 레거시 S1에 연결된 S2**: 오늘의 global 동작(권역/국가 선택, S1 축이 없으면 11코드
  폴백)을 유지하고 `scopeNotice`만 표시한다. 비연결 기회는 오늘과 같다.
- 국내 S1 국가 저장소에 KR 행이 없으면? 국내 실행은 앵커에서 KR 행을 만들므로 정상 버전에는 있어야
  한다. 누락된 레거시/손상 페이로드에서는 국가 옵션 없음으로 정직하게 열화하고 KR 외 권역을 열지
  않는다.

### 7.7 실패 모드와 열화

| 상황 | 동작 | 기록 |
|---|---|---|
| 레거시 분석·버전에 범위 없음 | 오늘의 **global** 동작 유지 + 명시적 안내(국내로 추정하지 않음) | `scopeNotice: "legacy_default_global"`, UI 배지 |
| 국내 실행인데 한국 시장 출처가 0건(세계 출처만) | **저장 차단·실패 종료**. 세계 소스로 폴백하지 않고, 세계 총액×한국 비중으로 앵커를 만들지 않는다 | `domestic_source_unavailable` + 후보별 `scope_mismatch` 사유 |
| 세계 실행인데 세계 시장 출처가 0건(한국 전용만) | **저장 차단·실패 종료**. 한국 수치를 확대 추정하지 않는다 | `global_source_unavailable` + `scope_mismatch` |
| 후보 수치의 범위 불일치 | H-P7/H-P8 자격 탈락, `skipped`에 기록 | `scope_mismatch` / `not_stated_domestic` |
| 국내 실행에 국내 세그먼트/분해 출처 없음 | 세계 분해 출처로 대체 금지. 명시적 열화 기록(또는 분해가 필요한 단계 차단) | `no_statement_same_scope` |
| 국내 분석 + 세계 외부 참조(또는 반대) | **저장 차단** + `SCOPE_COHERENCE` 위반 | 기대/실제 범위, 참조 id |
| 외부 참조 `market_geography = NULL`(레거시) | `unspecified`로 취급. 범위 있는 분석에서는 사용 불가, 사람이 범위를 지정한 새 참조로 대체 | `reference_scope_unspecified` |
| 국내 실행에서 KR 외 국가 행을 캡처하려는 입력 | KR 외 행은 저장하지 않음(또는 출처 범위 불일치로 차단). KR 총액은 앵커 A만 | `out_of_scope_country_dropped`(차단이면 실패 사유) |
| S2 국내 연결 버전에 비-KR 권역/국가 선택 | 400 거절, 수동 재선택 안내 | 오류 코드 + `outOfScopeRegions` |
| 정성 섹션 범위 누출 — 국내의 비-KR 규제/수요, 세계의 한국 전용 규제/수요 | **저장 차단(422 `matrix_inconsistent`)** + `SECTION_SCOPE` 사유 기록(D-23 확정) | `SECTION_SCOPE` 위반 + `violations[]`·섹션·항목·기대/실제 범위 |
| 경쟁 구조 범위 분류 의심 — 국내의 한국 내 존재 없는 외국 기업, 세계의 한국 전용 기업 | **경고 + 기록**, 저장은 하되 보고서 경고 표식(D-23·D-24 확정) | `SECTION_SCOPE` warning + `warnings[]`(예: `korea_presence_unverified`) |
| 레거시 정성 섹션(범위 없음) | 오늘의 global 동작 그대로 + `legacy_default_global` 라벨. 저장된 섹션 소급 필터링 금지 | 섹션 범위 안내 배지 |
| 새 범위(국내) 정성 섹션 추출 결과 0건 | 빈 섹션 + `scope: "domestic"` 저장. 세계 콘텐츠로 채우지 않음 | 빈 섹션 기록 |

### 7.8 정성 섹션의 범위 규칙 — competitive · demandPipeline · regulatoryComparison (D-P18)

오늘 세 정성 섹션은 범위 필드를 갖지 않는다:

| 섹션 | 타입 | 생성 위치 | 오늘의 한계 |
|---|---|---|---|
| `competitive` (`SizingMatrix.competitive`) | `CompetitiveStructure { structure, players[] }` (`market-sizing.ts:165` 근처) | `market-sizing-pipeline.ts:1215–1244` 근처 | 국내 분석에 세계 경쟁자, 세계 분석에 한국 전용 경쟁자가 섞일 수 있다 |
| `demandPipeline` (`SizingMatrix.demandPipeline`) | `DemandPipelineEntry { tier, project, status, codTarget, sourceUrl, relatedDemandIndustry }` (`market-sizing.ts:63` 근처) | `:2382` 근처 | 세계 분석에 한국 전용 프로젝트가 남고, 국내 분석에 해외 프로젝트가 남을 수 있다 |
| `regulatoryComparison` (`SizingMatrix.regulatoryComparison`) | `RegulatoryComparisonEntry { jurisdiction, item, status, confirmedDirectly, sourceUrl, asOf }` (`market-sizing.ts:77` 근처) | `:2406` 근처 | 세계 분석에 한국 전용 규제 행, 국내 분석에 해외 관할이 섞일 수 있다 |

**결정: 시장 범위가 정성 섹션도 지배한다.** 각 섹션·행은 자신을 만든 범위를 기록하고, 범위별
의미는 다음과 같다.

| 섹션 | `domestic` (국내 = 한국) | `global` (국외 = 세계) |
|---|---|---|
| **competitive** | **한국 시장 구조**와 **한국 시장에서 경쟁하는 플레이어**만. 포함 판정은 **플레이어별 타입 증거 사다리**(D-24, 아래)를 따른다 — 증거가 `unknown`이면 저장은 하되 `competitive.unconfirmed[]` + 경고로 남긴다 | **세계 경쟁 구도**의 플레이어 집합. 한국 기업은 **비한국 증거가 있거나 세계 프로그램에서의 `koreaRoleInGlobal`이 명명될 때만** 포함한다(한국에서만 영업하는 기업은 제외). `scope = "global"` |
| **demandPipeline** | **한국 프로젝트·발주·수요만**. 각 행은 `scope = "domestic"`, `jurisdiction = "KR"`(한국 사업/발주처)이다. 해외 단독 프로젝트는 제외 | **한국 전용 프로젝트는 제외**한다. 한국 프로젝트가 **세계 프로그램의 일부**이면 `scope = "global"`로 기록하고 **한국의 역할**(예: 한국 사업장·수주·공급 역할)을 `koreaRole`/비고에 남긴다. 세계 프로그램에 속하지 않는 한국 단독 프로젝트는 넣지 않는다 |
| **regulatoryComparison** | **한국에서 집행되는 의무(영토 테스트)**만. 예외적으로 **좁은 초국가 carve-in**을 허용한다(D-25, 아래): `bindsKorea` + `bindingInstrument` + `koreaImplementingLaw` + `effectiveForKorea`가 모두 기록될 때만. 그 외 해외 관할은 국내 행이 아니다 | **한국 전용 항목은 제거**한다. **다관할 체계**가 한국을 포함하되 **한국이 유일한 대상이 아닐 때만** 유지(`scope = "global"`, `jurisdictions[]`). **외국 규제기관이 한국 법인을 규율하는 경우는 국내 행이 아니라 `scope = "global"` + `affectsKorea: true` 메모**다 |

**플레이어 증거 사다리(D-24 확정, R-12 `unknown` 추가)**: 각 플레이어는 **타입이 붙은 증거** 하나를
가진다 — `legal_entity`(한국 법인 설립) > `facility`(한국 사업장·공장) > `contract`(한국 수주·공급 계약) >
`revenue_share`(한국 매출 비중 공시) > `none`(평가 후 없음). **`unknown`은 평가하지 못했음을 뜻하는
별도 상태**로 타입 유니온에 포함한다(`none`과 구분: `none`은 "없음을 확인", `unknown`은 "미평가").
- `domestic` 포함 조건: `koreaEvidenceType`이 `legal_entity`/`facility`/`contract`/`revenue_share`이고
  `koreaPresence = true`. `unknown`이면 저장은 하되 `competitive.unconfirmed[]`에 넣고 경고
  `korea_presence_unverified`를 남긴다(조용히 포함·제외하지 않는다). `none`이면 국내 경쟁자에서 제외.
- `global` 포함 조건: **비한국 증거**가 있거나(`nonKoreaEvidence = true`), 세계 프로그램에서의
  `koreaRoleInGlobal`이 명명된 경우.
- **LLM이 기업 국적을 판정하지 않는다** — 증거 필드가 없으면 `unknown`(미평가)이고, 그것이 기록이다.
- **증거 타입은 사람 또는 추출 파이프라인이 채우되, 모르면 `unknown`으로 둔다**(`none`으로 접지 않는다).

**규제 분류(D-25 확정, R-12 확정)**: 판정 기준은 **한국 영토에서 집행되는가**다.
- 국내 행 = 한국 집행 의무. 초국가 체계는 네 필드(`bindsKorea`·`bindingInstrument`·
  `koreaImplementingLaw`·`effectiveForKorea`)가 모두 있을 때만 carve-in.
- **외국 규제기관이 한국 인(person/법인)을 규율하는 경우 → 국내 행이 아니라 전용 컬렉션
  `regulatoryGlobalNotes[]`의 global 메모(`affectsKorea: true, scope: "global"`)**다. 이 메모는
  `regulatoryComparison` 밖의 별도 필드/컬렉션이므로 `checkSectionScope`는 이 컬렉션을 규제 섹션
  범위 검사 대상에서 **명시적으로 제외**한다(§7.11 exemption; "국내 규제 비교"에 섞이지 않게 별도
  필드로 분리). 메모는 `scope: "global"`인 버전/행에만 기록하고 `regulator`·`jurisdiction`·
  `instrument`·`affectsKorea`·`basis`·`sourceUrl`을 필수로 한다.
- **carve-in 4필드 작성자·위치(R-12 확정)**: `bindsKorea`·`bindingInstrument`·`koreaImplementingLaw`·
  `effectiveForKorea`는 각 `regulatoryComparison` 행의 `classification` 객체에 저장하며
  **사람만 작성한다**(`legal-counsel` 소유·`compliance-officer` 운영 — human-only 쓰기 경로
  `POST /api/market-overview/analyses/[id]/regulatory-classification`, analyst+ 및 human-only 가드).
  파이프라인 추출은 `classificationStatus: "proposed"` 제안만 쓸 수 있고 `bindsKorea=true`를 자동으로
  세울 수 없다. 사람이 기록한 행에는 `classifiedBy`·`classifiedAt`·(선택 `decId`)을 남긴다. 위치는
  `regulatoryComparison[].classification`이다.
- **분류는 사람이 기록한다**(법적 판단): **모호하면 fail-closed**(국내 행으로 넣지 않는다).
- **`jurisdiction`→`jurisdictions` 매핑(확정, R-12)**: 기존 `RegulatoryComparisonEntry.jurisdiction`
  단수 문자열은 하위 호환을 위해 유지한다. 새 필드 `jurisdictions?: string[]`(ISO alpha-2 목록)가
  정본이고, 읽기 정규화는 `normalizeJurisdictions(e) = e.jurisdictions ?? (e.jurisdiction ? [e.jurisdiction]
  : [])`이다. 새 쓰기는 `jurisdictions`를 채우고 레거시 독자를 위해 `jurisdiction`을
  `jurisdictions.length === 1 ? jurisdictions[0] : "multi"`로 함께 기록한다. 검증(`checkSectionScope`)은
  항상 `normalizeJurisdictions` 결과로 판정한다.

**페이로드 계약(추가 선택 필드 — 레거시 읽기 호환, R-12 반영)**:

```ts
// market-sizing.ts — 섹션·행마다 생산 범위를 기록한다 (기존 타입에 additive)
export type SectionScope = "domestic" | "global";
export type KoreaEvidenceType =
  | "legal_entity" | "facility" | "contract" | "revenue_share" | "none" | "unknown";

competitive?: CompetitiveStructure & {
  scope?: SectionScope;
  scopeEvidence?: string;               // 이 섹션을 국내/세계로 판정한 근거
  unconfirmed?: Array<{ name: string; reason: string }>; // D-24: koreaPresence unknown 플레이어
};
players?: Array<{
  // 기존 필드 유지
  koreaPresence?: boolean;              // domestic 판정: 한국 내 존재 여부
  koreaEvidenceType?: KoreaEvidenceType; // D-24 증거 사다리 (unknown 포함)
  koreaEvidenceRef?: string;            // 증거 출처(URL·공시·계약 id)
  koreaRoleInGlobal?: string;           // global 포함 근거: 세계 프로그램에서의 한국 역할
  nonKoreaEvidence?: boolean;           // global 포함 근거: 비한국 증거 존재
  scopeEvidence?: string;
}>;

demandPipeline?: Array<DemandPipelineEntry & {
  scope?: SectionScope;
  jurisdiction?: string;                // ISO alpha-2 (예: "KR") 또는 다국적 프로그램 표기
  koreaRole?: string;                   // global 행에서 한국이 세계 프로그램에 참여하는 역할
  scopeEvidence?: string;
}>;

regulatoryComparison?: Array<RegulatoryComparisonEntry & {
  scope?: SectionScope;
  jurisdiction: string;                 // 기존 필수 필드(하위 호환) — jurisdictions의 파생/요약
  jurisdictions?: string[];             // 관할 ISO alpha-2 목록(다관할 체계 포함; 정본)
  classification?: {                    // 사람 작성 carve-in 4필드 + 귀속 (R-12)
    bindsKorea: boolean;
    bindingInstrument?: string;
    koreaImplementingLaw?: string;
    effectiveForKorea?: string;
    classifiedBy: string;
    classifiedAt: string;
    classificationStatus: "confirmed" | "proposed";
    decId?: string;
  };
  scopeEvidence?: string;
}>;

/** 외국 규제기관이 한국 인에게 미치는 경우 — regulatoryComparison 밖 전용 컬렉션(R-12) */
regulatoryGlobalNotes?: Array<{
  regulator: string;
  jurisdiction: string;                 // ISO alpha-2
  instrument: string;
  affectsKorea: true;                   // 이 컬렉션 전용 의미
  scope: "global";
  basis: string;
  sourceUrl?: string;
  asOf?: string;
}>;

/** 독자가 섹션 단위로 범위를 바로 읽을 수 있게 하는 요약(선택, 쓰기 시 기록). */
sectionScopes?: {
  competitive?: SectionScope;
  demandPipeline?: SectionScope;
  regulatoryComparison?: SectionScope;
};
```

- **새 실행**은 세 섹션 모두에 `scope`를 기록한다(빈 섹션이면 `scope`와 빈 배열을 함께 기록).
  `regulatoryGlobalNotes`는 선택 컬렉션이며 비어 있으면 생략한다.
- **레거시**는 `scope`·`sectionScopes`가 없다 → 읽을 때 현재의 global 동작으로 해석하고 **명시적
  라벨**(`legacy_default_global`)을 붙인다. 저장된 섹션을 소급 필터링하지 않는다(§7.12).
- `scope`는 분석의 `market_geography`와 같아야 한다 — 불일치는 §7.11의 `SECTION_SCOPE` 검증 대상이다.
- **`regulatoryGlobalNotes` 예외(R-12)**: 이 컬렉션은 `scope: "global"` 전용 메모이며 국내 페이로드에
  들어오면 무시·이관 대상이 아니라 검증에서 `section_scope_exemption: "regulatory_global_note"`
  규칙으로 `global` 전용으로 판정한다(국내 버전에서는 비어 있어야 하고, 비어 있지 않으면 경고
  `regulatory_global_note_out_of_scope`로 기록; `SECTION_SCOPE` hard block 대상 아님).

### 7.9 국내 성장 단순화와 페이로드 매핑 (D-P19, D-26 확정 · F-4 · F-11)

국내 분석은 권역이 하나뿐이므로 **권역×세그먼트 행렬 복리 합성과 권역 prior를 쓰지 않는다.**
단순화한 성장은 **하나의 전국 CAGR**(또는 세그먼트 수준만)이다. 공식·모드 선택의 소유는
**`quant-methodologist`**다(D-26).

- **성장 모드(확정, D-26 — 데이터가 정한다)**: 우선순위는 다음과 같고, **LLM 선험으로 모드를
  만들지 않는다**(`none`이 정직한 결론이다).
  1. `segmented`: 같은 범위(국내) 외부 세그먼트 출처가 **세그먼트 2개 이상의 점유율 `ŝ_s`와 CAGR
     `g_s`를 함께** 주는 경우. 셀은 1권역×세그먼트로 저장한다:
     `baseline2026["KR"][s] = A × ŝ_s`, `cagrBase["KR"][s] = g_s`.
  2. `national_uniform`: 국내 출처(primary)가 **전국 단일 CAGR `c_N`을 명시 발표**하고 세그먼트 CAGR
     출처가 없을 때. 기존 세그먼트 축을 유지하되 모든 세그먼트 셀에 `c_N`을 균일 적용한다
     (`cagrBase["KR"][s] = c_N`, `domesticGrowthMode = "national_uniform"`, 유도 기록).
     **세그먼트 축·믹스 유도(확정, R-8)**: (i) primary가 세그먼트 라벨/점유율을 함께 발표하면 그
     라벨을 `segment-taxonomy.ts`로 해석해 그 축과 정규화 점유율 `ŝ_s`를 그대로 `segments[]`·
     `regions[0].mix`로 쓰고, (ii) primary에 세그먼트 정보가 전혀 없으면 단일 합성 세그먼트
     `{ code: "national_total", label: 레지스트리 ko/en, mix: 100 }`을 쓴다(세그먼트 코드는
     `segment-taxonomy.ts` 초기 시드에 `national_total`을 등록). 어느 경우든
     `sourcePinning.segmentAxis = { source: "national_uniform", taxonomy, taxonomyVersion }`과
     `domesticGrowthMode = "national_uniform"`을 기록한다. 세그먼트 축 최소 1개는 페이로드 호환을
     위해 유지한다(primary에 세그먼트 정보가 없으면 단일 합성 축으로 유도 — 열화 사유 기록).
  3. `none`: 위 둘 다 불가하면 성장은 **미입력**이다. 다른 출처·웹·LLM 선험으로 채우지 않는다.

- **`national_uniform`은 합의를 만들어내지 않는다(F-11)**: 바텀업·탑다운이 **같은 `c_N`에서 나오면
  서로 독립이 아니다** — 이때 "수렴(converged)" 배지를 표시하지 않고, 비교 라벨을
  `non_independent`(같은 출처에서 유도)로 붙인다. 두 값이 같다는 사실은 검증이 아니라 항등식이다.

- **CAGR_RANGE carve-out(F-4)**: 외부 세그먼트 출처가 발표한 세그먼트 CAGR은 `CAGR_RANGE` 불변식의
  대상이지만, 발표값 자체가 상식을 벗어난 범위(예: 극단적 고성장 세그먼트)일 수 있다. 그런 값은
  **차단하지 않고** `consistency.warnings[]`에 `cagr_range_sourced`로 기록한다(출처가 말한 값은
  우리가 고치지 않는다). **전역 `CAGR_RANGE` 상수를 조용히 넓히지 않는다** — carve-out은
  `source_status = sourced_external`인 셀에만 적용되고, 우리가 합성·유도한 셀에는 기존 범위가
  그대로 적용된다.
- **수식(국내 전용)**. 기존 바텀업의 기간·호라이즌 규약 `T`(저장된 `bottomUpCagrLegs`와 같은 기간)을
  그대로 쓴다. `A`는 국내 앵커 총액, `ŝ_s`는 2026 세그먼트 점유율(합 1), `g_s`는 세그먼트 CAGR.

```
segmented:
  전국 바텀업 CAGR  c_BU(T) = ( Σ_s ŝ_s (1 + g_s)^T )^(1/T) − 1
  연도별 전국 규모    total(t) = A × Σ_s ŝ_s (1 + g_s)^t
  (세그먼트가 1개면 c_BU = g_1)

national_uniform:
  c_BU(T) = c_N
  total(t) = A × (1 + c_N)^t
```

- **`topDownCagr`**: primary 국내 출처의 전국 CAGR `c_N`(발표값 또는 같은 출처의 두 국내 시점
  크기로부터의 함의 CAGR, §2.2 (2)). primary에 없으면 top-down은 **미입력**이다 — 다른 출처·웹·LLM
  선험으로 채우지 않는다.
- **격차(gap)**:
  - 크기 정합 게이트(§2.2 (5)): **합성 CAGR** `g_comp(T) = (T(T)/A)^(1/(T−2026))−1`을
    `|g_comp(T) − c_P| ≤ 1.5 pp/yr`로 대조하고(선택 `|g_comp − g_implied|`), 같은 판정을
    `c_P` 의존·비대칭 수준 밴드(`((1+c_P±0.015)/(1+c_P))^(T−2026)−1`, R-2)로 표시한다.
    `national_uniform`이면 `T(Y) = A(1+c_N)^(Y−2026)`이다.
    표시 카드 문구(§10.2): "수준 표시 밴드(참고): `A×(1+c_P)^(T−2026)` 대비 −lower% ~ +upper%
    (비대칭, `c_P` 의존)" — `tau_coh=(1.015)^n−1` 표현을 쓰지 않는다.
  - 성장 격차: `cagrGapPct = relativeCagrGapPct(c_BU%, c_N%)` (기존 헬퍼 그대로). 크기가 없으면
    `cagrBasis = true`. 권역별 CAGR·권역별 기여·권역 격차는 **없다**(단일 전국 수치).
  - **호라이즌 일치 규칙(D-26 확정)**: `cagrGapPct`는 **primary의 호라이즌이 우리 기간 `T`와 같을
    때만** 계산한다. 호라이즌이 다르면 숫자 격차를 만들지 않고 `gapStatus = "horizon_mismatch"`로
    기록한다(다른 기간의 CAGR을 빼서 "성장 격차"라고 부르지 않는다).
  - `externalForecast`·`calibration`도 같은 전국 기준으로 계산한다. 다른 범위 전망과 비교하지 않는다.
- **권역 prior 없음**: `selectRegionPrior`를 실행하지 않고 `anchor.regionPrior`는 `not_applicable`로
  기록한다(§7.4). 국내에서는 권역 가중치·믹스 분배 단계(step 3 권역 배분)를 단순화한다: 권역 가중치는
  `KR: 100`, 믹스는 세그먼트 점유율 `ŝ_s`다.
- **기존 페이로드 매핑(1권역 × 세그먼트)**:

```jsonc
// domestic, segmented 예시 (형식 예시)
{
  "marketGeography": "domestic",
  "domesticGrowthMode": "segmented",
  "regions": [{ "code": "KR", "label": "한국", "weight": 100, "mix": { "segA": 40, "segB": 60 } }],
  "baseline2026": { "KR": { "segA": 4.8, "segB": 7.2 } },
  "cagrBase": { "KR": { "segA": 0.07, "segB": 0.09 } },
  "consistency": {
    "bottomUpCagr": 8.2,             // c_BU(T) × 100 (T 기간 기준)
    "topDownCagr": 8.0,              // primary 국내 c_N × 100, 없으면 0/미입력 규약
    "tolerance": "국내 단순화 — 전국 CAGR 기준"
  },
  "sourcePinning": { "state": "pinned", "regionAxis": { "source": "domestic_kr", "taxonomy": "domestic_kr", "taxonomyVersion": "<REGION_TAXONOMY_VERSION>" }, "countryCapture": { "status": "captured", "capturedRows": 1, "mappedLabels": 1, "unresolvedLabels": 0, "reconciliation": "pass" } }
}
// national_uniform 예시: cagrBase["KR"]의 모든 세그먼트 값 = c_N, domesticGrowthMode = "national_uniform"
```

- **읽기 소비처 호환**: `regionTotal(m, "KR", t)`은 `Σ_s cell_s (1 + g_s)^t`로 기존 구현 그대로
  동작하고 `segmented`에서 `total(t)`와 같다. `global2026`, `projection2030`, 차트, `sizing-payload`
  는 1권역 1시리즈를 그대로 읽는다. `checkMatrixConsistency`는 `n=1` 경로(§7.4)로 통과한다.
  `bottomUpCagrBasis`/legs 등 기존 기간 표기는 기존 규약을 따르고, `tolerance` 문면과
  `domesticGrowthMode`로 단순화 사실을 투명하게 표시한다.

### 7.10 추출·프롬프트 변경 — 정성 섹션의 범위 (D-P18)

- **프롬프트 주입**: step 1 경쟁 구조(`market-sizing-pipeline.ts:1215–1244` 근처), step 6-C 수요
  파이프라인(`:2382` 근처), step 6-D 규제 비교(`:2406` 근처)의 프롬프트/추출 지시에 **범위 블록**을
  넣는다:
  - domestic: "대상 시장은 **한국(KR)**뿐이다. 한국 시장 밖의 경쟁자(한국 내 존재 없는 외국 기업),
    해외 단독 수요 프로젝트, 해외 관할 규제는 **범위 밖**이므로 넣지 말라. 경쟁 구조에는 한국 법인·
    합작·지점을 포함한다. 각 항목에 `scope: "domestic"`과 관할/근거를 기록하라."
  - global: "대상 시장은 **세계**다. 한국 전용 규제 행·한국 단독 수요 프로젝트는 **제외**하라.
    한국 기업은 세계 경쟁자일 때만 포함하라. 한국 프로젝트가 세계 프로그램의 일부면 `global`로
    기록하고 한국 역할을 남겨라. 다관할 규제 체계는 한국이 유일 대상이 아니면 유지하고 한국 전용
    행은 제거하라. 각 항목에 `scope: "global"`을 기록하라."
  - 공통: "출력의 각 섹션/항목에 `scope`와 `scopeEvidence`를 포함하라. 범위와 다른 콘텐츠는 쓰지
    말라."
- **검색·발췌 질의**: 정성 섹션이 쓰는 웹 검색·발췌 질의가 있으면(수요 파이프라인·규제·경쟁) 범위별로
  분리한다 — domestic은 한국 시장/한국 규제/한국 프로젝트 질의만, global은 세계 시장/다국적 규제/세계
  프로젝트 질의만 보내고 한국 전용 질의는 보내지 않는다. 기존 검색 질의 상한(R7)은 늘리지 않는다.
- **성장 프롬프트**: 국내 step 4는 단순화된 성장 모드(`segmented` 또는 `national_uniform`)를 따르는
  지시를 받고, 권역×세그먼트 행렬 복리 합성이나 권역별 CAGR 제안을 요구하지 않는다.
- **기록**: 파이프라인은 추출 결과의 각 섹션·행에 `scope`(섹션/행)·`scopeEvidence`를 저장하고,
  `sectionScopes` 요약을 채운다. 추출이 범위 필드를 빠뜨리면 §7.11에 따라 검증·기록한다. 범위가
  잘못된 행을 조용히 유지하지 않는다(검증이 차단·경고 중 하나로 잡는다).

### 7.11 섹션 범위 검증 — `SECTION_SCOPE` (D-P20)

순수 함수 `checkSectionScope(m)`를 `market-sizing.ts`(R-19: import-free가 아님 — `region-prior.ts`
import가 있고 새 순수 함수는 순수 모듈만 import)에 두고, 기존 저장 전 정합 점검과 같은 자리
(파이프라인 저장 직전, 보정·`seed`의 범위 있는 매트릭스)에서 실행한다. 위반 코드는
**`SECTION_SCOPE`**다. **`regulatoryGlobalNotes[]`는 `regulatoryComparison` 밖의 전용 컬렉션이므로
`checkSectionScope`의 규제 섹션 범위 검사에서 명시적으로 제외**한다(R-12 exemption; 국내 버전에
비어 있지 않으면 경고 `regulatory_global_note_out_of_scope`만 기록). **확정 처리는 아래 표(D-23)**:
`warnings[]`의 타입은 `ConsistencyWarning { code; detail; section?; row? }`이며 허용 코드는
`cagr_range_sourced`, `korea_presence_unverified`, `global_competitor_unverified`,
`scope_unrecorded_competitive`, `regulatory_global_note_out_of_scope`, `horizon_mismatch`다
(§3.5 `consistency.warnings`와 §12 D-23, R-13).

| 범위 | 섹션 | 누출 조건 | 확정 처리 |
|---|---|---|---|
| domestic | `regulatoryComparison` | 관할이 한국이 아닌 행(또는 다관할에 한국이 포함되지 않은 행) | **hard block** — 저장 차단 + 사유 기록 |
| domestic | `demandPipeline` | `scope != "domestic"` 또는 `jurisdiction != "KR"`(비한국 프로젝트) | **hard block** |
| domestic | `competitive` | 한국 내 존재가 없는 외국 기업 플레이어(또는 `koreaPresence !== true`) | **경고 + 기록** (분류 모호 — 차단 아님) |
| global | `regulatoryComparison` | 한국 전용 행(관할이 KR뿐이거나 한국이 유일 대상) | **hard block** |
| global | `demandPipeline` | 한국 단독 프로젝트(`scope = "domestic"`이거나 `koreaRole` 없는 한국 전용 사업) | **hard block** |
| global | `competitive` | 한국에서만 영업하는 기업/한국 전용 플레이어를 세계 경쟁자로 표기 | **경고 + 기록** |
| 어느 범위든 | 세 섹션 | `marketGeography`가 있는 새 매트릭스인데 섹션/행 `scope`가 없음 | 확정: regulatory·demand는 hard block, competitive는 경고(`scope_unrecorded_competitive`) |

- **hard block 동작과 정확한 422 봉투(D-23 확정, R-13 확정)**: 다른 정합 위반
  (`SOURCE_COHERENCE`·`COUNTRY_RECONCILIATION`·`SCOPE_COHERENCE`·`SECTION_SCOPE`·`PIN_ANCHOR_MISMATCH`)과
  같은 방식으로 **422 `matrix_inconsistent`**를 돌려주고 버전을 저장하지 않는다. 공통 봉투는 현행
  `fail()` 형태다: `{ data: null, meta: { as_of }, error: { code: "matrix_inconsistent", message,
  details } }`. 라우트별 계약:
  - **`seed` `POST /api/market-overview/analyses/[id]/seed` (422)**: `error.details = { violations[],
    warnings[], sections: string[], remedy: string, anchor_total, cell_total, tolerances: {
    weight_sum, mix_sum, cell_sum } }`. 구조 위반은 기존대로 400 `invalid_matrix`.
  - **`corrections` `POST /api/market-overview/analyses/[id]/corrections` (422)**:
    `error.details = { violations[], warnings[], sections: string[], remedy: string, anchor_total,
    cell_total, tolerances, base_version_no }`(기존 필드 + `warnings`·`sections`). 동시성 충돌은
    기존 409 `base_version_stale`.
  - **`corrections/preview` `POST .../corrections/preview`**: **422가 아니라 200**이다(기존 계약).
    응답 `data = preview`에 `consistency: ConsistencyViolation[]`(기존) + `warnings: ConsistencyWarning[]`
    + `sections: string[]` + `remedy: string`를 추가하고 `meta.consistent = violations.length === 0`,
    `meta.preview = true`를 싣는다. 쓰기 없음(실패 저장소에도 쓰지 않는다).
  - **파이프라인**: HTTP 봉투 없음 — 실행 실패·버전 미저장 + 실패 저장소 1행(§8.2). `sections`는 위반이
    난 섹션 이름 목록, `remedy`는 사람이 취할 다음 행동(재분석·범위 재선택·출처 보완). 위반 행만 조용히
    버리고 저장하지 않는다.
- **경고 동작(D-23 확정)**: 저장은 하되 `warnings[]`에 코드를 남기고 보고서 섹션에 경고 표식을
  붙인다. 확정된 경고 코드는 `korea_presence_unverified`, `global_competitor_unverified`,
  `scope_unrecorded_competitive`(+ `cagr_range_sourced`, `regulatory_global_note_out_of_scope`,
  `horizon_mismatch`)다. 왜 경쟁 구조만 경고인가: "외국 기업의 한국 존재 여부" 같은 판정은
  출처 표기만으로 확정하기 어려워 오탐 차단 비용이 크다. 대신 조용히 넘기지 않고 기록한다.
- **위반·경고 타입 확장(확정, R-13)**:
  ```ts
  export type ConsistencyViolationCode =
    | "WEIGHT_SUM" | "MIX_SUM" | "CELL_SUM" | "REGION_SHARE" | "CAGR_RANGE"
    | "SOURCE_COHERENCE" | "COUNTRY_RECONCILIATION" | "SCOPE_COHERENCE"
    | "SECTION_SCOPE" | "PIN_ANCHOR_MISMATCH";
  export interface ConsistencyWarning {
    code: "cagr_range_sourced" | "korea_presence_unverified" | "global_competitor_unverified"
      | "scope_unrecorded_competitive" | "regulatory_global_note_out_of_scope" | "horizon_mismatch";
    detail: string;
    section?: string;
    row?: string;
  }
  ```
  `SizingMatrix.consistency`에 `warnings?: ConsistencyWarning[]`를 추가한다(선택 — 레거시 페이로드
  호환). `PIN_ANCHOR_MISMATCH`는 `corrections` 고정 유지 모드의 앵커 불변식 위반에 쓴다(§10.3).
- **새 코드는 레거시 코드 목록에 넣지 않는다(D-23)**: `SOURCE_COHERENCE`·`COUNTRY_RECONCILIATION`·
  `SCOPE_COHERENCE`·`SECTION_SCOPE`·`PIN_ANCHOR_MISMATCH`는 **새 위반 코드**이며
  `LEGACY_CONSISTENCY_CODES`(현재 `WEIGHT_SUM`·`MIX_SUM`·`CELL_SUM`·`REGION_SHARE`)에 추가하지
  않는다. 레거시 매트릭스는 새 코드를 만나지 않아야 하고, 만나면 읽기 경로의 결함이다.

### 7.12 정성 섹션 하위 호환·열화

- **레거시 페이로드**(`marketGeography`·섹션 `scope` 없음): 읽을 때 **오늘의 global 동작을 그대로**
  유지하고 섹션마다 `legacy_default_global` 라벨을 붙인다. 저장된 competitive·demandPipeline·
  regulatoryComparison 내용을 **소급 필터링·삭제하지 않는다**.
- **범위 있는 새 페이로드**에서 국내 섹션 추출이 0건이면 빈 섹션 + `scope: "domestic"`을 저장한다.
  빈 섹션을 세계 콘텐츠로 채우지 않는다(정직한 빈 값).
- 섹션 `scope` 필드는 추가 선택 필드라 기존 읽기 소비처를 깨지 않는다. UI는 각 섹션 헤더에 범위
  배지(국내/국외)를 보여 주고 레거시에는 "범위 미기록 — 세계 기준 표시" 안내를 붙인다.

### 7.13 영향 파일 목록 (시장 범위 — 설계 범위)

| 파일 | 변경 성격 |
|---|---|
| `db/migrations/0212_market_geography.sql` (신규) | `market_sizing_analysis.market_geography` + `market_geography_declared_at/by` + `country_iso`, `market_external_reference.market_geography` + `base_year`/`base_size_b`, `fact_market_country_observation.market_geography`, 선택 `entry_market_step.market_geography` 추가(모두 추가 전용, 레거시 NULL; R-10·R-14) |
| `app/web-next/lib/market-sizing.ts` | `MarketGeography`·`SectionScope` 타입, `SizingMatrix.marketGeography`·섹션 `scope`/`scopeEvidence`·`sectionScopes`·`domesticGrowthMode`·`regulatoryGlobalNotes` 선택 필드, `SCOPE_COHERENCE`·`SECTION_SCOPE`·`PIN_ANCHOR_MISMATCH` 위반 코드, `ConsistencyWarning`·`consistency.warnings`, `checkSectionScope`·`normalizeJurisdictions` 순수 함수, 1권역 매트릭스 타입 호환 |
| `app/web-next/app/api/market-overview/analyses/[id]/regulatory-classification/route.ts` (신규) | 사람 전용 carve-in 4필드 기록(R-12) |
| `app/web-next/app/api/market-overview/analyses/[id]/waivers/route.ts` (신규) | 균일 waiver 레코드 생성·조회(analyst+ human-only; 감사 `market_sizing_waiver.record`, §8.3, R-11) |
| `app/web-next/app/api/market-overview/analyses/route.ts` | 분석 생성 `market_geography` 필수 검증·저장(R-14: 400 `market_geography_required`/`invalid_market_geography`) |
| `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts` | 범위 상속 + 명시 `market_geography_change` 확인 플래그·사유·감사 `market_sizing_analysis.scope_changed`(R-14) |
| `app/web-next/lib/market-sizing-pipeline.ts` | 범위별 검색 질의, 추출 스키마 `market_geography`·`market_geography_evidence`, H-P7/H-P8 자격 필터·peer pool 범위 제한, 국내 KR 단일 축·`regionPrior` 미실행 기록, `SCOPE_COHERENCE` 게이트, 국내 국가 저장(KR 총액), 자동 참조 범위 기록; **정성 섹션(competitive `:1215–1244`, demandPipeline `:2382`, regulatoryComparison `:2406` 근처)의 범위별 프롬프트·추출·scope 기록**, 국내 성장 단순화(`segmented`/`national_uniform`) 계산, `checkSectionScope` 호출 |
| `app/web-next/lib/market-calibration.ts` | `ExternalReferenceRow.marketGeography`, 관련 조회의 범위 반환 |
| `app/web-next/app/api/market-overview/industry/[industryId]/external-reference/route.ts` | PUT `market_geography` 필수 검증·저장, GET 노출, 레거시 NULL=`unspecified` 처리 |
| `app/web-next/app/api/market-overview/analyses/route.ts` | 분석 생성 시 `market_geography` **필수** 수용·검증·저장(누락 400 `market_geography_required`, `both`/배열 400 `invalid_market_geography` — D-17·D-20) |
| `app/web-next/app/api/market-overview/analyses/[id]/rerun/route.ts` | 범위 상속·명시 변경 정책 |
| `app/web-next/lib/country-market-data.ts`·`app/web-next/app/api/market-overview/industry/[industryId]/country-data/route.ts` | 범위별 행 필터, 응답에 `market_geography` |
| `app/web-next/lib/target-scope.ts`·`app/web-next/app/api/opportunities/[id]/target-scope/route.ts` | 국내 연결 버전은 KR만 허용(공용 검증기 입력에 scope 전달), 기존 저장 비-KR 스코프 읽기 처리 |
| `app/web-next/app/api/opportunities/[id]/entry-market-derivation/draft/route.ts`·`entry-market-derivation/route.ts` | `market_geography` 전파·응답, 국내는 KR×세그먼트만 도출, `outOfScopeRegions`·`scopeNotice`, `entry_market_step.market_geography` |
| `app/web-next/lib/sizing-payload.ts`·`lib/sizing-correction.ts`·보정 패널/읽기 도우미 | `readSizingMarketGeography`(부재=legacy_global 안내), 1권역 축·범위 표시 읽기, 보정 UI/API의 범위 표시 |
| `app/web-next/components/stages/market/` (`SizingMarketTabs.tsx`, `IndustryTable.tsx`, `MarketReport.tsx`, `SizingGrowthTabs.tsx`, `CompetitiveInputForm.tsx`, 정성 섹션 렌더 컴포넌트, 분석 생성 폼 등) | 범위 선택 UI(신규 분석), 범위 배지, 레거시 범위 안내 배지, 국내 1권역 차트 표시, 정성 섹션별 범위 배지·`SECTION_SCOPE` 경고 표시 |
| `app/web-next/lib/sizing-payload.ts`·읽기 도우미 | `readSizingMarketGeography`(부재=legacy_global 안내), 섹션 `scope`·`sectionScopes` 읽기, 국내 단순화 성장 모드 읽기, 1권역 축·범위 표시 |
| `app/web-next/components/stages/market/SizingCorrectionPanel.tsx`·보정 경로 | 국내 1권역·단순화 성장 페이로드에서 보정 미리보기·저장 동작(기존 도구가 1×세그먼트를 처리하는지 회귀 확인) |
| `tests/unit/...` | §11 테스트 계획의 시장 범위·정성 섹션 케이스들 |

### 7.14 분리 설계 권고 (명시)

이번 추가는 기존 단일 출처 고정 설계의 **정의 축**이므로 이 문서에 통합하는 것을 권고한다(현재
문서로 자족적이다). 단, 다음이 본격화되면 **후속 상세 설계 문서 분리를 권고**하며, 이는 §12.2의
DEFERRED **DF-2**로 기록했다: 국내 전용 소스
인벤토리·검색 전략, KRW↔USD 환산·표시 단위 정책, 국내 전용 리포트 화면. 분리 시에도 이 문서의
D-P14–D-P20 계약은 SSOT로 남는다.

---

## 8. 실패 모드와 열화

| 상황 | 동작 | 기록 |
|---|---|---|
| 자격 primary 0건 | **저장 차단·실패 종료**(§3.6, D-6) | 실패 저장소에 `primary_source_unavailable` + 후보별 거절 표. `$1.0B`·평균 폴백 없음 |
| primary가 크기만 있고 `c_P` 없음, `y_P = 2026` + 미래 `S_P(T)` 있음 | 앵커 `A = S_P`. `c_P`로 **두 점 함의 CAGR** `g_implied(T)`를 쓴다(R-3 결정표 a) | `coherence.basis = "composition"`, `g_implied` 기록 |
| primary가 크기만 있고 `c_P` 없음, `y_P = 2026` + 미래 `S_P(T)` 없음 | 앵커 `A = S_P`. top-down·step 5-B는 **미입력**. 게이트는 `not_applicable`(통과 아님) | `coherence.status = "not_applicable"`, `basis = "cagr_only"`, 사유 기록. 다른 출처 CAGR로 채우지 않음 |
| primary가 크기만 있고 `y_P ≠ 2026`, `c_P` 없음 | 역투영 불가 → primary 자격 탈락(H-P2), 다음 후보로 하강. 후보 없으면 저장 차단 | `reverse_projection_impossible` |
| primary가 성장률만 있고 크기 없음(기록 참조의 `external_cagr_pct`만 있는 레거시 행 포함) | 앵커를 만들 수 없어 primary 자격 없음. 소유자 결정 1상 top-down에도 쓰지 않는다 | `no_size`; 활성 기록 참조라면 §8.1 참조 |
| 어디에도 분해(권역·세그먼트)가 없음 | 권역 축은 고정 6 폴백(`regionAxis.source = "legacy_default"`), prior `state:"none"`, `ungrounded` 표시. step 3 LLM 가중치 제안은 이 열화 경로에서만 numeric legacy 가중치로 허용(그 외에는 narrative/constraint만 — R-6). 세그먼트 CAGR은 외부 출처가 없으므로 step 4 LLM 경로를 **명시적 열화**로 기록 — 정합 게이트 `not_applicable`. 침묵 금지 | `sourcePinning.state = "degraded"`, `degradation.code = "no_split_anywhere"`, `segmentCagrOrigin = "llm_ungrounded"` |
| primary에 분해가 없고, 다음 후보 중 세그먼트 CAGR까지 있는 출처가 없음 | 권역 분해만 있으면 권역은 채택, 세그먼트는 위와 같이 열화·기록 | `degradation.code = "no_segment_source"` |
| **사용자(`captured_from='user'`) 활성 기록 참조**가 primary로 부적합하거나, 채택 primary와 다른 출처·다른 기준 | **저장 차단·실패 종료(D-7 확정, R-5)**: 사람이 참조를 보완·폐기하도록 안내한다. 사람의 기록을 조용히 무시하거나 다른 출처로 top-down을 채우지 않는다. **유일한 출구는 귀속된 사람 waiver**(§8.3 균일 레코드: `actor`·`reason`·`at`·`decId`·`scope`·`expiresAt?`) — waiver 레코드가 있으면 그 실행은 예외로 진행된다. **파이프라인 자동 저장(`web_research`/`llm_prior`) 참조에는 이 hard block을 적용하지 않는다**: 일반 후보로 넣고 자격 탈락 시 `skipped.reason = "auto_captured_reference"`로 기록(레거시 행도 마이그레이션 없이 같은 규칙, R-5) | 세 가지 타입 코드 중 하나: `reference_incomplete`(크기·연도 없음) / `reference_scope_mismatch`(시장 지형 다름) / `reference_incoherent`(참조 자기모순) + 참조 id·근거 |
| 역투영은 됐지만 게이트 실패 — 합성이 `P` 자신 (`F=P`) | **저장 차단** + 사유 기록(§2.2 (5), D-1) | `SOURCE_COHERENCE` 위반 + `gapPpPerYear`(`|g_comp−c_P|`)·`impliedGapPpPerYear`·`tolerancePp`·`levelBand` |
| 역투영은 됐지만 게이트 실패 — 합성이 `F ≠ P` | **저장 + 열화 라벨**(차단 아님, D-1·F-2, R-1): `state = "degraded"`, `degradation.code = "segment_source_divergence"`. **waiver는 선택·기록 사항이며 저장 선행조건이 아니다**; 기록 시 `waived: true` 표식과 §8.3 저장소 행 | `SOURCE_COHERENCE` 위반(비차단) + `compositionOrigin: "segment_source"` + `gComp`·`gImplied`·`cP`·`gapPpPerYear` |
| `y_P > 2026` (범위 ≤4년) | `A = S_P × (1+c_P)^(2026−y_P)` back-cast(R-3(d)) | `toAnchor2026.method = "projected"`, `backCast: true` |
| 레거시 분석 `market_geography IS NULL` | global로 읽고 분석 행에 1회성 선언 기록(저장 버전 재작성 안 함) | `market_geography_declared_at/by` + 감사 `market_sizing_analysis.scope_declared` target `${id}#market-geography:legacy_default_global` (R-10) |
| 게이트 실패 버전에 사람 waiver 기록 | §8.3 `market_sizing_waiver` append-only 행 + 감사 `market_sizing_waiver.record`; 재실행은 활성 waiver를 참조해 실패해도 같은 레코드를 유지한 채 저장 | waiver 레코드 `{actor, reason, at, decId, scope, expiresAt?}` (R-11) |
| 통화 간 비교에 기록된 환율 없음 | 비교 거절(422 `fx_rate_required`), 암묵 환산 없음 | `fx_policy`/`fx_rate_snapshot`/`entry_market_fx` 근거 없음(R-17) |
| `P`는 2026만 발표, 미래 전망 없음 | step 5-B는 `externalForecast` 없음(현재의 "외부 전망 없음" 표시 그대로). 다른 출처 전망 입수 금지 | `not_applicable: no_forward_statement` |
| 출처에 국가 데이터 없음 | S1 정상 진행. 국가 게이트 `not_applicable`, 국가 저장소 행 0건 | `sourcePinning.countryCapture.status = "not_applicable"` (통과로 표기하지 않음) |
| 국가 합계가 출처 총액·권역 분해와 불일치 | **저장 차단** + 사유 기록, 부분 국가 행 저장 금지 | `COUNTRY_RECONCILIATION` 위반 + 배치·합계·허용치 |
| 국가 라벨 미매핑(`no_alias`/`ambiguous`/`not_country`/`iso_not_in_master`) | 추측·자동 변환 없음. 주 저장소에 쓰지 않고 원문 값·사유를 미해결 테이블에 기록 | `market_country_label_unresolved` + `countryCapture.unresolved` |
| S2 저장 스코프의 권역 코드가 고정 S1 축에도 없고 다리 매핑도 없음 | 읽기는 성공(500 없음). `unresolvedRegions`에 원문 보존, 크기·성장 도출에서 제외하고 재선택 요구. 삭제·추측 없음 | `unresolvedRegions` + 응답 경고 |
| 비연결 기회 또는 고정 S1 페이로드에 읽을 수 있는 권역 축 없음 | S2는 오늘의 `TARGET_SCOPE_REGIONS` 11코드 동작 그대로. 국가 옵션 없음 | `axisSource: "legacy_fallback"` |
| S2 연결 버전에 국가 행 없음 | 국가 옵션 없음, 국가 선택 400. 오늘의 권역 단위 S2 동작 그대로 | `country-data` 응답 `state: "none"` |
| S2 권역 선택 + 국가 데이터 부분 커버리지 | 오늘의 S1 권역 값 유지(기본 롤업 없음). 명시 opt-in `allow_partial_rollup`일 때만 `partial` + covered/missing/coverage_pct(`registry_relative`). `complete`는 집합 커버리지 AND 발표 권역 총액 정합일 때만 | 응답 `coverage` 필드 |
| LLM 호출 실패 | 기존 결정 2(2026-12-12 정합 설계 §3) 그대로 실행 정지 | 기존 실패 기록 + 실패 저장소 상세(§8.2) |

### 8.1 기록 참조와 풀 소속 — 사용자 참조 전용 hard-block (R-5 확정)

기록 외부 참조(`market_external_reference`) 중 **`captured_from = 'user'`인 사람 확인 참조**는 R0로
최우선 후보다. 다만 레거시 사용자 참조 행은 `external_cagr_pct`만 있고 크기·기준 연도가 없을 수
있다(예: `external_size_b`가 0/널인 CAGR-only 참조, `market-sizing-pipeline.ts:2071–2075` 주석의 C3
케이스). 이런 사용자 참조는 primary가 될 수 없다. 소유자 결정 1이 "다른 출처 사용이 결함"이므로,
기존처럼 CAGR만 top-down으로 쓰지 않는다. **확정 동작(D-7, R-5)**: 사용자 참조가 부적합하면 저장
차단 + 사람 안내이며, **차단 사유는 세 가지 타입 코드로만** 말한다 — `reference_incomplete`(크기·연도
보완 필요), `reference_scope_mismatch`(시장 지형 불일치), `reference_incoherent`(참조 자기모순, 예:
함의 CAGR과 표시 CAGR 불일치). **유일한 출구는 귀속된 사람 waiver**다(§8.3 균일 레코드
`{ actor, reason, at, decId, scope: "reference_conflict", expiresAt? }`). waiver 레코드가 있으면 그
실행은 예외로 진행되고, 예외는 감사 행과 waiver 저장소에 남는다. 참조를 조용히 건너뛰고 다른 출처를
고정하는 경로는 없다.

**파이프라인 자동 저장 참조(R-5 확정)**: `captured_from = 'web_research'` 또는 `'llm_prior'`인 행은
사람의 결정이 아니라 파이프라인이 저장한 후보다. 이 행들에는 hard block(`reference_*`)을 적용하지
않는다 — 후보 풀에 넣어 일반 후보와 같은 자격 필터·순위를 거치고, 부적합하면 `skipped`에
`reason: "auto_captured_reference"`(또는 해당 H-P 코드)를 남기고 다른 후보 선택을 막지 않는다.
기존 레거시 자동 저장 행도 마이그레이션·삭제·변경 없이 같은 규칙으로 읽는다. R0 키는 사용자 참조에만
`recordedReference = 0`을 주고 자동 저장 참조는 `recordedReference = 1`이다.

### 8.2 실패 상세 저장소 — append-only (F-1 확정)

**문제**: 오늘 실패 상세를 남길 곳이 없다. `audit_log`에는 metadata 열이 없고, 분석 행의
`error_message`는 다음 실행에서 **덮어써진다**. 그래서 "왜 이 실행이 막혔는가"의 후보별 표·허용치·
수치가 사라진다.

**해결**: append-only 테이블 하나를 추가한다(`0213_market_sizing_run_failure.sql`, 설계안 — 최종 DDL은
data-architect 검토, R-15 확정).

```sql
-- 실행 실패 상세 — append only. 수정·삭제 경로를 만들지 않는다(ADR-0012 정신).
CREATE TABLE market_sizing_run_failure (
  id TEXT PRIMARY KEY,                     -- ULID
  industry_id TEXT NOT NULL REFERENCES md_industry(id),
  analysis_id TEXT NOT NULL REFERENCES market_sizing_analysis(id),   -- R-15 FK
  version_attempt INTEGER NOT NULL CHECK (version_attempt > 0),      -- 아래 파생 규칙
  code TEXT NOT NULL,                      -- primary_source_unavailable | SOURCE_COHERENCE |
                                           -- COUNTRY_RECONCILIATION | SCOPE_COHERENCE | SECTION_SCOPE |
                                           -- reference_* | PIN_ANCHOR_MISMATCH | domestic_source_unavailable |
                                           -- global_source_unavailable ... (오류 카탈로그 §8.4)
  route TEXT NOT NULL CHECK (route IN ('pipeline','seed','corrections','rerun')), -- R-15
  detail_json TEXT NOT NULL,               -- 후보별 거절 표·수치·허용치·참조 id·violations[]·warnings[]
  as_of TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_msrf_analysis ON market_sizing_run_failure(analysis_id, created_at DESC);
CREATE INDEX idx_msrf_code ON market_sizing_run_failure(code, created_at DESC);
CREATE INDEX idx_msrf_attempt ON market_sizing_run_failure(analysis_id, version_attempt);
CREATE INDEX idx_msrf_industry ON market_sizing_run_failure(industry_id, created_at DESC);
```
- **`version_attempt` 파생 규칙(확정, R-15)**: 실패 기록 시점의
  `COALESCE((SELECT MAX(version_no) FROM market_sizing_version WHERE analysis_id = ?), 0) + 1`다
  ("다음에 저장됐을 버전 번호"). 버전은 저장되지 않으므로 실패한 시도가 그 번호를 소비하지 않는다.
  같은 분석의 연속 실패는 같은 `version_attempt`를 가질 수 있다(UNIQUE 없음 — 시도 횟수가 아니라
  버전 후보다). 시도 식별은 `created_at`+`id`다. `detail_json`에 `attempt_id`(ULID)와 `base_version_no`
  (보정·seed인 경우)를 넣는다.
- **원자성·동시성**: 실패 행 쓰기는 실패를 확정한 **직후 별도 트랜잭션**으로 1행을 INSERT한다
  (버전 저장 트랜잭션은 실패 시 실행되지 않음 — 반쪽 버전 없음). 같은 분석의 파이프라인 실행은
  `rerun_in_progress` 보호로 직렬화되지만, `version_attempt` 계산과 INSERT 사이는 비원자적일 수
  있으므로(다른 경로의 동시 실패) 충돌은 허용하고 두 행을 모두 보존한다. 실패 저장소 쓰기 자체가
  실패하면 원래 오류를 덮지 않고 `console.error` + 운영 알림(`failure_store_write_failed`)으로 남긴다.
- **쓰기 시점**: 차단형 게이트(`primary_source_unavailable`, `SOURCE_COHERENCE` F=P,
  `COUNTRY_RECONCILIATION`, `SCOPE_COHERENCE`, `SECTION_SCOPE`, `reference_*`, `domestic/global_source_unavailable`)
  가 실행을 멈출 때마다 1행. `detail_json`에 사람이 재구성할 수 있는 최소 집합(후보 라벨·탈락 코드·순위 키·
  수치·허용치·채택/대체 출처·`violations[]`·`warnings[]`)을 넣는다.
- **seed·corrections 실패 행(확정, R-15)**: `seed`와 `corrections`의 422 차단(`matrix_inconsistent`
  계열)도 같은 테이블에 `route='seed'|'corrections'`로 1행을 남긴다(`detail_json`에 요청자·`base_version_no`·
  `violations[]`·`warnings[]`·`sections[]` 포함). `corrections/preview`는 쓰기가 아니므로 **남기지
  않는다**. `PIN_ANCHOR_MISMATCH`·`unpin` 관련 기록은 §10.3·§8.4.
- **불변**: UPDATE/DELETE 경로를 만들지 않는다. 정정이 필요하면 새 행을 추가한다.
- **읽기**: 운영·디버깅 화면이 `analysis_id` 최신순으로 읽는다. 저장된 매트릭스 버전은 이 표를
  참조하지 않는다(버전은 성공한 산출물이다).

### 8.3 균일 waiver 레코드와 저장소 (R-11 확정)

모든 waiver는 한 모양이다:

```ts
type MarketSizingWaiver = {
  actor: string;       // 사람 id (human-only)
  reason: string;      // 비어 있지 않은 사유
  at: string;          // ISO 시각
  decId: string;       // DEC-YYYYMMDD-NN (결정 기록 id)
  scope: "source_coherence" | "reference_conflict" | "country_reconciliation";
  expiresAt?: string;  // ISO 시각, 선택(없으면 무기한)
};
```

- **저장소(append-only)**: `0214_market_sizing_waiver.sql`
  ```sql
  CREATE TABLE market_sizing_waiver (
    id TEXT PRIMARY KEY,
    industry_id TEXT NOT NULL REFERENCES md_industry(id),
    analysis_id TEXT REFERENCES market_sizing_analysis(id),   -- 분석 단위 waiver(선택)
    scope TEXT NOT NULL CHECK (scope IN ('source_coherence','reference_conflict','country_reconciliation')),
    subject_key TEXT NOT NULL,   -- 예: source_label, reference id, capture_batch
    actor TEXT NOT NULL,
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    dec_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT
  );
  CREATE INDEX idx_msw_industry_scope ON market_sizing_waiver(industry_id, scope, subject_key, created_at DESC);
  CREATE INDEX idx_msw_analysis ON market_sizing_waiver(analysis_id, created_at DESC);
  ```
  UPDATE/DELETE 경로 없음. 만료(`expires_at <= now`) 행은 참조 시 비활성으로 보되 행은 보존한다.
- **생성 엔드포인트·역할·감사**: `POST /api/market-overview/analyses/[id]/waivers`(조회는
  `GET .../waivers`). analyst+ 쓰기 + **human-only 가드**(에이전트 403 `human_only`). 본문은 위
  레코드 필드 전부(또는 `industry_id`를 분석에서 파생). 응답 201 `{ waiver: { ...레코드, id } }`.
  감사 action `market_sizing_waiver.record`, target `${analysisId}#waiver:${scope}:${subjectKey}`;
  구조화 payload는 waiver 행 자체(append-only)에 있다. 실패한 waiver 생성은 400
  `waiver_fields_required` / `waiver_reason_required` / `dec_id_required` / `invalid_waiver_scope`.
- **재실행 참조 방법**: 파이프라인·`seed`·`corrections`는 실행 시작 시
  `(industry_id, scope, subject_key)`가 일치하고 만료되지 않은 최신 waiver를 조회해 매칭한다.
  매칭된 waiver는 `sourcePinning.waiver`(§3.5 균일 레코드)와 `waived: true`로 저장되며, waiver
  저장소 행은 **삭제·수정하지 않는다**. waiver가 있어도 `state = "degraded"`는 유지되고 `pass`로
  바꾸지 않는다. `reference_conflict` waiver는 D-7 차단의 유일한 출구다.
- **수용 테스트(R-11)**: waiver 레코드 생성 → 재실행이 실패 없이 저장되고 `sourcePinning.waiver`가
  레코드와 일치하며, 재실행 후에도 `market_sizing_waiver` 행이 그대로 존재한다(레코드 보존).
  두 번째 재실행도 같은 waiver를 참조할 수 있다. 만료된 waiver는 매칭되지 않는다.

### 8.4 오류 카탈로그·보조 게이트 응답 (R-15 확정)

| 코드 | 상태 | 라우트/경로 | 의미·payload |
|---|---|---|---|
| `matrix_inconsistent` | 422 | seed, corrections | `error.details.violations[]`(신규 코드 포함)·`warnings[]`·`sections[]`·`remedy`·기존 tolerance 필드 |
| `PIN_ANCHOR_MISMATCH` | 422(위반 코드) | corrections(고정 유지 모드) | `anchor.total != primarySource.toAnchor2026.anchorTotal` — 저장 안 함, 실패 저장소 1행 |
| `unpin_reason_required` | 400 | corrections(unpin 모드) | unpin은 의도적 확인 + 필수 사유. 사유 없으면 거절 |
| `source_required` / `size_or_cagr_required` / `year_required` / `invalid_base_year` / `market_geography_required` / `invalid_market_geography` | 400 | external-reference PUT | §10.1 |
| `reference_incoherent` | 422 | external-reference PUT | 함의 CAGR vs 표시 CAGR 차이 >1.5pp/yr (`details.gapPpPerYear`·`tolerancePp`) |
| `fx_rate_required` | 422 | 비교/조회 경로 | 기록된 환율 없음(R-17) |
| `reference_incomplete` / `reference_scope_mismatch` / `reference_incoherent` | 실행 차단(실패 저장소) | pipeline/seed/corrections | 사용자(`captured_from='user'`) 참조 D-7 |
| `domestic_source_unavailable` / `global_source_unavailable` | 실행 차단 | pipeline | §7.7 |
| `scope_change_requires_confirmation` | 400 | rerun | §7.1/R-14 |

- **preview 계약(R-15)**: `corrections/preview`는 200 + `consistency[]`(위반)·`warnings[]`·`sections[]`·
  `meta.consistent`이며 저장·실패 저장소 기록을 하지 않는다. 422 봉투는 저장 라우트 전용이다.
- **seed 게이트 응답(R-15)**: 레거시 seed(`sourcePinning`·`marketGeography` 없음)는 기존 정합 게이트만
  적용(통과 시 201)이고, 새 seed(`sourcePinning` 있음)는 같은 `checkPrimarySourceCoherence`·
  `checkCountryReconciliation`·`checkSectionScope`를 적용한다. F=P 실패·국가 정합 실패·섹션 위반은
  422(`details.violations[]`·`warnings[]`·`sections[]`·`remedy`), F≠P 실패는 `degraded`로 저장되며
  응답 201 `{ analysis_id, version_no, version_id }` + `meta.warnings[]`를 싣는다. 차단 시 실패
  저장소에 `route='seed'` 1행.

### 8.5 관측성 알림 (R-17 확정)

운영 알림은 기존 모니터링 채널로 다음 신호를 낸다(임계값은 운영 설정, 여기서는 신호 정의만 확정):
- `s1_coherence_gate_failure_rate`: `market_sizing_run_failure.code IN ('SOURCE_COHERENCE',
  'SECTION_SCOPE','COUNTRY_RECONCILIATION','SCOPE_COHERENCE','reference_*')` 증가율(일별 임계 초과 시 경고).
- `s1_degraded_version_rate`: `sourcePinning.state='degraded'` 저장 비율(모델/출처 품질 저하 신호).
- `s1_waiver_recorded`: waiver 생성 수·최근 사유(감사 목적, 즉시 알림은 아님).
- `country_label_unresolved_backlog`: `market_country_label_unresolved` + `staging_unmapped` 적체(운영 큐).
- `iso_not_in_master_present`: §6.4 정상 경로에서 나오면 안 되는 시드 결함 — **즉시 경고**.
- `failure_store_write_failed`: 실패 저장소 쓰기 실패 — 원래 오류 보존을 위해 경고.
- `fx_rate_required_hits`: 교차 통화 비교 거절 수(환율 입력 누락 추이).

---

## 9. 마이그레이션·하위 호환

### 9.0 마이그레이션 파일·순서·가역성 (R-14·R-17 확정)

현재 최고 마이그레이션은 `0210_segment_axis_remap.sql`이다. 이 설계의 신규 마이그레이션은 아래
순서로 추가 전용·`@reversible: true`로 작성하고, 각 파일은 배포 전 pre-migration 백업
(`scripts/co-newbiz/restore.ts`, ADR-0014)과 `ROLLBACK-SQL-BEGIN/END` 주석 블록을 포함한다:

| 순서 | 파일 | 내용 | 롤백(백업 복원 외 SQL) |
|---|---|---|---|
| 1 | `0211_target_scope_country.sql` | `target_scope_country` 테이블 + 동결 JSON 국가값 이관(R-4) | `DROP TABLE target_scope_country` (기존 0151 테이블 무변경) |
| 2 | `0212_market_geography.sql` | `market_sizing_analysis.market_geography`/`country_iso`/`market_geography_declared_at`/`market_geography_declared_by`, `market_external_reference.market_geography`/`base_year`/`base_size_b`, `entry_market_step.market_geography` | 각 `ALTER TABLE ... DROP COLUMN` (SQLite 3.35+; 데이터 손실은 백업 복원으로) |
| 3 | `0213_market_sizing_run_failure.sql` | 실패 저장소 + FK·인덱스(§8.2) | `DROP INDEX`/`DROP TABLE market_sizing_run_failure` |
| 4 | `0214_market_sizing_waiver.sql` | waiver 저장소 + 인덱스(§8.3) | `DROP TABLE market_sizing_waiver` |
| 5 | `0215_md_unit_currency_scale.sql` | `md_unit.currency`·`scale` + `seed_unit_*` 7행 + `fx_policy` `market_sizing` 행 + `md_unit` 시드(§6.3) | `DELETE FROM md_unit WHERE id LIKE 'seed_unit_%'`; `DELETE FROM fx_policy WHERE id='fxp-market-sizing'`; `DROP COLUMN`(데이터 손실은 백업 복원) |
| 6 | `0216_md_country_full_iso_seed.sql` | `md_country` 전체 ISO 시드(기존 `seed_cty_*` 유지, 신규 `INSERT OR IGNORE`) | 신규 `seed_cty_%` 삭제(기존 행은 유지되도록 대상 ISO 목록 한정) |
| 7 | `0217_country_market_observations.sql` | `fact_market_country_observation`·`market_country_label_unresolved`, `entry_market_step.country_tags_json` | `DROP TABLE`/`DROP INDEX`/`DROP COLUMN entry_market_step.country_tags_json` |

- **가역성 주의(R-17)**: 위 표의 DROP COLUMN 롤백은 해당 열 데이터를 잃는다 — 롤백이 아니라
  "백업 복원"이 공식 가역 경로다(ADR-0014). 시드 삭제 롤백은 기존 시드 ID를 건드리지 않는다.
  FK(`fact_market_country_observation.analysis_id`/`matrix_version_id`, `market_sizing_run_failure.analysis_id`)는
  부모 삭제를 거부하므로 테스트 DB 초기화 외에는 부모 행을 지우지 않는다.
- **기존 target_scope 코드는 데이터 마이그레이션이 없다(R-16)**: 레거시 11코드 저장값은 그대로 두고
  읽기 시점 해석(`resolveTargetScopeForAxis`)·하위 호환 허용(항상 axis ∪ legacy)으로 읽는다.

### 9.1 저장된 매트릭스 버전 (`market_sizing_version.payload`)

- **백필·마이그레이션 없음.** `primarySource`·`sourcePinning`·`sourcePinning.countryCapture`는 선택
  필드다. 없는 버전은 "출처 고정 이전 버전"으로 읽고, 국가 데이터 읽기 경로는 `state: "none"`으로
  귀결한다(§6.7).
- 레거시 버전의 `gapPct`·`cagrBasis`·`consistency`는 **당시 저장값을 그대로 표시**한다. 카드에는
  레거시 배지(예: "출처 고정 이전 버전 — 크기 격차가 기준 불일치일 수 있음")를 달고, 새 정합 게이트를
  소급 적용하거나 차단하지 않는다(기존 레거시 경고 정책 §4.5와 같은 원칙).
- 레거시 6권역 페이로드는 `matrix.regions`·`regionPrior`의 기존 형태로 계속 읽힌다. `hasGroundedEqualShare`
  등 읽기 함수는 축 기본값 6으로 동작한다.
- 기존 `corrections`·`seed`로 만든 버전에는 `sourcePinning`이 없다. 보정은 레거시 규칙을 유지한다
  (새 실행이 다음 버전을 만들 때만 고정 규칙을 적용).
- **범위·정성 섹션 레거시**: `marketGeography`가 없는 기존 매트릭스는 오늘의 global 동작으로 읽고
  `scopeNotice: "legacy_default_global"`을 표시한다. 정성 섹션(`competitive`·`demandPipeline`·
  `regulatoryComparison`)의 기존 내용은 **소급 필터링·삭제하지 않고** 그대로 렌더링하며 섹션 헤더에
  "범위 미기록 — 세계 기준" 안내를 붙인다. 레거시 외부 참조의 `market_geography`는 NULL=`unspecified`로
  읽는다(§7.3).

### 9.2 `market_external_reference` 행

- 기존 테이블(`db/migrations/0113_s1_calibration.sql`, `0191_external_reference_supersede.sql`)의
  행은 수정하지 않는다.
- 변화 1 — **추출·저장 주체 축소**: 파이프라인의 자동 `appendExternalReference`(`:1989–1998`,
  `:2014–2022`)는 `primarySource`가 될 수 있는 출처에만 수행하고, 그때 새 기준 필드를 함께 기록한다.
  별도 출처 전망을 자동 저장해 다음 재분석의 고정 참조로 굳히던 경로를 없앤다.
- 변화 2 — **선택 열 추가**: `base_year INTEGER NULL`, `base_size_b REAL NULL`을 추가하는
  추가 전용 마이그레이션(기존 행 NULL 허용). `ExternalReferenceRow`(`market-calibration.ts:40–56`,
  R-19 정정)에 대응 필드를 선택으로 더한다. 새 행은 `base_year`(보통 2026 또는 참조 자체 기준 연도),
  `base_size_b`, `external_cagr_pct`, `target_year`, `external_size_b`를 함께 가질 수 있다.
- 변화 3 — **레거시 행 해석**: `external_size_b`와 `external_cagr_pct > 0`이 있으면 참조 자신의
  CAGR로 2026 기준을 역산해 primary 자격 후보로 **계산상** 취급할 수 있다(저장값 변경 없음).
  `external_cagr_pct = 0`인 size-only 자동 행은 `external_size_b`만 있고 성장률·기준 크기가 없으면
  역투영 불가로 primary 자격이 없다. 과거 자동 저장분 중 size-only 행은 사람이 기록한 참조로 승격되지
  않으면 다음 분석에서 다른 출처를 엉뚱하게 고정하지 않도록 `Skipped` 사유를 남긴다.
- `superseded_at`/`superseded_by` 의미·감사·폐기 UX는 그대로다.
- **시장 범위 열(§7.3)**: `market_geography TEXT NULL CHECK (market_geography IN ('domestic','global'))`를
  추가 전용 마이그레이션으로 더한다. 기존 행은 NULL=`unspecified`이며 국내/세계 어느 쪽으로도
  추정하지 않는다. 범위 있는 분석의 비교·primary에 쓰려면 사람이 범위를 지정한 새 참조를 기록해
  대체한다. 범위 없는 레거시 분석의 읽기 동작은 유지한다.

### 9.3 바뀌는 기존 테스트·행동 (실행 전 추정)

- `tests/unit/market-sizing-web-grounding.test.ts`: step 5-B가 별도 출처·LLM 선험으로 폴백하는 경로,
  `resolveTopDownConsensus` 사다리 단언은 "primary 단일 입력" 규칙으로 바뀐다.
- `tests/unit/s1-region-prior.test.ts`: 6권역 고정을 전제한 `readRegionSplit`·프롬프트 문구 케이스는
  기본 축 인자로는 통과해야 하고, 동적 축 케이스를 추가한다.
- `tests/unit/sizing-matrix-guard.test.ts`: `$1.0B` 앵커·평균 앵커 폴백에 기대는 케이스가 있으면
  저장 차단으로 뒤집힌다.
- `tests/unit/external-reference-supersede.test.ts`: 폐기·승격 규칙 자체는 유지, PUT 계약 확장(§10) 반영.
- `tests/unit/target-scope.test.ts`·`entry-market-derivation.test.ts`: 기존 권역 단위 동작은 그대로
  유지되고 국가 선택 케이스가 추가된다(§11).

### 9.4 국가 저장소·S2 호환

- 국가 저장소 테이블·`entry_market_step.country_tags_json`은 추가 전용 마이그레이션이다. 기존 행은
  NULL로 읽히고 오늘의 권역 동작이 유지된다(§6.6 d, §6.7). `matrix_version_id`로 연결된 기존 버전은
  국가 행 0건이며 읽기 API가 `state: "none"`을 돌려준다.
- 보정으로 새 버전을 만들 때 기존 국가 캡처가 있는 분석이면, 캡처 행을 지우지 않고 새 버전
  `matrix_version_id`로 승계 복사한다(원 캡처 버전은 `sourcePinning.countryCapture.capturedVersionId`로
  보존). 새 분석·재분석은 새 추출로 캡처한다 — 백필·재계산 날조 없음.

---

## 10. API·UI 변경

### 10.1 `PUT /api/market-overview/industry/[industryId]/external-reference`

현재(`app/api/market-overview/industry/[industryId]/external-reference/route.ts`)는 `source_label`
필수, `external_cagr_pct > 0` 필수, `target_year > 2026` 필수, `external_size_b` 선택만 받는다.
단일 출처 고정 아래에서는 사람이 **기준 연도의 크기**를 기록할 수 있어야 한다.

- 요청 본문에 선택 필드 추가: `base_year?: number`, `base_size_b?: number`.
- 검증(확정 — 임계값은 D-1·D-2):
  1. `source_label` 비어 있으면 400 `source_required` (유지).
  2. `external_cagr_pct`가 양수이거나 `external_size_b`·`base_size_b` 조합으로 기준을 구성할 수
     있어야 한다. 둘 다 없으면 400 `size_or_cagr_required`.
  3. `target_year > 2026` 유지. `base_year`가 있으면 `base_year <= target_year`이고 1900–2026 범위.
  4. `base_size_b`·`base_year`·`external_size_b`·`target_year`·`external_cagr_pct`가 모두 주어졌을 때
     자기모순(함의 성장률과 표시 CAGR의 차이가 **1.5 pp/yr 초과** — D-1)이면 **422
     `reference_incoherent`** + 계산 상세(`gapPpPerYear`·`tolerancePp`). 구조적 불가능(0 이하 등)은
     400. 경고만 싣는 유예 모드는 없다(임계값이 확정되었다).
  5. `external_cagr_pct`만 있는 과거형 참조는 계속 저장 허용하되, 응답에
     `primaryEligible: false, reason: "no_size"`를 싣는다(거부로 계약을 깨지 않기 위해). 이 경우
     primary로 쓰려 하면 §8.1의 `reference_incomplete` 차단이 걸린다.
- `GET` 응답은 `{ reference, latest }` 유지 + 참조별 `primaryEligible` 유도 정보를 추가할 수 있다.
- **시장 지형(§7.3·§7.6)**: 필수 필드 `market_geography: "domestic" | "global"` 추가. 누락·잘못된
  값은 400 `market_geography_required`/`invalid_market_geography`, `"both"`·배열은 400
  `invalid_market_geography`(D-20). GET은 `market_geography`를 반환하고 레거시 NULL은 `"unspecified"`로
  표시한다. 지형이 다른 참조는 그 분석에서 `SCOPE_COHERENCE`로 차단되며, 응답에 사유를 싣는다.
- `DELETE`(폐기) 계약 변경 없음.

### 10.2 격차 카드 (`SizingGrowthTabs.tsx:210–310`)

현재 카드(`ourEstimateGrowthExtrapolation` 대 `externalOutlook`, `gapPct` 행)는 기준 불일치 크기
격차를 성장 격차 문구(`theExternalOutlookIs high...`)로 보여준다.

- **표시 항목 추가/분리**:
  1. **고정 출처 블록**: `primarySource` 라벨·URL·원문 크기/연도/성장률, 2026 앵커(`anchorTotal`),
     역투영 방식(`same_year`/`projected`).
  2. **크기 정합(합성 CAGR)**: 같은 연도 `Y`에서 합성 CAGR `g_comp(Y)`와 `c_P`, (있으면) `g_implied(Y)`,
     게이트 상태(`pass`/`fail`/`not_applicable`·사유), 그리고 **수준 표시 밴드**를 보여준다. 문구는
     "합성 성장률이 `c_P` ±1.5pp/yr 안인지"와 "`A×(1+c_P)^(Y−2026)` 대비 −lower% ~ +upper% 수준 밴드
     (비대칭, `c_P` 의존; `(1.015)^n−1` 아님)"로 표시한다(R-2). `fail`은 `F=P`면 저장 안 되고,
     `F≠P`면 `degraded` 라벨과 함께 표시한다.
  3. **성장 격차**: 같은 기준에서 계산된 `cagrGapPct`만 "성장률 격차"로 표시한다. 기준이 다른
     크기 비교는 "기준 불일치 크기 차이"로 별도 라벨을 달고 성장 격차 문구로 서술하지 않는다.
     `cagrBasis` 분기(`:2152`, `:2197`)는 유지하되, 카드가 `gapPct` 하나로 크기·성장을 합쳐 서술하지
     않도록 한다.
  4. 세그먼트 CAGR 출처(`segmentSource.label`)·대체 여부(`fallback`)·`regionAxis.sourceLabel`·
     상태 배지(`pinned`/`degraded`/`unpinned`/`failed`는 버전 저장 시 `failed` 없음, `waived` 표식)를
     표시한다.
  5. `coherence.status = "not_applicable"`은 "통과"가 아니라 "미적용(사유)" 문구로 표시한다(특히
     `cagr_only`·`no_forward_statement`).
- 레거시 버전(`sourcePinning` 없음)은 기존 렌더 + 레거시 배지.
- 모든 신규 문자열은 ko/en 로케일 카탈로그에 추가하고 `tests/unit/i18n-catalog-gaps.test.ts` 회귀를
  통과해야 한다. 한국어 기계 문장을 컴포넌트에 직접 쓰지 않는다(기존 규칙).

### 10.3 보정·`seed` API (D-8 확정)

- 보정 미리보기(`corrections/preview`)와 저장(`corrections`)은 `sourcePinning`이 있는 매트릭스에
  대해 `checkPrimarySourceCoherence`·`checkCountryReconciliation`·`checkSectionScope`를 실행한다.
  앵커 보정·CAGR 보정이 게이트를 깨면 미리보기(`200`)가 `consistency[]` 위반 목록(`SOURCE_COHERENCE`
  등)·`warnings[]`·`sections[]`·`meta.consistent=false`를 보여주고 저장 버튼을 비활성화한다. 저장
  (`corrections`)은 422 `matrix_inconsistent` + 위반 목록, 저장 없음, 실패 저장소 1행(`route='corrections'`).
- **보정은 두 개의 명시 모드만 가진다(D-8, R-3·R-13·R-15 확정)**:
  1. **고정 유지(keep pinning)** — 기본. 앵커를 바꾸려면 불변식
     `anchor.total == primarySource.toAnchor2026.anchorTotal`을 유지해야 한다. 그렇지 않으면
     `ConsistencyViolation` 코드 **`PIN_ANCHOR_MISMATCH`**로 422 `matrix_inconsistent`(저장 없음)
     거절한다. 즉 "앵커만 슬쩍 바꾸기"는 고정 상태에서 불가능하다.
  2. **고정 해제(unpin)** — 의도적 확인(`mode: "unpin"`, `confirm: true`) + **필수 사유**(`reason`,
     비어 있으면 400 `unpin_reason_required`)가 있어야 한다. 결과는
     `sourcePinning.state = "unpinned"`, `coherence.status = "not_applicable"` + 사유 기록이다.
     해제된 버전을 **`pass`로 표시하지 않는다**(검증하지 않은 것을 통과로 꾸미지 않는다).
     unpin은 위반이 아니므로 실패 저장소 행을 만들지 않고, 감사 action
     `market_sizing_analysis.unpinned`(target `${analysisId}:v${newVersionNo}#unpin`, payload
     `{ reason, actor, at }`)를 버전 저장 트랜잭션 안에서 기록한다(R-10).
- UI는 두 모드를 구분해 보여 주고, 해제 모드에는 사유 입력을 강제한다. 모드 전환(keep↔unpin)은
  감사 행으로 남기며, `PIN_ANCHOR_MISMATCH`는 실패 저장소에도 남는다.
- **상태 유니온 정합(R-3)**: 보정·unpin이 만드는 `sourcePinning.state`는 `"pinned" | "degraded" |
  "unpinned" | "failed"` 중 하나다(저장 페이로드에는 `failed` 없음). `regionAxis.source`는
  `"legacy_default" | "primary" | "fallback" | "domestic_kr"` 중 하나이고 `taxonomyVersion`이 항상
  함께 저장된다. `countryCapture` 요약은 §3.5 타입을 따른다.
- **seed 응답 계약(R-15)**: 레거시 seed(`sourcePinning`·`marketGeography` 없음)는 기존 게이트만 적용,
  새 seed는 같은 게이트를 적용한다. 성공 201 `{ analysis_id, version_no, version_id }` + `meta.warnings[]`
  (있으면), 차단 422 `matrix_inconsistent` `error.details = { violations[], warnings[], sections[],
  remedy, anchor_total, cell_total, tolerances }`, `F≠P` 실패는 `degraded`로 저장(201).

### 10.4 국가 데이터·S2 계약의 API/UI 범위

- **이번 범위(구속)**: 국가 저장소 테이블과 쓰기 경로, 읽기 API(`GET .../country-data`, §6.6 b),
  `target_scope`의 선택 `countries` 검증·PUT, 초안 라우트의 국가 옵션·국가 값·도달 범위 검사·국가
  태그 저장, `deriveGrowthProposal`의 국가 경로, 그리고 **S1 채택 권역 축을 S2 목표 범위·도출의 정본
  어휘로 쓰는 단일 검증기·읽기 시점 마이그레이션**(D-P13). 전용 국가 화면은 없어도 데이터 흐름과
  검증은 동작해야 한다.
- **연기(비목표)**: 국가별 전용 화면·차트·편집 UI·국가 데이터 관리 콘솔. S2의 기존 화면은 국가
  옵션·S1 축 코드를 API 응답 데이터로 받을 수 있지만 이 설계는 화면을 설계하지 않는다(§6.6, §13).

### 10.5 시장 범위(국내/국외) UI·API

- **범위 선택·표시**: 신규 S1 분석 생성 화면(및 재분석 범위 변경이 허용되면 그 대화상자)에
  국내/국외 선택을 둔다. 분석 목록·보고서 헤더·격차 카드에 `시장 범위: 국내(한국)` 또는
  `시장 범위: 국외(세계)` 배지를 표시하고, 국내는 "한국 시장만 — 권역 분할 없음, 전국 CAGR 단순화"를
  함께 보여 준다.
- **레거시 안내**: `marketGeography` 없는 버전은 보고서·목록에 "시장 범위 미기록 — 세계(global) 기준으로
  표시" 배지를 붙인다. 읽을 때 저장 데이터를 바꾸거나 필터링하지 않는다.
- **정성 섹션 범위 표시**: 각 섹션(경쟁 구조·수요 파이프라인·규제 비교) 헤더에 `scope` 배지
  (`국내`/`국외`)를 표시하고, `SECTION_SCOPE` 경고가 있으면 경고 표식을 붙인다. hard block 위반
  버전은 저장되지 않으므로 신규 버전에는 보이지 않고, 실패 기록·재분석 안내로 노출된다.
- **국내 성장 표시**: 국내 버전은 권역별 성장 표 대신 전국 CAGR·세그먼트별(있는 경우) 성장을
  보여 주고, "국내 단순화 — 전국 CAGR 기준" 문구를 표시한다(§7.9). 기존 차트는 1권역으로 동작한다.
- **API**: `analyses` POST·`rerun`, `external-reference` PUT/GET, `target-scope` PUT, 초안 도출 응답이
  각각 §7.1·§7.3·§7.6의 `market_geography`/`scopeNotice`를 수용·반환한다. `country-data` GET은
  `coverage`·`market_geography`를 포함하고 인증·리댁션 규칙(§6.6 (b), R-17)을 따른다. 이 절의 UI
  항목은 최소 배지·선택·안내이며, 국내 전용 리포트 화면은 비목표다(§13).

### 10.6 i18n 키 (R-17 확정)

모든 신규 라벨·오류·상태 배지는 `app/web-next/locales/ko.json`·`en.json`에 다음 키를 추가하고
`tests/unit/i18n-catalog-gaps.test.ts` 회귀를 통과해야 한다(한국어 기계 문장을 컴포넌트에 직접 쓰지
않는다). 네임스페이스 예시(기존 `market.sizing` 네임스페이스 패턴을 따름):

- 상태 배지: `market.sizing.pinning.status.pinned|degraded|unpinned|failed|waived`,
  `market.sizing.pinning.degradation.segmentSourceDivergence|noSplitAnywhere|noSegmentSource`,
  `market.sizing.pinning.coherence.pass|fail|notApplicable|cagrOnly`.
- 시장 범위: `market.sizing.scope.domestic|global|legacyDefaultGlobal|scopeNotice`,
  `market.sizing.scope.sectionBadge.domestic|global|unrecorded`.
- 성장/카드: `market.sizing.growth.levelBand`, `market.sizing.growth.compositionGap`,
  `market.sizing.growth.horizonMismatch`, `market.sizing.growth.nonIndependent`.
- 오류: `market.sizing.errors.matrixInconsistent`, `market.sizing.errors.pinAnchorMismatch`,
  `market.sizing.errors.unpinReasonRequired`, `market.sizing.errors.referenceIncoherent`,
  `market.sizing.errors.scopeChangeRequiresConfirmation`, `market.sizing.errors.fxRateRequired`,
  `market.sizing.errors.countryNotInRegion`, `market.sizing.errors.countryUnmapped`,
  `market.sizing.errors.regionCountryNamespaceCollision`, `market.sizing.errors.invalidMarketGeography`,
  `market.sizing.errors.marketGeographyRequired`.
- 정성 섹션: `market.sizing.sectionScope.violation`, `market.sizing.sectionScope.warning.*`
  (`koreaPresenceUnverified`, `globalCompetitorUnverified`, `scopeUnrecordedCompetitive`,
  `regulatoryGlobalNoteOutOfScope`).
- waiver·국가 데이터: `market.sizing.waiver.record`, `market.sizing.waiver.expired`,
  `market.sizing.countryData.coverage.registryRelative`, `market.sizing.countryData.regression.none`.

---

## 11. 테스트 계획 (파일·케이스 매핑)

새 순수 함수(`selectPrimarySource`, `resolveAnchor2026`, `checkPrimarySourceCoherence`,
`checkCountryReconciliation`, `checkSectionScope`, `compareCandidates` 등)를 `market-sizing.ts`
(R-19: import-free가 아님 — `region-prior.ts` import가 있고 새 함수는 DB/IO/LLM import 없이 순수
모듈만 import) 또는 옆의 순수 모듈에 두고 파이프라인·보정·`seed`가 같은 함수를 쓴다.
기존 원칙대로 테스트는 `tests/unit/` 아래에 둔다.

| 테스트 파일 | 케이스 | 고정하는 것 |
|---|---|---|
| `tests/unit/s1-single-source-pinning.test.ts` (신규) | "최근접 자격 출처 1건을 고른다 — 평균이 아니다" | 평균·중앙값·이상치 제외가 앵커를 만들지 않음 |
| 같은 파일 | "역투영: `y_P=2025`, `c_P=8%`, `S_P=$1.08B` → 2026 앵커" | 식 (1). `c_P` 없으면 H-P2 탈락 |
| 같은 파일 | "v13 회귀: 앵커 `$1.20B` vs 참조 2035 `$14.73B`가 같은 기준으로 게이트된다" | `SOURCE_COHERENCE` 위반 계산과 저장 차단 사유 기록 |
| 같은 파일 | "**합성 게이트(R-1)**: `P` 총액 성장률 11% vs 세그먼트 합성 8% → `|g_comp − c_P| = 3.0pp > 1.5pp` → `F=P` 차단, `F≠P` degraded+라벨(waiver 선택)" | `g_comp` 공식·F=P/F≠P 갈래·v13 회귀 |
| 같은 파일 | "수준 밴드(R-2): `c_P` 의존·비대칭 `((1+c_P±0.015)/(1+c_P))^n−1`, `c_P=0`일 때만 `(1.015)^n−1`과 일치, `1+c_P−0.015 ≤ 0`이면 하한 −100%" | R-2 공식·바닥 처리 |
| 같은 파일 | "게이트 입력 결정표(R-3): (a) `y_P=2026`+미래 `S_P(T)`+`c_P` 없음 → 두 점 함의 CAGR; (b) `c_P`만 → `not_applicable` `cagr_only`; (c) 다년 → 참조 targetYear 또는 최대 T; (d) `y_P>2026` ≤4년 → back-cast; (e) `F≠P` → degraded; (f) 상태 유니온" | R-3 결정표·`taxonomyVersion`·`countryCapture` |
| 같은 파일 | "`R0`/D-7 hard block은 `captured_from='user'` 참조에만; 자동 `web_research`/`llm_prior` 행은 풀 후보·`skipped.reason='auto_captured_reference'`, 레거시 행도 마이그레이션 없이 동일" | R-5 |
| 같은 파일 | "권역 가중치 계약(R-6): 채택 출처 분배값을 직접 `w_r`로 쓰고 LLM 가중치 제안은 숫자가 아님(narrative/constraint); `regionAxis.sourceLabel` 기록; 분해 없을 때만 `no_split_anywhere` 열화" | R-6 |
| 같은 파일 | "R3 peer-median 거리식 `\|size2026−m\|/m`·`n<3`→`unassessable_small_pool`(H-P4 미탈락·R3 생략)·이상치 tier 3× median·`compareCandidates` 순서 R0→R2→R3→R4→R1→R5→라벨" | R-7 |
| 같은 파일 | "세그먼트 taxonomy 버전 해석(`segment-taxonomy.ts`)·`geoBucket` 어휘·`AxisCodeCoverage` 버전·`national_uniform` 단일 합성 세그먼트 유도" | R-8 |
| 같은 파일 | "같은 기준·같은 세그먼트 CAGR이면 `g_comp=c_P` 구성상 통과" | 식 (5) 항등·증명 |
| 같은 파일 | "분해 없는 primary → 다음 최근접 분해 출처 점유율 사용, 총액은 primary 유지" | `Σ cells = A`, `S_F` 미사용 |
| 같은 파일 | "세그먼트 CAGR은 외부 출처 직접값, step 4 LLM 값이 덮지 못한다" | 결정 3 |
| 같은 파일 | "후보 0건 → 저장 차단·기록, `$1.0B` 폴백 없음" | §3.6 |
| 같은 파일 | "동일 풀 → 동일 선택, 라벨 동점 사전순" | 결정론 |
| 같은 파일 | "활성 기록 참조가 primary 후보 R0로 최우선, 부적합 시 §8.1 동작(D-7의 세 타입 코드 + waiver)" | R0·D-7 |
| 같은 파일 | "top-down은 primary의 c_P/두 점 함의 CAGR만, 웹·LLM 선험·별도 출처 금지" | 결정 1·`:540–630`·`:2047–2050` 회귀 |
| 같은 파일 | "step 5-B는 primary 출처 하나만 사용하고 자동 참조 저장도 primary만" | `:1956–2025` 금지 경로 |
| `tests/unit/s1-region-prior.test.ts` (기존 확장) | "동적 축: EMEA 단일 권역을 6코드로 쪼개지 않는다" | 결정 4 |
| 같은 파일 | "라벨 매핑 기록 없는 분해는 `unmapped_regions`로 탈락" | 레지스트리 규칙 |
| 같은 파일 | "레거시 6코드 분해는 기본 축으로 그대로 통과" | 하위 호환 |
| 같은 파일 | "6권역 하드코딩 가정 제거 — 축 인자만큼 합계·충돌·프롬프트 생성" | `region-prior.ts` 매개변수화 |
| `tests/unit/market-sizing-web-grounding.test.ts` (기존 수정) | size→CAGR 함의가 참조 자신의 기준을 분모로 씀 | `:2048` 수정 회귀 |
| 같은 파일 | "step 5-B 전망 없으면 `externalForecast` 없음, 다른 출처로 대체 안 함" | 결정 1 |
| 같은 파일 | v13 형태 재현: 크기 격차와 성장 격차가 분리 표시된다 | UI 데이터 계약 |
| `tests/unit/sizing-correction.test.ts`·`sizing-correction-slice2.test.ts` (기존 확장) | "앵커/CAGR 보정이 정합 게이트를 깨면 미리보기 위반·저장 422" | 보정 경로 게이트 |
| `tests/unit/sizing-seed-gate.test.ts` (기존 확장) | "`sourcePinning` 있는 seed가 게이트 위반이면 422, 레거시 seed는 통과" | seed 우회 금지 |
| `tests/unit/external-reference-supersede.test.ts` (기존 확장) | "PUT이 `base_year`/`base_size_b`를 받고 자기모순 422, CAGR-only는 primaryEligible=false" | §10.1 |
| 같은 파일 | "자동 저장 참조는 primary 출처만, 폐기 규칙 유지" | `market-calibration.ts` 회귀 |
| `tests/unit/sizing-payload.test.ts` (기존 확장) | "동적 `regions[]` 코드로 `regionTotal`·`global2026` 계산" | 차트·소비처 호환 |
| `tests/unit/market-growth-banner-render.test.ts` (기존 확장 — `sizing-growth-tabs-render.test.ts`는 존재하지 않음, R-20) | "카드가 primary 출처·합성 CAGR 게이트 상태(`g_comp`/`c_P`/수준 밴드)·성장 격차·`regionAxis.sourceLabel`·상태 배지를 분리 표시" | §10.2 |
| `tests/unit/i18n-catalog-gaps.test.ts` (기존) | 신규 라벨·카드 문구·오류·상태 배지 ko/en 키 존재(§10.6 키 목록) | i18n, R-17 |
| `tests/unit/sizing-uniform-fallback-render.test.ts` (기존) | 동적 권역 라벨로 균등 폴백 표시 회귀 없음 | 레거시/동적 축 UI |
| `tests/unit/s1-country-capture.test.ts` (신규) | "step 2 추출이 국가 분할·개별 figure의 값·단위·연도·기준·stated/derived를 캡처한다" | §6.2 스키마 |
| 같은 파일 | "derived는 derivation 필수, stated로 저장되지 않는다" | §6.2·§6.3 |
| 같은 파일 | "국가 행은 `md_country.iso_code`에 결합되고 출처·버전이 함께 저장된다" | §6.3 테이블 |
| 같은 파일 | "라벨 매핑: 별칭 유일 일치만 채택, 미매핑·모호·비국가·iso_not_in_master는 미해결 기록" | §6.4 추측 금지 |
| 같은 파일 | "국가 점유율 합 / 국가 금액 합이 출처 총액과 허용치 밖이면 저장 차단 + `COUNTRY_RECONCILIATION`" | §6.5 정합 게이트 |
| 같은 파일 | "국가→권역 소속 미제공 시 권역 교차 대조는 `not_applicable`, 추측 없음" | §6.5 |
| 같은 파일 | "국가 데이터 없는 레거시 버전은 `state: none`, 행 0건(발명 없음)" | §6.7 하위 호환 |
| `tests/unit/country-market-data.test.ts` (신규) | "읽기 이음새가 version_id·iso_code·metric·year 필터로 출처·stated/derived 포함 행 반환" | §6.6 b API 계약 |
| 같은 파일 | "국가 데이터 없는 버전·미매핑 라벨은 빈 rows + unresolved, 행 생성 없음" | 정직한 열화 |
| `tests/unit/target-scope.test.ts` (기존 확장) | "**S1-only 권역 코드 왕복**: 고정 S1 축의 코드가 PUT 라우트 인라인/공용 검증·`parseTargetScopeJson` 읽기·`normalizeTargetScopeInput` 쓰기를 모두 통과한다" | §1.5 결함 회귀, D-P13 |
| 같은 파일 | "라우트와 라이브러리가 같은 단일 검증기를 쓴다 — 허용 = 고정 S1 축 ∪ 레거시 11코드, 축 없으면 11코드만" | 검증 경로 단일화 |
| 같은 파일 | "레거시 11코드 스코프는 여전히 유효하고, 다리 매핑이 있으면 읽기 시 `legacyRegionAliases`로 축 코드에 해석된다" | 읽기 시점 마이그레이션 |
| 같은 파일 | "축에 없고 매핑도 없는 저장 코드는 500/삭제 없이 `unresolvedRegions`로 보존된다(추측 금지)" | 읽기 시점 마이그레이션 |
| 같은 파일 | "비연결 또는 축 없는 S1 페이로드에서는 오늘의 11코드 동작이 그대로다" | 레거시 폴백 |
| 같은 파일 | "선택 `countries` ISO 정규화, 저장 데이터 없는 국가 400, 매핑 없는 국가 400, 권역 밖 국가 400(`country_not_in_region`), `worldwide`와 배제" | §6.6 c PUT 검증 |
| 같은 파일 | "기존 `regions`만 있는 요청·`countries` 없는 레거시 JSON은 그대로 통과" | 하위 호환 |
| `tests/unit/entry-market-derivation.test.ts` (기존 확장) | "S1-only 권역 코드로 초안 도출: `region_tags`·`deriveGrowthProposal`이 11코드 목록이 아니라 S1 축 코드로 `cagrBase`를 읽는다" | §6.6 c, D-P13 |
| 같은 파일 | "국가 데이터 있음 → `country_options`에 데이터 있는 국가만, 국가 size/CAGR로 제안, stated/derived 라벨" | S2 소비 계약 |
| 같은 파일 | "국가 선택 시 `country_tags` 기록, 매핑 권역으로 기존 도달 범위 검사 통과/축 밖·타 권역 국가 거절" | §6.6 c |
| 같은 파일 | "국가 행 없음 → 국가 옵션 없음·국가 선택 거절, 기존 권역×세그먼트 S2 동작 불변" | 정직한 열화 |
| 같은 파일 | "레거시 11코드 선택 + S1 축 매핑 → 축 코드로 성장 제안, 미매핑은 `unresolvedRegions`로 제안 제외" | 어휘 다리 |
| 같은 파일 | "부분 커버리지 권역 → `rollup: partial`·covered/missing 표시, 기존 권역 값 침묵 대체 금지" | §6.6 b 부분 커버리지 |
| 같은 파일 | "국가 CAGR 없고 권역 대체 시 `source_level: region` 명시" | 정직한 라벨 |
| `tests/unit/sizing-correction.test.ts`·`sizing-correction-slice2.test.ts`·보정 렌더 테스트 (기존 확장) | "보정 미리보기·저장·패널이 S1 동적 축 코드(S1-only 코드 포함)로 권역을 조회·라벨링한다" | SizingCorrection/read helpers 축-aware |
| `tests/unit/entry-market-draft-reliability.test.ts`·`entry-market-flow.test.ts` (기존 회귀) | 국가 데이터 없는 기존 시나리오의 결과·상태 불변 | 회귀 없음 |
| `tests/unit/sizing-seed-gate.test.ts` (기존 확장) | "`countryCapture` 포함 seed가 `COUNTRY_RECONCILIATION` 위반이면 422" | §6.5 |
| `tests/unit/s1-market-scope.test.ts` (신규) | "**domestic 실행은 세계 총액 출처를 거부한다** — H-P7/H-P8 자격 탈락, 평균·순위에 끼지 않음, 후보 0건이면 `domestic_source_unavailable`로 저장 차단(세계 폴백 없음)" | D-P15·§7.2·§7.7 |
| 같은 파일 | "**global 실행은 KR-only 출처를 거부한다** — `global_source_unavailable`, 한국 수치 확대 추정 없음" | D-P15·§7.7 |
| 같은 파일 | "범위별 검색 질의: domestic은 한국 질의만, global은 세계 질의만 보낸다(범위 중립 기존 질의 제거)" | §7.2 |
| 같은 파일 | "**KR-only 매트릭스 모양**: domestic 결과는 `regions` 1개(`KR`, weight 100), `baseline2026`·`cagrBase` 키 `KR`, `regionPrior` 미실행(`not_applicable`), `checkMatrixConsistency` n=1 통과, `regionTotal`·`global2026` 동작" | D-P16·§7.4 |
| 같은 파일 | "국내 성장 단순화 `segmented`: `c_BU(T)=(Σ ŝ_s(1+g_s)^T)^(1/T)−1`, `total(t)`, `topDownCagr=c_N`, `cagrGapPct` 계산, 권역별 CAGR 없음" | D-P19·§7.9 |
| 같은 파일 | "국내 성장 단순화 `national_uniform`: 전 세그먼트 셀에 `c_N` 균일 적용, `bottomUpCagr=c_N`, `regionTotal(t)=A(1+c_N)^t`, 유도 기록" | D-P19·§7.9 |
| 같은 파일 | "`SCOPE_COHERENCE`: primary·분해 출처·외부 참조 중 하나라도 범위가 다르면 저장 차단 + 사유 기록, 같은 범위일 때만 수치 게이트 실행" | §7.3 |
| 같은 파일 | "국내 실행 국가 저장소: `KR` 행만, KR 총액 = 앵커 A, stated/derived 기록, 세계 총액×한국 비중으로 KR 행을 만들지 않음" | D-P16·§7.5 |
| 같은 파일 | "범위 없는 레거시 페이로드는 global 동작 + `scopeNotice: legacy_default_global`, 국내로 추정하지 않음" | §7.7·§9.1 |
| 같은 파일 | "**정성 섹션 범위 — domestic**: competitive는 한국 시장 구조·한국 내 존재 플레이어(한국 법인/합작/지점 포함, 한국 내 존재 없는 외국 기업 제외), demandPipeline은 한국 프로젝트만(`jurisdiction KR`), regulatoryComparison은 한국 관할만 — 각 섹션/행에 `scope: domestic` 기록" | D-P18·§7.8 |
| 같은 파일 | "**정성 섹션 범위 — global**: 한국 전용 demand 프로젝트 제외, 한국이 세계 프로그램의 일부면 `scope: global` + `koreaRole` 기록; 한국 전용 regulatory 행 제거, 다관할 체계는 한국이 유일 대상이 아니면 유지(한국 행 제거); 한국 기업은 세계 경쟁자일 때만 포함" | D-P18·§7.8 |
| 같은 파일 | "`SECTION_SCOPE` 누출 탐지: domestic 페이로드의 비-KR 관할·비한국 수요, global 페이로드의 한국 전용 규제·수요는 hard block(422 `matrix_inconsistent`); 경쟁 구조 범위 의심은 경고(`korea_presence_unverified` 등); 위반 시 저장 없음/경고 저장 구분" | D-P20·D-23·§7.11 |
| 같은 파일 | "레거시 정성 섹션은 소급 필터링·삭제 없이 그대로 읽고 `legacy_default_global` 라벨 표시" | §7.12·§9.1 |
| `tests/unit/external-reference-supersede.test.ts` (기존 확장) | "PUT `market_geography` 필수(누락 400), GET 반환, 레거시 NULL=`unspecified`, 범위 다른 참조가 `SCOPE_COHERENCE`로 차단됨" | §7.3·§10.1 |
| `tests/unit/target-scope.test.ts`·`tests/unit/entry-market-derivation.test.ts` (기존 확장) | "**S2 domestic**: 연결된 국내 S1 버전이면 target-scope 권역·국가·도출이 KR만 허용, 비-KR 선택 400; global S1은 기존 권역/국가 선택 유지; 범위 없는 레거시는 global 동작 + `scopeNotice`" | D-P17·§7.6 |
| `tests/unit/entry-market-derivation.test.ts` (기존 확장) | "S2 초안 응답 `market_geography`·`outOfScopeRegions`·`scopeNotice` 및 `entry_market_step.market_geography` 전파" | §7.6 |
| `tests/unit/sizing-payload.test.ts`·`sizing-correction.test.ts`·보정 렌더 (기존 확장) | "1권역×세그먼트 국내 매트릭스와 단순화 성장 모드(`domesticGrowthMode`)를 기존 읽기·보정·차트 도우미가 깨지지 않고 읽는다" | §7.9·§10.5 |
| `tests/unit/market-growth-banner-render.test.ts`·`tests/unit/sizing-correction-preview-render.test.ts` (기존 확장) + `tests/unit/s1-market-scope-render.test.ts` (신규) | "분석 헤더·섹션 헤더에 범위 배지 표시, 레거시 '범위 미기록 — 세계 기준' 안내, 국내 단순화 성장 문구, `SECTION_SCOPE` 경고 표식" | §10.5 |
| `tests/unit/sizing-seed-gate.test.ts`·`sizing-correction.test.ts` (기존 확장) | "`SECTION_SCOPE` hard block 위반이 seed/보정에서 422, 경고는 기록·저장" | D-P20 |
| `tests/unit/sizing-correction.test.ts`·`sizing-correction-slice2.test.ts`·`sizing-correction-preview-render.test.ts` (기존 확장) | "고정 모드 앵커 변경 → 422 `matrix_inconsistent` + `violations[]`에 `PIN_ANCHOR_MISMATCH`; unpin 사유 누락 400 `unpin_reason_required`, 정상 unpin은 `state='unpinned'`·`coherence.not_applicable`·`pass` 아님; preview는 200+`consistency[]`+`warnings[]`로 쓰기 없음" | D-8·R-13·R-15 |
| `tests/unit/s1-run-failure-store.test.ts` (신규) | "차단 게이트 4종·seed/corrections 422가 `market_sizing_run_failure`에 1행, `version_attempt = MAX(version_no)+1`, FK·인덱스, 재실행에도 이전 행 보존(불변), preview는 행 없음" | §8.2·R-15 |
| `tests/unit/s1-waiver.test.ts` (신규) | "waiver `{actor,reason,at,decId,scope,expiresAt?}` 생성 → 재실행 저장 성공·`sourcePinning.waiver` 일치·waiver 행 보존; 만료 waiver 미매칭; human-only 403" | §8.3·R-11 |
| `tests/unit/s1-target-scope-storage.test.ts` (신규) 또는 `target-scope.test.ts` 확장 | "0151 테이블 + `target_scope_country` 읽기/쓰기, `target_scope_json` 동결 폴백, 경로 7종(PUT·parse·normalize·write·read·resolve·FK reader)이 같은 판정, `regions=[] ⇒ countries≠[]`, 레거시 JSON countries 폴백, KR 네임스페이스 충돌·교차 검증, 허용=항상 axis∪legacy(축 없으면 11코드)" | R-4·R-16·F-6 |
| `tests/unit/s1-country-store-ddl.test.ts` (신규) | "`md_unit` 7단위·`seed_unit_*`·`currency` 단일 원천·`value_real` 부재·FK(`analysis_id`,`matrix_version_id`)·`md_country` `seed_cty_<ISO>` id·인덱스 존재, `no_unit`은 unresolved로만" | §6.3·R-9·R-17 |
| `tests/unit/s1-market-scope-endpoints.test.ts` (신규) | "analyses POST: `market_geography` 누락 400 `market_geography_required`, `both`/배열 400 `invalid_market_geography`; rerun 상속·`market_geography_change` 확인 플래그·사유·감사 `scope_changed`; external-reference PUT 필수·`size_or_cagr_required`·`invalid_base_year`·422 `reference_incoherent`, GET 필터·`unspecified`; 레거시 분석 읽기 시 `scope_declared` 감사·선언 열 1회 기록" | §7.1·§7.3·§10.1·R-10·R-14 |
| `tests/unit/s1-section-scope.test.ts` (신규 또는 `s1-market-scope.test.ts` 확장) | "`regulatoryGlobalNotes`는 `checkSectionScope` 예외(국내 비어있지 않으면 경고), `KoreaEvidenceType` `unknown` → `unconfirmed[]`+경고, `jurisdiction`→`jurisdictions` 정규화, carve-in 4필드는 human-only 기록·파이프라인 제안만" | §7.8·§7.11·R-12 |
| `tests/unit/s1-market-scope.test.ts` (신규) | "FX 정책: 기록된 환율 없는 교차 통화 비교 422 `fx_rate_required`, `fx_policy` `market_sizing` 행; GET country-data 인증·리댁션·coverage 필드; 오류 카탈로그 422 봉투(seed/corrections/preview)" | §6.3·§6.6·§7.11·§8.4·R-13·R-17 |

**테스트 파일·픽스처 규칙(R-20 확정)**: 기존 테스트는 실제 파일만 인용한다 — 렌더 테스트는
`renderToStaticMarkup` + `NextIntlClientProvider` + `app/web-next/locales/{ko,en}.json`을 쓰는
`market-growth-banner-render.test.ts`·`sizing-correction-preview-render.test.ts`·
`sizing-uniform-fallback-render.test.ts` 패턴을 따르고, DB·라우트 테스트는 스크래치 SQLite 경로
`db/data/test-<name>.sqlite`(테스트 시작 시 삭제) + `runMigrations` + `tests/unit/helpers/next-route-dispatch.ts`
(`nextRequest`)를 쓴다. 별도 공용 픽스처 디렉터리는 없으며 `tests/fixtures/`는 외부 데이터 전용이다.
신규 파일(`s1-*.test.ts`)은 구현 시 생성하며, 기존 파일을 확장할 수 있는 경우 기존 파일명을 유지한다.
파이프라인 통합 테스트(스텁 LLM 계층 사용)는 `market-sizing-web-grounding.test.ts`의 기존 스텁
패턴을 따른다.

---

## 12. 결정 표 (DECIDED — 2026-12-14 확정)

소유자가 패널 권고를 수용해 **D-1–D-26 전부를 확정**했다(상세 근거: `docs/decisions/DEC-20261214-09.md`,
ADR-0217). 아래 표의 `결정` 열이 구속값이고, 각 항목의 본문 반영 위치를 `본문` 열에 적었다. 남은
열린 항목은 **DEFERRED 두 건**(§12.2)뿐이며, "미결정"이 아니라 "이 문서 범위 밖"이다.

| # | 항목 | 결정 | 상태 | 소유자 | 본문 |
|---|---|---|---|---|---|
| D-1 | 정합 허용 오차 | **합성 CAGR 판정(R-1)**: `g_comp(Y)=(T(Y)/A)^(1/(Y−2026))−1`, `\|g_comp(Y) − c_P\| ≤ 1.5 pp/yr`(선택 `\|g_comp−g_implied\|`). 수준 표시 밴드는 `c_P` 의존·비대칭 `((1+c_P±0.015)/(1+c_P))^n−1`(R-2; `(1.015)^n−1` 폐기). **합성이 `P` 자신(`F=P`)일 때만 차단**, `F≠P`는 degraded + 라벨, **waiver는 선택·기록(저장 선행조건 아님)**. 게이트 입력·상태 결정표는 R-3 | 확정 | risk-officer, quant-methodologist | §2.2 (5), §8 |
| D-2 | 정의 허용 오차·측정법 | **하드 필드**(시장 지리·매출 기준·크기 지표·USD 명목) 불일치 = **자격 없음**, 소프트 정의 거리 `≤ 0.50` | 확정 | risk-officer, quant-methodologist | §3.2 H-P4·H-P9 |
| D-3 | R3 정의 거리 기준점 | 같은 스코프·**dedup-collapsed·2026-expressible** 후보 크기의 **중앙값** `m`, 거리 `\|size2026(c)−m\|/m`(R-7). `anchorTotal` 절대 금지. `n < 3` → `definition_fit = "unassessable_small_pool"`, H-P4 미탈락·R3 생략 | 확정 | quant-methodologist | §3.3 |
| D-4 | 최근접 순위 순서·이상치 자격 | **R0 기록 참조 → R2 시점 거리 → R3 정의 거리 → R4 공표 계층 → R1 합의 계층 → R5 동일성 → 라벨**. `compareCandidates`가 이 순서를 따르며 테스트로 고정(R-7). `consensusTier`는 peer median 대비 0/1/2(2 = 3× 초과/1/3 미만 이상치), 출처는 **자격 유지** | 확정 | quant-methodologist, risk-officer | §3.3·§3.4 |
| D-5 | 권역 taxonomy 레지스트리 | 순수 모듈 `app/web-next/lib/region-taxonomy.ts`(**DB 테이블 없음**), 버전 관리, 초기 시드 = 기존 6코드 + `KR`, 소유 `region-lead`, 기존 3중 라벨 출처 폐기. 세그먼트는 `segment-taxonomy.ts`(R-8) | 확정 | region-lead, data-architect | §5.2(F-8)·§5.2.1 |
| D-6 | 자격 primary 0건 | **hard block**, 버전 없음, 후보별 거절 표를 **append-only 실패 저장소**에 영속(`version_attempt = MAX(version_no)+1`, route 포함, R-15). seed/rerun/corrections도 같은 게이트 | 확정 | PM, quant-methodologist | §3.6·§8.2(F-1) |
| D-7 | 기록 참조 충돌 | **사용자(`captured_from='user'`) 참조에만 hard block + 세 타입 코드**(`reference_incomplete` / `reference_scope_mismatch` / `reference_incoherent`). 자동 `web_research`/`llm_prior` 행은 풀 후보(`auto_captured_reference`)로 처리(R-5). 유일 출구 = **균일 waiver 레코드** `{actor,reason,at,decId,scope,expiresAt?}`(R-11) | 확정 | PM, risk-officer | §8.1·§8.3 |
| D-8 | 보정과 앵커 고정 | **두 명시 모드**: (a) 고정 유지 → `PIN_ANCHOR_MISMATCH`(422 `violations[]`) 불변식 `anchor.total == primarySource.toAnchor2026.anchorTotal`; (b) 해제 → 의도적 확인 + **필수 사유**(400 `unpin_reason_required`), `state="unpinned"`, coherence `not_applicable`+사유, **절대 pass 아님**, 감사 `market_sizing_analysis.unpinned`. 상태 유니온은 R-3 | 확정 | quant-methodologist, backend-engineer | §10.3 |
| D-9 | 세그먼트 축 taxonomy | **외부 세그먼트 출처의 taxonomy를 채택**한다(D-P4와 정합) | 확정 | quant-methodologist, industry-lead | §4.1 |
| D-10 | 시점 거리 허용치 | `y_P = 2026`은 **상한 없음**, 역투영은 `\|y_P − 2026\| ≤ 4`, **연도 미상은 자격 없음** | 확정 | quant-methodologist | §2.2 (1)·§3.2 H-P10 |
| D-11 | 국가 정합 허용치 | 점유율 합 `\|Σ−100\| ≤ min(n×0.5pp, 3.0pp)`, 금액 합 `≤ max(0.005×S_total, $0.06B)`, derived 행 재계산 `1e-6` | 확정 | risk-officer, quant-methodologist | §6.5 |
| D-12 | 국가 값 저장·단위 | **통화의 단일 원천은 `md_unit.currency`**, `value`는 항상 REAL(`value_real` 폐기), 단위는 `md_unit` FK(7행 `seed_unit_*`), **캡처 시 FX 없음**, 교차 통화 비교는 기록 환율(`fx_rate_snapshot`/`entry_market_fx` + `fx_policy`) 필수·없으면 422 `fx_rate_required`(R-17), `basis=revenue` **그리고** `metric=size`가 S2 유일 규모 자격 쌍 | 확정 | quant-methodologist, data-architect | §6.3·§6.6 |
| D-13 | 국가 라벨 레지스트리 | 순수 모듈 `app/web-next/lib/country-taxonomy.ts` + `COUNTRY_TAXONOMY_VERSION`. 정규화기는 **매칭 규칙 id**를 기록, 미매핑·모호는 기록(추측 금지). 세그먼트는 `segment-taxonomy.ts`(R-8) | 확정 | data-architect, region-lead | §6.4(F-12) |
| D-14 | `md_country` 시드 | **공식 배정 ISO 3166-1 alpha-2 전체(약 249개)**를 manifest 기반으로 시드(`seed_cty_<ISO>` id 규칙), 기존 시드 id 유지. admin 마스터데이터 API의 **자유 텍스트 쓰기 구멍 폐쇄** | 확정 | data-architect | §6.3·§6.4(F-7) |
| D-15 | 어휘 다리 레지스트리 | **2층 구조**: 국가→지리 버킷(1층, `geoBucket`은 `GEO_BUCKETS` 어휘) + 축 코드→커버 버킷(2층, `AXIS_CODE_COVERAGE`·`GEO_BRIDGE_VERSION`, relation `exact\|contained_in\|superset_of\|overlap`). **`exact`/`contained_in`만 자동 해석, `overlap`은 거절**. **버전별 resolution**(R-8) | 확정 | data-architect, region-lead, quant-methodologist | §6.6 (a)(F-9) |
| D-16 | S2 부분 커버리지 기본값 | **기본 롤업 없음**, opt-in `allow_partial_rollup`만. **complete = 집합 커버리지 AND 발표 권역 총액과 `tau_country_total` 정합**. `coverage_pct`는 `registry_relative` 라벨 + `registry_version`. GET country-data 응답도 같은 coverage 필드(R-18) | 확정 | quant-methodologist, PM | §6.6 (b)3(F-5) |
| D-17 | 시장 지형 필드 이름·위치 | DB `market_geography` / 페이로드 `marketGeography`. **신규 분석 필수, 누락 400 `market_geography_required`, `both`/배열 400 `invalid_market_geography`**(R-14), rerun은 상속 + 명시 변경 플래그·사유·감사, 예약 `country_iso`(nullable) | 확정 | PM, backend-engineer, data-architect | §7.1 |
| D-18 | 국내 = 한국·레거시 기본값 | 국내 = **KR**, 단일 상수 `HOME_MARKET_ISO="KR"`. 레거시 NULL은 global로 읽고 분석 행에 **1회성 기록된 범위 선언**(`market_geography_declared_at/by` + 감사 `market_sizing_analysis.scope_declared`, R-10), 저장된 버전은 절대 재작성하지 않음 | 확정 | PM, risk-officer | §7.1·§9.1 |
| D-19 | KR 단일 권역 축 표현 | `regions[0].code="KR"`, label `"한국"`, weight `100`, `sourcePinning.regionAxis={source:"domestic_kr", taxonomy:"domestic_kr", taxonomyVersion}`, `regionPrior` `not_applicable`. **명시 `kr`→`KR` 별칭 레코드 + 테스트**(대소문자 비교 의존 제거, R-19). 상태/축 유니온은 R-3 | 확정 | quant-methodologist, data-architect | §7.4(F-10) |
| D-20 | "국내+국외 동시" | **없음**. API는 `both`·배열을 **400 `invalid_market_geography`**로 거절(analyses POST·rerun·external-reference PUT/GET·target-scope·draft 전 경로, R-14) | 확정 | PM, quant-methodologist | §7.1 |
| D-21 | 시장 지형 판정 방법 | **값마다 판정**, 세 상태(`stated_domestic` / `stated_global` / `ambiguous`), **정확 일치만 자격**, `ambiguous`는 자격 없음, 저장 증거에 대한 **결정론적 토큰 규칙**. **유도 총액×점유율은 크기 후보가 아니다** | 확정 | risk-officer, quant-methodologist | §7.2(F-3) |
| D-22 | 국내 통화·단위 | **새 단위 enum 없음** — `unit_code`는 `md_unit` 참조(md_unit에 `currency`/`scale` + 7행 `seed_unit_*`). **`value`는 항상 REAL·FK 필수(`value_real` 폐기)**, 캡처 시 FX 없음, 교차 통화 비교는 기록 환율 필수, 국내 KRW는 관례 | 확정 | quant-methodologist, data-architect | §6.3·§7.5 |
| D-23 | 정성 섹션 범위 엄격성 | 지형과 모순되는 **선언된 필드**는 **422 `matrix_inconsistent`**(`violations[]`/`warnings[]`/`sections[]`/`remedy`, 라우트별 봉투 §7.11); 경쟁 판단 행은 **경고+기록**(`korea_presence_unverified`, `global_competitor_unverified`, `scope_unrecorded_competitive`)+`ConsistencyWarning` 타입·`consistency.warnings`. 새 코드 5종은 **`LEGACY_CONSISTENCY_CODES`에 넣지 않음**(`ConsistencyViolationCode` 확장, R-13) | 확정 | risk-officer, quant-methodologist, PM | §7.11 |
| D-24 | 경쟁자 분류 규칙 | 플레이어별 **타입 증거 사다리**(`legal_entity\|facility\|contract\|revenue_share\|none\|unknown`, R-12). domestic은 `koreaEvidenceType`이 존재 증거일 때 포함, `unknown` → `competitive.unconfirmed[]` + 경고. global은 비한국 증거 또는 명명된 `koreaRoleInGlobal`일 때 포함. **LLM 국적 판정 금지** | 확정 | quant-methodologist, industry-lead | §7.8 |
| D-25 | 국내 규제 범위 | **한국에서 집행되는 의무(영토 테스트)** + 좁은 초국가 carve-in(`bindsKorea`+`bindingInstrument`+`koreaImplementingLaw`+`effectiveForKorea`; **사람 전용 기록**, 파이프라인 제안 불가, R-12). 외국 규제가 한국 인을 규율 → **별도 컬렉션 `regulatoryGlobalNotes[]`** `affectsKorea:true, scope:"global"`(§7.11 예외). `jurisdiction`→`jurisdictions` 정규화. **분류는 사람이 기록**, **모호하면 fail-closed** | 확정 | risk-officer, legal-counsel, compliance-officer | §7.8 |
| D-26 | 국내 성장 단순화 | 소유 `quant-methodologist`. **데이터가 모드를 정한다**: `segmented`(세그먼트 ≥2, 점유율+CAGR) → `national_uniform`(primary가 전국 CAGR 명시; 세그먼트 축·믹스 유도 R-8, 없으면 `national_total` 단일 합성) → `none`(LLM 선험 금지). `cagrGapPct`는 **primary 호라이즌 = T일 때만**, 아니면 `horizon_mismatch`(숫자 격차 없음). 수준 밴드는 `c_P` 의존·비대칭(R-2) | 확정 | quant-methodologist | §7.9 |

### 12.1 확정과 함께 기각한 대안

- **평균 앵커**(합의 소스 평균·`median*3` 이상치 제외) — v13의 4.8× 기준 불일치를 만든 장치. 소유자 결정 1과 충돌.
- **출처 사다리**(forecast > ref > web > LLM prior를 독립적으로 선택) — "같은 출처만" 규칙을 구조적으로 위반.
- **고정 6 권역** — 채택 출처의 taxonomy를 쪼개 출처에 없는 숫자를 만든다(결정 4).
- **크기 격차를 성장 격차로 표시** — 다른 기준의 두 크기를 "성장이 높다/낮다"로 서술하는 결함(§1.1).
- **"both"(국내+국외 결합)** — 하나의 버전이 두 시장을 말하면 정의 축이 무너진다(D-20).

### 12.2 DEFERRED (범위 밖 — 미결정이 아니다)

| # | 항목 | 왜 지금 결정하지 않는가 | 기록 |
|---|---|---|---|
| DF-1 | **"both" 결합 리포트** | S1 한 버전 = 한 지형이라는 정의 축을 유지해야 한다. 결합 비교는 별도 제품 요구가 생기면 그때 설계한다(비목표, §13) | D-20 · §13 |
| DF-2 | **국내 전용 상세 설계**(국내 소스 인벤토리·검색 전략, KRW 표시/환산 파이프라인, 국내 전용 화면·리포트) | 데이터 흐름·검증·API 계약은 이 문서가 SSOT로 확정했다. 화면·소스 인벤토리·표시 통화 정책은 별도 상세 설계로 분리한다 | §7.14 · §13 |

---

## 13. 명시적 비목표 (Non-goals)

- **소유자 결정 1–6을 다시 논의하지 않는다.** 특히 "평균 앵커", "출처 간 가중 평균", "다른 출처
  전망으로 보완"은 비목표다.
- **기존 저장 버전의 백필·재작성·소급 차단을 하지 않는다.** 레거시 버전은 읽히고 경고 배지만 붙는다.
- **`market_external_reference` 기존 행을 수정·삭제하지 않는다.** 추가 열·새 행 기록 방식만 다룬다.
- **새 LLM 호출·새 웹 검색 질의를 추가하지 않는다.** 기존 step 2 추출 호출 1회의 스키마 확장과
  primary 출처 확인에 필요한 최소 조회만 다룬다(비용 상한 유지).
- **기준 연도 2026을 바꾸지 않는다.** `baseline2026` 고정 위에서 동작한다.
- **2026-12-12 정합 설계의 기존 결정(내부 정합 점검·보정 재정합·LLM 실패 정지)을 대체하지
  않는다.** 이 설계는 그 위에 "출처 동일성" 불변식을 더한다.
- **차트 시각 디자인·레이아웃을 재설계하지 않는다.** 동적 권역 라벨·축 대응과 격차 카드 정보
  분리만 다룬다.
- **전 세계 공통 권역 분류체계를 새로 정립하지 않는다.** 채택 출처 라벨의 매핑 레지스트리까지만
  다룬다.
- **S2의 국가 소비 이음새와 S1 권역 어휘 정본화(데이터 흐름·검증)는 이번 범위에 포함한다.**
  다만 S2의 점수·추천 로직·기존 화면 디자인을 새로 설계하지 않고, S1 축 기반 단일 검증기·국가
  옵션·국가 값·`country_tags`·도달 범위 검증·기존 권역 동작 불변까지만 다룬다(§6.6, §9.4, D-P13).
- **전용 국가 화면·차트·편집 UI·국가 데이터 관리 콘솔은 이번 비목표다.** S2 소비가 데이터·API
  계약으로 동작하는 데 화면은 필요하지 않으며, 화면은 차기 작업으로 연기한다(§9.4).
- **국가 분류체계는 ISO 3166-1 alpha-2를 넘지 않는다.** 하위 행정구역·지역 그룹·자체 국가 코드·
  비ISO 국가 분류를 만들지 않는다(예: `EMEA`는 국가가 아니다). 매핑 레지스트리와 미해결 기록만 둔다.
- **국가 데이터 백필·소급 생성·국가별 가격/수요 추정을 하지 않는다.** 기존 버전에 국가 행이 없으면
  그대로 없다.
- **국가 데이터가 없다고 S1 저장·기존 S2 권역 도출을 막지 않는다.** 정직한 결측/열화로 처리한다.
- **국내·국외를 하나의 매트릭스에 합치거나 "both" 옵션을 만들지 않는다.** 한 분석·버전은 하나의
  시장 지형만 가지며, 결합 리포트는 DEFERRED다(§12.2 DF-1, D-20 확정).
- **세계 총액을 국내로 환산하거나 국내 수치를 세계로 확대 추정하지 않는다.** 국내 실행에 국내 출처가
  없으면 세계로 조용히 폴백하지 않고 차단한다(§7.7). 국내 = KR은 `HOME_MARKET_ISO` 상수로 확정됐고
  (D-18), 별도 국가·지역 정의를 이번에 새로 만들지 않는다.
- **저장된 레거시 페이로드·정성 섹션을 소급 필터링·삭제·재작성하지 않는다.** 지형 없는 기존 분석은
  global 동작과 `legacy_default_global` 라벨로 읽는다(§7.12).
- **정성 섹션 범위 필터로 법률·시장 정의를 새로 판정하지 않는다.** 규칙은 섹션별 포함/제외 기준과
  기록이며(D-23–D-25 확정), 국가 간 분류체계·경쟁자 국적을 새로 정립하지 않는다.
- **국내 전용 리포트 화면·국내 거시모형·KRW 환산 파이프라인을 설계하지 않는다.** 범위 선택·배지·
  레거시 안내·섹션 배지·국내 단순화 성장 표시까지만 다루고, 커지면 후속 상세 설계로 분리한다
  (§7.14, §12.2 DF-2).
- **이 문서는 설계 문서 하나만 작성한다.** 설계 단계에서는 코드·테스트·설정·마이그레이션 파일·생성
  문서를 수정하지 않았고, 구현은 2026-12-15에 완료되었다(implemented — ADR-0217, 마이그레이션 0211–0217).

---

## 14. 구현 전 필수 보완 (F-1–F-12)

이 12건은 **구현 착수 전에 반드시 반영해야 하는 설계 요구**다(코드 변경이 아니다). 각 항목은 소유
파일·절과 수용 테스트를 명시하며, 본문 해당 절에도 같은 내용이 접혀 있다 — 본문과 이 목록이 서로
어긋나면 결함이다. 구현은 2026-12-15에 **완료**되었다. **2026-12-15 설계 개정(R-1–R-20)**으로 아래 F 항목 중
F-1·F-2·F-5·F-6·F-8·F-9·F-10의 계약이 갱신되었고(본문 반영), R-1–R-20의 나머지 요구는 본문 해당 절
(§2.2 (5), §3.1–3.5, §5.2.1, §6.3, §6.6, §7.1–7.11, §8.1–8.5, §9.0, §10)에 확정되어 있다.

| # | 보완 | 소유 파일 / 절 | 수용 테스트 |
|---|---|---|---|
| F-1 | **append-only 실패 상세 저장소** `market_sizing_run_failure`(`analysis_id` FK, `version_attempt = MAX(version_no)+1`, `route`, `code`, `detail_json`, `as_of`, 인덱스) — `audit_log`에는 metadata 열이 없고 `error_message`는 덮어써진다 | `db/migrations/0213_market_sizing_run_failure.sql`, `lib/market-sizing-pipeline.ts` · §8.2 | 차단형 게이트·seed/corrections 422가 각각 1행을 남기고, 같은 분석을 2회 재실행해도 이전 행이 보존된다(불변); preview는 0행 |
| F-2 | **`F ≠ P` 게이트 교착 해소** — 차단 여부를 출처 동일성으로 판정(합성 ∈ `P` → block, `F` → degraded + 라벨; **waiver는 선택·기록**, R-1) | `lib/market-sizing.ts`(`checkPrimarySourceCoherence`), `lib/market-sizing-pipeline.ts` · §2.2 (5)·§4.2 | `F ≠ P` 실패가 버전을 저장하고 `state="degraded"`·`degradation.code="segment_source_divergence"`; waiver 없이도 저장되며 waiver 기록 시에만 `waived` 표식; `F = P` 실패는 저장 차단; v13 11% vs 8% 케이스 |
| F-3 | **`market_geography`는 배치가 아니라 값/후보 단위** — 한 문서의 국가 라인은 국내 후보가 될 수 있고, **유도 총액×점유율은 크기 후보 금지** | `lib/market-sizing-pipeline.ts`(후보 등록·자격), `lib/market-sizing.ts` · §7.2·§3.2 H-P8 | 같은 출처의 `global` 총액과 `South Korea` 라인을 한 배치로 넣으면 국내 실행은 국가 라인을 채택하고 총액을 탈락시키며, `total×share` 유도 후보는 `skipped`에 남는다 |
| F-4 | **`CAGR_RANGE` carve-out** — 외부 세그먼트 출처가 발표한 CAGR은 차단 대신 `warnings[]`(`cagr_range_sourced`) 기록. **전역 상수는 넓히지 않는다** | `lib/market-sizing.ts`(`checkMatrixConsistency`) · §7.9 | 소싱된 극단 CAGR 셀은 저장되고 경고가 남으며, 합성·유도 셀은 기존 범위로 여전히 차단된다. 상수값은 불변 |
| F-5 | **커버리지 `complete` = 집합 커버리지 AND 발표 권역 총액 정합**(`tau_country_total`), 그 외는 `partial`; `coverage_pct`는 `registry_relative` 라벨 + `registry_version` 기록. GET country-data·초안 응답 공통 coverage 필드(R-18) | `lib/country-market-data.ts`, `lib/target-scope.ts` · §6.6 (b)3·§6.6 (a) | 집합만 덮고 합이 안 맞으면 `complete`가 아니라 `partial`; 응답에 `coverage_pct`+`coverage_basis="registry_relative"`+`registry_version`이 있다(GET과 초안 모두) |
| F-6 | **`target_scope` 검증 경로는 7종**(PUT·`parseTargetScopeJson`·`normalizeTargetScopeInput`·`writeTargetScope`·`readTargetScope`·`resolveTargetScopeForAxis`·FK 읽기 `db/repositories/entry-market.repository.ts`) — 단일 검증기가 모두 덮는다. 저장은 0151 테이블 + `target_scope_country`, `target_scope_json` 동결 폴백(R-4) | `lib/target-scope.ts`, `app/api/opportunities/[id]/target-scope/route.ts`, `db/repositories/entry-market.repository.ts` · §6.6 (a) | 같은 입력을 모든 경로에 넣어 같은 판정·같은 오류 코드; FK 읽기 경로가 축 밖 코드를 거절/표시; 허용 = 항상 axis ∪ legacy; regions=[]⇒countries≠[]; KR 충돌 규칙(R-16) |
| F-7 | **`md_country` 자유 텍스트 쓰기 구멍 폐쇄** — admin 마스터데이터 API에 ISO 3166-1 alpha-2 검증 | `app/api/admin/master-data/route.ts` · §6.4 | 존재하지 않는 코드·형식 위반 라벨이 400 `invalid_iso_code`로 거절되고 마스터에 새 행이 생기지 않는다 |
| F-8 | **네 번째 권역 라벨 출처 방지** — `REGIONS`(`market-sizing-pipeline.ts:273`), `PRIOR_REGION_LABELS_KO`(`region-prior.ts:88`), `REGION_LABEL`(`components/TargetScopeEditor.tsx` — 실제 경로, R-19) 폐기/재지정 | `lib/region-taxonomy.ts`(신규) + 세 파일 · §5.2 | 세 파일에 권역 라벨 리터럴 테이블이 남지 않고, 라벨은 레지스트리에서만 온다 |
| F-9 | **다리 레코드 형태 교체** — D-15의 2층(국가→`GEO_BUCKETS` 버킷, `AXIS_CODE_COVERAGE` 축→커버 버킷 + relation, `GEO_BRIDGE_VERSION`) + 버전별 해석(R-8). 기존 `{iso_code, s1_region_code, target_scope_region, source, version}` 폐기 | `lib/geo-bridge.ts`(신규), `lib/target-scope.ts` · §6.6 (a) | 11코드→축 매핑과 `contained_in` 포함관계가 표현되고, `overlap`은 `region_overlap_unresolved`, 미지 버킷은 `unknown_geo_bucket`로 거절된다 |
| F-10 | **`kr` → `KR` 명시 별칭 방출 + 테스트** — `toLowerCase()` 비교 의존 금지(R-19 문구 정정) | `app/api/opportunities/[id]/entry-market-derivation/draft/route.ts`(`deriveGrowthProposal`), `lib/target-scope.ts` · §7.4 | `kr` 입력이 `KR` 축 코드로 해석되고 응답 `aliases[]`에 `{from:"kr",to:"KR"}`가 실린다 |
| F-11 | **`national_uniform`이 합의를 위조하지 않게** — 바텀업·탑다운이 같은 `c_N`에서 나오면 "converged" 배지 억제 + `non_independent` 라벨 | `lib/market-sizing-pipeline.ts`, `components/stages/market/SizingGrowthTabs.tsx` · §7.9 | `national_uniform` 페이로드에서 두 CAGR이 같아도 수렴 배지가 없고 비교 라벨이 `non_independent`다 |
| F-12 | **미매핑 국가 라벨을 기존 운영 큐로** — `staging_unmapped`(`attempted_master_table='md_country'`) 적재. 리치 payload 테이블은 보조로 유지 | `lib/market-sizing-pipeline.ts`(정규화 실패 경로) · §6.4 | 미매핑 라벨 1건이 `staging_unmapped`와 `market_country_label_unresolved` 양쪽에서 조회된다 |

### 14.1 미결 후속 (구현 시 기록할 것)

- **흐름 콘솔(`app/web-next/app/flows`) — 현재 변경 불필요(확인함).** 콘솔의 데이터 원천은
  `process/flow.spec.yaml`의 **생성 프러젝션**(`lib/spec-activities.generated.ts` → `GET /api/flows`)이며,
  화면이 쓰는 필드는 단계 `id`·`name`·`applicableTracks`와 활동 `id`·`agent`·`skills`·`procedure`뿐이다
  (`lib/spec-activities.ts`의 `SpecStage`/`SpecActivity`). `inputs`/`outputs`는 콘솔에 렌더되지 않고,
  `market_geography`는 실행별 파라미터라 단계·활동·아티팩트 메타데이터가 아니다. 따라서 **이번 설계는
  flow.spec 변경도, 생성 문서(`docs/process-flow.md`) 수정도 요구하지 않는다**(`docs/process-flow.md`는
  `process/flow.spec.yaml`에서 생성되므로 손으로 편집하지 않는다). 구현 후 콘솔에서 S1 파라미터를
  보여주기로 하면 그때 flow.spec `inputs`에 항목을 더하고 **버전 범프 + 재생성**(`spec-activities.generated.ts`,
  `docs/process-flow.md`, `process-flow.test.ts` 패리티)을 한 변경 집합으로 처리한다.
- **ADR-0217 / DEC-20261214-09과 동기화**: 위 12건(F-1–F-12)이 구현되면 이 문서의 상태를
  `implemented`로 올리고 ADR-0217의 상태 줄과 README 인덱스 행을 함께 갱신한다.
