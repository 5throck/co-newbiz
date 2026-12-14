---
title: "세그먼트 축의 출처 — 출처가 구분을 말했으면 그 구분이 축이고, 아니면 리서치라고 라벨한다"
status: implemented
date: 2026-12-14
owner: quant-methodologist (설계), backend-engineer (추출·선택·정규화·파이프라인), frontend-engineer (구조 탭 근거 표시·로케일), pm (dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: app/web-next/lib/segment-axis.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/lib/market-sizing.ts, app/web-next/components/stages/market/SegmentAxisBasis.tsx, app/web-next/components/stages/market/SizingStructureTab.tsx, app/web-next/lib/sizing-payload.ts, app/web-next/lib/segment-remap.ts, docs/designs/2026-12-12-s1-consistency-design.md, docs/designs/2026-12-14-region-share-benchmark-prior-design.md, docs/decisions/DEC-20261214-07.md
spec: 2026-12-14-segment-axis-source-first-design
---

# 세그먼트 축의 출처

> **Status**: **implemented** (2026-12-14). 판정은 사용자 규칙 2026-12-14이며, 기록은
> `docs/decisions/DEC-20261214-07.md`다. 이 문서는 그 규칙을 계산 가능한 형태로 옮긴 SSOT다.
>
> **줄 번호 기준**: 2026-12-14 `origin/main`(`1660a1ac`)의 코드를 직접 읽어 확인했다. 경로는
> 특별히 적지 않으면 `app/web-next/` 기준이다. 구현자는 인용된 **코드 형태**를 앵커로 쓰고
> 줄 번호는 보조로 쓴다.
>
> **검증 범위**: 인용한 코드는 직접 읽었다. 예시는 **형식 예시**이며 실제 산출값이 아니다.

## 결론 (먼저)

**사용자 규칙(2026-12-14)**: 시장 구조의 세그먼트 축은 **출처가 정해져 있으면 그 출처에서
가져온다(준용)**. 출처의 증거가 세그먼트 구분을 말하면 **그 구분이 축**이다. 출처의 세그먼트
정보를 확정할 수 없을 때만 축을 **별도 리서치로** 만들고, 그 결과는 **리서치 기반(출처 기반
아님)이라고 라벨하고 출처를 함께 남긴다**. 리서치한 축을 출처에서 온 것처럼 표시하거나 조용히
지어내는 것은 **일관성 결함**이다.

| # | 항목 | 결정 | 한 줄 근거 |
|---|---|---|---|
| D1 | 출처 축의 캐리어 | 앵커 추출 호출 **1회**(`:1417`)의 스키마에 `segment_taxonomy`·`segment_taxonomy_basis`를 더한다. 새 검색 질의·새 LLM 호출 없음 | 권역 prior D2와 같은 이유: 이미 있는 증거를 같은 호출이 더 읽는다(R7 비용 상한 불변) |
| D2 | 파싱 | 이름·순서·점유율(있으면)을 **그대로** 읽는다. 형태가 깨지면(2개 미만·8개 초과·이름 없음·점유율 범위 밖·중복 이름) **분류 전체를 버린다** | 일부만 고쳐 쓰면 모델의 추측이 "출처의 구분"이라는 라벨을 얻는다. 축 없음은 사실이다 |
| D3 | 후보와 선택 | step 2 증거 풀(중복 통합·이상치 제외 **이전**)의 웹 접지 항목. 증거 등급(합의 → 중복 패배 → 이상치 제외) → 발췌 순서 → 라벨로 **하나를 채택하고 멈춘다** | 축은 언제나 **한 출처의 구조**다. 두 출처의 세그먼트 구조를 섞으면 아무도 발표하지 않은 축이 된다(권역 prior D6/D7과 같은 규율) |
| D4 | 정규화 | `code`만 `short_english_snake`로 정규화하고 **이름·순서는 보존**한다. 라틴 문자가 없는 이름(한글만)은 위치 코드(`seg_1`)를 쓰고 라벨이 원문을 나른다 | 코드는 기계 키이고 이름은 증거다. 번역을 지어내면 원문 이름이 사라진다 |
| D5 | 리서치 폴백 | 출처가 축을 말하지 않았으면 1단계 도출(큐레이션 목록 → 모델 정의)을 그대로 쓰되 `basis: "research"` + `derivation`(curated/model) + **그 도출이 기댄 출처**(큐레이션 산업명, 1단계 프롬프트에 주입된 외부 리서치 제목·URL)를 기록 | 라벨과 출처가 없으면 큐레이션 목록으로 만든 버킷이 그 산업의 공표 구분으로 읽힌다 |
| D6 | 범용 폴백 | 도출도 2개 미만이면 `GENERIC_SEGMENTS` + `basis: "generic"` — 화면 문구는 "범용 기본값 — 근거 없음" | 상수 폴백은 근거가 없다. 그 사실을 숨기면 축이 있는 것처럼 보인다 |
| D7 | 저장 | `SizingMatrix.segmentAxis`(추가 선택 필드 1개). 출처 축이면 출처(라벨·URL·연도·발췌 인덱스·원문 이름·점유율·기준), 리서치면 근거 출처 배열 | 버전 페이로드가 이미 불변 스냅샷이므로 근거도 그 스냅샷과 함께 간다 |
| D8 | 화면 | 구조 탭의 **세그먼트 행** 아래에 근거 한 줄: `출처 준용 — {출처}`(링크) / `리서치 기반 세그먼트화 — 출처: …`(＋"출처가 말한 구분이 아닙니다") / `범용 기본값 — 근거 없음` / `근거 미기록` | 출처에서 온 축과 우리가 만든 축은 같은 종류의 주장이 아니다. 라벨이 그 차이를 나른다 |
| D9 | 호환 | **가산 전용**. 필드 부재 = 규칙 이전 버전 → `근거 미기록`. 소급 라벨 없음. `segments`·`segmentReferences`·remap·검증 경로는 불변(축은 여전히 버전별 SSOT, 셀 키의 기준) | 과거 매트릭스에 거짓 라벨을 붙이지 않는다(권역 prior D13과 같은 원칙) |
| D10 | 점유율의 쓰임 | 발췌가 세그먼트별 점유율(%)을 주면 `segmentAxis.source.shares`에 **기록만** 한다. 믹스(권역×세그먼트)에 배정하지 않는다 | 전 세계 세그먼트 점유율은 권역별 믹스가 아니다. 여기서 배정하면 없는 정밀도를 만든다(step 3의 기존 금지 규칙 유지) |

## 1. 문제

### 1.1 오늘의 코드

`market-sizing-pipeline.ts:1151`–`1157`의 1단계 지시문은 세그먼트를 두 경로로만 만들게 한다 —
큐레이션된 수요 산업 목록을 그룹핑하거나, 목록이 없으면 모델이 산업 지식으로 정의한다. 그 뒤
`:1209`에서 2개 미만이면 `GENERIC_SEGMENTS`로 떨어진다. **어느 경로도 앵커의 증거를 보지 않고,
축이 어디서 왔는지 어디에도 남지 않는다.**

### 1.2 왜 결함인가

- **출처가 이미 축을 말했는데 버린다.** 앵커 단계는 이미 발췌를 읽는다(권역 분해를 그렇게 읽는다).
  같은 발췌가 "이 시장은 A 42% / B 33% / C 25%로 나뉜다"고 말했다면 그것은 **파이프라인 안에 있는
  증거**인데, 1단계는 그 증거를 보지 못한 채 다른 이름의 버킷을 만든다. 독자는 그 버킷을 그 산업의
  구조로 읽는다.
- **리서치 축이 출처 축처럼 보인다.** 큐레이션 목록으로 만든 축도, 모델이 지어낸 축도 화면에서는
  똑같이 "최종수요 세그먼트"다. 라벨이 없으면 독자는 "이 산업은 원래 이렇게 나뉜다"고 읽는다 —
  실제로는 우리가 만든 분해다.
- **그러나 출처를 섞어 되살리면 더 나빠진다.** 두 출처의 서로 다른 세그먼트 구조를 합치면 아무도
  발표하지 않은 축이 된다. 정직한 선택은 **한 출처의 구조를 이름으로 지목하거나, 없다고 말하는
  것**이다(권역 prior D6/D7의 같은 판단).

## 2. 규칙 (계산 가능한 형태)

축은 다음 순서로 **결정되고, 그 순서가 저장된다**:

1. **source** — step 2 증거 풀의 한 출처가 분류를 말했다 → 그 분류가 축이다. `basis: "source"`,
   `source: {label, url?, year?, excerptIndex, quotedNames[], shares?, shareBasis?}`.
2. **research** — 어느 출처도 말하지 않았다 → 1단계 도출이 축이다. `basis: "research"`,
   `derivation: "curated"|"model"`, `researchSources[]`(큐레이션 산업명 / 외부 리서치 제목·URL).
3. **generic** — 도출도 2개 미만 → `GENERIC_SEGMENTS`. `basis: "generic"`.

`app/web-next/lib/segment-axis.ts`가 이 순서를 순수 함수로 소유한다: `parseSegmentTaxonomy` →
`selectSourceSegmentAxis` → `sourceSegmentAxis` → `resolveSegmentAxis`. 파이프라인은 1단계에서
**잠정** 축(리서치/범용)을 만들고, step 2 증거 풀을 읽은 직후 확정한다 — 그 뒤 step 3·4·검증·저장이
모두 확정된 축을 본다(`segs`는 `let`, `:1209` → `:1462`대 확정).

**왜 리서치 축을 출처 축처럼 표시하면 안 되는가**: 축은 이 매트릭스의 **모든 셀 키**이고, 다운스트림
(S2 대상 범위 태그·진입시장 세그먼트·전파·보정)이 그 축을 참조한다. 라벨이 틀리면 독자는 "이 산업의
공표 구조가 이렇다"고 판단하고, 이후 모든 셀 배분이 그 잘못된 전제 위에서 정당화된다. 반대로
"리서치 기반"이라는 정직한 라벨은 틀린 구조를 만들지 않는다 — 그것이 이 설계가 사는 것이다.

## 3. 구현

### 3.1 추출 (신규 필드 2개, 새 호출 없음)

앵커 추출(step 2)의 `extraInstruction`이 `segment_taxonomy`를 읽는다: **발췌가 이 시장을 세그먼트로
나눠 제시한 경우에만**, 이름을 **원문 그대로·발췌 순서대로**, 바꾸거나 합치거나 새로 만들지 않고.
점유율은 발췌가 줄 때만 `share`. 구분이 없으면 필드 자체를 생략한다 — "일반적인 산업 분류를 기억으로
채우지 마세요"까지 지시문에 적혀 있다. 읽은 값은 `ExcerptGroundedItem.segmentTaxonomy`로
`validateExcerptItems`를 통과한다(형태 검증은 `parseSegmentTaxonomy`).

### 3.2 선택과 확정

파이프라인은 웹 접지 앵커 항목을 후보로 넘긴다. 등급은 중복 통합·이상치 제외 결과를 그대로 쓴다
(합의 0, 중복 패배 1, 이상치 제외 2) — 제외된 출처도 후보로 남아 최하위가 될 뿐이다. 선택은
**하나를 고르고 멈춘다**. 확정된 축은 1단계 요약에 한 줄로 덧붙는다(`segmentAxisSummaryLine`) —
1단계 잠정값을 덮어쓰지 않고 확정 사실을 더한다.

### 3.3 1단계 프롬프트

1단계 지시문은 이제 두 가지를 요구한다: (a) 제공된 자료(외부 리서치·큐레이션 목록)에 세그먼트 구분이
있으면 이름을 **요약·의역하지 말고 원문 그대로 인용**하고 어느 자료에서 왔는지 `note`에 적는다;
(b) 어느 자료도 주지 않으면 그 세그먼트화가 **무엇에 근거했는지**(큐레이션 산업명 또는 산업 지식)를
밝힌다 — 출처가 말한 구분인 척하지 않는다. 권역 note가 쓰는 정직성 규율과 같은 문장이다.

### 3.4 저장

`SizingMatrix.segmentAxis`(선택). 예:

```json
{"basis":"source","source":{"label":"…","url":"…","year":2026,"excerptIndex":0,
 "quotedNames":["Hyperscale construction","Colocation operations"],
 "shares":{"hyperscale_construction":42,"colocation_operations":33},"shareBasis":"revenue"}}
```

## 4. 화면

구조 탭(`SizingStructureTab.tsx`)의 **세그먼트 행** 값 아래에 근거 한 줄(`SegmentAxisBasis.tsx`):

| 상태 | ko | en |
|---|---|---|
| source | `출처 준용 — {출처}` (출처명이 링크, `(2026 · 발췌 0)`) | `Adopted from the source — {source}` (`(2026 · excerpt 0)`) |
| research | `리서치 기반 세그먼트화 — 출처: {출처들} (출처가 말한 구분이 아닙니다)` | `Research-based segmentation — sources: {sources} (NOT a segmentation the source states)` |
| generic | `범용 기본값 — 근거 없음` | `Generic default — no basis` |
| 레거시(필드 없음) | `근거 미기록` | `Basis not recorded` |

리서치 줄의 괄호 문장은 장식이 아니다 — 그 문장이 없으면 앞의 "출처:"가 출처가 말한 구분으로
읽힌다. 큐레이션 산업에는 `큐레이션 산업` 표지를 붙여 외부 리서치와 구분한다.

## 5. 호환

- **가산 전용**: 필드가 없는 버전은 그대로 렌더되고 `근거 미기록`으로 읽힌다. 레거시에 basis를
  소급 계산하는 코드는 없다(추측으로 과거 라벨을 만들지 않는다).
- **축의 지위 불변**: `segments`는 여전히 버전별 SSOT이고 셀 키의 기준이다. `segmentReferences`·
  `segment-remap`·`checkSegmentAxis`·저장 전 정합 점검은 바뀌지 않았다 — 출처 축도 같은 검증을
  통과한다(테스트 `s1-segment-axis.test.ts`가 확인).
- **다운스트림 무영향**: S2 대상 범위·진입시장 태그는 축 코드로만 참조하므로, 축 이름이 출처에서
  오든 도출에서 오든 계약은 같다.

## 6. 검증

| 항목 | 어디서 |
|---|---|
| 출처 분류를 그대로 채택(코드 정규화·순서·이름·근거 기록) | `tests/unit/s1-segment-axis.test.ts`, `tests/unit/market-sizing-web-grounding.test.ts` |
| 형태가 깨진 분류는 무시(이름 합성 없음) | `tests/unit/s1-segment-axis.test.ts` |
| 출처 없음 → 리서치 라벨 + 근거 출처 / 도출 실패 → generic | 같은 두 파일 |
| 레거시 매트릭스 → `근거 미기록` | `tests/unit/s1-segment-axis.test.ts` (렌더) |
| 리더 표면의 세 라벨 + 링크, ko/en | 같은 파일(렌더) |
| 축이 remap·검증 경로를 그대로 통과 | 같은 파일 |
| 기존 권역 prior·세그먼트 참조·매트릭스 가드 회귀 | `s1-region-prior`·`sizing-segment-refs`·`sizing-matrix-guard` |

## 7. 바뀌지 않는 것

앵커 총액의 추정량, 중복 통합·이상치 제외, 권역 prior의 하강 규칙, step 3·4의 단일 사슬, 셀 유도
공식, 저장 전 정합 점검, 보정 재유도 경로, 검색 질의 수·LLM 호출 수, 세그먼트 축의 SSOT 지위.
