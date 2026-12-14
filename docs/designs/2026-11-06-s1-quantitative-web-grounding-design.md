---
lang: ko
lang_reason: source-material
---

# S1 정량 단계의 웹 검색 그라운딩 (Quantitative Web Grounding)

- Spec ID: `2026-11-06-s1-quantitative-web-grounding`
- Date: 2026-11-06
- Status: implemented — amendment 2026-12-12 (step 3 applied-weight mechanical basis) revised
  per design `2026-12-12-step3-4-reconciliation` §Revision and implemented with it (§1·§2
  per-region mechanical note, §3·§4 summary notes); amendment 2026-12-11 (step 3
  grounding) implemented via PR #1114 — section restored after the #1109 supersession;
  amendment 2026-11-12 implemented-pending-review (anchor-like size citation; body
  sections above unchanged)
- 관련 설계: `2026-09-18-s1-growth-gap-calibration-design.md` (보정 루프 v1.2.0,
  추가endum 2026-11-06 step-5 컨센서스 연동)

## Problem

S1 마켓사이징 파이프라인(`app/web-next/lib/market-sizing-pipeline.ts`)은
정성 섹션(체인 리서치 ~L462, 정성 분석 ~L934, 수요 파이프라인 ~L967,
규제 환경 ~L990)에서 이미 웹 검색(`researchSources`)으로 근거를 수집하고,
`sectionConfidence`에서 리서치 유무로 등급(B- vs D)을 구분한다.
반면 **정량 단계는 전부 one-shot LLM 선험 질의(`askJsonTracked`)에만
의존한다**:

- step 2 앵커 규모(~L638) — 출처는 LLM이 부르는 이름뿐, URL 없음.
- step 4 셀별 CAGR(~L701) — 산업 성장 전망 근거가 프롬프트에 없다.
- step 5 탑다운 컨센서스(~L773) — 공개 컨센서스를 검색하지 않고 LLM 지식만.
- step 5-B 외부 전망(~L807) — 마찬가지.

사용자 요구: 분석 및 재분석 시 외부 검색으로 필요한 자료를 반영해라.
즉 정량 수치의 산출 근거를 웹 검색에 접지(ground)하되, 검색 실패가
새로운 고장 경로가 되어서는 안 된다.

기반 인프라는 이미 있다: `app/web-next/lib/web-research.ts`의 프로바이더
체인(Tavily → Brave → Serper → DuckDuckGo, 선택적 Playwright), 쿼터·차단
서킷브레이커(10분), `researchSourcesDetailed(queries, limit, opts)` →
`{ sources, quotaExceeded, providers }`, `WebSource { title, url, snippet }`.

## Requirements (ASD-STE100)

- R1 (우선순위): 출처가 붙는 각 값은 사람 기록 참조(1순위) > 출처 URL이
  붙은 웹 검색 증거(2순위) > LLM 선험(3순위) > 미입력 순으로 채운다.
  발췌에 없는 값을 만들어내지 않는다 — 기존 no-fabrication 원칙의 확장이다.
- R2 (엄격 추출 프로토콜): 검색 발췌(`researchSources` 결과)를 받아
  단계별로 **추출 전용 LLM 호출 1회**를 `askJsonTracked`로 실행한다.
  추출 호출은 발췌에 실제로 존재하는 값만, 값마다 발췌 인덱스와 원문 URL을
  붙여서만 출력할 수 있다. 검증(값 존재 + 발췌 인덱스가 실제 발췌를 가리킴)
  통과분만 provenance와 함께 반영한다. 추출 실패 또는 검색 공백은
  다음 우선순위로 폴백하고, provenance를 솔직하게 표기한다.
- R3 (step 2 앵커): 시장규모 추정치를 여러 명명된 출처에서 검색한다.
  추출이 성공한 분에 한해 `anchor.sources`를 URL로 접지한다.
- R4 (step 5 탑다운 컨센서스): 공개 성장률 컨센서스(시장조사 보고서)를
  검색한다. 추출된 CAGR이 컨센서스가 되며, 출처 `{label, url}`을 함께
  기록한다.
- R5 (step 5-B 외부 전망): 공표된 시장규모 전망(연도 + 규모)을 검색한다.
  추출된 전망은 발견한 출처를 사용한다.
- R6 (step 4 셀별 CAGR): 검색으로 셀별 값을 배정하지 않는다 — 가짜
  정밀도다. 대신 산업 성장 전망 발췌를 기존 보정 제약과 함께 프롬프트
  **맥락**으로 주입한다.
- R7 (비용 통제): 단계별 검색 질의는 2–3개로 제한한다. 기존 서킷브레이커·
  쿼터 처리를 재사용한다. 검색 실패 시 현재 동작(순수 LLM 선험)으로
  정확히 열화한다 — 새 고장 경로 없음.
- R8 (provenance·등급): 매트릭스에 출처 참조를 실는다 — `consistency`는
  컨센서스 출처 필드 `{label, url}`을, `externalForecast`는 출처 url을,
  `anchor.sources`는 url을 가진다. 검색 접지된 정량 섹션의
  `sectionConfidence`는 한 계단 상승한다(예: C → B-)하며 노트를 솔직하게
  쓴다("웹 검색 N건 기반 — 원문 확인 전"). 폴백 시 등급은 현재 그대로다.
  데이터 신뢰도 등급 / RAG 캡 프레이밍을 재사용한다 — 검색 접지는
  미검증 웹 출처가 허용하는 수준을 넘지 못한다(웹 스니펫 = 최선이어도
  B-, 결코 A가 아니다).
- R9 (출처 유형 표기): 컨센서스·전망의 `captured_from` 계열 provenance를
  확장해 UI가 user / web-search / llm_prior 기원을 구분할 수 있게 한다.
  저장소 CHECK는 이미 `'user','web_research','llm_prior'`를 허용한다
  (`lib/market-calibration.ts`, 마이그레이션 0113) — `web_research`
  시맨틱을 웹 검색 추출 경로에 그대로 사용한다.

## Design

### 단계별 흐름 (파이프라인)

공통: 각 정량 단계 앞에 검색 구간을 둔다. 질의 2–3개, limit은 기존
정성 섹션과 동일한 상한. 검색은 `researchSources` (기존 임포트) 또는
`researchSourcesDetailed`로 실행하고, 기존 쿼터/차단 서킷브레이커가
그대로 적용된다. 검색 결과가 비면(`sources` 빈 배열 또는
`quotaExceeded`) 해당 단계는 검색 구간을 건너뛰고 **현재 동작 그대로** —
R7의 열화 보장이다.

- **step 2 (앵커)**: 질의 2–3개(예: `"{industry} market size 2025 estimate"`,
  `"{industry} 시장 규모 보고서"`). 발췌를 step 2 추출 호출에 입력하고,
  추출 스키마는 `[{source_label, url, excerpt_index, size_b, year}]` —
  모든 항목은 발췌에 있는 값만. 검증을 통과한 항목으로 `anchor.sources`를
  채운다(기존 `AnchorSource { title, url, snippet? }` 형태 유지,
  `url`은 발췌의 것). 추출 실패 시 기존 LLM 선험 앵커를 그대로 쓴다.
- **step 5 (탑다운 컨센서스)**: 질의 2개(예: `"{industry} market CAGR forecast"`,
  `"{industry} 성장률 전망 컨센서스"`). 사람 기록 참조
  (`resolveExternalReference`, R1 1순위)가 있으면 검색·추출을 하지 않고
  기존 추가endum D1 경로를 그대로 쓴다. 없을 때만 검색 후 추출하고,
  추출 성공분이 `consistency.topDownCagr`가 된다. `consistency`는
  선택 필드 `source: { label, url, origin }`을 새로 가진다 — origin은
  `'user' | 'web_research' | 'llm_prior'` (R9). 폴백 순서:
  기록 참조 > 웹 검색 추출 > LLM 선험 > 0 (기존 추가endum D2의 확장).
- **step 5-B (외부 전망)**: 질의 2–3개(예: `"{industry} market size 2030 forecast $B"`).
  기록 참조가 1순위(기존 R1), 웹 검색 추출이 2순위, LLM 선험이 3순위.
  추출 스키마는 `[{source_label, url, excerpt_index, target_year, size_b}]`.
  성공분으로 `externalForecast`를 채우고 `sourceLabel`은 발췌의 출처,
  신규 선택 필드 `sourceUrl`에 발췌 URL을 실는다. 웹 검색 추출로 채워진
  전망은 `captured_from='web_research'`로 `market_external_reference`에
  1회 저장한다(기존 llm_prior 저장과 같은 안정화 이유) — 재분석 시
  재검색 노이즈를 멈춘다.
- **step 4 (셀별 CAGR)**: 검색값 배정 없음(R6). 질의 2개로 산업 성장
  전망 발췌를 모아 step 4 프롬프트에 `buildCalibrationConstraints`와
  함께 **맥락 블록**으로 주입한다. 프롬프트는 발췌를 참고 자료로만
  쓰도록 명시하고, 셀별 값의 산출 책임은 기존대로 LLM+보정 제약에 둔다.
  셀 값에 provenance를 붙이지 않는다(가짜 정밀도 방지).

### 추출 프로토콜 (R2 공통 규격)

1. 발췌 배열을 번호 매겨 추출 프롬프트에 첨부한다(인덱스 0-based).
2. 추출 호출은 `askJsonTracked` 1회 — 추적·다이어그노스틱스 기존 경로.
3. 출력 계약: "발췌에 나타난 값만. 각 값에 발췌 인덱스와 URL. 발췌에
   없으면 null을 출력해라."
4. 검증: 값 존재 + `excerpt_index`가 발췌 배열 범위 내 + URL이 해당
   발췌의 URL과 일치. 하나라도 어기면 그 항목은 버린다(전체를 버리지
   않는다 — 항목 단위 폴백).
5. 반영: 검증 통과분만 provenance와 함께 매트릭스에 실는다.

### Provenance·등급 (R8/R9)

- 스키마 변화는 모두 **선택 필드 추가**(payload JSON) — 마이그레이션
  불필요, 구형 매트릭스 역직렬화 영향 없음:
  - `consistency.source?: { label: string; url?: string; origin: "user" | "web_research" | "llm_prior" }`
  - `externalForecast.sourceUrl?: string`
  - `anchor.sources[].url` — 기존 타입에 이미 있던 선택 필드를 채우는 것.
- `sectionConfidence`: 검색 접지 성공 시 정량 섹션 등급 한 계단 상승
  (C → B-) + 노트 `"웹 검색 N건 기반 — 원문 확인 전"`; 폴백 섹션은
  현재 등급·노트 유지("LLM 지식만 사용"). 웹 스니펫은 미검증 출처므로
  B- 상한 — A 절대 불가(RAG 캡 프레이밍 유지).
- `verificationLedger`: 컨센서스·전망 항목에 출처 참조를 실어
  확인 대상으로 남긴다(사람이 원문 확인하면 등급 상향 여지 — 본 설계
  범위 밖의 후속 절차).
- `captured_from` 저장 시점: `web_research` 저장은 step 5-B 추출 성분에
  1회만(사람 기록이 이미 있으면 저장하지 않는다). step 5 컨센서스는
  `consistency.source.origin`으로만 표기하고 별도 저장하지 않는다 —
  step 5-B 전망이 같은 출처에서 저장되어 R9 표기가 겹치는 것을 피한다.

### 폴백 경로 요약

| 상황 | 동작 |
|---|---|
| 검색 실패/쿼터 초과 | 검색 구간 생략, 기존 LLM 선험 경로 그대로 (R7) |
| 추출 호출 실패 | 다음 우선순위 폴백 (기록 참조 > 웹 > LLM 선험) |
| 추출 출력이 계약 위반 | 항목 단위 폐기, 통과분만 반영 |
| 발췌에 유효 값 없음 | 다음 우선순위 폴백, provenance 솔직 표기 |
| 사람 기록 참조 존재 | 검색·추출 생략, 기록 참조 우선 (R1) |

### 비용 통제 (R7)

- 단계별 질의 2–3개, 총 4단계(step 2/4/5/5-B)라 최대 ~10회 검색/런.
- 기존 `isWebResearchConfigured` 가드와 서킷브레이커·쿼터 처리 재사용 —
  웹 리서치 미설정 환경에서는 검색 구간 전부 생략(=현재 동작).
- 추출 호출은 단계당 1회, `askJsonTracked` 기존 예산 추적에 합산.

### 방법론 문서

`.agents/skills/systematic-market-sizing/SKILL.md`: step 2/4/5/5-B에
검색 접지 구간과 우선순위(기록 참조 > 웹 검색 추출 > LLM 선험)를
반영한다. 파이프라인 methodology 문자열은 v1.2.0 → v1.3.0으로 상향한다.
`schemaVersion` 유지.

## Non-goals

- 셀별 CAGR를 검색값으로 배정하지 않는다 — 가짜 정밀도(R6).
- 자동 재분석 없음 — 웹 접지는 분석·재분석 런 내부에서만 일어난다.
- 기존 폼 외에 새 UI 폼 없음 — provenance 표기는 기존 리포트/패널의
  렌더링 확장에 그친다(신규 화면 설계 아님).
- 게이트 시맨틱·`schemaVersion`·킬 크라이테리아 변경 없음.
- 웹 출처 원문 확인 워크플로(사람 검증 → 등급 상향)는 본 설계 범위 밖.

## Test plan

- `tests/unit/market-sizing-web-grounding.test.ts` (신규): 항목 단위
  검증 규칙(값 존재 + 인덱스 범위 + URL 일치), 우선순위 해석
  (기록 참조 > 웹 추출 > LLM 선험 > 미입력), 검색 공백/쿼터 시
  현재 동작 열화, `captured_from='web_research'` 1회 저장, 등급 한 계단
  상승 + 폴백 등급 유지 — lib 레벨, scratch SQLite.
- 기존 `tests/unit/market-calibration.test.ts` 회귀: 기록 참조 우선
  경로가 검색 구간 추가로 변하지 않는지.
- 전체 게이트: `bun run test:unit`, design-lint, migrate + integrity.

## Out of scope (후속 결정 사항)

- 웹 스니펫 출처의 사람 원문 확인 → 등급 상향 절차.
- 검색 실패 시 재시도 백오프(서킷브레이커 존중, 재시도 추가 안 함).

## Amendment 2026-11-12 — anchor-like size citation

- Spec ID: `2026-11-06-s1-quantitative-web-grounding` (this amendment)
- Date: 2026-11-12
- Status: implemented-pending-review (three-stage review pending at PR time)

### Problem

The step 2 anchor triangulates from LLM estimates plus web-search extracts
(R3). When a recorded external reference (the calibration loop's R1 priority)
whose SIZE corroborates our baseline is in play, that agreement is recorded
nowhere: the size gap only surfaces as `externalForecast.gapPct`, and only
when it breaches the 20% trigger does anything visible happen (the
calibration loop). Agreement — the complement of the trigger — is a
corroboration signal and should be cited on the anchor like any other
URL-bearing evidence.

### Changes

- Predicate: at the existing `sizeGapPct` computation in
  `market-sizing-pipeline.ts` (step 5-B; `ourSize` is the baseline compounded
  to the reference's `target_year`), when `externalSize > 0 &&
  |sizeGapPct| <= ANCHOR_CITATION_TOLERANCE_PCT` the reference is cited as an
  anchor match. `ANCHOR_CITATION_TOLERANCE_PCT = 20` lives in
  `market-calibration.ts` next to `CALIBRATION_TRIGGER_PCT` — one gap, two
  records: at/above the trigger the calibration loop fires, within the
  tolerance the citation lands.
- Persistence — no new citation store, per this design's captured_from /
  consistency.source decision (~line 141): the citation rides the matrix
  payload exactly like the R3/R9 citations. `matrix.anchor.
  externalReferenceMatch = { referenceId, sizeB: externalSize, deviationPct:
  sizeGapPct, sourceUrl: reference.source_url ?? null }` (new optional field
  on the `SizingMatrix["anchor"]` contract in `market-sizing.ts`), plus a
  synthetic entry appended to `matrix.anchor.sources` following the
  established `AnchorSource` pattern of the URL-bearing R3 web-grounded
  entries (label = the reference's `source_label`, `sourceUrl`,
  `methodology`/`note` carrying an `external_reference` origin marker so it
  is distinguishable from web extractions). `anchor.total`, the consensus
  ladder, and the calibration behavior are untouched — the citation is a
  record, not a computation input.
- Null/zero rule: a CAGR-only reference (`external_size_b` null or ≤ 0) has
  no size gap to compare — no match, no citation, silently.
- UI: a small status chip on the anchor display (`AnchorChart`,
  `SizingCharts.tsx`) — ko "외부 참조 일치 ±N%" with the reference's source
  label and URL in the tooltip title; locale keys added to en+ko.

### Test plan

- Three new pipeline cases in `tests/unit/market-sizing-web-grounding.test.ts`:
  a reference whose size matches within 20% records
  `externalReferenceMatch` and the synthetic `external_reference` source;
  a ~27% deviation records neither; a null-size CAGR-only reference records
  neither.
- Blend parity: every existing suite stays green unchanged — the
  consensus/ladder behavior is byte-identical when no match (R1's reference
  carries no size; R9's web forecast is far outside tolerance).

### Touched files

- `app/web-next/lib/market-calibration.ts` — `ANCHOR_CITATION_TOLERANCE_PCT`.
- `app/web-next/lib/market-sizing-pipeline.ts` — predicate + payload
  persistence + synthetic source.
- `app/web-next/lib/market-sizing.ts` — `ExternalReferenceMatch` contract.
- `app/web-next/components/stages/market/SizingCharts.tsx` — anchor match
  chip; `locales/ko.json`, `locales/en.json` — chip copy keys.

## Amendment 2026-12-11 — step 3 region weights: ground the rationale, then require it

> **복원(restored) — lost in the #1109 supersession.** 이 섹션 본문은 PR #1109 시점
> 커밋(`91a0aa86`)에서 **그대로(verbatim)** 옮겨왔다. 구현은 PR #1114로 완료됐고,
> 아래 Status와 줄 번호(~L…)는 제안 당시 기준이다.

- Spec ID: `2026-11-06-s1-quantitative-web-grounding` (this amendment)
- Date: 2026-12-11
- Status: proposed (사용자 승인·구현 전 — 본문 섹션은 implemented 유지)

### Problem

step 3 권역·세그먼트 배분은 이 설계의 그라운딩이 결국 닿지 못한 유일한
정량 단계다. 프롬프트(`market-sizing-pipeline.ts` ~L1098)가 권역마다
`adjustment`(조정 근거 한 문장)를 요구하면서도 근거 재료를 하나도 주입하지
않는다 — step 4가 `demandLine`·`calibrationConstraints`·
`growthOutlookContext`를 받는 것(~L1143–1148)과 정반대다. LLM이
adjustment를 생략하면 모든 권역이 같은 폴백 문자열
"LLM 추정 배분 — 검증 전"을 붙는다(~L1114). 근거가 없다는 사실을 알리기
위한 표기가 근거처럼 읽히는 것이 결함이다 — 근거를 접지한 뒤 요구해야
한다.

### 결정

1. **접지(맥락 전용, R6 준수)**: step 3 프롬프트에 step 4가 이미 받는
   재료를 동일하게 주입한다 — `demandLine`(큐레이션된 전방 수요 산업),
   `calibrationConstraints`(채택된 보정 드라이버), 그리고 신규
   `quantitativeExcerpts` 배치(권역 점유율향 쿼리, 예:
   `{industry} market share by region`,
   `{industry} regional revenue split north america europe china`).
   발췌 블록은 step 4의 성장 전망 블록과 같은 형식으로
   `[권역 배분 발췌 — 참고 맥락 전용]` 라벨을 붙이고, 이 발췌에서
   가중치·믹스 값을 배정하는 것을 명시적으로 금지한다(R6 — 가짜 정밀도
   방지). 값의 산출 책임은 기존대로 LLM에 둔다.
2. **프롬프트 계약 강화**: `adjustment`는 한 문장으로 실제 근거를 말해야
   한다 — 어느 수요처(전방) 산업의 지리, 어느 보정 드라이버, 또는 어느
   발췌 `[n]`에 기댔지. 성의 없거나 자리표시자성 텍스트는 계약 위반이다
   (프롬프트 수준 계약 — 별도 검증기는 두지 않는다).
3. **솔직한 폴백**: LLM이 adjustment를 생략하면 폴백 노트를
   `근거 미제공 — LLM 추정 가중치, 인접 공시 프록시 검증 필요`로
   바꾼다. 기존 ` — 검증 전` 접미는 유지한다. "근거를 말하지 않았다"와
   "근거처럼 읽히는 자리표시자"를 구분하는 것이 목적이며, step 3의 기존
   pendingInput("인접 공시시장 프록시로 가중치 검증")과 정합한다.

### 변경하지 않는 것

- 가중치 정규화와 폴백 가중치(100/6 균등 분배).
- 스케일 보정 흐름(step 4).
- 권역·세그먼트 배분 섹션의 등급·노트(C-,
  "LLM 추정 배분 — 공시 프록시 검증 전").
- UI(`SizingCharts.tsx` RegionTable의 주요 조정 열) — 렌더링 변경 없음.
- 기존 발췌 배치 3개(step 2 앵커 ~L1018, step 4 성장 전망 ~L1135,
  step 6 외부 전망 ~L1261)와 추출 프로토콜·provenance 기계(R2/R8/R9).
- 앵커 출처 중복 정리는 `2026-12-11-anchor-source-dedup-design.md`가
  담당한다 — 본 수정안과 무관하다.

### Test plan

- `tests/unit/market-sizing-web-grounding.test.ts`의 기존 스터빙 방식
  (LLM seam `mock.module` + scratch SQLite + 단계별 JSON stub)을 그대로
  따른다:
  - **프롬프트 맥락 주입 단언**: step 3 `askJsonTracked` 호출이 받은
    프롬프트에 `demandLine`·`calibrationConstraints`·권역 배분 발췌
    블록(참고 맥락 전용 라벨과 값 배정 금지 문구 포함)이 나타나는지
    검사. 발췌가 빈 경우(검색 실패·쿼터 초과) 블록이 생략되는지도 검사.
  - **폴백 노트 단위 테스트**: adjustment 누락 시 각 권역이
    `근거 미제공 — LLM 추정 가중치, 인접 공시 프록시 검증 필요 — 검증 전`을
    갖는지, adjustment 제공 시 원문 + ` — 검증 전` 접미인지.

### 비용

재분석 1회당 발췌 배치 1개(쿼리 2개) 추가 — 기존 배치와 동일한 limit
상한, 기존 서킷브레이커·쿼터 처리 재사용. 검색 실패 시 오늘의 동작
(맥락 없는 프롬프트 + 기존 폴백 노트)으로 정확히 열화한다 — 새 고장
경로 없음(본 설계의 설립 규칙, R7).

## Amendment 2026-12-12 — step 3 applied-weight basis: a mechanical note the pipeline can always truthfully state

- Spec ID: `2026-11-06-s1-quantitative-web-grounding` (this amendment)
- Date: 2026-12-12
- Status: revised per design `2026-12-12-step3-4-reconciliation` §Revision (가중치 단일 사슬 —
  단일 구조 사슬). §1(권역별 기계 산출 노트)·§2(레이어링)·§3(맥락 부재 투명성)·§4(저장
  요약 기계 사실)는 그 설계와 함께 구현됐다 — 교차 도메인 검토 조건에 따라 저장
  노트는 기계 산출문으로 시작하고(아래 §1 "구현 노트") §1의 수요 맥락 제시 절은
  2026-12-12 이번 패스에서 **넣지 않았고**, 후속으로 남긴 것이 아니라 **대체**됐다 —
  "이 가중치는 어디서 왔나"는 같은 노트에 Amendment 2026-12-14가 더한 권역 사전
  조항(`priorClause`, `lib/market-sizing-pipeline.ts`)이 답한다: 인용한 사전, 그
  라벨, 그로부터의 편차(`docs/designs/2026-12-14-region-share-benchmark-prior-design.md`,
  PR #1158).

### Problem (결론 먼저)

Amendment 2026-12-11(step 3 권역 배분 근거 접지, PR #1114 — 섹션은 위에
복원되어 있다)가
정확히 작동했다: LLM이 `adjustment` 근거를 생략하면 권역·세그먼트 배분 표의
주요 조정 열은 솔직한 폴백(`근거 미제공 — LLM 추정 가중치, 인접 공시 프록시
검증 필요 — 검증 전`)을 보인다. 사용자 후속 불만은 근거의 유무가 아니라
**산출·적용 과정의 설명 부재**다 — 추정 가중치가 어떻게 도출되고 어디에
적용되는지가 저장된 어디에도 없다. 파이프라인은 이 질문에 LLM 도움 없이도
기계적으로 진실한 답을 항상 가진다. 그 사실을 노트로 쓰게 한다 — LLM 근거가
있을 때는 보완으로, 없을 때는 마커와 함께로.

### 검증된 데이터 흐름 (구현 전제 — `lib/market-sizing-pipeline.ts`)

- **step 3** (:1141–1192): LLM이 권역별 `weight`·`mix`·`adjustment`를 제안한다.
  권역이 응답에서 빠지면 `weight`는 균등 prior `Math.round(100 / REGIONS.length)`
  (6개 권역 기준 17), `mix`는 `Math.round(100 / segs.length)` 폴백을 받는다
  (:1167, :1170). `adjustment`는 LLM 문장 또는 솔직 폴백 뒤에 ` — 검증 전`이
  붙어 저장된다(:1179). 프롬프트에 `demandLine`(선별된 전방 수요산업의 완료
  분석값, :1001–1010), `calibrationConstraints`(:756–762),
  `allocRegionContext`(발췌, :1153–1156)가 주입된다.
- **step 4** (:1194–1327): 기준선 셀은 step 3의 가중치×믹스에서 **기계적으로
  유도**되고(`baseline2026[i][j] = anchorTotal × (w_i/Σw) × (m_ij/Σ_j m_ij)`),
  라운딩 재정합 `k = anchorTotal / totalNow`를 거쳐 저장된다. step 4의 LLM 호출은
  CAGR과 밴드 오버라이드만 제안한다(2026-12-12 step3-4 정합 설계로 수정 — 별도
  기준선 제안 호출과 1차 배율 `scale`은 없다).
- **가중치의 적용 범위(2026-12-12 step3-4 정합 설계로 수정)**: `regions[].weight`와
  `regions[].mix`는 기준선 셀을 **기계적으로 구성한다** —
  `baseline2026[i][j] = anchorTotal × (w_i/Σw) × (m_ij/Σ_j m_ij)`, 뒤에 라운딩 재정합
  `k`가 붙는다. 소비처는 배분 표의 가중치·믹스 열, 점유율 파이, scope 선언의 양수
  필터, 그리고 이제 기준선 셀 전체다. step 4에는 별도 기준선 제안 호출이 없다(CAGR과
  밴드 오버라이드만 요청한다).

이 마지막 사실이 노트의 핵심이다: 사용자가 본 가중치는 앵커를 그 비율로 쪼개는
**메커니즘**이다 — 노트가 이 도출·적용 체인을 말하지 않으면 "적용"은 계속
설명되지 않은 채로 남는다.

### Design

#### 1. 권역별 기계 산출 노트 (LLM 무관, 상시 존재)

Build time에 저장 문자열에 합성한다(스키마 변경 없음 — `adjustment`는 이미
합성 표시 문자열이다). 렌더링은 오늘과 같다(`RegionTable`이 같은 열을 그린다):

```
{LLM 근거 문장 | 근거 미제공 — LLM 추정 가중치, 인접 공시 프록시 검증 필요} — 검증 전 · 기계 산출: 균등 분배 {U}% 대비 {±N%p | 동일}{ · 수요 맥락 제시: {A}, {B}(프롬프트 제시분 — 채택 여부 미검증)}
```

렌더 예시(LLM 근거 있음):

> 중국은 완성차 수요처와의 지리적 근접으로 상향 — 검증 전 · 기계 산출: 균등
> 분배 17% 대비 +9%p · 수요 맥락 제시: 완성차, 배터리(프롬프트 제시분 — 채택
> 여부 미검증)

렌더 예시(LLM 근거 없음):

> 근거 미제공 — LLM 추정 가중치, 인접 공시 프록시 검증 필요 — 검증 전 · 기계
> 산출: 균등 분배 17% 대비 동일

- **구현 노트(교차 도메인 검토 조건 2)**: 저장 노트는 위 형식과 달리 **기계 산출문으로
  시작**한다 — `기계 산출: 가중치 {정규화 뒤 w}% — 균등 분배 {U}% 대비 {±N%p | 동일} ·
  {가중치 획득 경로: 웹 발췌 맥락 기반 LLM 추정 | 발췌 없음 — 맥락 없이 LLM 추정 |
  미응답·무효 가중치 — 균등 {U}% 폴백 | step 3 미응답 — 균등 {U}% 폴백} · 앵커 $${앵커}B ×
  가중치×믹스로 기준선 셀 구성(소수 3자리 반올림) — {LLM 근거 | 근거 미제공 …} — 검증 전`.
  사용자 불만이 "가중치가 어떻게 도출됐는지 설명이 없다"였으므로 "어떻게"가 먼저 온다.
  수요 맥락 제시 절(`수요 맥락 제시: …`)은 2026-12-12 이번 패스에서 **넣지 않았고**,
  후속으로 남긴 것이 아니라 **대체**됐다 — "이 가중치는 어디서 왔나"는 같은 노트에
  Amendment 2026-12-14가 더한 권역 사전 조항(`priorClause`,
  `lib/market-sizing-pipeline.ts`)이 답한다: 인용한 사전, 그 라벨, 그로부터의 편차
  (`docs/designs/2026-12-14-region-share-benchmark-prior-design.md`, PR #1158).
- 델타: `delta = weight − U` (U는 `Math.round(100 / REGIONS.length)`에서
  추출한 상수 — 하드코딩 금지, 권역 집합이 바뀌어도 진실이 유지된다). 표기는
  `+9%p` / `-4%p` / `동일`(delta 0). 균등 prior는 폴백이자 기준점이다 — LLM이
  U를 제안한 경우와 미응답인 경우 모두 "동일"로 읽히며 이 둘의 구분은 노트가
  하지 않는다(저장 매트릭스만으로 구분 불가능한 솔직한 한계다).
- 수요 산업명: `demandLine`이 프롬프트에 실은 바로 그 목록(`demandRefs`
  이름)을 그대로 나열한다. **제시됐다고 채택됐다는 뜻이 아니다** — 프롬프트에
  제시된 사실까지만 말한다(문구가 과잉 주장하지 않는다). 목록이 비면 이 절은
  통째로 생략한다(빈 목록을 "없음"으로 권역마다 반복하지 않는다).

#### 2. 레이어링 규칙

- LLM `adjustment` 존재 → 문장 그대로(오늘과 동일) + 기계 노트가 **보완**한다.
  LLM 근거가 "왜"를 말하고 기계 노트가 "어떻게"를 말한다 — 어느 쪽도 다른
  쪽을 대체하지 않는다.
- LLM 생략 → 기계 노트 + `근거 미제공` 마커(마커 문구 그대로 유지). 기계 노트는
  "수치가 어떻게 만들어졌는가"만 설명하고 근거 제시로 읽혀서는 안 된다 — 마커가
  "수요·보정 근거는 주어지지 않았다"는 사실을 계속 인정하므로 두 요소가 함께
  있어야 모순이 없다.

#### 3. 맥락 부재 투명성 (R7 경로)

`allocExcerpts`가 비면(검색 실패·쿼터 초과 — 이 산업에서는 접지가 작동하지
않았다는 뜻) step 3 저장 요약에 덧붙인다:

`권역 배분 근거 발췌 없음 — 맥락 없이 추정됨`

발췌가 있으면 이 문구는 없다.

#### 4. 전역 기계 사실 — 저장 요약에 1회씩

권역마다 반복하지 않는 전역 사실은 summarize 반환 후 저장 요약 문자열에 직접
덧붙인다(LLM 재작성에 뭉개지지 않게 하는 확립된 패턴 — step 2 실질 단일 소스
가드와 같다):

- **step 3 요약**: ` 기계 산출: 가중치 합계 {Σ}%{ · {Σ}≠100 — {100/Σ×} 배율로 정규화 후 셀 구성} — 미응답 권역 {N}개는 균등 {U}% 폴백 적용 · 가중치×믹스로 기준선 셀 구성(step 4 별도 기준선 제안 없음)`
  - Σ는 정규화되지 않은 원문 숫자의 합이다 — 그 사실 자체가 기계적 진실이다.
    `Σ = 100`이면 정규화 절을 생략한다. N=0이면 미응답 절을 생략한다.
- **step 4 요약**: ` 기계 산출: 가중치·믹스 유도 기준선 — 라운딩 재정합 k ${k}{ · 라운딩 잔여 ${n}격자(0.001B) 격자 단위 분배(동률 묶음 우선)} → 저장 합계 ${합계}B = 앵커 $${anchorTotal, 소수 2자리}B(0.001B 격자 기준)` (k는 소수 3자리. k 한 패스만으로는 저장 합계가 앵커와 같아지지 않으므로 0.001B 격자 잔여 패스가 뒤따르고, 노트는 격자 위에서 같을 때만 "같다"고 쓴다 — 같지 않으면 `≠ 앵커 …(0.001B 격자 정합 불가)`. 잔여는 동률 묶음 또는 그 앞쪽 셀에 놓이므로 "최대 셀에 분배"라고 쓰지 않는다. 두 패스가 실행되지 않은 경우(유도 셀 합계 0)에는 ` 기계 산출: 유도 기준선 합계 0 — 정합 미실행(모든 셀이 0.001B 격자 해상도 미만)`을 쓴다 — 정합을 주장하지 않는다.)
  - 퇴화 판정 순서(구현 확정, design 2026-12-12-step3-4-reconciliation §Pass 2): 잔여 패스가
    동률 묶음보다 작으면 앞쪽 셀만 움직여 저장 값의 동등이 깨지므로,
    `markDegenerateRegions`는 저장 셀이 아니라 잔여 패스 앞(정규화·k 패스 뒤)의 값
    (`reconcileDerivedCells`가 함께 돌려주는 `preResidualBaseline`)으로 판정한다.
    저장 셀의 합은 앵커와 격자 위에서 그대로 같다.
  - k를 step 3 요약에 넣으려면 step 4 이후 소급 덧붙이기가 필요해 시간 순서가
    거짓이 된다. k는 기준선 셀의 사실이지 가중치의 사실이 아니므로, 셀이
    만들어지는 step 4 요약이 정직한 자리다.

#### 5. 전 권역 근거 생략 시 재질의 — 도입하지 않음 (권고)

+1 LLM 호출/재분석 비용에 비해 회수 확률이 낮다: 6개 전부 근거를 생략한 응답은
이미 계약 위반(2026-12-11이 프롬프트에 선언)인데, 재질의는 같은 seam을 같은
맥락으로 다시 치는 것이므로 실패가 재발할 수 있다. 기계 노트가 "어떻게
적용됐는가"를 이제 항상 답하므로 재질의가 메울 남은 격차는 "왜"뿐이고 그
격차의 출구는 이미 pendingInput(`인접 공시시장 프록시로 가중치 검증`)이다.
생략률 관찰이 필요하면 LLM 호출 없는 카운터(기존 `quantSearchQueryCount`형
시임 패턴)를 먼저 추가하고, 관측된 생략률이 무시 못 할 수준일 때 재검토한다.

### Unchanged

- step 3 프롬프트 계약(요청 필드, 2026-12-11의 강화된 adjustment 문구), 앵커
  dedup 설계(2026-12-11), 권역 퇴화 설계(2026-12-11-region-degeneracy-detection),
  솔직 폴백 문구 자체(`근거 미제공 — LLM 추정 가중치, 인접 공시 프록시 검증
  필요`), UI 구조(`RegionTable`이 같은 열을 렌더링 — 문자열이 길어질 뿐
  컴포넌트 변경 없음).
- 스키마: 신규 필드 없음, 마이그레이션 없음. 기계 노트는 저장 `adjustment`
  문자열과 요약 문자열에 합성된다. **다음 재분석부터** 적용되고 기존 저장
  매트릭스는 기존 문자열 그대로 렌더링된다(2026-12-11 설계들과 같은 일관성
  규칙).

### Test plan

`tests/unit/market-sizing-web-grounding.test.ts` 확장(파이프라인 lib 레벨,
LLM seam 스텁):

1. **델타 산술**: step 3 seam이 north_america에 weight 26을 주고 china를
   생략하게 스텁 — 저장 adjustment에 `균등 분배 17% 대비 +9%p`와 `동일`이
   각각 있고, 6개 전부에서 `delta = weight − 17`이 성립한다.
2. **레이어링**: adjustment 존재 → 저장 문자열이 LLM 문장으로 시작(원문
   보존)하고 기계 절을 포함한다. 생략 → `근거 미제공` 마커(기존과 바이트
   동일)와 기계 절이 함께 있다. 마커만 있고 기계 절이 없는 상태는 없다.
3. **요약 플래그**: step 3 저장 요약이 가중치 합계·정규화(Σ≠100일 때만)·도출
   사슬 절을 포함한다. `allocExcerpts` 공백 스텁(웹 리서치 미구성)에서 `권역 배분
   근거 발췌 없음 — 맥락 없이 추정됨`이 있고, 발췌 성공 스텁에서는 absence다.
   (2026-12-12 정합 설계 상륙 조정 — 정규화 절 단언 추가.)
4. **k 사실**: step 4 저장 요약의 k 값이 스텁 가중치·믹스로 재현한 기대값
   (`anchorTotal / Σ round3(앵커 × ŵ × m̂)`)과 일치한다. 스켈레톤 경로
   (cagrJson === null)에서는 이 절이 **있다** — step 3이 성공했으면 유도 기준선이
   존재하므로 `totalNow > 0`이다. (2026-12-12 정합 설계 상륙 조정 — `rawTotal`/`scale`
   재현 단언은 없다.)
5. **레거시**: 기계 절이 없는 구형 지역 엔트리 매트릭스가
   `isCompleteSizingMatrix`를 통과하고 렌더 경로에서 저장 문자열 그대로
   표시된다(크래시 없음).
6. **회귀**: dedup·퇴화 기존 케이스 전부 녹색 유지 — 합성은 가산이다.

### Touched files

- `app/web-next/lib/market-sizing-pipeline.ts` — 균등 prior 상수 추출, step 3
  adjustment 합성 확장(:1179 인근), step 3·4 요약 덧붙이기(post-summarize
  패턴).
- `tests/unit/market-sizing-web-grounding.test.ts` — 위 6 케이스.
