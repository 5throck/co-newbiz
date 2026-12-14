---
title: "권역 배분 prior — 앵커에 가장 가까운 출처 하나로 내려가고, 없으면 없다고 말한다(평균 없음)"
status: implemented
date: 2026-12-14
owner: quant-methodologist (설계), backend-engineer (추출·순위·하강·검증 순수 함수·파이프라인), frontend-engineer (권역 표 열·라벨·로케일), pm (dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/market-sizing.ts, app/web-next/lib/market-sizing-derivation.ts, app/web-next/components/stages/market/SizingCharts.tsx, app/web-next/components/stages/market/SizingMarketTabs.tsx, docs/designs/2026-12-12-s1-consistency-design.md, docs/designs/2026-12-11-anchor-source-dedup-design.md, docs/designs/2026-12-12-step3-4-reconciliation-design.md, docs/designs/2026-12-11-region-degeneracy-detection-design.md, docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md
spec: 2026-12-14-region-share-benchmark-prior-design
---

# 권역 배분 prior — 한 출처로 내려가거나, 없다고 말한다

> **Status**: **implemented** (PR #1158, 2026-12-14) — 구현 기록은 §13. 사용자 판정은 2026-12-14에 확정됐고
> (§12의 Q1–Q4 전부 제안 기본값으로 승인), 이 문서는 그 판정을 계산 가능한 규칙으로 옮긴 SSOT다.
>
> **사용자 판정 2026-12-14(최종)**: (1) 앵커에 **가장 가까운 출처**부터 내려가며 쓰고, 멀리 있는 출처는
> 아예 쓰지 않는다. (2) **출처 간 가중 평균은 금지** — 서로 다른 범위·시점·정의를 섞으면 가짜 정밀도와
> "합의된 것 같은 인상"이 만들어진다. (3) 예상되는 실패(어느 출처도 권역 분해를 주지 않음)는 **"찾지
> 못했다"고 말한다** — 날조도, 평균도, 균등 폴백도 없다. 이 문서는 그 셋을 계산 가능한 규칙으로 옮긴다.
>
> **전제**: step 3의 **균등 prior 폴백 제거**(`market-sizing-pipeline.ts:1345`–`1376`)가 먼저 착지한다.
> 이 설계는 그 수정 위에서 논다.
>
> **줄 번호 기준**: 2026-12-14 `origin/main`(`9b24206b`)의 코드를 직접 읽어 확인했다. 경로는 특별히
> 적지 않으면 `app/web-next/` 기준이다. 구현자는 인용된 **코드 형태**를 앵커로 쓰고 줄 번호는 보조로 쓴다.
>
> **검증 범위**: 인용한 코드는 직접 읽었다. 수치는 손으로 계산하지 않았다 — 예시 블록은 **형식 예시**이며
> 실제 산출값이 아니다. 테스트는 실행하지 않았다(설계 단계).

## 결론 (먼저)

지금 권역 가중치는 **외부 데이터를 값으로 쓰지 않는다.** step 3 프롬프트에 실리는 외부 자료는 전부
"참고 맥락 전용"으로 격리돼 있다 — 전방 수요 산업의 완료 값(`demandLine`), 보정 제약
(`calibrationConstraints`), 웹 발췌 2건(`allocRegionContext`, `:1330`–`1339`: *"가중치·믹스 값을 이
발췌에서 그대로 배정하지 말 것"*). 값의 유일한 입력은 모델의 산업 지식이다.

반면 step 2 앵커는 **이미 출처를 교차하고 있다**(`:1195`–`1301`): 중복 통합, 중앙값 대비 3배 이상치
기계 제외, 합의 평균. 문제는 그 출처들이 함께 말한 **지리 정보를 파이프라인이 담지 않는다**는 것이다
(`AnchorSource`, `market-sizing.ts:28`–`39`). 앵커는 "세계 시장 $42.5B"까지만 알고, 그 $42.5B가 어디에
있는지는 **다시 추측한다**.

이 설계는 그 증거를 회수하되, **섞지 않는다**: step 2 증거 풀을 계산 가능한 순위로 정렬하고, **가장
가까운 출처 하나**의 권역 분해를 prior로 쓴다. 그 출처가 분해를 주지 않으면 **다음 순위로 내려가고**,
조건을 통과하는 출처가 하나도 없으면 **"찾지 못했다"고 저장·표시한다** — 평균도, 균등 폴백도 없다.
모델은 그 한 출처의 숫자를 채택하거나, 이탈할 경우 이유·방향·크기를 %p로 말해야 한다.

| # | 항목 | 결정 | 한 줄 근거 |
|---|---|---|---|
| D1 | prior의 출처(캐리어) | **step 2 증거 풀 그 자체** — `AnchorSource`에 선택 필드 `regionSplit`을 더한다. 새 데이터셋·산업 프로파일 필드가 아니다 | prior와 앵커가 다른 증거면 독자는 "규모는 A, 지리는 B"라는 두 세계를 본다. 프로파일 값은 앵커 출처가 인정하지 않는 두 번째 데이터셋이다(§9) |
| D2 | 추출 경로 | 기존 발췌 추출 호출 **1회**(`:1200`)의 스키마에 `region_split`(6권역 %)·`region_split_basis`·`region_split_map`·`source_type`·`year`를 더한다. **새 검색 질의·새 LLM 호출 없음** | R7의 비용 상한(질의 수·호출 수)을 건드리지 않고 같은 발췌에서 더 읽는다. 순위 키가 여기서 나온다 |
| D3 | 후보 풀 | step 2 증거 풀(LLM 선험 최대 4건 ∪ 웹 추출 최대 3건), 즉 **중복 통합·이상치 제외 이전**의 전 출처. 풀 밖 출처는 후보가 아니다 | 풀이 유한하고 페이로드에 열거되므로 "찾지 못했다"가 검색량의 우연이 아니라 **재현 가능한 진술**이 된다 |
| D4 | 하드 제외(H1–H6) | 기준(basis)·지리 범위·시점 거리·풀 소속·자체 정합·정의 거리 중 하나라도 어긋나면 **순위 하향이 아니라 후보 제외**(§3.2) | "먼 출처는 쓰지 않는다"를 순위로 흉내내면 5순위의 나쁜 출처가 1순위로 승격된다. 자격은 순위가 아니다 |
| D5 | 순위 키(R1–R5) | R1 앵커 합의 집단 소속 → R2 시점 거리 → R3 정의 거리 → R4 공표 유형 → R5 동일성 순서(웹>LLM, 배열 순서, 라벨). **사전식(lexicographic)** | 5개 키 전부 저장된 필드에서 계산된다. 동점은 R5가 결정론적으로 끊는다 |
| D6 | 하강 | 정렬된 목록을 위에서부터 훑어 **처음 자격 통과한 하나를 채택하고 멈춘다.** 채택 출처·키 값·건너뛴 출처와 사유를 저장 | 검토자가 "왜 이 출처인가"를 재계산으로 확인할 수 있어야 한다. 멈춤이 없으면 사실상 평균으로 흐른다 |
| D7 | 평균 금지 | 출처 간 평균·가중 평균·중앙값 **전부 금지.** prior는 언제나 **명명된 한 출처**의 분해 | 사용자 판정 2026-12-14. 범위·시점·정의가 다른 출처의 평균은 합의의 인상을 만든다 |
| D8 | 동순위 불일치 | 같은 R1 계층의 자격 출처 2건 이상이 권역 15%p 초과로 어긋나면 **평균하지 않고** `conflict`로 표시: 양쪽 분해를 이름과 함께 저장·표시하고, R2–R5로 결정한 하나를 쓰되 **등급 상향 없음 + 사람 판정 대기 항목**을 남긴다. 실행은 계속된다 | 멈추면 흔한 상황(리포트 두 개가 지리에서 어긋남)이 S1 전체를 막는다. 대신 어느 것도 숨기지 않고 양쪽을 이름으로 보여주며, 사람이 사후에 판정할 자리를 남긴다(조용한 결정 금지) |
| D9 | 출처 없음 | 자격 통과 출처 0건이면 **명시적 결측 상태**: `state: "none"` + 실패한 키와 검색 범위를 저장·표시. 배분은 모델 단독 추정으로 **계속 진행**하되 `ungrounded` 라벨을 단다 | 대부분의 산업에서 출처는 권역 분해를 내지 않는다 — 이 조건에서 멈추면 S1이 사실상 쓰이지 못한다. 멈추는 것은 호출 실패(기존 결정 2)와 퇴화(D15)뿐이다 |
| D10 | 편차의 계산 주체 | **파이프라인이 기계 계산**: `Δ_r = model_r − prior_r`, `TV = ½Σ|Δ_r|`. 모델에게 편차 수치를 묻지 않는다 | 모델이 자기 편차를 적으면 산술 오류가 검증 없이 통과하고, 틀린 수치를 스스로 정당화할 여지가 생긴다 |
| D11 | 편차 임계 | 권역 `|Δ_r| > 10%p` → 그 권역 근거 필수. `TV > 15%p` → 실행 전체 요약 근거 1문장. prior 채택 판정은 `|Δ_r| ≤ 0.01%p` | 6권역 균등이 16.7%p이므로 10%p 이탈은 비중을 두 배로 만드는 구조적 주장이다. TV 15%p는 per-region 규칙이 허용하는 최대 이동(30%p)의 절반 — 넘으면 "조정"이 아니라 **다른 구조**다 |
| D12 | 근거 누락 | 재질의 **1회**(결손 권역 목록 첨부). 그래도 없으면 **값 유지** + `weightBasis: "model_unexplained"` + 화면 칩. **prior로 스냅하지 않는다** | 스냅은 수선이다(퇴화 설계의 "고치지 말고 표시한다"). 값은 "모델이 X라고 했다"와 "prior가 X다"를 뒤섞는다. 기존 `adjustment` 누락 표기(`:1388`)와 같은 규율 |
| D13 | 저장 | `anchor.sources[].regionSplit`(출처 단위 증거) + `anchor.regionPrior`(채택·건너뜀·불일치·편차) + `MatrixRegion.priorWeight/weightDeviationPp/weightBasis`. **추가 선택 필드만** — 스키마 파손·마이그레이션 없음 | 필드 **부재** = 규칙 이전 매트릭스(주장 없음), `state: "none"` = 규칙 이후 근거 없음. 구분하지 않으면 UI가 과거 매트릭스에 거짓 라벨을 붙인다 |
| D14 | 화면 | 권역 표에 **외부 prior(출처명) · 모델 추정 · 차이** 열, 표 머리에 근거 라벨과 기준·시점. prior를 그대로 쓴 값은 "인용"이지 우리 추정이 아니다(§6) | 폴백 라벨이 세운 규율 그대로: prior에서 온 수와 모델이 낸 수는 같은 종류가 아니다 |
| D15 | 퇴화 거부 | 모든 권역 가중치가 0.01%p 이내로 같고 + 권역 간 세그먼트 믹스가 동일하고 + prior가 없으면 **저장 거부**(실행 실패). 명명된 출처의 genuinely-equal 분해는 저장 가능 | 관측된 그 화면이 정확히 이 세 조건의 곱이다. 근거 없는 균등은 값이 아니라 결함이다(§7) |
| D16 | 등급·한계 | `selected`(불일치 없음) → 배분 섹션 `C-` → **`B-`**(R8 1계단 상승, 웹 스니펫 상한). `conflict`/`none` → `C-` 유지 + step 7 한계 문장 **기계 부착** | 근거가 붙은 층과 안 붙은 층이 같은 등급이면 등급이 아무것도 말하지 않는다 |
| D17 | 보정 경로 | 사람 보정은 `valueOrigin: "user"`, `priorWeight`·편차는 기록하되 **근거 게이트 없음**. 보정 미리보기에 prior 열을 함께 보여준다 | 사람의 판단은 `corrections[]`가 이미 감사 경로다. 게이트를 걸면 사람이 LLM보다 엄격해져 보정이 막힌다 |

---

## 1. 문제

### 1.1 사용자가 본 것

실제 S1 화면(기회 `01M9CQ8PMNF9DRGS8D7AD036C7`, 분석 `01M9A0YCYACW14794BPY9VCJTG` v11)의 실측:

- 권역 가중치 6개가 **16.67 / 16.66** — 100 ÷ 6.
- 세그먼트 믹스가 **6개 권역 모두 21 / 13 / 42 / 24** — 바이트 단위로 동일.

진단(코드로 확인): step 3 응답이 사용 불가일 때 파이프라인이 **균등 prior를 제조**했다
(`:1345`–`1376`). 제거 수정이 진행 중이다.

이어진 사용자 질문 — **"그 초기 가중치는 외부 데이터를 조금이라도 참조하는가?"** 코드의 답은 **아니오**다.

### 1.2 왜 결함인가

- **16.7%는 추정이 아니라 산술이다.** 권역이 6개면 어떤 산업이든 같은 숫자가 나온다. 값은 산업에 대해
  아무 정보도 담지 않는데 화면은 "LLM 추정 가중치"로 표시한다 — 값과 라벨이 다른 출처를 가리킨다.
- **앵커는 교차하는데 그 지리는 버려진다.** step 2는 출처를 통합·제외·평균해 총액을 만든다. 그 출처들이
  "북미 31%, 중국 24%"라고 함께 말했다면 그것은 **이미 파이프라인 안에 있는 증거**인데, step 3은 그
  증거를 보지 못한 채 처음부터 다시 추측한다.
- **그러나 섞어서 되살리면 더 나빠진다.** 범위·시점·정의가 다른 출처의 권역 비중을 평균하면, 서로 다른
  시장의 지리를 더해 놓고 "합의된 prior"라고 부르게 된다. 사용자 판정 2026-12-14가 이것을 금지했다.
  정직한 선택은 **한 출처를 이름으로 지목하거나, 없다고 말하는 것**이다.

### 1.3 무엇이 바뀌고 무엇이 안 바뀌는가

- 바뀐다: step 2 추출 스키마(선택 필드 5개), step 3 프롬프트(한 출처 prior 블록 + 이탈 규칙), 저장
  매트릭스(추가 블록), 권역 표(열 3개), 배분 섹션 등급·한계 문장, 저장 거부 규칙 1개.
- 안 바뀐다: 앵커 총액의 추정량, 중복 통합·이상치 제외, step 3/4 단일 사슬, 셀 유도 공식, 저장 전 정합
  점검 6종, 보정 재유도 경로, 검색 질의 수·LLM 호출 수.

## 2. 현재 코드 확인

### 2.1 step 3은 외부 데이터를 값으로 쓰지 않는다

| 사실 | 위치 |
|---|---|
| 균등 가중치·균등 믹스 상수 | `market-sizing-pipeline.ts:1347`–`1348` |
| 무효 가중치·믹스를 균등값으로 대체하고 `weightFallback`/`mixFallback`에 기록 | `:1354`–`1391` |
| `adjustment` 누락 문구 "근거 미제공 — LLM 추정 가중치…" | `:1388` |
| 전 권역 0 가중치면 실행 중단 | `:1397` (`assertUsableWeights`, `:444`) |
| 권역 배분 발췌 — "참고 맥락 전용", 값 배정 금지 | `:1326`–`1339` |

`:1339`의 지시문: *"권역별 값은 아래 수요·보정 제약과 산업 지식으로 추정하세요"*. 외부 자료는 판단의
배경일 뿐 숫자에 닿지 않는다.

### 2.2 step 2는 교차하지만 지리 정보를 담지 않는다

| 사실 | 위치 |
|---|---|
| 앵커 발췌 3개 질의 + 추출 호출 1회(`size_b`, `year`만) | `:1195`–`1203` |
| LLM 선험 출처 최대 4건 | `:1204`–`:1216` |
| 웹 접지 출처 최대 3건 가산 | `:1231`–`:1240` |
| 동일 소스 중복 통합(`isRetiredSource` 원시: label+url) | `:1243`–`:1272` |
| 중앙값 대비 3배 초과 자동 제외 | `:1276`–`:1293` |
| 합의 소스 평균 = `anchorTotal` | `:1295`–`:1301` |
| 합의 2건 미만이면 "실질 단일 소스 — 교차 아님" 라벨 | `:1306`–`:1311` |
| `AnchorSource` — `label/estimate/status/note/methodology?/sourceUrl?/asOf?` | `market-sizing.ts:28`–`39` |
| `MatrixRegion` — `weight/mix/adjustment/valueOrigin?/degenerateWith?` | `market-sizing.ts:86`–`102` |
| 저장 앵커 — `{ sources, total, externalReferenceMatch? }` | `market-sizing.ts:363` |
| 발췌 검증은 `numericFields`만 받는다(구조화 필드 자리 없음) | `:608`–`:648` |
| 권역 표 열 — 권역·가중치·세그먼트·2026·주요 조정 | `SizingCharts.tsx:200`–`236` |
| 배분 섹션 등급 고정 `C-` | `:2213` |
| step 7 한계 목록(LLM 4~6개, 폴백 2문장) | `:2169`–`2181` |

`AnchorSource`에 권역 필드가 없다는 사실이 출발점이다. 출처는 총액만 말하고, 그 총액의 지리는 어디에도
남지 않는다.

## 3. 순위와 하강

### 3.1 후보 풀 (D3)

```
pool = anchorSources (dedup·이상치 제외 이전 전체)
     = LLM 선험 sources(≤4) ∪ 웹 추출 items(≤3)
```

풀 밖 출처(예: step 3의 `allocExcerpts`가 찾아온 다른 페이지)는 **후보가 아니다**. 그 페이지들은 총액을
주지 않아 자체 정합을 검증할 수 없고, 앵커와 다른 시점·정의일 수 있다. prior가 앵커에 "연결"된다는 것은
**같은 증거 풀에서 나온다**는 뜻이다.

### 3.2 하드 제외 (D4) — 자격이지 순위가 아니다

| # | 하드 키 | 조건 | 제외 사유 표기 |
|---|---|---|---|
| H1 | 기준(unit/basis) | `region_split_basis === "revenue"`가 아니다(물량·대수 기반). 앵커는 USD 매출 규모다 | `unit_mismatch` |
| H2 | 지리 범위 | 6권역 전체를 덮지 않는다(부분 우주·권역 집계). **합 100 ± 3.0%p**를 만족해야 한다 | `partial_universe` |
| H3 | 시점 거리 | `|year_split − year_anchor| > 2` | `period_far` |
| H4 | 풀 소속 | step 2 증거 풀에 없다 | `outside_pool` |
| H5 | 자체 정합 | 합 검증 또는 자체 총액 대조 실패(§3.3) | `self_inconsistent` |
| H6 | 정의 거리 | `|estimate − anchorTotal| / anchorTotal > 0.50` — 자기 총액이 앵커와 50% 넘게 다르면 다른 시장을 말한다 | `definition_far` |

- H2의 3.0%p는 **6 × 0.5%p**다. 정수 %로 공표된 출처의 최악 반올림이다. 이보다 크면 전사 오류거나
  부분 우주다.
- H6의 50%는 앵커 산출과 무관한 **자격** 임계다. 앵커의 합의 집단에서 이미 3배 규칙으로 걸러진 출처가
  있다면(=`status: "excluded"`) H6을 통과해도 R1에서 최하위가 된다 — 제외와 하향을 구분해서 쓴다.
- **H6 판정은 후보별로 저장**한다(`definitionGapPct`). 검토자가 "왜 1순위가 아닌가"를 재계산할 수 있다.

### 3.3 자체 정합 (H5의 내용)

1. **합 검증**: `|Σ_r split_r − 100| ≤ 3.0`%p.
2. **자체 총액 대조**(출처가 지역 $B를 함께 준 경우): `|Σ_r splitB_r − estimate| ≤ max(0.005 ×
   estimate, 0.01 × 6)`. 0.5%는 출처 반올림·환산 여유, 하한은 작은 시장의 격자 오차다. **%만 준 출처는
   이 검증이 불가능하므로 `check: "sum_only"`로 저장**한다 — 통과한 것처럼 적지 않는다.
3. **매핑**: 원문 라벨이 6권역 코드로 해석돼야 하고 그 해석을 `regionSplitMap`에 남긴다(예:
   `"NA=북미, Greater China=중국, EMEA=중동·아프리카"`). 해석 불가·권역 누락이면 H2로 제외.

### 3.4 순위 키 (D5) — 사전식, 전부 저장 필드에서 계산

| 순위 | 키 | 값 | 정렬 | 근거 |
|---|---|---|---|---|
| R1 | **앵커 합의 집단 소속** | `consensus`(0) / `dedup_loser`(1) / `outlier_excluded`(2) | 오름차순 | 앵커에 가장 가까운 출처란 **바로 그 앵커의 총액을 구성한 출처**다. 총액이 이상치로 제외된 출처의 분해는 우리 시장의 분해가 아니다 |
| R2 | **시점 거리** | `|year_split − year_anchor|` | 오름차순 | H3이 2년으로 자르므로 남는 차이는 0~2년. 같은 해가 우선 |
| R3 | **정의 거리** | `|estimate − anchorTotal| / anchorTotal` (4dp) | 오름차순 | H6을 통과한 범위 안에서도, 총액이 앵커에 가까운 출처의 분해가 우리 총액의 분해에 가깝다 |
| R4 | **공표 유형** | `company_filing`(0) `trade_association`(1) `commissioned_research`(2) `trade_press`(3) `generic_web`(4) `llm_prior`(5) | 오름차순 | 1차 공시·협회 통계는 발행처 표와 대조 가능하고, 언론 요약은 2차이며, LLM 선험은 발행처가 없다 |
| R5 | **동일성 순서** | 웹 접지(0)/LLM 선험(1) → 앵커 배열 순서 → 라벨 | 오름차순 | 완전 동점을 결정론적으로 끊는다. 기존 dedup 우선순위(`:1267`–`:1271`)와 같은 규칙을 재사용한다 |

### 3.5 하강 (D6)

```
candidates = pool.filter(자격 통과 H1–H6)
sorted     = candidates.sort(R1, R2, R3, R4, R5)
selected   = sorted[0]                    // 처음 하나를 채택하고 멈춘다
```

- **멈춤이 규칙이다.** 후보를 모두 모아 요약하지 않는다 — 요약하고 싶어지는 순간이 평균이 시작되는
  지점이다.
- 저장에는 `selected`뿐 아니라 **`skipped[]`**(각 후보의 라벨·키 값·사유: `no_split` /
  `h_excluded:<H*>` / `outranked`)를 남긴다. 검토자는 "왜 이 출처인가"를 §7에서 재계산한다.
- 후보 풀이 비면 D9(출처 없음)다.

### 3.6 동순위 불일치 (D8)

- **판정**: `selected`와 **같은 R1 값을 가진 다른 자격 후보** 중, 어느 권역이든
  `|split_A − split_B| > 15`%p인 것이 있으면 `state: "conflict"`.
- **행동**: 평균하지 않는다. R2–R5로 결정한 `selected`를 그대로 쓰고, **양쪽 분해를 이름·URL과 함께**
  저장·표시한다. `state: "conflict"`, `conflictWith: [{label, url, share, rankKeys}]`.
- **결과**: 배분 섹션 등급 상승 없음(D16), 한계 문장 1개, `pendingInputs`에 "권역 prior 불일치 — 사람
  판정" 항목, 화면 칩 `복수 근거 불일치`. 실행은 계속된다.
- **왜 멈추지 않는가**: 지리에서 두 리포트가 어긋나는 것은 흔한 정상 상태다. 멈추면 S1 전체가 그 사건에
  묶이고, 더 나쁘게는 **모델 배분 자체가 사라져** 독자는 아무것도 보지 못한다. 계속하되 양쪽을 이름으로
  보여주고 사람 판정 자리를 남기면 조용한 결정이 없다. "멈춤"은 호출 실패(기존 결정 2)와 퇴화(D15)의
  몫이다.

### 3.7 출처 없음 (D9)

`state: "none"`이며, 다음을 **모두** 저장한다:

```jsonc
{ "state": "none",
  "reason": "no_qualifying_source",
  "pool": { "evidenceSources": 5, "withSplit": 2, "admissible": 0 },
  "searchedKeys": ["region_split", "year", "source_type"],
  "skipped": [ { "label": "…", "reason": "h_excluded:period_far", "year": 2022 },
               { "label": "…", "reason": "h_excluded:unit_mismatch", "basis": "volume" } ],
  "asOf": "2026-12-14" }
```

- **화면 문구**(ko): `권역 분해를 제공한 출처를 찾지 못했습니다 — step 2 시장규모 출처 {n}건 중 {m}건이
  권역 분해를 제시했으나 자격 조건(기준·범위·시점)을 통과하지 못했습니다. 이 배분은 외부 벤치마크와
  대조되지 않은 모델 추정입니다.`
- **화면 문구**(en): `No source near the anchor carried a usable regional split — {m} of {n} market-size
  sources published a split, but none passed the admissibility keys (basis, coverage, period). These
  shares are a model estimate with no external benchmark.`
- **모델 단독 배분은 저장할 수 있다** — 라벨을 단 조건에서. 근거: (1) 대부분 산업의 출처가 권역 분해를
  내지 않으므로 이 조건에서 멈추면 파이프라인이 사실상 쓰이지 못한다, (2) 라벨이 붙은 모델 추정은
  결정 지원 정보이고, 무엇을 찾았고 무엇이 실패했는지가 함께 저장돼 오독의 여지가 없다, (3) 관측된
  결함(균등 제조)은 D15가 따로 막는다.

## 4. 데이터 모델

### 4.1 계약 확장 (추가 선택 필드만)

```jsonc
// AnchorSource (market-sizing.ts:28) — 추가 6개, 전부 선택
{
  "label": "SIA …", "estimate": 42.5, "status": "consensus", "note": "…",
  "sourceUrl": "https://…", "asOf": "2026-12-14",
  "sourceType": "trade_association",            // company_filing | trade_association | commissioned_research | trade_press | generic_web | llm_prior
  "year": 2026,
  "regionSplit": { "china": 24, "apac_ex_china": 18, "north_america": 31,
                   "europe": 17, "mea": 6, "latam_row": 4 },
  "regionSplitBasis": "revenue",                // revenue 만 자격(H1)
  "regionSplitMap": "NA=북미, Greater China=중국, EMEA=중동·아프리카",
  "regionSplitCheck": "passed"                  // passed | sum_only | rejected:<사유>
}
```

```jsonc
// SizingMatrix.anchor (market-sizing.ts:363) — 추가 1개, 선택
"regionPrior": {
  "state": "selected",                          // selected | conflict | none
  "selected": {
    "label": "SIA …", "url": "https://…", "estimate": 42.5, "year": 2026,
    "share": { "china": 24, "north_america": 31, … },   // 그 출처의 분해 원문값 그대로
    "rankKeys": { "consensusTier": 0, "periodDistance": 0,
                  "definitionGapPct": 0.021, "publicationTier": 1, "identityOrder": 2 },
    "checks": { "sumOk": true, "ownTotalOk": true, "ownTotalGapPct": 0.11,
                "coverage": "global" }
  },
  "conflictWith": [],                           // state=conflict 일 때만 채워진다
  "skipped": [ { "label": "…", "rankKeys": {…}, "reason": "no_split" },
               { "label": "…", "reason": "h_excluded:period_far" } ],
  "pool": { "evidenceSources": 5, "withSplit": 2, "admissible": 1 },
  "thresholds": { "perRegionPp": 10, "totalVariationPp": 15,
                  "conflictPp": 15, "periodYears": 2, "definitionGapPct": 0.5 },
  "deviation": {
    "totalVariationPp": 3.2, "maxPp": 2.0,
    "regionsOverThreshold": [], "overallReason": null
  },
  "asOf": "2026-12-14"
}
```

```jsonc
// MatrixRegion (market-sizing.ts:86) — 추가 4개, 전부 선택
{
  "code": "north_america", "label": "북미", "weight": 30.5, "mix": { … },
  "priorWeight": 31,                 // prior가 없으면 필드 자체가 없다
  "weightDeviationPp": -0.5,         // round3(model − prior)
  "weightBasis": "prior",            // prior | model | model_unexplained | ungrounded
  "weightAdjustmentReason": "…"      // 근거 필수 조건에서만
}
```

`weightBasis`는 **기계 판정**이다: `|Δ| ≤ 0.01` → `prior`, 임계 초과·근거 있음 → `model`, 임계 초과·
근거 없음 → `model_unexplained`, prior 없음 → `ungrounded`. 모델에게 종류를 묻지 않는다 — 모델은
prior를 되읊는 것과 추정을 구분해 보고할 인센티브가 있다.

### 4.2 왜 별도 테이블이 아닌가

매트릭스 페이로드(`market_sizing_version.payload`)가 이미 버전 불변 스냅샷이다(ADR-0005). prior는 **그
버전이 무엇을 근거로 삼았는지**의 일부이므로 스냅샷과 함께 가야 한다. 별도 테이블에 두면 버전과 prior의
짝이 시간이 지나 어긋난다 — `value-chain-link` 폐기/대체 설계가 세운 규율과 같은 이유다.

## 5. 프롬프트와 검증

### 5.1 prior가 있을 때 (step 3 프롬프트, `allocRegionContext` **앞**)

발췌는 배경이고 prior는 **제약**이므로 제약이 먼저 온다.

```
[권역 점유율 외부 prior — 앵커에 가장 가까운 출처 1건]
출처: {출처명} ({year}) · 기준: 매출 · step 2 시장규모 앵커(${anchorTotal}B)에 가장 가까운 출처입니다.
- 중국 24%  · 아시아(중국 제외) 18% · 북미 31% · 유럽 17% · 중동·아프리카 6% · 중남미/기타 4%  (합계 100)

규칙:
1) 각 권역의 weight는 이 출처의 값을 채택하거나, 채택하지 않을 경우 adjustment에 **이유·방향·크기(%p)**를
   쓰세요. 이유 없는 이탈은 저장되지 않습니다.
2) **이 값은 한 출처의 값입니다.** 다른 출처·발췌·당신의 기억과 섞어 평균하지 마세요. 여러 출처의 권역
   비중을 평균해 새 prior를 만들지 마세요.
3) 아래 숫자에 없는 권역 값을 만들지 마세요. prior가 제시되지 않은 실행에서 prior를 발명하지 마세요 —
   "prior 없음"이 사실입니다.
4) 이 prior를 발췌에서 다시 읽지 마세요. 발췌에서 가중치·믹스 값을 배정하는 것은 계속 금지입니다
   (가짜 정밀도 방지).
5) 특정 권역이 prior 대비 10%p를 넘게 벗어나면 그 근거가 필요합니다. 근거가 없으면 prior를 그대로
   쓰세요 — 근거 없는 숫자보다 인용이 정직합니다.
6) 화면에는 이 출처 이름, 당신의 추정, 차이가 함께 표시됩니다. prior를 채택한 값은 "인용"으로, 조정한
   값만 "모델 추정"으로 보입니다.
```

- JSON 계약은 오늘과 같다(`regions[].{code,weight,mix,adjustment}`) — 필드를 늘리지 않는다. 편차·
  `weightBasis`는 **파이프라인이 계산**한다(D10).
- `state: "conflict"`면 같은 블록에 **두 번째 출처와 그 분해**를 병기하고 한 줄을 더한다:
  *"두 출처가 어긋납니다. 평균하지 말고 하나를 선택하고, 어느 쪽을 따랐는지 adjustment에 밝히세요."*

### 5.2 prior가 없을 때 (`state: "none"`)

블록 대신 다음 문장을 넣는다:

```
[권역 prior 없음] 이 실행의 시장규모 출처 중 권역 분해를 제시했고 자격 조건(기준·범위·시점)을 통과한
출처가 없습니다. prior를 만들어 말하지 마세요 — 당신의 권역 비중은 외부 벤치마크와 대조되지 않은
추정이며, 화면에도 그렇게 표시됩니다.
```

블록을 조용히 생략하지 않는 이유: 모델은 prior가 있을 것이라 가정해 그럴듯한 숫자를 만들고, 독자는
그것을 대조된 값으로 오독한다. **없는 것은 없다고 말한다.**

### 5.3 검증 순서

| # | 검증 | 위반 시 |
|---|---|---|
| V1 | 출처 분해 유효성(§3.3) | 그 출처 분해 폐기, `rejected:<사유>` |
| V2 | 자격(H1–H6) + 순위 + 하강(§3.2–3.5) | 후보 없음 → V5 |
| V3 | 편차 계산 `Δ_r`·`TV`(D10) | (계산은 실패하지 않는다) |
| V4 | 근거 완전성(§5.4) | 1회 재질의 → 없으면 `model_unexplained` |
| V5 | 출처 없음 상태 저장(§3.7) | 배분은 계속, `ungrounded` 라벨 |
| V6 | 퇴화 거부(D15) | **저장 거부**, 실행 실패 |

### 5.4 근거의 실질 하한 (V4)

날조를 막는 **결정론** 규칙이다. 하나라도 걸리면 근거 없음으로 판정한다:

- 트림 후 **12자 미만**.
- 자리표시자 정지목록(대소문자·공백 정규화 후): `"LLM 추정"`, `"산업 지식"`, `"추정"`, `"없음"`,
  `"—"`, `"N/A"`, `"근거 없음"`.
- 임계 초과 편차인데 **크기(%p 숫자)나 방향(상향·하향·축소·확대) 표지가 없는** 문장.

이 하한은 품질 심사가 아니라 **최소 형식**이다. 통과했다고 옳다는 주장은 하지 않는다(그 판단은 2선
감사와 사람의 몫).

재질의는 **1회**다: 결손 권역 목록을 덧붙여 step 3 호출을 한 번 다시 발행하고, 두 번째도 결손이면
라벨로 확정한다. 무한 재시도는 비용 상한(R7)을 깨고 반복해도 근거가 생기지 않는다.

## 6. 화면

### 6.1 권역 표 (`SizingCharts.tsx:200`–`236`)

열 순서: **권역 · 외부 prior · 모델 추정 · 차이 · 세그먼트… · 2026($B) · 주요 조정**

- prior 열 헤더에 **출처 이름**을 넣는다: `외부 prior (SIA 2026)` / `External prior (SIA 2026)`.
  이름 없는 prior 열은 "업계 평균"으로 읽힌다 — 그 인상이 이 설계가 없애려는 것이다.
- prior가 없으면 **칸 자체를 렌더하지 않는다**(빈 열은 0으로 읽힌다).
- `차이` 열: `−0.5%p` / `+12.4%p`. 색이 아니라 **부호와 숫자**로 말한다.
- 권역 라벨 옆 칩: `근거 미제시`(model_unexplained). 기존 `폴백 값`·`동일 값 퇴화` 칩과 같은 자리·같은
  규율(숫자 셀은 건드리지 않는다).

### 6.2 표 머리 라벨 (상태별)

| 상태 | ko | en |
|---|---|---|
| `selected` | `외부 prior: {출처명} ({year}) 1건 — 앵커에 가장 가까운 출처` | `External prior: {source} ({year}) — the source closest to the anchor` |
| `conflict` | `복수 근거 불일치 — {A}와 {B}가 권역에서 {n}%p 어긋남. {A}를 채택했고 사람 판정 대기` | `Sources in conflict — {A} and {B} differ by {n}pp; {A} used, pending human adjudication` |
| `none` | `권역 분해를 제공한 출처를 찾지 못했습니다 — 이 배분은 외부 벤치마크와 대조되지 않은 모델 추정입니다` | `No source carried a usable regional split — these shares are a model estimate with no external benchmark` |

### 6.3 인용과 추정의 구분 (핵심 문장, 양 로케일)

> ko: `prior를 그대로 쓴 권역의 값은 우리 추정이 아니라 {출처명}의 인용입니다. 조정이 있는 권역만 모델 추정입니다.`
>
> en: `Where a region follows the prior, the figure is quoted from {source} — not estimated by us. Only adjusted regions are model estimates.`

### 6.4 요약·한계·등급

- step 3 요약(기존 기계 절 뒤에 부착, `:1425`–`1436` 문형 유지):
  - `selected`: `권역 prior: {출처명} ({year}) 1건 · 최대 편차 {x}%p · 총 변동 {y}%p · 조정 권역 {k}개`
  - `conflict`: `권역 prior 불일치 — {A}/{B} 권역 {n}%p 차이, {A} 채택(사람 판정 대기)`
  - `none`: `권역 prior 없음 — 자격 통과 출처 0건(분해 제시 {m}/{n}건)`
- `limitations[]`에 기계 문장 1개(`:2178` 뒤): `none`이면 *"권역 배분은 외부 벤치마크와 대조되지 않았다
  — 앵커 출처 중 권역 분해를 제공하고 자격을 통과한 출처가 없다"*, `conflict`면 *"권역 prior가 출처 간
  {n}%p 어긋난다 — 한 출처를 채택했고 사람 판정이 필요하다"*.
- `sectionConfidence` "권역·세그먼트 배분": `selected`(불일치 없음) → `B-`(`웹 검색 {n}건 권역 분해 기반
  — 원문 확인 전`), 그 외 → `C-` 유지.

## 7. 2선 감사 — 나중에 이 배분을 어떻게 재구성하는가

검토자가 저장된 버전 하나로 **재계산**할 수 있어야 한다. 필요한 것은 전부 페이로드에 있다(새 테이블 없음).

1. **어느 출처였나**: `regionPrior.selected`의 `label`/`url`/`year`/`share` — `anchor.sources[]`의 동일
   항목(`label`+`url`)을 가리킨다.
2. **왜 그 출처인가**: `selected.rankKeys`로 R1–R5를 재계산. `skipped[]`의 각 항목이 정말 더 나쁜 키
   값을 갖는지 대조한다(하드 제외는 사유 코드가 붙어 있다).
3. **그 출처가 자격이 있었나**: `regionSplitCheck`, `regionSplitMap`, `checks.sumOk`/`ownTotalOk`/
   `ownTotalGapPct`, 그리고 `definitionGapPct ≤ 0.5`.
4. **평균이 섞이지 않았나**: `share`가 **한 출처의 원문값**인지 확인 — `skipped[]`에 다른 분해가 있고
   `share`가 그 평균이 아니어야 한다. (설계상 평균 경로가 없으므로 이 확인은 재계산으로 성립한다.)
5. **편차가 맞나**: `regions[].weight − regions[].priorWeight`로 `weightDeviationPp`를, 절댓값 절반합으로
   `deviation.totalVariationPp`를 재계산.
6. **근거가 붙었나**: 임계 초과 권역의 `weightAdjustmentReason` 존재 여부, 없으면 `model_unexplained`.

세 상태를 감사자가 구분할 수 있어야 한다: **필드 부재**(규칙 이전 버전 — 검사 대상 아님),
**`state: "none"`**(규칙 이후, 대조 불가가 감사 결과), **`selected`/`conflict`**(재계산 가능).

한 줄 감사 문장(예): *"v11은 앵커 합의 출처 SIA(2026)의 권역 분해를 prior로 썼고, 북미만 +12.4%p
이탈했으며 근거가 저장돼 있다. 나머지 5개 권역은 인용이다. WSTS(2024)는 시점 거리로 제외됐다."*

## 8. 테스트 계획

| # | 테스트 | 파일 | 고정하는 것 |
|---|---|---|---|
| T1 | `normalizeRegionSplit` — 6권역 합 100 통과, 정수·1dp 혼용 | `tests/unit/s1-region-prior.test.ts` (신규) | §3.3-1 |
| T2 | 합 100에서 3.0%p 초과 → 분해 폐기·사유 저장 | 〃 | §3.3-1 |
| T3 | 자체 총액 대조 실패 폐기, `%만 준` 출처는 `sum_only` | 〃 | §3.3-2, "통과한 척 금지" |
| T4 | 매핑 불가·부분 우주 분해 폐기(총액 기여는 유지) | 〃 | H2, H4 |
| T5 | H1·H3·H6 각각 단독으로 후보 제외 | 〃 | §3.2 |
| T6 | R1–R5 각각이 동점을 끊는다(키별 1케이스, 5건) | 〃 | §3.4 |
| T7 | 하강이 **첫 자격 후보에서 멈춘다** — 2순위에 더 좋은 분해가 있어도 1순위를 쓴다 | 〃 | D6 |
| T8 | 동일 풀 → 동일 선택(결정론, R5 최종 타이브레이크) | 〃 | D5, D6 |
| T9 | `criteria`상 같은 R1 계층 15%p 초과 → `conflict` + 양쪽 저장 + 선택 유지 | 〃 | D8 |
| T10 | 후보 0건 → `state:"none"` + pool 카운트 + skipped 사유 | 〃 | D9 |
| T11 | `Δ`·`TV` 기계 계산, 모델이 준 편차는 무시 | 〃 | D10 |
| T12 | 근거 하한 3규칙(길이·정지목록·크기/방향) | 〃 | §5.4 |
| T13 | D15 거부 3조건 동시 / 명명 출처의 genuinely-equal 분해는 통과 | 〃 | D15 |
| T14 | 프롬프트에 출처명·연도·분해·금지 6문장이 실린다 | `tests/unit/market-sizing-web-grounding.test.ts` 확장 | §5.1 |
| T15 | `none` 경로: 블록 없음 + "prior 없음" 문장 + `state:"none"` 저장 | 〃 | §5.2 |
| T16 | 저장값 존재 + `checkMatrixConsistency` **불변** | `tests/unit/sizing-matrix-guard.test.ts` 확장 | §4, §10 |
| T17 | 렌더: prior 열 미렌더(none), `model_unexplained` 칩, 라벨 3종 | `tests/unit/sizing-correction-preview-render.test.ts` 계열 + 신규 | §6 |
| T18 | ko/en 로케일 키 패리티(신규 키 전부) | 기존 i18n 감사 | §6 |

## 9. 데이터 큐레이션 — 별도 작업, 정직하게 분리

### 9.1 산업 프로파일에 필드를 넣지 않는 이유 (브리프 변경 기록)

원 브리프의 후보 캐리어는 `industry-profiles/*.yaml`의 새 섹션이었다. **사용자 판정으로 폐기**한다:

- 프로파일은 `source`/`verified_on`/`maintainer`를 가진 **작성 지식**이고, `verified_on`은 사람이 원문을
  확인한 날짜다(`industry-profiles/_schema.yaml:30`–`35`). 대체로 **정적 벤치마크**다.
- 이 설계가 필요한 것은 **이번 실행의 앵커를 구성한 출처**의 지리 정보다. 프로파일 값은 앵커 출처가
  인정하지 않는 두 번째 데이터셋이고, 둘이 어긋나면 어느 쪽이 prior인지 말할 수 없다 — 사용자가 지적한
  "앵커에 연결되지 않은 표"가 그대로 재현된다.
- 결과: **13개 프로파일은 이 필드를 받지 않는다.** 프로파일 시스템은 오늘 그대로다.

### 9.2 대신 무엇을 준비하는가

산출물은 데이터 표가 아니라 **추출·판정 품질**이다. 산업별로 "이 산업의 앵커 출처가 전 세계 총액과
권역 분해를 **함께, 같은 연도에, 같은 정의로** 공표하는가"를 확인하고, 그렇다면 §4.1 스키마가 충실히
뽑는지 검증한다.

| 순위 | 산업(프로파일) | 후보 출처 계열 | 왜 먼저인가 |
|---|---|---|---|
| 1 | 반도체 (KSIC261) | WSTS·SIA 월간 청구(billings) 권역 분해 | 총액과 권역을 같은 발표에서, 매출 기준으로 낸다 — 이상적 경우 |
| 2 | 이차전지 (KSIC282) | SNE Research·BNEF 지역별 수요 | 총액·지역 점유율을 함께 공표 |
| 3 | 건설기계 (KSIC29241) | Off-Highway Research 지역별 판매 | 지역 분해가 표준 산출물(다만 물량 기준이면 H1로 제외된다) |
| 4 | 조선 (KSIC31111) | Clarksons 지역별 발주 | 발주·인도 통계가 지역 축을 갖는다 |
| 5 | 재생에너지 (KSIC35114) | IEA·IRENA 지역별 설비 | 국가·권역 집계가 기본 |
| 6 | 산업용 로봇 (KSIC29280) | IFR 지역별 설치 대수 | 연차 보고서 지역 분해(대수 기준이면 H1 검토 필요) |

각 산업의 작업: (1) 앵커 검색 질의가 그 발표를 실제로 가져오는지, (2) 추출이 `region_split`과 `source_type`
·`year`를 뽑는지, (3) H1–H6 통과율, (4) 통과율 기록. **통과율이 낮은 산업에서 `none`이 정상 상태**임을
받아들인다 — 억지로 prior를 만들지 않는다.

### 9.3 그동안 시스템이 하는 일

**`none` 라벨**(§3.7·§6.2·§6.4). 배분은 오늘처럼 LLM 추정으로 산출·저장되고, 화면·요약·한계·등급이 그
사실을 말한다. **실행은 계속된다** — 멈추는 것은 호출 실패(기존 결정 2)와 퇴화(D15)뿐이다.

## 10. 바뀌지 않는 것

- **앵커 총액 추정량**: 합의 평균, 중복 통합, 중앙값 3배 이상치 제외, 단일 소스 라벨. prior는 앵커를
  바꾸지 않는다 — 앵커의 **부산물**(출처의 지리)을 읽는다.
- **step 3/4 단일 사슬**: 가중치×믹스 → 셀 유도, step 4는 CAGR·밴드만. prior는 가중치의 **입력 제약**이고
  유도 공식은 그대로다.
- **저장 전 정합 점검 6종**(`checkMatrixConsistency`) — 새 코드를 추가하지 않는다. `regionPrior`는 점검
  대상이 아니다(파생 블록이며, 게이트를 늘리면 레거시 매트릭스가 경고를 쏟는다).
- **보정의 재유도 경로**: 서버가 입력에서 전부 다시 계산. `priorWeight`는 표시용 참조값으로 남는다(D17).
- **검색 질의 수·LLM 호출 수**: 늘지 않는다(D2). 재질의 1회만 예외이며 실행당 상한이 있다.
- **프로파일 시스템**: 13개 파일 무변경(§9.1).

## 11. 리스크

| # | 리스크 | 완화 |
|---|---|---|
| R1 | 권역 분해 **추출**이 LLM 경유다 — 원문에 없는 매핑을 만들 수 있다 | 매핑 문자열 저장 + 합·자체 총액 검증 + 부분 우주 제외. 통과해도 웹 스니펫은 미검증이므로 등급 상한 `B-` |
| R2 | 단일 출처 선택은 **그 출처가 틀리면 완충이 없다** (평균을 버린 대가) | 의도된 거래다 — 한 출처는 대조할 수 있고 평균은 대조할 수 없다. 하강 경로·건너뛴 출처·키 값을 저장해 사람이 다른 후보로 판정할 수 있게 한다 |
| R3 | 웹 리서치 미설정 환경에서는 prior가 **항상 `none`** | 정직한 결과다. 외부 증거가 없는 환경에서 외부 prior를 주장할 수 없다 |
| R4 | prior를 주면 모델이 **되읊기만** 하고 조정을 회피할 수 있다 | 되읊기는 `weightBasis: "prior"`(인용)로 표시돼 "추정"으로 둔갑하지 않는다. 조정을 강제하지 않는 것이 정직하다 — 근거 없는 조정이 더 나쁘다 |
| R5 | 반대로 prior가 **앵커링 편향**을 만들어 진짜 이탈을 억제할 수 있다 | 이탈에 불이익이 없다(근거만 있으면 채택). `demandLine`·`calibrationConstraints`·발췌는 그대로 남는다. 실행별 조정 권역 수를 요약에 기록해 추세를 볼 수 있게 한다(§6.4) |
| R6 | 하드 제외 임계(H3 2년·H6 50%)가 좋은 출처를 버릴 수 있다 | 임계는 `regionPrior.thresholds`에 저장되고, `skipped[]`가 사유와 키 값을 남기므로 사람이 "이 출처를 쓰자"고 판정할 근거가 있다. 임계 조정은 데이터를 보고 하는 별도 판단이다 |
| R7 | 3dp 재정합이 prior를 왜곡 | prior는 **한 출처의 값 그대로** 저장하고 재정합하지 않는다(합이 100이 아니면 그 자체가 H2 위반이다). 편차는 저장 3dp 기준으로 계산해 화면과 일치 |
| R8 | 레거시 매트릭스에 라벨이 잘못 붙음 | 필드 **부재**를 `none`으로 읽지 않는다(D13) — UI는 부재 시 prior 열·라벨을 렌더하지 않는다 |

## 12. 열린 질문 (사용자 판단)

| # | 질문 | 제안 기본값 | 왜 사용자가 정해야 하나 |
|---|---|---|---|
| Q1 | **임계 4개** — 권역 편차 10%p, 총 변동 15%p, 동순위 불일치 15%p, 시점 거리 2년 | 10 / 15 / 15 / 2 | 정직성의 비용을 정한다. 낮추면 근거 요구·불일치 표시가 늘고, 높이면 이탈이 근거 없이 통과한다. 방법론이 낼 수 있는 근거는 "최대 허용(30%p)의 절반"까지다 |
| Q2 | **H6 정의 거리 50%**를 자격으로 둘 것인가(현재는 50% 초과를 제외) | 50% 제외 | 앵커와 총액이 크게 다른 출처는 다른 시장일 가능성이 높지만, 시장 정의가 넓은 좋은 출처를 버릴 수도 있다. 순위 하향(R3)만 하고 살릴지, 제외할지가 판단이다 |
| Q3 | **`none` 상태의 모델 단독 배분을 저장**할 것인가(라벨 조건) | 저장한다 (`ungrounded` 라벨 + 한계 + `C-`) | 멈추면 대부분 산업의 S1이 실행되지 않는다. 저장하면 "대조 안 된 추정"이 화면에 남는다 — 어느 쪽을 택할지는 게이트 판단에 가깝다 |
| Q4 | **`conflict`일 때 실행 지속** vs 정지 | 지속 + 양쪽 표시 + 사람 판정 대기 | 지속은 흔한 사건에 S1을 막지 않지만, 두 근거가 병존하는 매트릭스가 유통된다. 정지는 깨끗하지만 모델 배분 자체가 사라진다 |

---

## 13. 구현 기록 (2026-12-14, PR #1158)

이 절은 설계를 바꾸지 않는다 — 무엇이 어디에 착지했는지만 적는다.

| # | 대상 | 착지 |
|---|---|---|
| 1 | 임계 상수 1곳 | `app/web-next/lib/region-prior.ts` — `REGION_PRIOR_PER_REGION_PP`(10)·`REGION_PRIOR_TOTAL_VARIATION_PP`(15)·`REGION_PRIOR_CONFLICT_PP`(15)·`REGION_PRIOR_PERIOD_YEARS`(2)·`REGION_PRIOR_DEFINITION_GAP_PCT`(0.5)·`REGION_PRIOR_SUM_TOLERANCE_PP`(3.0), 각 상수에 설계 절 주석 |
| 2 | `AnchorSource` 선택 필드 6개 | `lib/market-sizing.ts` — `sourceType`·`year`·`regionSplit`·`regionSplitBasis`·`regionSplitMap`·`regionSplitCheck`(전부 선택). 부재 = 그 출처가 분해를 주지 않았다 |
| 3 | 추출 경로 | `lib/market-sizing-pipeline.ts` `extractFromExcerpts`의 `structured: { regionSplit: true }` — 앵커 추출 호출 **1회**의 스키마가 5개 필드를 함께 뽑는다. 새 검색 질의·새 LLM 호출 없음 |
| 4 | 하강 | 같은 파일 — `selectRegionPrior({ pool, anchorTotal })`. 풀은 중복 통합·이상치 제외 **이전**의 `anchorSources` 전체이고 R1은 `consensusTier`(0 합의 / 1 중복 패배 / 2 이상치 제외)로 들어간다 |
| 5 | 저장 | `anchor.regionPrior`(state·selected·conflictWith·skipped·pool·thresholds·deviation·asOf) + `MatrixRegion.priorWeight/weightDeviationPp/weightBasis/weightAdjustmentReason` — 추가 선택 필드만 |
| 6 | 프롬프트 | `buildRegionPriorPromptBlock` — `calibrationConstraints` 뒤, `allocRegionContext` **앞**. `state: "none"`이면 §5.2 문장으로 대체(블록 생략 없음) |
| 7 | 편차·재질의 | `applyRegionPrior`(Δ·TV·`weightBasis` 기계 판정) + `buildReasonReaskNote` 1회 재질의. 두 번째 응답이 사용 불가면 **첫 배분 유지** |
| 8 | 퇴화 거부 | `detectUniformFallback({ regions, segments, anchor: { regionPrior } })`를 저장 직전에 호출 — 읽기 시점 배너와 **같은 구현**. 명명 출처의 균등 분해는 통과(`hasGroundedEqualShare` + 권역별 `weightBasis: "prior"`) |
| 9 | 화면 | `SizingCharts.tsx` `RegionTable` — 권역·외부 prior(출처명)·모델 추정·차이 열, 상태 머리 라벨, `근거 미제시`/`대조 안 됨` 칩, 인용·추정 구분 문장. prior 블록이 없는 페이로드는 prior 열을 렌더하지 않는다 |
| 10 | 로케일 | `stages.s1.sizingCharts`에 10키(ko/en 동일 집합) |
| 11 | 테스트 | `tests/unit/s1-region-prior.test.ts`(32) + `market-sizing-web-grounding.test.ts`(T14·T15·T16 포함 6건 추가) + `sizing-matrix-guard.test.ts`(D15 저장 거부 1건, 등가중 픽스처 비등가중화) |

**설계에 없던 판단 8건**은 `DEC-20261214-05`에 남겼다 — 연도 미상 분해의 거절 코드, H2/H5의 경계, 해석 라벨 미기록의 거절, 총 변동 근거의 출처(JSON 계약 불변), 퇴화 판정의 단일 구현, 저장값 편차 + 모델 원문 근거 판정, 재질의 실패 시 첫 배분 유지, 앵커 연도 상수.
