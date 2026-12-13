---
title: "CAGR 구간 분할 — 전체 추세를 먼저 정하고, 추세가 뚜렷하게 꺾인 한 지점에서만 구간을 나눈다"
status: implemented
date: 2026-12-13
last_updated: 2026-12-13
owner: quant-methodologist (설계·방법), backend-engineer (TS 헬퍼·호출자), financial-analyst (파이썬 미러·KPI), pm (dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: docs/designs/2026-12-13-forward-demand-growth-weighted-mean-design.md, app/web-next/lib/financial-commentary.ts, app/web-next/lib/brownfield-financial-rubric.ts, python/driver_tree.py, python/kpi.py, app/web-next/lib/market-sizing-pipeline.ts, app/web-next/app/api/market-overview/industry/[industryId]/route.ts, db/migrations/0003_fact_and_assumptions.sql, db/data/co-newbiz.sqlite, tests/unit/fin-analyze.test.ts
spec: 2026-12-13-cagr-leg-segmentation-design
---

# CAGR 구간 분할 — 추세 우선, 전환점은 그 다음

- **Status**: **implemented** — 사용자 승인 2026-12-13, 같은 변경에서 구현(PR #1138). 승인 내용은 아래 승인 기록, 구현 편차는 §11.
- **승인 기록(2026-12-13, 사용자 결정)**: (1) 설계 승인 — 임계값 넷은 기본값 그대로(3점 / 부호 반대 / 60% / 30%). (2) **최소 구간 점 3 확정** — 1년 딥의 승격 여부를 혼자 결정하는 값이므로 코드에 이름 있는 상수(`DEFAULT_MIN_LEG_POINTS`)로 고정하고 그 이유를 주석으로 남긴다(§10 Q1 권고 채택). (3) **§10 Q2는 "고친다"** — `python/kpi.py`의 지수 고정 3 결함을 이번 변경 범위에 넣는다(7.7% → 11.8%). `tests/unit/fin-analyze.test.ts`의 고정값을 새 값으로 바꾸고, 지금 무방비인 `driver_tree.py` CAGR 노드(11.8)의 테스트를 함께 추가한다. (4) **§5.3.2의 복합 경로는 이번에 leg-aware로 만든다** — 셀 클램프가 풀려 음수 성장률이 들어오면 복합 경로가 실제로 반전할 수 있으므로, `rollupCagr`도 `cagrLegs()`를 통과시킨다(저장 스키마는 그대로).
- **지배 원칙(사용자 확정, 2026-12-13, 두 차례 정정 반영)**: *CAGR은 방향이 바뀌는 구간을 가로질러 평균하거나 측정해서는 안 된다. 오르다 꺾이면 오르는 구간(시작 → 전환점)의 CAGR을 먼저 계산하고, 내리는 구간(전환점 → 끝)의 CAGR을 따로 계산한다. 내렸다 오르는 경우도 같다.* 그리고 그 전환점은 **"방향이 바뀐 모든 지점"이 아니라 "전체 추세가 뚜렷하게 꺾인 지점"**이다 — 작은 흔들림마다 구간을 나누면 계열이 조각나서 아무것도 읽을 수 없다.
- **줄 번호 기준**: `origin/main` **`9eeb1891`** (2026-12-13, `#1132`·`#1135`·`#1136`·`#1137` 병합 후). 인용한 모든 줄은 이 커밋에서 다시 확인했다 — `sizing-propagation.ts`·`market-sizing-derivation.ts`·`sizing-correction.ts`는 이 네 PR에서 들어온 파일이고, 파이프라인의 단순 평균 줄도 그 사이 이동했다(§5.3). 구현자는 코드 형태로 위치를 잡고 줄 번호는 보조로만 쓴다.
- **검증 범위**: 인용한 줄과 코드는 직접 읽어 확인했고, `origin/main` `9eeb1891`로 fast-forward한 뒤 **전부 다시 확인**했다. §3.7·§2의 실데이터 수치는 `db/data/co-newbiz.sqlite`를 **읽기 전용**으로 열어 `fact_financial`에서 뽑았고(`sqlite3 -readonly`), 통계 계산은 손이 아니라 실행으로 확인했으며(`bun -e`, 2026-12-13), §1.4의 파이썬 두 값도 `python3 python/kpi.py`·`python3 python/driver_tree.py`를 직접 실행해 확인했다. 테스트는 실행하지 않았다 — 이 변경에는 아직 테스트가 없다(§7.1이 그 사실 자체를 지적한다).

## 결론 (먼저)

계열마다 **전체 추세를 먼저 추정하고**, 그 추세가 **뚜렷하게 꺾인 전환점 하나**가 네 조건을 모두 만족할 때만 구간을 나눈다. 전환점이 채택되지 않으면 지금과 **완전히 같은 단일 CAGR**을 보고한다 — 그러므로 기존 호출자의 출력은 대부분 움직이지 않는다. 채택되면 그때는 단일 대표값을 만들지 않고 구간별 CAGR을 연도와 함께 보고한다.

| # | 항목 | 결정 | 한 줄 근거 |
|---|---|---|---|
| D1 | 전체 추세 추정 | **Theil–Sen**(쌍별 기울기의 중앙값)을 **수준 계열**에 적합해 부호·크기를 기록한다 | 5점 안팎의 짧은 계열에서 OLS 기울기는 마지막 점 하나에 끌려간다 — 실데이터 태웅에서 OLS +47.1억/년 vs Theil–Sen +15.3억/년(§2.1). 중앙값은 그 한 점에 저항한다 |
| D2 | 전환점 탐색 | **최대 1개**. 양쪽 구간이 각각 `minLegPoints`개 이상인 내부 점만 후보 | 짧은 계열(DART 5개년)에서 2개 이상 전환점은 남는 자유도가 없다. k>1 확장안은 §3.3.3, **지금은 켜지 않는다** |
| D3 | 채택 조건(넷 다 만족) | ① 구간마다 **점 3개 이상** ② 두 구간 추세의 **부호가 반대** ③ 단일 추세 대비 **상대 SSE 감소 ≥ 60%** ④ 2구간 이동폭이 1구간 이동폭의 **≥ 30%** | 넷은 서로 다른 거짓을 막는다. 실데이터가 그 필요를 증명한다: 단조 상승 계열도 SSE 감소 78.1%를 낸다(한전KPS) — 부호 조건이 없으면 단조 계열이 쪼개진다(§2.2) |
| D4 | 왜 SSE이고 AICc/BIC가 아닌가 | **상대 SSE 감소율**을 쓴다. 정보기준은 쓰지 않는다 | n=5에서 4모수 조각모형의 AICc는 **정의되지 않고**(n−k−1=0), n=6에서도 뚜렷한 반전에 ΔAICc **+15.85**(단일 추세 선호)를 낸다 — 짧은 계열용으로 보정된 벌점이 실제 구조를 거부한다(§3.3.2) |
| D5 | 구간 CAGR | `legCagr = (to/from)^(1/n) − 1`, **n = 두 끝점의 기간 거리**(연 단위). 끝점 연도는 항상 함께 보고 | 실제로 지난 기간이다. 점 개수로 세면 결측이 성장률을 부풀린다. 무결측 계열에서는 기존 `pts.length − 1`과 동일값 |
| D6 | 전환점이 없을 때 | **지금 값 그대로** — 전체 구간 단일 CAGR 하나, 동작 변화 없음 | 대부분의 계열이 여기 속한다. 규칙이 조용히 모든 숫자를 바꾸면 안 된다 |
| D7 | 전환점이 채택됐을 때 | **단일 대표 CAGR을 만들지 않는다**(`headline = null`). 구간별 값을 연도와 함께 인쇄 | 반전을 가로지른 한 숫자는 방법이 틀린 값이다. 이 저장소의 기존 규율(값을 못 만들면 못 만들었다고 말한다)과 같은 형태 |
| D8 | 점이 2개 미만 / 기점·종점 ≤ 0 / 결측 연도 / 전체 보합 | 각각 `insufficient_points`, `cagr: null`+사유, `gapPeriods`(보간 없음), `cagr = 0` | 없는 값을 만들지 않는다. 값이 무의미하면 무의미하다고 말한다 |
| D9 | 임계값 소유·조정 | 기본값 넷(3점 / 부호반대 / 60% / 30%)은 **이 문서가 정하고 사용자가 조정**한다. 헬퍼는 옵션으로 열되 호출자는 기본값만 쓴다 | 임계값은 방법 결정이다. 한 곳(헬퍼 기본값)에만 두고 조정 경위를 이 문서에 남긴다 |
| D10 | 구현 형태 | TS 순수 헬퍼 **`cagrLegs()`** (`app/web-next/lib/cagr-legs.ts`) + 파이썬 미러 **`cagr_legs()`** (`python/cagr_legs.py`). 계산 전정밀, **반올림은 표시 계층에서만** | 같은 규칙이 두 언어에 있으면 갈라진다(§1.4에 이미 갈라진 실례). 공용 픽스처로 동일성 고정 |
| D11 | 적용 범위 | **계열 → CAGR 생산 지점 4곳**(§5.1). **비율 집계 지점은 다른 질문**(§5.3.1). 복합 경로를 만드는 곳은 있다(`rollupCagr`·`bottomUpFrom`) — 클램프 때문에 경로가 단조라 지금은 분할할 것도 없다(§5.3.2) | 가중 평균은 구성요소 요약이고 경로의 CAGR이 아니다 |
| D12 | 입도 | 연·분기·월 라벨(`YYYY`, `YYYY-Qn`, `YYYY-MM`)만. 일 단위는 `unsupported_grain` | 일별 시세 계열의 구간 분할은 수천 구간을 낳는다. 그 계열에 CAGR을 쓰는 곳은 없다(§5.4) |

---

## 1. 문제

### 1.1 지금 코드가 하는 일

네 곳이 **서로 다른 규칙**으로 계열의 첫 점과 끝 점을 이어 CAGR을 만든다. 어느 곳도 중간을 보지 않는다.

| # | 위치 | n | 기점 조건 | 반올림 |
|---|---|---|---|---|
| 1 | `app/web-next/lib/financial-commentary.ts:41–48` `cagr()` | `years.length − 1` (점 개수) | `first <= 0` → null | 없음(표시에서 `toFixed(1)`) |
| 2 | `app/web-next/lib/brownfield-financial-rubric.ts:195` | `pts.length − 1` (점 개수) | `first > 0 && last > 0` | 없음(`fmtSignedPct`) |
| 3 | `python/driver_tree.py:179–202` `compute_cagr()` | `int(마지막 연도) − int(첫 연도)` (연 거리) | `first_val <= 0` → null | `round(x, 1)` |
| 4 | `python/kpi.py:158–167` | **고정 3** | `rev_start > 0` | `round_pct` |

### 1.2 실데이터가 보여주는 것 — 태웅 (DART `fact_financial`, 매출액, 억원)

| 연도 | 2021 | 2022 | 2023 | 2024 | 2025 |
|---|---|---|---|---|---|
| 매출 | 3,223.3 | 3,938.7 | 4,437.6 | 3,863.2 | 3,496.5 |

- 지금 코드의 값: **+2.1%**(4기간 전체 CAGR). 화면 문구는 "연평균 +2.1% 수준으로 **완만한** 성장 추세입니다"(`financial-commentary.ts:102–106`).
- 실제 궤적: **2021→2023 연평균 +17.3% 상승** 후 **2023→2025 연평균 −11.2% 하락**.
- 2.1%는 어느 구간에서도 실제로 일어난 성장률이 아니다. 상승과 하락을 기하평균한 잔여물이고, 독자는 그것을 "완만한 성장"으로 읽는다. **방향 전환을 가로지른 CAGR은 계열의 어떤 시점에서도 참이 아닌 수**다.

### 1.3 파급

- 판정 임계값에 직접 들어간다: `brownfield-financial-rubric.ts:198–204`가 `cagr*100 >= r.cagrPass`로 `pass/partial/fail`을 정하고, 그 판정이 S9 DD 초안의 빌트인 항목이 된다.
- `python/kpi.py`의 값은 정규화 모델 KPI 표에, `python/driver_tree.py`의 값은 ROIC 드라이버 트리에 실린다.

### 1.4 이미 갈라진 실례 (D10의 근거)

같은 픽스처(`tests/fixtures/canonical-model-sample.json`, 매출 2023=1000 → 2024=1100 → 2025=1250)에서 두 파이썬 경로가 다른 값을 낸다. **같은 파일, 같은 계열, 같은 구간(`2023→2025`)** 이고 다른 것은 지수 하나다.

| 경로 | 식 | 결과 |
|---|---|---|
| `kpi.py:158–167` | `(1250/1000)^(1/3) − 1` — 지수 **고정 3** | **7.7%** (실행 확인: `python3 python/kpi.py <픽스처>` → `"revenue_3yr_cagr": {"value": 7.7}`) |
| `driver_tree.py:179–202` | `n = 2025 − 2023 = 2` → `(1250/1000)^(1/2) − 1` — 연 거리 | **11.8%** (실행 확인: `python3 python/driver_tree.py <픽스처>` → 노드 `roic.nopat.revenue.growth.cagr` = `{"2025": 11.8}`) |

- **원인은 계열 불일치가 아니라 n의 정의 불일치다.** `kpi.py`는 점 개수(3개년)를 지수로 쓰는데 구간은 2년이다 — 2년 성장을 3으로 나눈 값이라 산술적으로 어긋난다. `driver_tree.py`는 실제 경과 기간을 쓴다.
- `tests/unit/fin-analyze.test.ts:35–39`가 7.7을 고정한다. 그리고 `python/driver_tree.py`의 CAGR 노드 값(11.8)을 단언하는 테스트는 **없다**(`grep cagr tests/unit/driver-tree.test.ts` 0건 — 그 테스트는 ROIC·NOPAT·YoY만 고정한다). 즉 지금은 7.7만이 테스트로 지켜지고 11.8은 무방비다. TS 헬퍼와 파이썬 미러를 하나로 두는 이유가 이것이고, 어느 쪽을 정본으로 할지는 §10 Q2다.

---

## 2. 왜 극값(extremum) 분할이 아닌가 — 대안 기각

이 절의 수치는 모두 실행으로 확인했다. §2.1·§2.2는 **실데이터**(`fact_financial`, 매출액), §2.3의 8점 계열은 규칙 차이를 드러내려고 만든 계열이다(실데이터에 8개년 계열이 없다 — 저장소의 DART 계열은 3~5점이다).

### 2.1 대안 A — 엄격한 국소 극값마다 분할 (기각)

**우리기술**(매출, 억원): `2021 521.4 → 2022 494.9 → 2023 631.7 → 2024 712.5 → 2025 871.4`

- 극값 규칙: 2022의 1년 하락이 국소 최소라서 구간 2개 → **2021→2022 −5.1%**, **2022→2025 +20.7%**.
- 전체 추세(Theil–Sen): **+98.3억원/년, 5년 CAGR +13.7%** — 지배적 방향은 명백히 상승이다.
- 즉 극값 규칙은 **1년짜리 흔들림**을 "하락 국면"으로 승격시켜, 전체가 우상향인 계열에 하락 CAGR을 하나 만들어 낸다. 사용자가 지적한 조각화가 정확히 이것이다.

### 2.2 대안 B — 고정 최소 구간 길이만 적용 (기각)

최소 구간 3점 + 극값 규칙을 함께 쓰면 우리기술은 2점짜리 첫 구간이 사라져 1구간이 된다(개선). 그러나 **누적된 구간이 3점을 넘은 뒤의 흔들림은 여전히 전환점이 된다.** 만든 계열(2017–2024): `100, 110, 120, 115, 125, 135, 140, 120`

- 극값 규칙: 4구간 — 9.5% / **−4.2%**(120→115 흔들림) / 6.8% / −14.3%
- 최소 3점 + 극값: 3구간 — 4.8% / 6.8% / −14.3% (**115의 흔들림이 아직 남아 있다**)
- 추세 우선(이 설계): 2구간 — 2022 전환점 채택(상대 SSE 감소 **60.9%**, 부호 반대, 이동폭 **42.9%**, 양쪽 3점 이상) → **2017→2022 +6.2% / 2022→2024 −5.7%**, 전체 5년 CAGR은 +2.6%였음

최소 길이만으로는 "짧은 흔들림"을 막지만 "긴 구간 안의 흔들림"은 못 막는다. 두 대안 모두 기각한다.

### 2.3 대안 C — 수동 판단 / 임계값 없는 휴리스틱 (기각)

태웅 하나만 봐도 사람은 "+2.1% 성장"이라고도, "17% 성장 후 11% 하락"이라고도 정당하게 쓸 수 있다. 두 답은 15%p 차이인데 **어느 규칙으로 냈는지 기록이 남지 않고**, 테스트로 고정할 수 없고, 판정 근거(`basis`)가 사람마다 달라진다. S9 게이트 입력으로 쓰이는 값이 재현 불가능하면 감사도 불가능하다.

### 2.4 대안 D — 정보기준(AICc/BIC)으로 채택 판정 (기각)

- **n=5에서 정의되지 않는다**: 조각모형은 모수 4개(기울기·절편 ×2)이고 AICc의 분모 `n−k−1 = 0`이다. 이 저장소 DART 계열의 표준 길이가 5개년이다(`dart-financial-facts` 동기화가 5년).
- **n=6에서도 실제 구조를 거부한다**: 만든 계열 `100,118,140,152,140,128`(눈에 뚜렷한 반전)에서 ΔAICc = **+15.85**(단일 추세 선호). 짧은 n용 벌점이 구조를 벌한다.
- 그래서 채택 기준은 **상대 SSE 감소율**(스케일 자유, 해석 가능: "두 직선이 오차를 %만큼 줄였는가")로 정하고, 정보기준은 쓰지 않는다.

---

## 3. 규칙 (구현될 형태 그대로)

### 3.1 입력 정규화

1. 기간 라벨 오름차순 정렬(문자열 비교가 아니라 §3.6의 기간값 기준).
2. `value === null`인 점은 버린다(기존 `seriesPoints`·`seriesMap`이 이미 그렇게 한다).
3. 같은 라벨 중복은 **입력 순서상 마지막 값** 채택 + `duplicatePeriods` 기록.
4. 남은 점이 2개 미만이면 `status = "insufficient_points"`, `legs = []`, `headline = null`.

### 3.2 1단계 — 전체 추세 (추세 우선)

```
x = 0..k−1 (순번), y = 값
theilSenSlope = median{ (y_j − y_i) / (j − i) | 0 ≤ i < j ≤ k }
direction = sign(theilSenSlope)   // 상승 / 하락 / 보합(정확히 0)
magnitude = theilSenSlope          // 수준 단위/기간 (예: 억원/년)
```

- **왜 Theil–Sen인가**: 쌍별 기울기의 중앙값이라 **한 점의 이상치에 저항**한다. 태웅에서 OLS 기울기 +47.1억/년 vs Theil–Sen +15.3억/년 — OLS는 마지막 해 급락이 만든 지렛대에 끌려 "연 +47억씩 성장"이라는, 어느 구간에도 없는 기울기를 낸다. 짧은 계열(3~8점)에서 이 차이는 결정적이다. OLS 절편·SSE는 **채택 판정(D3③)** 에만 쓰고, 방향 판정에는 쓰지 않는다.
- 전체 추세의 부호는 **문장의 방향 단어**를 정한다("우상향", "우하향", "보합"). **숫자는 여전히 전체 구간 CAGR**이다(전환점이 없을 때). 둘의 부호가 다를 수 있으므로(예: `100,130,120,110,105` — 추세 하락, 종점 CAGR +1.2%) 문장은 그 불일치를 숨기지 않는다(§4.1).

### 3.3 2단계 — 전환점 탐색과 채택 (최대 1개)

#### 3.3.1 후보와 네 조건

후보 `c`는 `c ≥ minLegPoints − 1` 이고 `k − c ≥ minLegPoints − 1`을 만족하는 내부 점(양쪽 구간이 각각 3점 이상 → 최소 5점 계열). 후보 `c`는 다음을 **모두** 만족할 때만 채택된다.

| 조건 | 검정 | 기본값 | 무엇을 막는가 |
|---|---|---|---|
| ① 최소 구간 길이 | 양쪽 구간 점 개수 | **3점** | 1~2점짜리 구간이 "국면"으로 승격되는 것 (우리기술의 2022 딥) |
| ② 부호 반대 | `sign(theilSen(A)) ≠ sign(theilSen(B))`, 둘 다 0 아님 | 필수 | 같은 방향의 **가속·감속**을 반전으로 오인하는 것 (비에이치아이, 한전KPS) |
| ③ 유의한 개선 | `(SSE_single − SSE_piecewise) / SSE_single ≥ 0.60` | **60%** | 전환점이 사실상 아무것도 설명하지 못하는 경우 |
| ④ 수준 이동폭 | `|y_c − y_k| / |y_c − y_0| ≥ 0.30` | **30%** | 기울기만 살짝 꺾이고 수준은 거의 안 움직인 "통계적 반전" |

- `SSE_single` = 전체에 OLS 직선 하나를 적합한 잔차제곱합, `SSE_piecewise` = 두 구간에 각각 OLS 직선을 적합한 잔차제곱합의 합. 둘 다 **수준 계열**에서 계산한다(로그 아님 — 수준의 이동폭이 조건 ④의 대상이므로 단위를 맞춘다).
- 후보가 여럿이면 **③의 감소율이 가장 큰 후보**를 먼저 검정하고, 그 후보가 ①②④를 통과하면 채택한다. 통과하지 못하면 **다음 후보를 시도하지 않고 전환점 없음으로 끝낸다** — "가장 좋은 후보가 자격 미달이면 반전은 없다"가 가장 단순하고, 후보를 순차 재시도하면 ③이 사실상 무력해진다. 각 후보의 검정 결과는 `candidates[]`에 남겨 근거를 남긴다.
- `rejectedBy`를 반환해 **어느 조건에서 떨어졌는지**를 남긴다. 이 필드가 없으면 "왜 안 쪼갰나"를 나중에 아무도 설명 못 한다.

#### 3.3.2 기본값의 근거 (실데이터)

| 계열(매출) | 상대 SSE 감소 | 두 구간 부호 | 이동폭 | 채택 | 떨어뜨린 조건 |
|---|---|---|---|---|---|
| 태웅 (3,223→3,939→4,438→3,863→3,497) | **98.2%** | 상승 / 하락 | 77.5% | **채택** (2023) | — |
| 비에이치아이 (2,349→3,302→3,674→4,047→7,741) | 49.9% | 상승 / 상승 | 306.9% | 거부 | ② 부호 |
| 한전KPS (13,806→14,291→15,339→15,571→15,765) | **78.1%** | 상승 / 상승 | 27.8% | 거부 | ② 부호(④도 미달) |
| 우리기술 (521→495→632→713→871) | 후보 없음 | — | — | 거부 | ① 점 3개 |
| 삼미금속 (768→764→738, 3점) | 후보 없음 | — | — | 거부 | ① 점 3개(계열 자체가 3점) |
| 만든 계열 `100,112,106,118,111,124` | **−5.8%** | 상승 / 상승 | 300% | 거부 | ③ SSE |

- **결정적 관찰**: 한전KPS는 **단조 상승**인데 상대 SSE 감소가 **78.1%**다. 즉 50~90% 사이 어떤 SSE 임계값도 단조 계열을 걸러내지 못한다. 단조 계열을 막는 것은 **② 부호 조건**이고, ③은 "설명력이 거의 없는 전환"을 막는 거친 물질성 게이트다. 그래서 넷은 **논리곱**이어야 한다.
- ③의 값은 60%로 둔다: 이 저장소의 실제 채택 사례(태웅 98.2%)와 만든 반전 사례(98.2%)에 충분히 여유가 있고, 거부 사례(비에이치아이 49.9%)보다 위에 있다. 50%로 낮추면 조건 ②가 완화될 경우 단조 계열이 경계에 걸린다.
- ①의 3점은 **표준 DART 계열 길이 5점에서 후보가 정확히 하나**가 되게 한다(3+3−1 = 5). 2점으로 낮추면 우리기술이 쪼개진다(§10 Q1의 표).

#### 3.3.3 k>1 확장 (지금은 켜지 않는다)

확장 방식 두 가지: (a) 채택된 구간들을 **재귀적으로** 각각 다시 검정(같은 네 조건, 최소 점 3) — 구현이 단순하고 각 전환점이 같은 근거를 갖는다. (b) 전 구간 분할을 **동적계획법**으로 탐색하고 구간 수 벌점(BIC)으로 고름 — n이 커야 의미가 있고 §2.4의 이유로 정보기준이 불안정하다.

**결정**: (a)를 설계로 남기고 **이번에는 `maxBreaks = 1`로 고정**한다. 이유: (i) 이 저장소 계열의 90%가 5점 이하라 두 번째 전환점은 양쪽 3점 조건을 만족할 수 없다(5점 → 불가능, 8점 → 겨우 하나). (ii) 두 번째 전환점부터는 임계값 조합이 검증되지 않은 채 값을 더 바꾼다. 확장이 필요해지는 신호는 "8점 이상 계열이 실제로 생기고 3구간 이상이 반복 관측되는 것"이다.

### 3.4 구간별 CAGR

```
periods = periodValue(to) − periodValue(from)              // §3.6, 연 단위 실수
cagr    = (from.value > 0 && to.value > 0 && periods > 0)
            ? (to.value / from.value) ** (1 / periods) − 1
            : null
reason  = cagr === null ? ("non_positive_endpoint" | "non_positive_periods") : null
gapPeriods = from 과 to 사이에 입력에 없는 기간 라벨
```

- **양 끝점을 모두 검사한다.** 기존 코드는 기점만 본다. 종점 ≤ 0인 계열(영업손실 전환 직후 등)에서 성장률은 똑같이 무의미하다. 기존 호출자에는 영향이 없다 — 종점 ≤ 0이면서 기점 > 0인 계열에 지금 값이 나오는 곳은 없다(`financial-commentary.ts:46`의 `!last`, `brownfield-financial-rubric.ts:195`의 `last > 0`이 이미 거른다).
- **n은 기간 거리**(D5). `YYYY` 라벨의 무결측 계열이면 점 개수 −1과 같으므로 기존 값이 그대로 재현된다.
- **계산은 전정밀, 반올림은 표시 계층에서만.** 파이썬 3번 호출자의 출력이 바이트 단위로 유지된다(`round(round(x,1),1) == round(x,1)`).
- **전환점이 없을 때도 `legs`는 길이 1**이고 그 값이 `headline`과 같다. 호출자 코드가 한 경로만 갖게 한다.

### 3.4.1 변이점 앵커와 합성 불변식 (사용자 재확인, 2026-12-13)

전환점은 계산의 **부산물이 아니라 앵커**다. 구간은 그 점을 기준으로 나뉘고, 보고도 그 점을 기준으로 한다.

1. **변이점을 먼저 말한다.** 구간을 보고하는 모든 표면은 변이점의 연도를 명시하고 **그 점을 사이에 둔 두 구간**(전환점 이전 / 이후)으로 제시한다 — 예: `2023년 변이점 — 2021→2023 연평균 +17.3% (상승), 2023→2025 연평균 −11.2% (하강)`. 구간 목록만 인쇄하고 변이점을 빠뜨리는 보고는 없다. 구조적 반환값도 `breakPeriod`(변이점 라벨)와 각 구간의 두 끝 연도를 함께 돌려준다. 채택 시 단일 대표 CAGR을 그 옆에 함께 내놓지 않는다(§3.3, D7).
2. **변이점은 두 구간에 모두 속한다.** 1구간의 끝점이고 2구간의 시작점이다(`legs[0].toPeriod === breakPeriod === legs[1].fromPeriod`, 두 구간의 점 개수 합 = 계열 점 개수 + 1). 어느 한 구간에서 변이점을 빼면 그 해가 보고에서 사라진다 — 오프바이원이 만드는 결측이다.
3. **합성 불변식.** 두 구간 CAGR과 기간 거리로 전체 기간 변화를 정확히 복원할 수 있어야 한다:
   `(1 + g₁)^n₁ × (1 + g₂)^n₂ = value_end / value_start` (전환점 미채택이면 `(1 + g)^n = value_end / value_start`).
   g는 각 구간의 두 끝점에서 계산되고 n은 그 두 끝점의 기간 거리이므로, 이 등식은 변이점이 양쪽에 다 들어 있을 때만 성립한다. 그래서 이 등식이 **변이점 앵커의 검정**이 된다(테스트가 그 형태로 고정한다).
4. 구현은 이 항목을 `app/web-next/lib/cagr-legs.ts`의 `breakPeriod` 필드와 두 호출자의 문면으로 옮겼고, 불변식은 `tests/unit/cagr-legs.test.ts`의 세 테스트(구간이 변이점에서 만나는지, 채택 계열 전체의 합성, 변이점을 한쪽에서 뺀 경우의 실패)로 고정했다.

### 3.4.2 복합 경로의 저장 계약 — 반전은 한 숫자로 저장하지 않는다 (2026-12-13 리뷰 N1)

`consistency.bottomUpCagr`은 스키마상 **필수 숫자**다. 2026-12-13 리뷰가 지적한 결함은 그 자리에 **마지막 구간 값**을 넣고 아무 표시도 남기지 않은 것이었다 — U자 복합 경로 `[100, 80, 77.5, 85.63, 101.41]`(전체 +0.35%)에서 화면·프롬프트가 `+14.4%`만 인쇄해 "시장이 연 14.4% 복리 성장"으로 읽히게 만들었다.

**저장 계약(가산 필드만, 스키마 파괴 없음)**:

| 필드 | 값 | 의미 |
|---|---|---|
| `bottomUpCagr` | 숫자(종전 그대로) | 단조 경로면 전체 기간 CAGR, 반전 경로면 **마지막 구간**의 CAGR |
| `bottomUpCagrBasis` | `"single"` \| `"last_leg"` | 위 숫자가 어느 것인지. 이 필드가 없으면 소비자는 숫자 하나만 보고 판단해야 한다 |
| `bottomUpCagrBreakPeriod` | 기간 라벨 | 복합 경로가 꺾인 해 |
| `bottomUpCagrLegs` | `[{fromPeriod, toPeriod, cagrPct}]` | 구간 전부와 그 연도(퍼센트 1자리) |

**표시 계약**: `basis === "last_leg"`이면 그 숫자는 **단독으로 인쇄되지 않는다**. `app/web-next/lib/sizing-cagr-display.ts`의 `storedCagrView()`가 그 판정을 한 곳에서 하고, `StoredCagrValue`(요약 카드·전망 표·보정 미리보기·정합 차트)와 `cagrPromptValue()`(추천·자문·시너지 프롬프트)가 구간과 연도를 함께 인쇄한다. 유한하지 않은 값은 `NaN%`가 아니라 "미측정 / not measured / n/a"로 인쇄한다.

**도달 가능성(확인 결과)**: 오늘 이 상태는 **쓰기 경로로 도달할 수 없다**. ① 파이프라인은 셀 CAGR을 저장 시 `[0, 0.25]`로 클램프하고(`market-sizing-derivation.ts:126`), ② 저장 전 정합 점검 `checkMatrixConsistency`가 `CAGR_RANGE`로 음수를 거부하며(파이프라인·보정), ③ `seed` 라우트도 **같은 점검을 422로 강제**한다(`seed/route.ts:139–166`). 따라서 반전은 (i) 그 점검이 생기기 전에 저장된 과거 payload, (ii) 클램프·범위를 푸는 승인된 변경(음수 성장률 수용), (iii) 직접 DB 편집으로만 들어온다. 이 필드가 필요한 이유가 그것이다 — (ii)가 오면 소비자는 이미 `last_leg`를 읽을 준비가 되어 있어야 하고, (i)·(iii)는 오늘도 읽힌다.

### 3.5 경계·결측 (D8의 상세)

| 상황 | 동작 | 근거 |
|---|---|---|
| 길이 0 또는 1 | `insufficient_points`, `legs: []`, `headline: null` | 두 점이 없으면 CAGR이 없다. 호출자 4곳 모두 지금도 null/N/A |
| 계열 전체가 같은 값 | 단일 구간, `direction: "flat"`, `cagr = 0`, `status: "single_trend"` | `(x/x)^(1/n) − 1 = 0`은 참이다 |
| 기점 ≤ 0 또는 종점 ≤ 0 | 그 구간만 `cagr: null` + 사유. 구간은 연도·방향과 함께 보고 | §3.4 |
| 중간 연도 결측 | 보간 없음, `periods`는 기간 거리, `gapPeriods`에 명시 | 없는 값을 만들지 않는다 |
| 중복 라벨 | 마지막 값 채택 + `duplicatePeriods` | 결정론 |
| 일 단위·자유 문자열 라벨 | `unsupported_grain`, `legs: []` | D12 |
| 5점 미만(후보 없음) | 단일 구간(정상 동작). `breakTest: null` | 전환점을 검정할 자유도가 없다 |

### 3.6 기간값

```
YYYY     → year
YYYY-Qn  → year + (n − 1)/4
YYYY-MM  → year + (month − 1)/12
그 밖     → unsupported_grain
```

`fact_market_observation.period_id`는 `md_period`를 참조하고 그 `period_type`이 `date|month|quarter|year`다(`db/migrations/0001_master_data.sql:52–53`). 저장소가 이미 입도를 구분하므로 이 규칙은 그 구분을 그대로 쓴다.

### 3.7 수치 예시 (실행 확인, 2026-12-13)

**예시 1 — 태웅(실데이터)**: 전체 추세 +15.3억/년(상승), 5년 CAGR +2.1%. 전환점 2023 채택(SSE 감소 98.2%, 부호 반대, 이동폭 77.5%) → **2021→2023 +17.3% / 2023→2025 −11.2%**, 단일 대표값 없음.

**예시 2 — 만든 계열(8점)**: §2.2의 2017–2024 계열 → 전환점 2022 채택(60.9% / 부호 반대 / 42.9%) → 2구간. 참고로 이 계열의 ③ 값 60.9%는 기본값 60%에 **턱걸이**다 — §10 Q1에서 조정 대상 1순위로 지목하는 이유다.

---

## 4. 호출자가 보여주는 것

원칙: **단일 구간이면 지금과 똑같이**, **전환점이 채택되면 대표값 대신 구간 목록**. 연도는 언제나 함께 인쇄한다.

### 4.1 `financial-commentary.ts` — 요약 카드

**바뀌기 전** (태웅)

```
label: 매출액 5년 CAGR
value: +2.1%
say:   대상 회사의 매출이 연평균 +2.1% 수준으로 완만한 성장 추세입니다.
```

**바뀐 뒤 — 전환점 채택**

```
label:    매출액 구간별 CAGR (2구간)
value:    null                      // UI는 N/A를 표시한다(기존 null 경로)
trend:    "down"                    // 마지막 구간 방향
trendText: ▼ 최근 구간 2023→2025 −11.2%
say:       대상 회사의 매출이 2021→2023 연평균 +17.3% 상승한 뒤 2023→2025 연평균 −11.2% 하락했습니다.
           2023년에 추세가 뚜렷하게 꺾여 단일 CAGR을 표시하지 않습니다 — 구간별 값을 보세요.
```

**바뀐 뒤 — 전환점 없음(단조·보합 등)**: 위 "바뀌기 전"과 **완전히 동일한 문자열**. 이 동일성이 회귀 방지선이다(이 함수를 고정하는 테스트는 현재 없다 — §7.1).

**추세와 숫자의 부호가 다를 때**(§3.2) — 문장이 그 사실을 말한다:

```
say: 매출의 기울기는 하락 추세이나 종점 기준 연평균 CAGR은 +1.2%입니다 — 2024→2025 반등이 전체 값을 끌어올렸습니다.
```

문구를 고른 이유:

- "**구간별 CAGR**"을 라벨에 넣는다. `value: null`만 두면 "데이터 없음"으로 읽힌다. 라벨이 사유를 말하면 N/A는 결함이 아니라 정보다.
- "**상승한 뒤 … 하락했습니다**" — 방향 단어. 숫자 둘만 나열하면 어느 쪽이 먼저인지 흐려진다.
- "**2023년에 추세가 뚜렷하게 꺾여**" — 채택 사유를 한 조각 남긴다. 왜 쪼갰는지 말하지 않으면 독자는 임의 분할로 읽는다.
- "**단일 CAGR을 표시하지 않습니다**" — 왜 숫자가 없는지 명시한다. 기존 규율(값을 못 만들면 못 만들었다고 말한다)과 같은 형태.
- `trend`는 마지막 구간 방향. "지금 어디로 가는가"는 사실이고 화살표 계약과 맞는다.

### 4.2 `brownfield-financial-rubric.ts` — `revenue_5y` 판정

1. 전환점 없음 → **지금과 동일**(`status`·`basis`·`metrics` 불변).
2. 전환점 채택 → **마지막 구간의 CAGR에 기존 임계값을 적용**하고 결과를 **`partial` 상한으로 캡**(`pass`→`partial`, `partial`·`fail` 유지).
3. `metrics`에 구간마다 한 행, `basis`는 구간 전부를 연도와 함께.

**바뀌기 전** (정정: 2026-12-13 리뷰 N3 — 이 블록은 이전에 `pass`로 적혀 있었으나 **사실이 아니다**)

```
basis:   5개년 CAGR +2.1%(충족 ≥+5%), 최근 YoY −9.5%
status:  partial
metrics: [최근 매출(2025) 3,497억원, 5개년 CAGR +2.1%, 최근 YoY −9.5%]
```

기본 임계값은 `cagrPass = 5`이므로 전체 기간 +2.1%는 **충족이 아니다**. `cagrPartial = 0`을 넘으므로 **부분충족**이고, `yoy < 0`이 `pass`를 막는 조건과도 일치한다. 즉 이 항목은 지금 **`partial` → `fail`** 로 내려간다(성장이 아니라 최근 두 해의 하락이 판정을 정한다).

**바뀐 뒤 (전환점 2023)**

```
basis:   5개년 추세 — 2023년 변이점: 2021→2023 연평균 +17.3% (상승), 2023→2025 연평균 −11.2% (하강).
         전환점 채택(SSE 감소 98.2%). 최근 구간 기준 판정(충족 ≥+5%), 상한 미적용. 최근 YoY −9.5%
status:  fail
metrics: [최근 매출(2025) 3,497억원, 2021→2023 CAGR +17.3%, 2023→2025 CAGR −11.2%, 최근 YoY −9.5%]
```

**다른 네 회사는 판정이 바뀌지 않는다** — 전환점이 채택되지 않으면 §1의 단일 CAGR 경로 그대로이므로 비에이치아이(단조 가속)·한전KPS(단조 상승)·우리기술(선두 1년 딥)·삼미금속(3점)의 `status`·`basis`·`metrics`는 종전과 같다(§7.4 T19가 단조 계열을 그 형태로 고정한다).

**캡 문구(Q2, 2026-12-13 리뷰)**: "상한 partial"은 **캡이 실제로 적용된 `partial`에서만** 인쇄한다. `fail` 라인에는 "상한 미적용"이라고 적어, 적용되지 않은 상한을 근거처럼 보이게 하지 않는다.

**마지막 구간 CAGR을 만들 수 없을 때(Q3, 2026-12-13 리뷰)**: 전환점이 채택됐는데 마지막 구간의 끝점 ≤ 0이라 그 구간 CAGR이 `null`이면, **마지막 구간의 수준 방향**으로 판정한다(`toValue > fromValue` → `partial`, 아니면 `fail`). 전환점이 없는 계열의 기존 폴백(`:206–209`)과 같은 규칙이며, 상한은 그대로 `partial`이다. 이 분기는 이전 판에 규칙으로 적혀 있지 않았다 — 여기에 기록한다.

`partial` 캡의 근거: 이 항목이 묻는 것은 "5개년 매출이 성장했는가"다. 추세가 꺾인 이력은 성장 지속을 증명하지 못한다. 다만 최근 구간이 임계값을 넘으면 "부분 충족"은 사실이다. **임계값(`cagrPass`/`cagrPartial`)은 바꾸지 않는다** — 임계값은 rubric 입력이고 이 설계는 계산 규칙만 소유한다.

기점 ≤ 0 폴백(`:206–209`)은 유지한다. 그 경우 해당 구간만 `cagr: null`이고 폴백 문구가 연도·방향을 말한다.

### 4.3 `python/driver_tree.py` — ROIC 드라이버 트리

- **전환점 없음**: 지금과 **완전히 동일** — `values = {years[-1]: round(cagr, 1)}`, 자식 없음.
- **채택**: `values = {}`(단일 CAGR 없음) + 자식 `roic.nopat.revenue.growth.cagr.<i>` 하나씩. 각 자식 `values = {구간 종료 연도: round(구간 CAGR, 1)}`, `type: "ratio"`, `unit: "%"`, `label` 예 `매출 CAGR 2021→2023`.

종료 연도를 키로 쓰는 이유: 트리의 다른 시계열 노드도 연도 키를 쓰고, 구간마다 값이 다른 연도에 붙는 것이 사실을 정확히 반영한다.

### 4.4 `python/kpi.py` — `revenue_3yr_cagr`

- **전환점 없음**: 지금과 동일한 값·형식(§10 Q2의 n 격차를 고치지 않는 한).
- **채택**: `value = None`, `note`에 구간 목록 — `kpi_entry`가 이미 `note`를 지원한다(`:155`의 `"no prior year"`, `:165`의 `"insufficient revenue data for CAGR"`).

```
note: "구간 반전 — 2023→2024 +6.0%, 2024→2025 −11.4%"
```

---

## 5. 적용 범위

### 5.1 대상 — 계열을 CAGR로 바꾸는 4곳

| # | 호출자 | 무엇이 바뀌는가 |
|---|---|---|
| 1 | `app/web-next/lib/financial-commentary.ts:41–48` → `:95–107` | `cagr()` 삭제, `cagrLegs()` 호출. 채택 시 §4.1 |
| 2 | `app/web-next/lib/brownfield-financial-rubric.ts:184–221` (`revenue_5y`) | 계산·판정·basis 교체(§4.2) |
| 3 | `python/driver_tree.py:179–202`, `:429–437` | 모듈 호출, 채택 시 구간별 자식(§4.3) |
| 4 | `python/kpi.py:158–167` | 모듈 호출, note 처리(§4.4). n 격차는 §10 Q2 |

이 4곳이 **계열에서 CAGR을 만드는 전부**다(main `9eeb1891`에서 `Math.pow(`·`** (1 /` 전수 검색 + `fact_market_observation` 독자 전수 확인. 네 PR이 더한 `sizing-correction.ts`·`market-sizing-derivation.ts`·`sizing-propagation.ts`·수정 API 라우트에는 계열→CAGR 계산이 없다 — 그 파일들의 CAGR은 셀 비율의 평균이거나 투영 총액에서 역산한 값이다, §5.3.1). 그 밖의 `cagrBase` 소비자는 개별 셀을 읽거나 셀을 투영할 뿐 계열을 다루지 않는다.

### 5.2 다중 연도 계열의 출처

- `fact_market_observation`(series × period × value, `db/migrations/0003_fact_and_assumptions.sql:16–26`) — 개정 보존(`revision_no` 포함 PK).
- `fact_financial`(DART 재무 facts) — 호출자 1·2가 읽는 계열의 원천.

**중요**: `fact_market_observation`에서 **CAGR을 계산하는 코드는 지금 없다.** 계열을 기간별로 읽는 경로는 세 곳이고(`app/api/series/route.ts:20–32`, `app/api/series/[id]/observations/route.ts:14–30` — 기간별 최신 개정, `app/api/market-overview/industry/[industryId]/route.ts:207–224`) 모두 원시 행·건수·기간 범위만 돌려준다. 나머지 독자는 베타 회귀(`app/api/projects/[id]/wacc/beta-series/route.ts:29`), 금투협 수집(`lib/kofia-collector.ts:247`), DART 수집(`lib/dart-financial-facts.ts`)이고 어느 것도 성장률을 만들지 않는다. 따라서 이 규칙은 관측 계열에 대해 **장래 소비자를 구속**한다: 관측 계열에서 CAGR을 만들려는 코드는 `cagrLegs()`를 통과하고, 기간별 최신 개정 선택은 `observations` 라우트가 이미 하는 방식을 재사용한다.

### 5.3 대상 아님 — 비율 집계(다른 질문)

| 질문 | 옳은 도구 |
|---|---|
| "이 매트릭스 셀들의 성장률을 하나로 요약하면?" | 가중 평균(셀 무게 = `baseline2026`) — 구간 분할 대상 아님 |
| "이 산업의 규모 경로가 어떻게 움직였나?" | **연도별로 경로를 먼저 만들고**, 그 경로를 `cagrLegs()`로 나눈다 |

- `SizingMatrix`는 셀당 `baseline2026` + `cagrBase`만 저장하므로 **셀 자체의 경로는 단조**다(클램프 `[0, 0.25]`: `market-sizing-derivation.ts:27–28` 정의, `:126` 적용).
- **복합 경로**(셀을 연도별로 합산)는 셀마다 성장률이 달라 반전할 수 있다 — 레거시·시드의 음수 `cagrBase`가 섞이면 실제로 반전한다. "복합 CAGR"은 이 규칙이 잡으려는 바로 그 형태다.
- **복합 경로를 만드는 코드는 이미 있다**(`market-sizing-derivation.ts:280–291`의 `rollupCagr`, `sizing-correction.ts:583–585`). 다만 셀 CAGR이 `[0, 0.25]`로 클램프되어 있어 경로가 단조이므로 지금 분할할 구간이 없다 — 자세한 것은 §5.3.2.
- **진행 중 설계와의 관계**: `docs/designs/2026-12-13-forward-demand-growth-weighted-mean-design.md`(proposed)는 셀별 비율의 **가중 평균**을 프롬프트 한 줄에 인쇄한다. 그것은 이 절 좌측 열의 질문이므로 이 설계와 충돌하지 않고 구간 분할도 필요 없다. 다만 그 문구는 "가중 평균"임을 밝힌 현재 형태를 유지해야 한다(CAGR로 읽히지 않도록). 그 설계가 나중에 연도별 복합 경로를 도입하면 그때 `cagrLegs()`를 통과한다.

#### 5.3.1 확인된 비율·경로 지점 (main `9eeb1891`에서 존재·줄 확인)

| 위치 | 무엇을 하는가 | 이 설계와의 관계 |
|---|---|---|
| `app/web-next/lib/market-sizing-pipeline.ts:1149–1154` | 양수 `cagrBase` 셀의 **단순 평균**(프롬프트 `demandLine`) | 비율 집계 — 대상 아님. 별도 설계 `2026-12-13-forward-demand-growth-weighted-mean-design`이 소유 |
| `app/web-next/lib/sizing-propagation.ts:225–246` (`weightedMeanCagr`, 소비처 `:267`) | `baseline2026` 가중 평균(퍼센트, 분모 0이면 null) | 비율 집계 — 대상 아님 |
| `app/api/market-overview/industry/[industryId]/route.ts:61–75` (`weightedCagr`, 소비처 `:108`) | 같은 가중 평균(폴백 0) | 비율 집계 — 대상 아님 |
| 같은 파일 `:144–153` | 위의 **세그먼트별** 판 | 비율 집계 — 대상 아님 |
| `app/web-next/lib/market-sizing-derivation.ts:280–291` (`rollupCagr`, 식은 `:289`) | 연도별 **복합 경로**를 만들어 그 끝점에서 단일 CAGR을 역산 | **경로 → 단일 CAGR.** 아래 5.3.2 |
| `app/web-next/lib/sizing-correction.ts:583–585` (`bottomUpFrom`) | 수정안의 2030 복합 경로로 보정 전·후 CAGR을 역산 | 같은 계열(경로 → 단일 CAGR) |
| `app/web-next/lib/market-sizing-pipeline.ts:1774–1775` | 외부 전망 규모 ÷ 앵커로 **함축 CAGR**을 만든다(경로가 아니라 두 점) | 비율 — 대상 아님 |

#### 5.3.2 복합 경로 사이트는 지금 반전할 수 없다 — 그래도 규칙이 걸린다

`rollupCagr`·`bottomUpFrom`은 `projectedTotal`(`market-sizing-derivation.ts:260`)로 **연도별 복합 경로를 실제로 만든 뒤** 그 끝점에서 `(합계/anchor)^(1/4) − 1`을 낸다. 즉 §5.3의 "경로를 연도별로 먼저 만들고 나서" 단계를 이미 밟고 있는 유일한 코드다.

- **지금은 안전하다**: 셀 CAGR은 저장 시 `[0, 0.25]`로 클램프된다(`market-sizing-derivation.ts:27–28` 정의, `:126` 적용). 모든 항이 단조 증가하므로 합도 단조 증가 — 구간이 하나뿐이라 분할할 것이 없다.
- **그러나 클램프가 풀리면(레거시·수기 음수 `cagrBase`) 그 합은 반전할 수 있고**, 그때 `rollupCagr`의 단일 값은 이 설계가 금지하는 "반전을 가로지른 CAGR"이 된다. 이번 변경은 이 두 곳을 건드리지 않으므로 현재 출력은 그대로다(저장 스키마 무변경). 음수 셀 CAGR을 허용하는 변경이 생기면 그 변경이 `cagrLegs()`를 통과해야 한다 — 이 문단이 그 연결 지점을 기록한다.

### 5.4 대상 아님 — 일 단위 시세 계열

KRX 종가·금투협 수익률(KOFIA)은 일 단위로 쌓이지만(`db/lib/kofia-grade-yield.ts:238–272`), 그 계열에서 CAGR을 만드는 코드는 없다(베타 회귀 입력으로만 쓰인다). D12의 입도 가드가 실수로 통과시키지 않는다.

---

## 6. 구현

### 6.1 TS 헬퍼 — `app/web-next/lib/cagr-legs.ts` (신규)

정적 임포트 안전 구역(LLM·db 임포트 없음). 기존 파일을 키우지 않는 이유: 이 헬퍼는 재무·시장·파이썬 미러가 함께 쓰는 **방법 자체**이고 특정 화면의 소유물이 아니다.

```ts
export interface CagrPeriodPoint {
  /** 기간 라벨 — "YYYY" | "YYYY-Qn" | "YYYY-MM". 그 밖은 unsupported_grain. */
  period: string;
  /** 결측은 null 로 넘긴다. 호출자가 미리 걸러도 된다. */
  value: number | null;
}

export interface CagrLegsOptions {
  /** 구간마다 요구하는 최소 점 개수. 기본 3. */
  minLegPoints?: number;
  /** 단일 추세 대비 상대 SSE 감소 하한. 기본 0.60. */
  minSseReduction?: number;
  /** 2구간 이동폭 / 1구간 이동폭 하한. 기본 0.30. */
  minAmplitudeRatio?: number;
  /** 인정할 최대 전환점 수. 기본 1 (k>1 은 §3.3.3 참조). */
  maxBreaks?: number;
}

/** 전체 추세 — 방향 단어와 크기의 출처. 숫자 헤드라인이 아니다. */
export interface CagrOverallTrend {
  method: "theil-sen";
  slopePerPeriod: number;            // 수준 단위 / 기간
  direction: "up" | "down" | "flat";
}

export interface CagrLeg {
  fromPeriod: string;
  toPeriod: string;
  fromValue: number;
  toValue: number;
  /** 이 구간의 자체 추세 부호. 인쇄용 방향어. */
  direction: "up" | "down" | "flat";
  points: number;                    // 구간에 든 점 개수
  periods: number;                   // 두 끝점의 기간 거리(연 단위)
  /** (to/from)^(1/periods) − 1, 전정밀. 만들 수 없으면 null. */
  cagr: number | null;
  reason: "non_positive_endpoint" | "non_positive_periods" | null;
  gapPeriods: string[];
}

export interface CagrBreakCandidate {
  atPeriod: string;
  sseReduction: number;
  amplitudeRatio: number;
  oppositeSigns: boolean;
  legPoints: [number, number];
  accepted: boolean;
  /** 탈락 사유 — accepted 면 null. */
  rejectedBy: "min_points" | "sign" | "sse" | "amplitude" | null;
}

export type CagrLegsStatus =
  | "single_trend"          // 전환점 없음 — 이때는 기존과 동일한 단일 CAGR
  | "one_break"             // 전환점 1개 채택 — headline 없음
  | "insufficient_points"
  | "unsupported_grain";

export interface CagrLegSeries {
  status: CagrLegsStatus;
  overallTrend: CagrOverallTrend | null;
  /** status === "single_trend" 일 때만 값. 채택되면 null (반전을 가로지른 대표값 없음). */
  headline: number | null;
  /** 전환점 없으면 길이 1 (전체 구간). 채택되면 전환점 기준 분할. */
  legs: CagrLeg[];
  /** 검정한 후보 전부 — 왜 안 쪼갰는지의 근거. 후보가 없으면 빈 배열(5점 미만 등). */
  candidates: CagrBreakCandidate[];
  duplicatePeriods: string[];
}

/**
 * 계열의 전체 추세를 먼저 추정하고, 그 추세가 뚜렷하게 꺾인 전환점이
 * 네 조건(최소 점·부호 반대·SSE 감소·이동폭)을 모두 만족할 때만 구간을 나눈다.
 * design 2026-12-13-cagr-leg-segmentation-design.
 */
export function cagrLegs(
  points: ReadonlyArray<CagrPeriodPoint>,
  options?: CagrLegsOptions,
): CagrLegSeries;
```

### 6.2 파이썬 미러 — `python/cagr_legs.py` (신규)

```python
def cagr_legs(
    points: list[tuple[str, float | None]],
    *,
    min_leg_points: int = 3,
    min_sse_reduction: float = 0.60,
    min_amplitude_ratio: float = 0.30,
    max_breaks: int = 1,
) -> dict[str, Any]:
    """계열을 추세 우선으로 분할하고 구간별 CAGR을 계산한다(TS cagrLegs 와 동일 의미).

    Returns
    -------
    dict
        {"status": str, "overallTrend": {...} | None, "headline": float | None,
         "legs": [{"fromPeriod","toPeriod","fromValue","toValue","direction",
                   "points","periods","cagr","reason","gapPeriods"}],
         "candidates": [...], "duplicatePeriods": [str]}
    """
```

`driver_tree.py`·`kpi.py`가 이 모듈을 임포트한다. `compute_cagr`는 단일 구간 계약을 유지해야 하는 호출자가 있으면 얇은 래퍼로 남긴다.

### 6.3 동일성 보증

- 두 구현은 같은 픽스처(`tests/fixtures/cagr-legs-cases.json`)로 같은 결과를 내야 한다(T12).
- 반올림은 어느 구현에서도 하지 않는다(D10). 표시 계층이 기존 자릿수를 쓴다.
- 결정론: 정렬·중복·후보 선택 규칙이 고정이므로 같은 입력은 같은 출력이다. 난수·시각 의존 없음 — ADR-0005 재현성 요건에 영향 없음.

### 6.4 파일 목록

| 파일 | 변경 | 담당 |
|---|---|---|
| `app/web-next/lib/cagr-legs.ts` | **신규** — `cagrLegs()` + 타입 | backend-engineer |
| `app/web-next/lib/financial-commentary.ts` | `cagr()` 삭제, 카드 생성부 교체(§4.1) | backend-engineer |
| `app/web-next/lib/brownfield-financial-rubric.ts` | `revenue_5y` 계산·판정·basis 교체(§4.2) | backend-engineer |
| `python/cagr_legs.py` | **신규** — 파이썬 미러 | financial-analyst |
| `python/driver_tree.py` | `compute_cagr` → 모듈 호출, 구간 자식(§4.3) | financial-analyst |
| `python/kpi.py` | 모듈 호출, note 처리(§4.4) | financial-analyst |
| `tests/unit/cagr-legs.test.ts` | **신규** — 순수 산술·전환점 판정 | backend-engineer |
| `tests/unit/cagr-legs-parity.test.ts` | **신규** — TS↔PY 동일성 | backend-engineer |
| `tests/unit/financial-commentary-cagr.test.ts` | **신규** — 문구 단언(현재 테스트 없음) | backend-engineer |
| `tests/unit/brownfield-financial-rubric-cagr.test.ts` | **신규** — 판정 단언(현재 테스트 없음) | backend-engineer |
| `tests/fixtures/cagr-legs-cases.json` | **신규** — 공용 케이스(실데이터 4계열 포함) | backend-engineer |
| `CHANGELOG.md` | `[Unreleased]` 1항목 | pm |

---

## 7. 테스트 계획 (설계 수준)

### 7.1 현재 방어선

`buildFinancialCommentary`와 `draftFinancialVerdict`를 고정하는 테스트는 **없다**(`grep` 0건). 이 변경이 두 표면의 **첫 테스트**를 만든다. 파이썬 경로는 `tests/unit/fin-analyze.test.ts:35–39`(`revenue_3yr_cagr = 7.7`)가 고정하고, `python/driver_tree.py`의 CAGR 노드는 **고정하는 테스트가 없다**(`tests/unit/driver-tree.test.ts`는 ROIC·NOPAT·YoY만 본다).

### 7.2 순수 산술·전환점 판정 — `tests/unit/cagr-legs.test.ts`

| # | 케이스 | 고정할 단언 |
|---|---|---|
| T1 | **태웅 실데이터**(§1.2) | `status="one_break"`, 전환점 `2023`, `candidates[0].sseReduction≈0.982`, `amplitudeRatio≈0.775`, 구간 `+17.3%`·`−11.2%`, `headline=null`, **전체 5년 +2.1%와 다르다**는 단언 |
| T2 | **비에이치아이**(단조 가속) | `single_trend`, `headline≈0.347`, `candidates[0].rejectedBy="sign"` (SSE 감소 49.9%가 60% 미달이 아니라는 것도 함께 고정) |
| T3 | **한전KPS**(단조, SSE 78.1%) | `single_trend`, `rejectedBy="sign"` — **SSE만 보는 규칙이면 여기서 쪼개진다**는 회귀 방지 |
| T4 | **우리기술**(선두 1년 딥) | `single_trend`, `headline≈0.137`, `candidates`가 비었거나 `rejectedBy="min_points"` |
| T5 | **삼미금속**(3점) | `single_trend`, 후보 없음 |
| T6 | 만든 계열 `100,112,106,118,111,124` | `rejectedBy="sse"`(감소 −5.8%) |
| T7 | 만든 계열 `100,118,140,152,140,128` | 채택, 전환점 `2022`, `2019→2022 +15.0%` / `2022→2024 −8.2%`. 후보는 c=2(감소 83.3%)·c=3(98.2%)이고 **최대 감소 후보(c=3)만 검정**하므로 c=2의 값(18.3%/−2.9%)이 나오면 실패 — 후보 선택 규칙을 이 케이스가 고정한다 |
| T8 | 만든 8점 계열(§2.2) | 채택, `sseReduction≈0.609`, `amplitudeRatio≈0.429`, 2구간 — 기본값 60%의 경계 사례를 고정 |
| T9 | 방향 대칭(하락 후 상승) | 채택, 첫 구간 `direction="down"`, 둘째 `"up"` |
| T10 | 전체 보합 | `single_trend`, `direction="flat"`, `cagr=0` |
| T11 | 점 0·1개 / 전부 null | `insufficient_points`, `legs=[]`, `headline=null` |
| T12 | 기점 ≤ 0 / 종점 ≤ 0 | 그 구간 `cagr=null`+사유, 구간은 보고. 종점 ≤ 0은 기존 코드가 숫자를 내던 경우임을 함께 고정 |
| T13 | 결측·중복·입도 | `periods`는 기간 거리, `gapPeriods`에 결측 연도; 중복은 마지막 값 + `duplicatePeriods`; `YYYY-MM-DD`는 `unsupported_grain` |
| T14 | 옵션 경계 | `minLegPoints: 2`로 우리기술을 넘기면 **쪼개진다**(−5.1%/+20.7%) — 기본값 3이 무엇을 막는지 테스트로 못박는다 |

### 7.3 동일성 — `tests/unit/cagr-legs-parity.test.ts`

T15: `tests/fixtures/cagr-legs-cases.json`의 모든 케이스를 TS와 `python3 -c "from cagr_legs import cagr_legs …"` 양쪽에 통과시켜 `status`·구간 수·`periods`·`cagr`(1e-12 이내)·`reason`·`gapPeriods`·`candidates[].accepted`가 일치한다.

### 7.4 호출자 회귀 — 단일 구간 불변

| # | 단언 |
|---|---|
| T16 | `financial-commentary`: 단조 5년 계열에서 `say`·`label`·`value`·`trendText`가 **변경 전 문자열과 완전히 동일**(§4.1의 "바뀌기 전" 블록을 상수로 고정) |
| T17 | `financial-commentary`: 태웅 계열에서 `value === null`, `label`에 `구간별`, `say`에 `2021→2023`·`2023→2025`·`상승한 뒤`·`하락`·`뚜렷하게 꺾여`·`단일 CAGR을 표시하지 않습니다`가 모두 있다 |
| T18 | `financial-commentary`: 추세 부호와 숫자 부호가 다른 계열(`100,130,120,110,105`)에서 `say`가 그 불일치를 말한다 |
| T19 | `brownfield rubric`: 단조 계열은 `status`·`basis`·`metrics` 불변 |
| T20 | `brownfield rubric`: 태웅 계열은 `status="partial"`(마지막 구간이 임계값을 넘어도 `pass`가 아니다), `metrics`에 구간 2행, `basis`에 두 구간 연도와 채택 사유 |
| T21 | `driver_tree`: 단조 계열의 `roic.nopat.revenue.growth.cagr.values`가 변경 전과 동일, 자식 없음 |
| T22 | `driver_tree`: 채택 계열은 `values === {}` 이고 자식 2개, 각 값이 `round(구간 CAGR, 1)` |
| T23 | `kpi.py`: `fin-analyze.test.ts:35–39`의 현재 값(7.7)이 §10 Q2 결정에 따라 유지되거나, 변경되면 그 테스트가 새 값을 고정한다 |

---

## 8. 바뀌지 않는 것

- **저장 스키마·마이그레이션**: 없음. `fact_market_observation`·`fact_financial`·`SizingMatrix` 무변경.
- **임계값(rubric)**: `cagrPass`/`cagrPartial`, RAG 등급, Kill Criteria를 건드리지 않는다. §4.2의 `partial` 캡은 **판정 결과의 상한**이지 임계값 변경이 아니다.
- **대부분의 출력**: 전환점이 채택되지 않는 계열은 값·문구가 그대로다(§7.4가 고정).
- **비율 집계 방법**: 단순 평균 → 가중 평균 전환은 별도 설계가 소유한다.
- **재현성**: 순수 함수, 난수·시각 의존 없음.
- **관측 계열 읽기 경로**: 세 라우트의 응답 형태는 그대로다.

---

## 9. 리스크

| # | 리스크 | 영향 | 완화 |
|---|---|---|---|
| R1 | 임계값이 너무 엄격해 **진짜 반전을 놓친다** | 태웅 같은 계열이 +2.1%로 남는다 — 지금보다 나빠지지 않지만 개선도 없다 | §10 Q1의 조정 표가 각 방향의 결과를 수치로 보여 준다. 놓친 사례가 쌓이면 기본값을 조정한다 |
| R2 | 임계값이 너무 느슨해 **조각난다** | T14처럼 1년 딥이 국면이 된다 | ① 최소 점 3이 1차 방어, ② 부호 반대가 2차, ③④가 물질성을 본다 |
| R3 | 채택 시 화면 숫자가 **사라진다**(`value: null` → N/A) | "값이 없어졌다"고 읽힐 수 있다 | 라벨·`say`가 사유와 구간별 값을 함께 인쇄한다(§4.1) |
| R4 | 기존 판정이 `pass`→`partial`로 내려간다 | S9 DD 초안 판정 변화. 과거 판정과 비교 시 "왜 달라졌나" | 방법이 바뀐 것이지 데이터가 바뀐 것이 아니다 — CHANGELOG 1줄과 `basis` 문구가 밝힌다. 판정은 초안이고 사람이 확정(경계 #2) |
| R5 | 두 구현(TS/PY)이 갈라진다 | 같은 계열에 두 숫자(§1.4가 이미 그 상태) | 공용 픽스처 동일성(T15) + 반올림 단일 지점 |
| R6 | `n` 정의 변경이 기존 값을 움직인다 | §1.4의 7.7% vs 11.8% | 무결측 계열에서는 두 정의가 같다. 실제로 움직이는 곳은 `kpi.py` 하나이고 §10 Q2로 사용자 결정에 맡긴다 |
| R7 | Theil–Sen 기울기가 3~5점에서 불안정하다 | 방향 단어가 흔들릴 수 있다 | 방향 단어만 쓰고 숫자는 CAGR이므로 문장이 거짓이 되지 않는다. 부호 불일치는 문장이 밝힌다(§3.2) |

---

## 10. 열린 질문 (사용자 결정이 필요한 것만)

**Q1 — 채택 임계값 넷(3점 / 부호 반대 / 60% / 30%) 중 조정할 숫자가 있는가.**
이 설계의 기본값이며 D9에 따라 임계값 소유는 사용자에게 있다. 실데이터 4계열에서는 **② 부호 조건**이 실제로 단조 계열을 걸러내는 주력이고, ③ SSE는 거친 물질성 게이트다(한전KPS가 78.1%로 단조인 것이 그 증거).

| 조정 | 기본값 → 대안 | 무엇이 달라지나 (한 줄 예) |
|---|---|---|
| ① 최소 점 | 3 → **2** | 우리기술이 쪼개진다: 1년 딥이 국면이 되어 `2021→2022 −5.1%` / `2022→2025 +20.7%` |
| ① 최소 점 | 3 → **4** | 태웅(5점)이 **검정 불가**가 되어 2.1%로 되돌아간다 — 5점 계열 전부가 대상에서 빠진다 |
| ③ SSE 감소 | 60% → **50%** | 지금 데이터에서는 바뀌는 계열이 없다(비에이치아이는 49.9%로 여전히 미달). ②가 완화될 경우 단조 계열이 경계에 걸린다 |
| ③ SSE 감소 | 60% → **70%** | §3.7의 8점 계열(60.9%)이 거부되어 단일 추세로 남는다 |
| ④ 이동폭 | 30% → **20%** | `100,120,150,170,160,150`(2구간 이동폭 28.6%)이 채택되어 `+19.3%`/`−6.1%`로 나뉜다 |
| ④ 이동폭 | 30% → **40%** | 만든 반전 사례(46.2%)는 유지, 더 작은 반전은 단일 추세로 남는다 |

→ **권고**: 기본값 그대로 시작한다. **가장 확인이 필요한 숫자는 ①의 3점**이다(1년 딥의 승격 여부를 혼자 결정한다). 이 권고에 이견이 없으면 구현을 진행할 수 있다.

**Q2 — `python/kpi.py`의 n을 연 거리로 고칠 것인가(표시 숫자가 7.7% → 11.8%로 바뀐다).**
`kpi.py:158–167`은 2023→2025(2년) 구간에 지수 `1/3`을 쓴다. D5(기간 거리)를 적용하면 11.8%가 되고 `tests/unit/fin-analyze.test.ts:35–39`의 고정값이 바뀐다. 지금은 같은 픽스처에서 두 파이썬 경로가 다른 "CAGR"을 낸다(§1.4).

→ **권고**: 고친다. 두 경로가 같은 입력에 같은 답을 내야 하고, 2년의 성장을 3으로 나누는 것은 산술적으로 틀렸다. 다만 KPI 표의 표시 숫자가 바뀌므로 임의로 정하지 않는다. **"유지"로 결정되면** `kpi.py`는 헬퍼를 쓰지 않고 현행 식을 유지하며, 그 격차는 이 문서에 기록된 채로 남는다.

**Q3 — 채택 카드에 구간별 행을 넣을 것인가(UI 변경).**
§4.1은 UI 변경 없이 `value: null` + `say` 문장으로 처리한다. 카드 안에 구간표(연도·CAGR 2~3행)를 넣으려면 `SummaryCard` 계약에 배열 필드를 추가해야 한다.

→ **권고**: 이번에는 문장으로. 화면 계약을 넓히는 일은 별도 변경으로 분리한다. 지금 필요한 것은 **틀린 숫자를 없애는 것**이고 그 목적은 문장만으로 달성된다.

---

## 11. 구현 편차와 확정 사항 (2026-12-13 구현 기록)

구현은 이 문서의 규칙·임계값·게이트를 그대로 옮겼다. 아래는 **문서의 서술과 코드가 어긋난 지점**과 그때의 처리이며, 임계값이나 게이트는 하나도 바꾸지 않았다.

| # | 문서 서술 | 코드 | 왜 |
|---|---|---|---|
| E1 | §3.3.1의 후보 조건을 `c ≥ minLegPoints − 1` **그리고** `k − c ≥ minLegPoints − 1`로 적었다 | 구간의 **점 개수**로 판정한다(`legA = c+1`, `legB = k−c` 각각 `≥ minLegPoints`) | 같은 절이 "양쪽 구간이 각각 3점 이상", "① 양쪽 구간 점 개수", `legPoints: [c+1, k−c]`라고 말한다. 적힌 식대로면 B 구간이 2점이어도 후보가 되는데, 그건 ①이 막으려는 것이다. 문면(점 개수)을 따랐다 |
| E2 | T6은 `rejectedBy="sse"`를, T2·T3은 `rejectedBy="sign"`을 요구한다 | ①②③④ 번호 순서에서 **처음 떨어진 게이트**를 기록한다 | 두 요구는 같은 후보에서 동시에 성립할 수 없다(T6의 후보는 두 구간이 모두 상승이라 ②에서 먼저 떨어진다). 번호 순서를 따르면 T6은 `sign`이 된다. T6의 **판정 결과**(거부, SSE −5.8%)는 그대로다 |
| E3 | §3.3.2·T4는 우리기술의 탈락 사유를 "후보 없음 / ① 점 3개"로 적었다 | 후보는 2023 하나 존재하고 **② 부호**에서 떨어진다(SSE 43.1%) | 최소 점 3은 2022 후보(=1년 딥, 첫 구간 2점)를 **후보에서 제외**한다. 그 효과는 정확히 ①이지만, 남는 후보가 ②에서 떨어지므로 `rejectedBy`는 `sign`이다. T14(최소 점 2로 낮추면 쪼개짐)가 ①의 효과를 그대로 고정한다 |
| E4 | §4.2 예시와 T20은 태웅을 `status="partial"`로 적었다 | 태웅은 **`fail`** 이다 | 규칙(마지막 구간 CAGR에 기존 임계값 적용)대로면 마지막 구간이 **−11.2%** 이고 `cagrPartial`은 기본값 0이라 `fail`이다. `partial` 상한은 `pass`를 낮추는 규칙이지 `fail`을 올리지 않는다. "마지막 구간이 임계값을 넘어도 pass가 아니다"는 T20(b)가 만든 계열(하락 후 상승, `pass`→`partial`)로 고정했다 |
| E5 | §4.3은 채택 시 `values = {}` + 자식만 남긴다 | 그대로. 단 부모 노드의 `children`이 `null`이 아닌 배열이 된다 | 자식이 있으면서 `children: null`이면 트리 소비자가 자식을 못 본다 |
| E6 | §5.3.2는 이번 변경에서 `rollupCagr`을 건드리지 않는다고 적었다 | 승인 기록 (4)에 따라 **leg-aware로 바꿨다** | 클램프가 풀려 음수 `cagrBase`가 들어오면 복합 경로가 반전한다. `consistency.bottomUpCagr`은 스키마상 **필수 숫자**라 `null`을 넣을 수 없으므로, 반전이 채택되면 **마지막 구간**의 CAGR을 그 자리에 넣고 구간 전체는 `rollupCagrLegs()`가 돌려준다 — §4.2가 단일 판정에 쓰는 것과 같은 규칙이다. 단조 경로에서는 종전 값과 **바이트 단위로 같다**(기점을 `anchorTotal`로 두어 같은 식을 계산한다) |
| E7 | §6.4의 파일 목록 | 아래 추가 파일이 있다 | `python/kpi.py` 지수 수정(승인 기록 3), `app/web-next/lib/market-sizing-derivation.ts`의 `compositePathPoints`/`rollupCagrLegs`(E6), `app/web-next/lib/sizing-correction.ts`의 `bottomUpFrom`을 `rollupCagr` 호출로 통일(같은 양의 두 번째 구현 제거) |
| E8 | — | `scripts/co-newbiz/i18n-lint.baseline.json`: `brownfield-financial-rubric.ts` 31 → 32, `financial-commentary.ts` 42 → **41**, `track-advisory.ts` 31 → 32, `greenfield/[oppId]/recommendation/route.ts` 25 → 24→25, 세 추천 라우트 25/23/34 → 24/22/33 | 구간 근거 문장(§4.2가 요구하는 "모든 구간 + 채택 사유")이 루브릭 파일에 새 사용자 문면 1줄을 더하고, `legsClause`가 "한 뒤" 조합을 잃어 해설 파일에서 1줄이 줄었다. 두 파일 모두 카탈로그가 아니라 **저장 문면**을 만들므로 주변 코드와 같은 인라인 한국어를 유지했다(카탈로그로 옮기면 생성 시점 로케일이 저장된다) |
| E9 | §4.4·§5.1은 `kpi.py`가 구간을 인식한다고 적었다 | `kpi.py`는 **헬퍼를 호출하지 않는다**(가중치: 지수의 기간 거리만 고쳤다) | KPI 창은 3개 시점 고정이라 `minLegPoints = 3`에서 후보가 만들어질 수 없다 — 전환점이 원리적으로 채택되지 않으므로 구간 인식이 **행동상 도달 불가**다. 지수는 공유 `parse_period`로 계산해 분기·월 라벨에서도 죽지 않는다(N2) |
| E10 | — | `gapPeriods`는 **같은 입도** 계열에서만 라벨을 만든다 | `fact_market_observation`은 연·분기·월을 섞지 않지만, 섞인 입력에서는 나열할 단일 step이 없어 `[]`를 돌려준다(추론하지 않는다). 순수 분기 계열은 `2024-Q3`처럼 분기 라벨을 낸다 — 2026-12-13 리뷰가 지적한 "분기 계열에 `2023`" 사례는 재현되지 않았고, 재현 가능한 두 경우를 테스트로 고정했다 |
| E11 | — | `slopePerPeriod`는 **달력 연도가 아니라 순번 1스텝**당 기울기다(§3.2가 x = 0..k−1로 적합) | 결측 없는 연 계열에서는 둘이 같고, 결측 1개가 있으면 1스텝이 1년보다 넓다. 호출자는 방향 단어만 쓰고 크기는 참고값이므로 TS·파이썬 주석을 그렇게 고쳤다(Q4) |
| E12 | §4.3은 `compute_cagr`를 래퍼로 남길 수 있다고 적었다 | `python/driver_tree.py`의 `compute_cagr`를 **삭제**했다 | 노드 빌더가 `cagr_legs`를 직접 호출하게 바뀌어 호출자가 0이었다(죽은 코드) — Q4 |
| E13 | — | 숫자로만 쓰는 소비자 둘은 구간을 인쇄하지 않는다: `synergy-rescore.ts`(점수 계산의 비율)와 `market-calibration.ts`(보정 대상 CAGR) | 둘 다 사람에게 문면을 인쇄하지 않고 계산 입력으로만 쓴다. 반전 payload에서는 마지막 구간이 입력되며, `route-advisory` 응답은 `cagrBasis`/`cagrBreakPeriod`/`cagrLegs`를 함께 실어 표시 계층이 구간을 붙일 수 있다 |
| E14 | — | `historicalGrowthStats`가 반전 계열에서 **마지막 구간**을 앵커로 돌려준다(`cagrBasis: "last_leg"`) | N4 — 이전 구현은 `null`을 돌려줘 `business-case-generator`가 성장 앵커를 조용히 버렸고, 그 파일의 주석은 `null`을 "데이터 부족"으로 설명했다. 이제 `growthSource`가 "최근 구간 CAGR(… 년 변이점, 단일 CAGR 아님)"으로 인쇄된다 |
