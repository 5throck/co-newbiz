---
title: "S1 4-B·5-B의 국내/해외 분해 — 평평한 목록을 국내 → 해외(권역별) → 미분류로 나눈다"
status: implemented
date: 2026-12-14
owner: backend-engineer (스키마 추가 필드·추출 프롬프트·파서), frontend-engineer (그룹 렌더·로케일), pm (dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: app/web-next/lib/market-sizing.ts, app/web-next/lib/sizing-geography.ts, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/components/stages/market/GeographyTables.tsx, app/web-next/components/stages/market/SizingAnalysisTabs.tsx, app/web-next/locales/ko.json, app/web-next/locales/en.json, app/web-next/lib/region-prior.ts, docs/designs/2026-11-06-s1-quantitative-web-grounding-design.md
spec: 2026-12-14-s1-geographic-splits-design
---

# S1 4-B·5-B의 국내/해외 분해

> **Status**: **implemented** (2026-12-14). 이 문서는 같은 날 PR에서 착지한 표시 축의 SSOT다.
>
> **사용자 요구(2026-12-14)**: `/deals/<id>/s1`의 **수요 파이프라인(4-B)** 과 **규제 환경(5-B)**
> 섹션이 평평한 목록이다. **국내 / 해외**로 나누고, 해외는 **권역별**로 다시 나눠 읽고 싶다.

## 문제

두 섹션의 항목 타입 `DemandPipelineEntry`·`RegulatoryComparisonEntry`
(`app/web-next/lib/market-sizing.ts:64-85`)에는 지리 표식이 없다. 규제 항목의 `jurisdiction`은
자유 텍스트이고, 파이프라인 항목에는 아예 없다. 화면은 저장 순서(파이프라인은 tier 순)를 그대로
그리므로, 사용자는 한국 프로젝트와 해외 프로젝트를 눈으로 골라내야 한다.

## 결론 (먼저)

지리를 **저장 필드 두 개(선택)** 로 더하고, 화면은 그 두 필드로만 세 그룹을 만든다:
**국내 → 해외(권역별) → 미분류**. 값이 없으면 **추측하지 않고 미분류**로 보낸다.
분해는 **가산적**이다 — 새 필드는 선택이고, 규칙 이전 버전은 평면 표 그대로 렌더된다.

## 결정 1 — "국내"는 **한국**이다

- 국내 = 대한민국. 판단 기준은 **발주처 소재지 또는 프로젝트 부지(4-B)**, **규제가 적용되는
  관할권(5-B)** 이다.
- 국내는 **단일 그룹**이다. 지역(수도권/지방)으로 더 나누지 않는다 — 이 축은 "국내 vs 해외"를
  가르는 축이고, 국내 세분은 요구에 없다.

## 결정 2 — 6권역과의 관계: 국내는 **여섯 밖**

매트릭스의 6권역 코드(`PRIOR_REGION_CODES`, `app/web-next/lib/region-prior.ts:84`)는
`china`, `apac_ex_china`, `north_america`, `europe`, `mea`, `latam_row`이고 **한국을 포함하지
않는다**. 그래서:

- 6권역은 **해외의 좌표**다. 해외 항목만 `region` 하나를 갖는다.
- 국내에는 `region`이 **없다**. 국내 항목에 붙은 권역 값은 모순이므로 **버린다**(국내임은
  확정이고, 권역은 그 확정과 어긋난다).
- 6권역 밖의 해외(예: 일본 단독, 러시아)는 `scope: "overseas"` + **권역 없음**이다. 그 항목은
  해외의 하위 블록이 아니라 **미분류**에 놓인다 — 6권역 중 하나로 접어 넣는 순간 그 값은
  저장되지 않은 추측이 된다. (6권역 자체를 늘리지 않는 이유: 매트릭스 배분·가중치·prior·UI
  표가 모두 이 여섯에 묶여 있다. 표시 축 하나 때문에 그 축을 흔들지 않는다.)

## 결정 3 — 확정할 수 없으면 **미분류** (추측 금지)

미분류는 두 경우다:

1. `scope`가 없다 (파이프라인이 값을 받지 못했거나, 규칙 이전에 저장된 항목).
2. `scope: "overseas"`인데 권역이 없거나 모르는 코드다.

규칙:

- **언어·회사명·프로젝트명·관할권 문자열로 지리를 되짚지 않는다.** "한국어 이름이니 국내",
  "독일 회사이니 유럽"은 근거가 아니라 추측이다.
- 미분류는 국내/해외 **어느 쪽에도 세지 않는다**. 그래서 그룹 개수의 합이 섹션 전체 개수와
  정확히 같다(이중 계상 없음).
- 미분류 그룹은 **비어 있지 않을 때만** 그린다. 개수는 제목에 실린다.

## 결정 4 — 가산적이다 (레거시는 평면 표)

- 두 필드 모두 **선택**이다. 저장 스키마에서 필수가 되는 필드는 **없다**. 파이프라인·시드·
  수기 등록 어느 경로도 새 필드를 채우도록 강제되지 않는다.
- 지리 표식이 **하나도 없는** 목록(규칙 이전에 저장된 버전)은 그룹을 **만들지 않는다**: 한 줄로
  "이 버전에는 국내·해외 구분 정보가 없습니다"라고 말하고, 오늘과 **같은 평면 표**를 그린다.
  빈 그룹을 만들어 "국내 0 / 해외 0 / 미분류 N"처럼 보이게 하지 않는다 — 그건 없는 분해를
  있는 척하는 것이다.
- 저장 값은 읽기 시점에 **고치지 않는다**(백필·마이그레이션 없음).

## 데이터 — 추가한 필드

`app/web-next/lib/market-sizing.ts`:

```ts
export const GEOGRAPHY_SCOPES = ["domestic", "overseas"] as const;
export type GeographyScope = (typeof GEOGRAPHY_SCOPES)[number];

export interface GeographyTags {
  scope?: GeographyScope;        // 선택 — 없으면 미분류
  region?: PriorRegionCode;      // 선택 — 해외일 때만, 6권역 코드
}
```

`DemandPipelineEntry`와 `RegulatoryComparisonEntry`가 `GeographyTags`를 **extends**한다(중복
정의 없음, 기존 필드 무변경). `PriorRegionCode`는 `region-prior.ts`의 유니온을 그대로 쓴다 —
권역 코드의 SSOT를 두 개 만들지 않는다.

## 프롬프트 — step 4-B·5-B 추출에 지리를 **묻되, 모르면 비우라고** 말한다

`app/web-next/lib/market-sizing-pipeline.ts`의 두 추출 호출(수요 파이프라인·규제 비교)에
스키마 힌트와 문장을 더했다. 요지(4-B):

> `scope`는 발주처 소재지나 프로젝트 부지가 기준입니다 — domestic은 한국, overseas는 그 밖입니다.
> 해외면 `region`을 china|apac_ex_china|north_america|europe|mea|latam_row 중 하나로 적으세요
> (이 여섯 밖이면 생략). **확정할 수 없으면 `scope`와 `region`을 둘 다 생략하세요 — 언어·회사명·
> 프로젝트명만 보고 추측하지 마세요.**

5-B는 같은 문장을 관할권 기준으로 쓴다("그 규제가 적용되는 관할권이 기준", "관할권 문자열이나
언어만 보고 추측하지 마세요"). 프롬프트에 **생략 허용**을 명시하는 이유: 모델은 채우라는 요구가
있으면 빈칸을 그럴듯한 값으로 메운다. "모르면 비워라"가 없으면 미분류는 영원히 비고, 틀린 국내/
해외가 근거 있는 값처럼 저장된다.

## 파서 — 깨진 값은 **없음**이 된다 (다른 값이 되지 않는다)

`readGeographyTags(raw)` (`app/web-next/lib/sizing-geography.ts`)가 유일한 해석 지점이고,
두 추출 경로가 같은 함수를 쓴다:

| 입력 | 결과 |
|---|---|
| `scope: "domestic"` | `{ scope: "domestic" }` (권역은 버린다) |
| `scope: "overseas"`, `region: "europe"` | `{ scope: "overseas", region: "europe" }` |
| `scope: "overseas"`, 권역 없음/모르는 코드 | `{ scope: "overseas" }` → 미분류 |
| `scope` 없음/모르는 문자열 | `{}` (필드 없음) → 미분류 |
| 문자열이 아닌 값, 배열, 객체 | 그 필드 없음 |

모르는 `scope`일 때 **권역도 버리는** 이유: 권역만 보고 해외라고 정하는 것이 곧 추측이다.
함수는 입력을 변이하지 않는다.

## 화면 — 그룹은 목차다

`app/web-next/components/stages/market/GeographyTables.tsx`가 세 그룹을 놓고, 표는 호출자
(`SizingAnalysisTabs.tsx`)가 그린다 — **열과 셀은 분해 이전과 같다**(이 변경은 열을 만지지 않는다).

- 순서: **국내 → 해외(항목이 있는 권역만, `PRIOR_REGION_CODES` 순서) → 미분류(마지막)**.
- 제목에 **개수**를 실는다: `국내 (3)`, `해외 (5)`, `북미 (2)`, `미분류 (1)`.
- 제목 수준: 단계 제목이 h2, 섹션 제목이 **h3**(`sizing-step-title`)이므로 그룹은 **h4**,
  권역은 **h5**다. (요청 문면은 "h3/h4 under the section's h2"였고, 실제 문서 개요가
  h2 → h3(섹션)이라 한 단계씩 내려 h2 → h3 → h4 → h5로 유지했다. 의도 — 진짜 제목 요소로
  지리를 따라 이동할 수 있게 한다 — 는 그대로다.)
- 각 그룹은 `aria-label`을 가진 `section`(region landmark)이고, 표마다 `aria-label`이 그룹별로
  **다르다**(같은 이름의 표가 여럿이면 어느 표인지 알 수 없다).
- 표는 오늘과 같은 `.table-scroll`(`role="region"`, `tabIndex={0}`) 안에 남는다 — 키보드 가로
  스크롤 접근성은 분해로 바뀌지 않는다.
- 미분류에는 한 줄 설명을 붙인다(왜 여기 있는지).
- 권역 라벨은 **카탈로그**에서 온다(`regionChina`…`regionMea`). `region-prior.ts`의 한국어 라벨
  맵은 기계 문장용이고 화면 문구의 SSOT가 아니다 — 화면은 `REGION_LABEL_KEYS`로 카탈로그 키만
  찾는다.

## 로케일

`ko`(마스터)·`en` 두 카탈로그에 같은 키를 넣는다: `geographyDomestic`, `geographyOverseas`,
`geographyUnclassified`, `geographyGroupHeading`, `geographyGroupAria`, `geographyTableAria`,
`geographyUnclassifiedNote`, `geographyUnknownForThisVersion`, `regionChina`,
`regionApacExChina`, `regionNorthAmerica`, `regionEurope`, `regionMea`, `regionLatamRow`.
`i18n-parity`가 두 트리가 같은지, `locale-jargon-lint`가 내부 참조가 없는지 검사한다.

## 테스트

- `tests/unit/sizing-geography.test.ts` — 파서가 scope/region을 그대로 옮기는지, 모르는 값이
  **없음**이 되는지(다른 값이 아니라), 그룹핑이 국내/해외/미분류로 나누고 **개수가 합과 같은지**,
  빈 권역이 사라지는지, 레거시 목록이 `hasGeography: false`인지.
- `tests/unit/sizing-geography-render.test.ts` — 두 언어로 실제 렌더: h4/h5 제목과 개수,
  그룹별 `aria-label`, 권역 순서, 미분류 마지막, 빈 권역 없음, 레거시는 한 줄 안내 + 평면 표
  1개(그룹 없음), 그리고 `.table-scroll` 래퍼 유지.

## 비목표 (열어 두지 않은 것)

- 6권역 축 확장(일본·러시아 등 코드 추가) — 매트릭스 배분·prior·UI 표가 함께 움직인다.
- 국내 지역 세분(수도권/지방).
- 저장된 레거시 항목의 지리 **백필** — 근거가 없으므로 하지 않는다(미분류가 정직한 답이다).
- `jurisdiction` 자유 텍스트의 구조화(별도 축).

## 검증

`bun test`(렌더·스키마 스위트 + 신규 2파일), `tsc --noEmit`(web), `typecheck-baseline`,
`biome check`, `lint:i18n`, `validate:language`, `audit.ts`, `audit.ts --spec-check`.

## 구현 후속 (2026-12-15) — 읽기 시점 전역(global) 4-B·5-B 표시 정규화

> 위 결정 1~4는 그대로다. 이 절은 **표시 계층에서만** 추가된 후속을 기록한다. 저장된 버전 페이로드는 바뀌지 않는다 — 백필도, 마이그레이션도, 파서 변경도 없다.

- **왜 표시 계층인가.** 전역(global) 분석인데 4-B(수요 파이프라인)·5-B(규제 환경) 표에 국내(한국) 전용 행이 섞여 나오고, 지리 표식이 없는 레거시 행은 평면 표로 남아 "국내 → 해외(권역별) → 미분류" 목차가 깨졌다. 파서를 고치면 이미 저장된 버전의 페이로드 의미가 달라지므로(ADR-0005 불변 버전), 화면이 읽기 직전에 만드는 **복사본**만 정규화한다.
- **구현 위치.** 순수 모듈 `app/web-next/lib/s1-section-geography-display.ts` + 키워드 사전 `s1-section-geography-keywords.json`. 공개 함수는 `normalizeSectionGeography(entries, { section, marketGeography })`이고 `section`은 `"demandPipeline"`(4-B) 또는 `"regulatoryComparison"`(5-B)다. 입력 배열·객체는 변이하지 않는다.
- **정규화는 전역 모드에서만.** `resolveSectionMarketGeography`가 매트릭스의 지리 축을 먼저 보고 없으면(레거시 버전) 분석의 지리 축을 쓴다. `global`일 때만 다음을 적용하고, `domestic`·미기록(알 수 없음)은 입력을 그대로 돌려준다(기존 동작).
  - **4-B**: `scope:"domestic"` 행과 한국 전용 관할권/한국 전용 텍스트 행을 제외한다. 단 `scope:"global"`이면서 `koreaRole`이 있는 **글로벌 프로그램 행은 남긴다**(한국이 참여/시행 주체인 전 세계 프로그램).
  - **5-B**: `scope:"domestic"` 행과 관할권이 한국만인 행을 제외한다(한국 + 다른 관할권이 함께 있으면 다관할권 행으로 남긴다).
  - **레거시 미표식 행**: 보수적인 결정적 키워드/ISO 매핑으로 **표시용** `scope:"overseas"` + `region`을 붙인다. 여러 권역이 동시에 걸리거나 매핑이 없으면 추측하지 않고 **미분류**로 둔다(결정 3 그대로).
- **그룹 강제.** 전역 맥락에서 항목이 남아 있으면 `forceGrouped`가 참이고, 전부 미분류여도 레거시 평면 표로 되돌아가지 않고 "미분류" 그룹만 그린다. 제외·추론 건수는 `excludedCount`/`inferredCount`로 돌려준다.
- **배선.** `GeographyTables.tsx`(그룹 렌더), `SizingAnalysisTabs.tsx`, `useSizingReport.ts`, `SizingReport.tsx`, `MarketReport.tsx`가 이 모듈을 거치고, 저장 페이로드는 그대로 유지된다.
- **테스트.** `tests/unit/sizing-geography.test.ts`, `tests/unit/sizing-geography-render.test.ts`(40건 통과) — 전역/국내/미기록 모드, 4-B `scope:"global"`+`koreaRole` 보존, 5-B 다관할권 보존, 레거시 추론, 다권역·미매칭 미분류, 전부 미분류 시 그룹 강제, 입력 불변.
- **이번 후속에 포함되지 않은 것.** 파이프라인 프롬프트·파서의 전역 필터링은 **구현하지 않았다**. 새로 생성되는 버전도 저장 페이로드에는 4-B·5-B 국내 행이 남을 수 있고, 전역 표시는 읽기 시점 정규화가 담당한다. 파이프라인 쪽 필터링을 넣으려면 별도 설계·승인이 필요하다(이 절은 그 변경을 주장하지 않는다).
