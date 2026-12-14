---
title: "Overseas company financial-statement sourcing — official filings only, search locates the entity and the filing, provenance on every number"
status: implemented (2026-12-15)
approved: 2026-12-15 (owner requirement; DEC-20261215-01)
date: 2026-12-15
last_updated: 2026-12-15
owner: financial-analyst (domain), data-architect (data model), platform-lead (ADR/technical), backend-engineer (implementation, pending dispatch)
domain: functional/analysis
lang: ko
lang_reason: source-material
related: app/web-next/lib/dart-client.ts, app/web-next/lib/dart-financial-facts.ts, app/web-next/lib/company-financials.ts, app/web-next/lib/company-profile-pipeline.ts, db/migrations/0011_dd_finding_and_remaining_tables.sql, db/migrations/0184_master_data_reference_seed.sql, docs/designs/2026-12-14-s1-single-source-pinning-design.md, docs/adr/0216-overseas-financial-sourcing.md, docs/decisions/DEC-20261215-01.md
spec: 2026-12-15-overseas-financial-sourcing-design
---

# 해외 기업 재무제표 수집 설계 — 공식 공시만 근거로, 검색은 대상과 공시를 찾는 데 쓰고, 모든 숫자에 출처를 남긴다

- **Status**: implemented (2026-12-15)
- **설계 개정 2026-12-15**: 리뷰 finding OV-F-01–OV-F-19를 반영해 본문을 개정했다. 변경 요지는 ▸XBRL dimension·기간·범위(OV-F-01) ▸관할/FPI·다중 소스(OV-F-02) ▸기간 모델·52/53주(OV-F-03) ▸S1 `md_unit`/`md_currency` 정렬(OV-F-04) ▸수정공시·우선순위(OV-F-05) ▸정확 수치 표현·`unit_kind`(OV-F-06) ▸소비처 전수 계약·FX 헬퍼(OV-F-07) ▸읽기 seam·등급 일관성(OV-F-08) ▸API/UI 계약(OV-F-09) ▸소스 레지스트리 레코드(OV-F-10) ▸SEC 어댑터 고정(OV-F-11) ▸엔티티 해석 규칙(OV-F-12) ▸단일 사유 코드 enum(OV-F-13) ▸롤백 범위·마이그레이션 순서(OV-F-14) ▸테스트 계획 확장(OV-F-15) ▸S1/S2 경계(OV-F-16) ▸운영 절(OV-F-17) ▸사실 정정·선행조건(OV-F-18) ▸B등급 기준·C 스키마 전용(OV-F-19). 설계 개정 시점에는 구현 상태가 보류였고, 2026-12-15에 구현이 완료되었다.

> 상태: **구현 완료(implemented) 2026-12-15**. 소유자 요구는 2026-12-15에 제기됐고 O3를 포함한 오픈 결정이 해소되었다. 구조 결정은
> `docs/adr/0216-overseas-financial-sourcing.md`, 결정 기록은 `docs/decisions/DEC-20261215-01.md`다.
> 이 문서는 `docs/designs/2026-12-15-overseas-financial-sourcing-design.md`에 있고 스펙 아이디는
> `2026-12-15-overseas-financial-sourcing-design`이다. 마이그레이션 0218(선행 S1 0211–0217), 모듈·API·UI 구현과
> 단위 테스트(9230/9230 통과)가 완료되었다. ADR-0216 구현 기록 참조.
>
> **줄 번호 기준**: 2026-12-15 작업 트리. 경로는 특별히 적지 않으면 `app/web-next/` 기준이다.
>
> **검증 범위**: 아래 "확인된 현재 상태"는 저장소를 직접 읽어 확인한 사실이다. 외부 기관의 API 사양·
> 요율 제한은 문서 범위에서 공개 안내를 인용했으며 **구현 시 재확인 대상**이다(각 절에 표시).
> 테스트는 실행하지 않았다(설계 단계).

## 결론 (먼저)

소유자 요구(구속): **해외 기업의 재무제표는 검색으로 확보하되 신뢰도 높은 출처 — 예: 미국 기업은
SEC EDGAR(https://www.sec.gov/edgar) — 를 사용한다. 숫자를 지어내지 말고 출처를 기록한다.**

| # | 결정 | 한 줄 요지 |
|---|---|---|
| D1 | 소스 등급과 레지스트리 | A = 공식 규제기관 공시 시스템, B = 거래소 공시·회사 IR의 감사 연차보고서, C = 집계 사이트, D = 일반 웹·LLM. **A·B만 재무 수치의 근거**, C는 v1 스키마 전용(작성자 없음, `unverified`), D는 재무 사실이 아니다. 관할·상장지 → 소스 매핑은 레지스트리 레코드로 결정론화한다. |
| D2 | 엔티티 해석 | 회사명 → 식별자(CIK/회사번호). **추측하지 않는다.** 후보가 둘 이상이면 사람이 고르고, 해석 실패·모호함은 별도 사유 코드로 기록한다. |
| D3 | 수집 흐름 | 검색으로 대상과 공시를 **찾고**, 수치는 구조화된 공식 API/XBRL에서 **추출한다**. v1은 XBRL 구조화 API만 쓴다. HTML/PDF는 별도 검증 상태(스키마·미구현). |
| D4 | 데이터 모델 | `fact_financial`을 확장하지 않고 **새 테이블 `fact_financial_statement`**에 저장한다. DART의 `fact_financial.value = 원(KRW) 그대로` 규약을 깨지 않는다. `md_company.country_iso`(FK `md_country`), `md_source` 해외 소스 행, `md_source_registry` 레지스트리 테이블을 더한다. |
| D5 | 통화·단위 | 공시된 통화로 저장한다. 수집 시점 환산은 하지 않는다. 통화는 `md_currency.iso_code` FK, 단위는 S1 `md_unit.code` FK + `scale`로 정렬한다(OV-F-04). |
| D6 | 신뢰성과 정직성 | 공식 공시 없는 숫자는 없다. 표시되는 모든 숫자에 출처와 공시일이 붙는다. 미확보 데이터는 미확보로 표시한다(0·추정으로 대체하지 않는다). 읽기는 등급 A/B·검증 완료만 내보내는 seam을 통해서만 한다. |
| D7 | 통합 | 기업 프로필 파이프라인, S8 재무분석·비율, 피어 벤치마킹, WACC 신용 입력, S1 정성/재무 섹션에서 **명시적 입력 계약**으로 읽는다. **국내 DART 경로는 바뀌지 않는다.** |
| D8 | 운영 제약 | SEC는 연락처가 담긴 서술적 User-Agent와 요율 제한을 요구한다. 공시를 캐시하고 robots/ToS를 존중한다. 유료·로그인 벽 사이트를 자격증명 없이 긁지 않는다. 운영 절(OV-F-17)을 따른다. |

---

## 1. 문제와 확인된 현재 상태

### 1.1 지금 구조

| 항목 | 확인된 사실 | 근거 |
|---|---|---|
| 수집 경로 | DART 전용이다. `dart-client.ts`·`dart-financial-facts.ts`가 DART 공시에서 재무 사실을 가져온다. SEC/EDGAR 코드는 저장소 어디에도 없다. | 직접 읽음 |
| `fact_financial` | `value`는 **원(KRW) 공시 원문 그대로**다. 열은 `id, company_id, period_id, account_id, value, revision_no, source_id, created_at`뿐 — 통화·공시 URL/ID·회계기준 열이 없다. | `db/migrations/0033_pk_not_null_rebuild.sql:610–624`; `0134_valuation_unit_explicit.sql:8` 주석 |
| `md_company` | `dart_corp_code`, `biz_reg_no`, `lei`, `name_ko`, `name_en` — **국가/관할 열이 없다.** | `0001_master_data.sql:20–28` |
| `md_source` | `code` + `reliability_grade`(CHECK `A`/`B`/`C`). 시드 행은 `dart`·`ecos`·`krx`·`kosis`·`law`(A), `opendata`(B). **SEC/EDGAR 행이 없다.** | `0184_master_data_reference_seed.sql:59–66`; `0001_master_data.sql:61–67` |
| `md_country` | ISO 3166-1 alpha-2 시드 행 **24개**가 이미 있다(`KR`, `US`, `CN`, `JP`, `GB` …). S1이 전체 약 249개로 확장한다(D-14). | `0184_master_data_reference_seed.sql:33–57` (**24행**, 구 표기 25 정정) |
| `md_currency` | 12개 통화 시드 행만 있다. ISO 4217 전체 시드가 아니다. | `0184_master_data_reference_seed.sql:17–31` |
| `md_unit` | `(id, code UNIQUE, dimension, si_coefficient, created_at)`만 있다. **S1이 `currency`·`scale` 열과 `usd/usd_m/usd_b/krw/krw_m/krw_b/pct` 단위를 추가한다(D-12/D-22).** | `0033_pk_not_null_rebuild.sql:642–652`; S1 설계 §6.3 |
| `md_period` | `(id, period_type date/month/quarter/year, start_date, end_date, fiscal_year, created_at)`. 회계연도 말일(`fiscal_year_end`) 열은 없다. | `0001_master_data.sql:51–59` |
| 비율 | `company-financials.ts`가 DART 계정에서 결정론적으로 비율을 계산한다. | 직접 읽음 |

### 1.2 결함 — 해외 기업에는 경로가 없다

1. **공시 출처가 국내 하나뿐이다.** 해외 기업 재무제표를 가져올 공식 경로가 없다. 오늘 해외 기업의
   재무를 채우려는 시도는 검색·웹 발췌·LLM 추정으로 흐르기 쉽고, 그 숫자는 공시에 연결되지 않는다.
2. **통화·회계기준·공시 추적 열이 없다.** `fact_financial`에 통화가 없고 DART 원(KRW) 규약이 전제라
   해외 공시(USD·GBP·JPY, US GAAP/IFRS)를 같은 테이블에 섞으면 기존 소비처가 통화를 구분하지 않고
   합산·비율 계산을 한다.
3. **관할 정보가 없다.** `md_company`에 국가가 없어 "어느 관할의 공식 공시 시스템을 볼지"를 결정론적으로
   정할 수 없다.
4. **출처 표시 규칙이 없다.** 해외 숫자를 화면에 보일 때 출처·공시일·통화·회계기준을 함께 보일 계약이 없다.

---

## 2. 결정 D1 — 소스 레지스트리와 신뢰 등급

### 2.1 등급 정의와 v1 범위 (OV-F-19)

| 등급 | 정의 | 예 | 재무 수치 자격 | v1 상태 |
|---|---|---|---|---|
| **A** | 공식 규제기관 공시 시스템(법정 공시) | 미국 SEC EDGAR(10-K/10-Q/20-F/40-F, XBRL `companyfacts`/`companyconcept` API), 영국 Companies House, 일본 EDINET, EU ESEF/BRIS, 캐나다 SEDAR+, 호주 ASIC | **근거로 사용.** 비율·밸류에이션 입력 자격. | `enabled`: `sec_edgar`만. 나머지 A는 `reserved` 행. |
| **B** | 거래소 공시 및 회사 자체 IR 사이트의 **감사된** 연차보고서 | 거래소 공시 원문, 회사 IR의 감사보고서(PDF/HTML) | **근거로 사용.** 아래 B 검증 기준을 모두 만족할 때만 `verified`. A를 대체할 수 있다. | **스키마 전용(레코드·검증 기준만 정의, v1 작성자 없음).** |
| **C** | 집계 사이트·데이터 재판매(aggregator) | 재무 집계 사이트, 시장 데이터 재판매 | **단독 근거 불가.** 저장하더라도 `unverified`로만 하고 비율·밸류에이션에서 **제외**한다. | **스키마 전용(레코드만 defined, v1 작성자 없음).** |
| **D** | 일반 웹 검색 결과·블로그·LLM 생성·요약 | 검색 스니펫, 뉴스 기사 속 수치, 모델 추정 | **재무 사실이 아니다.** 재무 사실 테이블·`md_source`에 저장하지 않는다. | 행 자체 없음. |

- **OV-F-19 확정**: v1에서 `fact_financial_statement`에 쓸 수 있는 등급은 **A뿐**이다(구조화 XBRL, `sec_edgar`).
  B·C는 레지스트리 레코드·등급·검증 상태 스키마만 존재하고 v1에는 쓰기 경로가 없다. B를 활성화하려면
  아래 기준을 만족하는 별도 승인 PR이 필요하다.
- **B등급 검증 기준(활성화 전 필수 기록)**: ① 감사보고서 원문(감사인명·감사 의견·서명일) ② 발행 회사가
  운영하는 공식 도메인(회사 IR) 또는 거래소 공식 공시 사이트임을 도메인 증빙으로 확인 ③ 공시일·회계연도·
  통화·회계기준·단위 명시 ④ HTML/PDF 수동·구조화 대조 기록(추출자·추출 시각·대조자) ⑤ `approved_by`·
  `approved_at`·`evidence_url`. 이 기록은 `md_source_registry` 레코드의 `approval_evidence_ref`에 남긴다.
- **C는 스키마 전용**: `md_source_registry`에 `c_schema_only` 레코드로 선언하고, v1에는 writer·API·수집
  어댑터가 없다. C 행이 존재하더라도 읽기 seam(§7.2)이 차단하고 비율·밸류에이션에서 제외한다.
- **D는 `md_source`에 행을 만들지 않는다.** 기존 `md_source.reliability_grade` CHECK는 `A`/`B`/`C`만
  허용한다. D는 "출처가 아님"이므로 소스 행 자체가 없다 — D를 소스처럼 보이게 하는 행을 만들지 않는다.
- A·B·C 등급은 `md_source` 행으로 등록한다(§5.2). 등급 판정은 레지스트리 모듈이 단일 원천이다.

### 2.2 관할·상장지 → 주 소스 매핑과 FPI 우선순위 (OV-F-02)

**`country_iso` 의미**: `md_company.country_iso`는 **본사 소재지(domicile)**의 ISO 3166-1 alpha-2다.
"공시 관할(filing jurisdiction)"과 다를 수 있다(예: 아일랜드·케이맨에 본사를 둔 FPI가 미국 SEC에 20-F를
제출하고 NYSE에 상장). 따라서 소스 선택은 `country_iso` 하나만의 함수가 아니라 **회사의 관할 힌트 집합**의
함수다.

**회사 관할·상장 힌트 필드**(additive, 모두 NULL 허용):
- `md_company.country_iso` — 본사 소재지(domicile).
- `md_company.ticker` — 대표 티커(주 상장 거래소).
- `md_company.exchange` — 주 상장 거래소 코드(예: `NYSE`, `NASDAQ`, `LSE`, `TSE`).
- `md_company.listing_jurisdictions_json` — 상장 관할 ISO alpha-2 배열(예: `["US","IE"]`), nullable.
- 또는 사람이 `company_financial_source_link`에 **해석 요청 payload**(`resolution_request_json`:
  `{"country_iso": "...", "ticker": "...", "exchange": "...", "listing_jurisdictions": [...], "source_code": "..."}`)를
  제출해 관할 힌트를 공급할 수 있다.

**매핑 우선순위(결정론적)**:

| 순위 | 조건 | 선택 소스 | v1 상태 |
|---|---|---|---|
| 1 | 미국 상장(`exchange` ∈ US 거래소 또는 `listing_jurisdictions`에 `US`) **또는** SEC CIK가 확인됨(외국민간발행인 FPI 포함) **또는** `country_iso = US` | **SEC EDGAR** | **v1 구현 대상 (1순위)** |
| 2 | `country_iso = GB` (미국 힌트 없음) | UK Companies House | 예약 행(v1 비활성) |
| 3 | `country_iso = JP` | Japan EDINET | 예약 행 |
| 4 | EU 회원국(예: `DE`, `FR`, `NL` …) | EU ESEF / BRIS | 예약 행 |
| 5 | `country_iso = CA` | Canada SEDAR+ | 예약 행 |
| 6 | `country_iso = AU` | Australia ASIC | 예약 행 |
| 7 | 그 외 | 공식 시스템 미등록 | `NO_OFFICIAL_SOURCE` |

- **SEC EDGAR은 미국 기업 전용이 아니다.** `country_iso`가 `US`가 아니어도 미국 상장 힌트가 있거나
  CIK가 해석되면 SEC EDGAR이 **적격 소스**다. 이때 `md_company.country_iso`는 domicile 그대로 둔다(덮어쓰지 않는다).
- **회사당 적격 소스는 복수일 수 있다.** 레지스트리 함수는 회사 힌트 집합에 대해 **적격 소스 목록**을
  결정론적 우선순위로 반환한다. v1에서는 이 목록 중 `enabled`인 것이 `sec_edgar`뿐이므로 수집은 SEC만
  수행하고, 목록의 예약 소스는 `company_financial_source_link`에 `source_code`별 상태로 남긴다.
- **모호함 처리**: 힌트가 서로 충돌하거나(예: `country_iso=GB`, `exchange=NYSE`) CIK 해석이 2개 이상으로
  갈리면 자동 선택하지 않는다. 우선순위 1(미국 상장 힌트)은 결정론적으로 SEC를 후보로 만들되, **식별자
  해석이 모호하면** `IDENTIFIER_AMBIGUOUS`로 사람 선택 대기한다. 힌트가 전혀 없으면 추측하지 않고
  `JURISDICTION_MISSING`을 기록한다.
- 매핑은 `lib/financial-source-registry.ts`의 순수 함수다. 관할이 비어 있고 상장 힌트도 없으면 `unresolved`다.

### 2.3 소스 레지스트리 레코드 스키마 (OV-F-10)

레지스트리는 두 층이다: ① **코드 내 manifest**(`lib/financial-source-manifest.ts` 또는 JSON seed)를
단일 원천으로 두고 ② **DB 레코드** `md_source_registry`(_schema_·_seed_)에 시드한 뒤 운영 상태를
읽는다. 아래 필드를 전부 가진다.

| 필드 | 타입·제약 | 뜻 |
|---|---|---|
| `id` | TEXT PK | ULID 또는 `seed_srcreg_<code>` |
| `source_id` | TEXT NOT NULL → `md_source(id)` | 1:1 소스 행 |
| `code` | TEXT NOT NULL UNIQUE | `sec_edgar`, `companies_house`, … (소문자 snake_case) |
| `display_name` | TEXT NOT NULL | 표시명 |
| `tier` | TEXT NOT NULL CHECK IN (`A`,`B`,`C`) | 신뢰 등급 |
| `jurisdictions_json` | TEXT NOT NULL DEFAULT '[]' | 적용 관할 ISO alpha-2 배열; `["*"]`는 전 관할(예: SEC은 미국 상장 전 관할에 유효하므로 `["US","*"]`가 아니라 `regulator_jurisdiction`으로 구분) |
| `regulator_jurisdiction` | TEXT NOT NULL | 규제기관 소재 ISO alpha-2(예: `US`) |
| `accepts_any_domicile` | INTEGER NOT NULL DEFAULT 0 | 1이면 본사 소재지와 무관하게 상장·CIK로 적격(SEC FPI) |
| `identifier_kinds_json` | TEXT NOT NULL | 예: `["cik"]`, `["company_number"]` |
| `tier_state` | TEXT NOT NULL CHECK IN (`enabled`,`reserved`,`disabled`,`schema_only`) | v1에서 `enabled`는 `sec_edgar`뿐; C는 `schema_only` |
| `adapter_type` | TEXT NOT NULL CHECK IN (`structured_api`,`index_api`,`html`,`pdf`,`none`) | v1: `structured_api`(SEC), C는 `none` |
| `base_url` | TEXT NOT NULL | 예: `https://data.sec.gov`, `https://www.sec.gov` |
| `allowed_hosts_json` | TEXT NOT NULL | safeFetch 허용 호스트 목록 |
| `tos_url`, `license_spdx`, `license_text_ref`, `attribution_text` | TEXT | 이용약관·라이선스·출처 표시 문구. `attribution_text`는 UI/API에 그대로 노출 |
| `robots_policy` | TEXT NOT NULL CHECK IN (`respect`,`api_terms`,`disallowed`) | robots/약관 준수 방식 |
| `cache_ttl_index_seconds`, `cache_ttl_filing_seconds` | INTEGER NOT NULL | O4 해소값(§13) |
| `rate_limit_per_second`, `rate_limit_burst` | INTEGER NOT NULL | 예: SEC 10 req/s |
| `ua_config_key` | TEXT NOT NULL | User-Agent 환경변수 키 이름(값 아님) |
| `contact_required` | INTEGER NOT NULL DEFAULT 0 | 연락처 포함 UA 필수 여부 |
| `company_ir_code_rule` | TEXT NULL | B등급 회사 IR 코드 규칙(예: `ir_<company_id>_<normalized_domain>`) |
| `approval_owner`, `approved_at`, `approval_evidence_ref` | TEXT | 레지스트리 승인자·시각·증빙(PR/티켓/DEC) |
| `created_at`, `updated_at` | TEXT NOT NULL | |

**시드와 추가 절차**: 레코드는 manifest에서 `INSERT OR IGNORE`로 시드한다. 새 소스·관할 추가는
**코드 PR + manifest 변경 + `md_source_registry` 시드**로만 한다. PR 체크리스트: ① 레코드 필드 완결
② ToS/robots 검토 기록 ③ `company_financial_source_link`·테스트 픽스처 추가 ④ **승인자: PM + owner**
(위임된 경우 `data-architect`가 대리하되 owner 기록 필수), 승인 근거를 `approval_evidence_ref`와 감사
로그(`SOURCE_REGISTRY_APPROVED`)에 남긴다. **O5는 이 절로 확정한다** — 승인 권한은 PM + owner(또는
owner가 서면 위임한 data-architect)이며, 위임 사실을 기록한다.

**회사 IR(B) 소스 코드 규칙**: 회사별 IR은 코드를 임의 생성하지 않고
`company_ir_<md_company.id의 소문자·하이픈 제거>` 형식으로 `md_source`·`md_source_registry`에 등록 신청한다.
v1에는 생성 경로가 없다.

### 2.4 레지스트리 모듈 계약

새 순수 모듈 `lib/financial-source-registry.ts`(이름은 설계 제안)가 단일 원천이다.

- 입력: 회사 관할 힌트(`country_iso`, `ticker`, `exchange`, `listing_jurisdictions`) → 반환: 우선순위 순
  적격 소스 목록 `{source_code, tier, tier_state, adapter_type, rate_limit, ua_config_key, base_url,
  allowed_hosts, attribution_text, reason?, ambiguity?}`.
- 활성 소스가 없으면 `null`과 사유(`JURISDICTION_MISSING` 또는 `NO_OFFICIAL_SOURCE`)를 돌려준다.
- 레지스트리 변경(새 관할·새 소스 등록)은 코드 변경이며 승인 절차가 필요하다(§2.3).

---

## 3. 결정 D2 — 엔티티 해석 (회사 → 공식 식별자)

순서는 고정이다. **어느 단계에서도 추측하지 않는다.**

```
md_company 관할 힌트(country_iso, ticker, exchange, listing_jurisdictions)
  → 레지스트리: 적격 소스 목록(우선순위)
    → 각 소스의 공식 식별자 후보 조회 (예: SEC company_tickers.json / CIK)
      → 후보 0개: unresolved (사유 코드 기록)
      → 후보 1개(정규화 후 정확 일치): resolved (식별자 기록)
      → 후보 2개 이상: ambiguous (후보 목록 기록, 사람이 선택)
```

### 3.1 정규화·식별자 규칙 (OV-F-12)

- **입력**: 회사명, 티커, 공식 번호(CIK·회사번호), 상장 관할. 자동 확정은 정규화 후 **정확히 하나**일
  때만 한다.
- **정규화(canonicalization)**: 회사명은 Unicode NFC → 대소문자 폴더 → 선행·후행 공백 제거 → 내부
  연속 공백 1개 → 흔한 법인 접미사(`Inc`, `Inc.`, `Corp`, `Corp.`, `Ltd`, `Limited`, `PLC`, `N.V.`,
  `S.A.`, `SE`, `GmbH`, `Co., Ltd.` 등) 제거 후 비교한다. **정규화 결과가 같아도 원문 표기가 다른 후보가
  2개 이상이면 묶어서 `IDENTIFIER_AMBIGUOUS`**로 보여 주고 자동 선택하지 않는다. 티커는 대문자·거래소
  구분을 함께 본다(`NYSE:XYZ` ≠ `LSE:XYZ` **예외**: 레지스트리가 명시한 시장 간 링크 근거가 있으면 사람 선택).
- **CIK**: 숫자만 남기고 10자리 영패딩(`0000320193`). **Company Number**: 대문자·공백 제거.
- **고유 제약**: 해석 완료(`resolution_state = resolved`)인 행은
  `UNIQUE(source_id, identifier_kind, identifier_value)`로 강제한다. 같은 공식 식별자를 두 회사가 동시에
  `resolved`로 가질 수 없다(부분 유니크 인덱스 `WHERE resolution_state = 'resolved'`). 한 회사는 소스별로
  여러 적격 소스·식별자 종류를 가질 수 있다.
- **해석 이력은 append-only다.** `company_financial_source_resolution_attempt`(또는 전용 감사 action
  `FINANCIAL_SOURCE_RESOLUTION_ATTEMPT`)에 attempt마다 `attempted_at, input_json, candidates_json,
  outcome_code, outcome_detail, actor`를 남긴다. 기존 `company_financial_source_link`에는 최신 상태만
  투영한다.

### 3.2 해석 결과·사유 코드

| 결과 | 조건 | 기록 | 표시·다음 행동 |
|---|---|---|---|
| `resolved` | 후보 정확히 1개 또는 사람 선택 | `resolution_path = deterministic|human`, `resolved_by`, `resolved_at` | 수집 진행 |
| `ambiguous` | 후보 2개 이상 | `candidates_json` + `IDENTIFIER_AMBIGUOUS` | 사람 선택 API/UI 대기(§9) |
| `unresolved` | 관할 없음 | `JURISDICTION_MISSING` | 관할·상장 힌트 입력 요청 |
| `unresolved` | 해당 소스에서 식별자 없음 | `IDENTIFIER_NOT_FOUND` | 미확보 표시 |
| `no_official_source` | 적격 활성 소스 없음 | `NO_OFFICIAL_SOURCE` | 미확보 표시 |

- **특수 케이스 결과**: ① **구 회사명(former name)**: 현재 이름으로 0건이고 과거 이름 후보가 나오면
  자동 확정하지 않고 후보로 제시(`IDENTIFIER_AMBIGUOUS` 또는 후보 1개라도 사람 확인 대기 — `human` 경로만 허용)
  ② **자회사(subsidiary)**: 모회사 CIK가 아니라 제출 주체(subject company) CIK로 해석; 지배회 공시를
  자회사 공시로 오인하지 않는다(모회사만 확인되면 `IDENTIFIER_NOT_FOUND` + 상세 "parent only") ③ **비상장
  민간기업(private)**: 공식 공시 의무가 없으면 `NO_OFFICIAL_SOURCE` 또는 `IDENTIFIER_NOT_FOUND`로 미확보
  ④ **SPAC**: SPAC shell의 공시와 합병 후 운영회사(Successor/Predecessor, `dei:EntityCentralIndexKey` 변경)를
  구분한다. 합병 전후 CIK가 다르면 최신 운영회사 CIK를 사람이 선택해야 한다(`IDENTIFIER_AMBIGUOUS`).
- **사람 선택(인간 결정)**: 후보 선택은 `resolved_by`·`resolved_at`과 감사 action `FINANCIAL_SOURCE_IDENTIFIER_CHOSEN`을
  남긴다. 권한은 `analyst` 또는 `admin`(회사 편집 권한과 동일 정책), `viewer`는 조회만 한다. API/UI는 §9.

---

## 4. 결정 D3 — 검색·수집 흐름

### 4.1 단계

1. **해석** — §3으로 회사→공식 식별자.
2. **공시 찾기** — 공식 시스템의 구조화 API/색인으로 공시 목록을 찾는다(예: SEC submissions JSON).
   검색은 엔티티와 공시를 **찾는 데** 쓰고, 수치는 공시 원문에서만 가져온다.
3. **선호 순서** — 구조화 공식 API/XBRL(`companyfacts`/`companyconcept`) → 공시 원문 JSON → HTML →
   PDF(최후). **v1은 `structured_api`(XBRL)만 작성 경로가 있다.** HTML/PDF는 수집 시도 기록만 남기고
   `HTML_ONLY_NO_XBRL`로 종료한다(또는 향후 구현 시 `html_extracted` 상태).
4. **사실 추출** — 구조화 태그(XBRL concept, 예: `us-gaap:Revenues`, `ifrs-full:Revenue`)를 읽어
   사실을 추출한다. 태그가 없어 본문 표에서만 읽어야 하는 수치는 "파싱 성공"으로 위장하지 않는다 —
   v1에서는 사실로 저장하지 않고 `HTML_ONLY_NO_XBRL`/`UNPARSEABLE_FILING`을 기록한다(OV-F-13).
5. **계정 매핑** — concept → `md_account`(IFRS 정규 코드). 매핑은 명시적 매핑표로만 한다. 매핑되지 않은
   concept은 `staging_unmapped`에 남기고 계정을 자동 생성하지 않는다.
6. **출처 기록** — 아래 필드를 전부 기록한다: 소스 코드(`md_source.code`), 공시 ID(accession number),
   공시 URL, 공시일(filing date), 기간 시작·종료일, 회계연도·분기, 통화(ISO 4217), 단위(`unit_code` →
   `md_unit.code`), 회계기준, XBRL dimension·범위(consolidated 여부), `stated` 대 `derived` 구분(파생이면
   구조화된 산식·원천 fact id), 수정공시 여부.
7. **저장** — `fact_financial_statement`에 저장(§5.1). 원문 응답은 `raw_payload`에 보관(기존 규약).

### 4.2 stated vs derived (OV-F-13)

- 공시에 그대로 찍힌 값은 `stated`. 공시 값의 산술로 만든 값(예: 연간 − 9개월 = 4분기)은 `derived`로
  표시하고 산식과 원천 fact id를 남긴다. `derived`는 `stated`를 대체·은폐하지 않는다.
- **구조화 파생 기록**: `derivation_json`(NOT NULL when `fact_origin='derived'`)은
  `{"formula":"annual - ytd_9m","op":"subtract","inputs":[{"fact_id":"...","role":"annual"},{"fact_id":"...","role":"ytd_9m"}],"unit_code":"usd_m","currency":"USD"}`처럼
  기계 검증 가능한 형태다. 검증: 입력 fact id가 존재하고, 같은 회사·통화·단위·기간 정의(또는 허용된
  기간 연산)이며, 재계산 값이 저장 값과 정확히 같은지 저장 시점에 검증한다. 실패하면 거부한다.
- 파생값을 계산할 수 없으면 만들지 않고 미확보로 둔다.

### 4.3 XBRL 사실 모델 — dimension·기간·범위 (OV-F-01)

`companyfacts`/`companyconcept`의 `units.<unit>.facts[]` 각 항목에서 다음을 읽는다.

- **fact 차원(dimensions)**: `companyfacts` 응답은 기본적으로 dimension이 없는(no-dimension) 값만 준다.
  차원별 값(예: `srt:ProductOrServiceAxis`)이 필요하면 별도 차원 API가 필요하나 **v1 범위에서 제외한다.**
  따라서 `dimensions_json`은 NOT NULL DEFAULT `'[]'` (정렬된 `[{"axis":"...","member":"..."}]` JSON),
  `is_dimensionless` GENERATED 또는 애플리케이션 계산, `dimension_scope` ∈
  (`consolidated`,`segment`,`parent_only`,`other`,`unknown`), `is_consolidated` INTEGER NOT NULL.
  **v1 비율·밸류에이션 입력은 `dimensions_json = '[]'`이고 `dimension_scope='consolidated'`
  (`is_consolidated=1`)이며 `is_amendment=0`/`is_active=1`인 차원 없는 연결 연간·중간 사실만 허용한다.**
  차원 facts를 만나면 `staging_unmapped`(또는 `PARTIAL_COVERAGE`)로 남기고 비율 계산에서 제외한다.
- **기간(duration/instant)**: `instant`(재무상태표 항목: `period_start = period_end = end`)과 `duration`
  (손익·현금흐름: `start`~`end`; `duration_days = days(end) - days(start) + 1`). XBRL `instant`/`duration`
  타입에서 매핑한다. `period_kind` ∈ (`instant`,`duration`), `period_start`, `period_end` TEXT NOT NULL
  ISO 날짜, `fiscal_year` INTEGER, `fiscal_period` TEXT (`FY`,`Q1`,`Q2`,`Q3`,`Q4`,`H1`,`H2`, NULL 허용),
  `fiscal_year_end` TEXT (`MM-DD`), `duration_days` INTEGER NULL(`instant`는 NULL).
- **범위(scope)**: `dimension_scope`와 함께 `frame`·`form`·`filed`를 원문에 보존하고, 연결/별도 구분은
  XBRL taxonomy·filing 표지에서 온다. 표지가 없으면 `NOT_STATED`로 추측하지 않고 연결로 간주하지 않는다.
- **v1 허용 범위 문장**: **"v1은 차원 없는 연결(consolidated) 연간·중간(annual/interim) XBRL 사실만
  비율·밸류에이션 입력으로 인정한다."**

### 4.4 기간 모델 (OV-F-03)

- **`period_end`가 권위 값(authoritative)이다.** `period_id`는 `md_period`로의 파생 키이며, 같은 기간을
  가리키는 canonical 행을 유일하게 찾기 위한 내부 id다. 화면·API·비율 계산의 기간 식별은
  `(period_start, period_end, period_kind)`로 하고, `period_id`는 그 결과를 조회하는 인덱스다.
- **결정론적 `md_period` 구성**: 해외 XBRL의 `(start_date, end_date, fiscal_year, fiscal_period,
  fiscal_year_end)`에서 `md_period.id = 'p_' || period_type || '_' || start_date || '_' || end_date`
  (예: `p_year_2024-01-01_2024-12-31`, `p_quarter_2024-01-01_2024-03-31`)로 만든다. `period_type`은
  기간 길이·XBRL `frame`·`fp`로 결정한다: `duration_days` 350–380 → `year`(52/53주 포함 364/371일 허용),
  80–100 → `quarter`, 170–190 → 반기(`md_period.period_type` CHECK에는 `half`가 없으므로 v1은 `quarter`
  또는 `year`만 저장하고 반기는 소비처에서 두 분기 합으로만 쓴다 — 아래 참조), `instant` → `date`.
  `md_period.fiscal_year`는 XBRL `fy`(없으면 `period_end`의 연도), `fiscal_year_end`는 `dei:CurrentFiscalYearEndDate`
  (`--MM-DD`) 또는 첫 회계연도말에서 채운다.
- **52/53주 회계연도**: `period_start`·`period_end`는 실제 달력 날짜를 그대로 쓴다. `duration_days`
  (364/371 등)를 함께 저장해 365일 고정 가정을 금지한다. `fiscal_period`는 XBRL `fp`와 `fy`로 채운다.
  `md_period` 유니크: `CREATE UNIQUE INDEX ux_md_period_overseas ON md_period(period_type, start_date, end_date)`
  (기존 행과 충돌하지 않도록 additive로 생성; 기존 `md_period`에 중복이 있으면 마이그레이션 전 점검).
- **DART 달력 헬퍼 금지**: 해외 수집 경로는 DART의 달력연도 기반 기간 헬퍼(예: `getYearPeriod` 류)를
  **사용하지 않는다.** 해외 기간은 XBRL 원문 start/end에서만 만든다. 국내 경로는 그대로 둔다.
- `fact_financial_statement` 유니크 키(§5.1): `(source_id, filing_id, concept_tag, dimensions_hash,
  period_start, period_end, currency, unit_code, fact_origin)` — 같은 공시·태그·기간·단위의 사실 중복을
  막는다. `dimensions_hash`는 canonical 정렬된 `dimensions_json`의 SHA-256(차원 없으면 `'[]'` 해시 상수).
  `revision_no`는 같은 논리 사실(회사·기간·계정·concept·차원·단위)의 수정·재제출 버전 인덱스로,
  `(company_id, period_id, account_id, concept_tag, dimensions_hash, unit_code, revision_no DESC)` 인덱스를 둔다.

### 4.5 SEC 어댑터 계약 (OV-F-11)

- **허용 호스트·safeFetch**: `data.sec.gov`, `www.sec.gov`, `sec.gov`(리다이렉트 포함)만 allowlist에 넣는다.
  모든 요청은 기존 `safeFetch`(FR-DATA-06)를 통과하고, 리다이렉트는 호스트 재검증 후에만 따른다.
- **요율 제한**: 전역 토큰 버킷 **10 req/s**(버스트 10) + 동시성 2. 429/503 응답은 `Retry-After` 헤더
  (초 또는 HTTP-date)를 존중해 지수 백오프(최대 60s, 최대 3회)하고, 초과 시 `FETCH_RATE_LIMITED`로 기록한다.
  요청 간 최소 간격은 설정으로 낮출 수 있으나 10 req/s를 초과할 수 없다.
- **User-Agent**: 템플릿 `"{app_name} {app_version} ({contact_email})"`을 `CO_NEWBIZ_SEC_USER_AGENT`(또는
  레지스트리 `ua_config_key`)로 주입한다. 환경변수가 없거나, 이메일 또는 연락처 URL 패턴이 없으면 SEC
  수집을 시작하지 않고 `FETCH_FAILED`(상세 "UA config missing/invalid")로 중단한다. UA 문자열은 **로그·
  API 응답에 원문 노출하지 않는다**(PII 제외, §10.5).
- **엔드포인트**(구현 시 재확인):
  - `GET /submissions/CIK##########.json` — 제출 이력(`filings.recent` + `filings.files[]` 페이지별 추가 JSON;
    페이지네이션은 `files[]`의 이름을 순회).
  - `GET /api/xbrl/companyfacts/CIK##########.json` — 회사 전체 XBRL fact(분할 페이지 없음, 크기 제한 대비 스트리밍 파싱).
  - `GET /api/xbrl/companyconcept/CIK##########/<taxonomy>/<tag>.json` — 단일 concept.
  - `GET /archives/edgar/data/<cik>/<accession-no-dashes>/<accession-with-dashes>-index.htm` 계열 — 사람이
    여는 공시 원문 링크. **accession URL 빌더**: `accession`을 `XXXXXXXXXX-YY-ZZZZZZ` 정규화(하이픈 제거
    `accession_nodash`) 후 `https://www.sec.gov/Archives/edgar/data/{cik_int}/{accession_nodash}/{accession}-index.htm`.
- **Taxonomy namespace whitelist**: `us-gaap`, `ifrs-full`, `dei`, `srt`(메타만), `invest`(메타만) 중 **fact
  값은 `us-gaap`·`ifrs-full`만** 채택한다. `accounting_standard` 파생: `us-gaap:*` → `US_GAAP`,
  `ifrs-full:*` → `IFRS`, 그 외 concept은 저장하지 않고 `UNSUPPORTED_TAXONOMY`로 기록(추측 금지,
  `NOT_STATED`는 허용 값으로 남기되 자동 채움에는 쓰지 않는다).
- **Fact 선택 우선순위**: 같은 concept·기간·단위에 여러 fact가 있으면 ① 최신 `filed`(acceptance) ②
  폼 우선순위(정기보고서 `10-K`/`20-F`/`40-F` > `10-Q`/`6-K` > 기타) ③ `frame` 일치 ④ `dimensions_json=[]`
  ⑤ `is_amendment=0`이 아닌 원본을 유지하되 `is_active` 계산(§5.1)으로 최신 수정본만 유효. 10-Q의
  YTD(누적)와 분기(qtr)는 `duration_days`로 구분하고, 분기 값은 YTD에서 파생할 수 있다(`derived`).
- **캐시(O4 확정)**: `financial_source_cache` 테이블(`source_id, resource_key, resource_type, http_status,
  etag, last_modified, fetched_at, expires_at, payload_json/content_hash`)에 색인(TTL **24시간**), 공시
  원문(TTL **30일**, `companyfacts`·`companyconcept` 포함). 만료 전 재요청은 캐시 사용, 304면 `fetched_at`
  갱신만. 원문은 `raw_payload`(fact 행)와 cache에 보관, 비밀·UA 연락처는 제거·마스킹.
- **오프라인 픽스처**: 실제 SEC 응답을 축소·익명화한 JSON을 `tests/fixtures/sec/`에 고정한다(CI 오프라인,
  네트워크 호출 금지). 최소 픽스처: `companyfacts`(us-gaap, ifrs-full, 다통화·다단위, 차원 fact,
  comparative years), `companyconcept`, `submissions`, `10-K/A`·`20-F/A` 수정공시, 52/53주, 10-Q YTD/분기.

---

## 5. 결정 D4 — 데이터 모델

### 5.1 `fact_financial` 확장이 아니라 새 테이블을 쓴다

**결정: 새 테이블 `fact_financial_statement`를 추가한다.** 기존 `fact_financial`은 건드리지 않는다.

이유:

1. **KRW 규약 보존.** `fact_financial.value`는 원(KRW) 공시 원문이라는 규약이 코드·주석·소비처에 박혀
   있다(`0134_valuation_unit_explicit.sql:8`). 여기에 USD/GBP/JPY 행을 섞으면 "통화 필터를 빠뜨린
   조회"가 조용히 통화를 합산한다.
2. **읽기 경로 분리.** 해외 사실은 통화·회계기준·공시 추적이 필수라 **필수 열이 더 많다**. 별도 테이블이면
   해외 조회가 "출처 있는 행만" 읽는다는 것을 스키마·view로 강제할 수 있다.
3. **무중단·무백필.** 기존 DART 행·인덱스·조회는 한 줄도 바뀌지 않는다(하위 호환). 새 테이블은 additive다.
4. **정확 수치 표현(OV-F-06).** `value`는 공시 값의 **정확한 정수 표현**만 허용한다. 공시 원문 값(문자열)과
   `decimals`를 `raw_payload`에 보존하고, 정수화는 검증된 경우에만 한다 — 비정수 값은 **절단(truncate)하지
   않고 거부**한다. 단위 종류(`unit_kind`)로 금액·주식수·주당·비율을 구분한다(아래 §5.2 및 O7 해소).

### 5.2 새·변경 객체 (구현됨 — 마이그레이션 0218)

**`md_company` 변경** — 모두 NULL 허용, 백필 없음:

| 열 | 타입·제약 | 뜻 |
|---|---|---|
| `country_iso` | TEXT NULL REFERENCES `md_country(iso_code)` | 본사 소재지(domicile) 관할. |
| `ticker` | TEXT NULL | 대표 티커. |
| `exchange` | TEXT NULL | 주 상장 거래소 코드. |
| `listing_jurisdictions_json` | TEXT NULL | 상장 관할 ISO alpha-2 JSON 배열. |

`country_iso` 편집 경로: 전용 API `PATCH /api/companies/[companyId]`(부분 갱신, `admin`/`analyst` 권한)에서
ISO 3166-1 alpha-2 형식·`md_country` 존재 검증, 성공 시 감사 action `COMPANY_JURISDICTION_UPDATED`
(이전값·새값·행위자) 기록. 기존 admin 마스터데이터 경로의 자유 텍스트 쓰기 구멍( S1 F-7)과 동일한
검증 규칙을 재사용한다. 실패 시 400 `INVALID_ISO_CODE`.

**`md_source` 새 행(시드)** — 기존 CHECK(A/B/C) 유지. 예:

| code | reliability_grade | 비고 |
|---|---|---|
| `sec_edgar` | `A` | 미국 SEC EDGAR — v1 (`enabled`) |
| `companies_house` | `A` | 영국 — 예약 |
| `edinet` | `A` | 일본 — 예약 |
| `esef_bris` | `A` | EU — 예약 |
| `sedar_plus` | `A` | 캐나다 — 예약 |
| `asic` | `A` | 호주 — 예약 |
| `company_ir_<company_id>` | `B` | 회사 IR — 규칙은 §2.3, v1은 스키마 전용 |

시드 행 id는 `seed_src_*` 관례를 따른다(`seed_src_sec_edgar` 등). `md_source` 행은 `md_source_registry` 레코드와
1:1로 맞춘다.

**`md_source_registry`** — §2.3 레코드 스키마 그대로.

**`md_country`·`md_currency`·`md_unit` 의존성(OV-F-04)** — S1 설계 D-12/D-14/D-22와 **하나의 공유 표현**:

- `md_country`: S1이 24행 → 공식 ISO 3166-1 alpha-2 전체(약 249)로 확장한다(D-14). 이 설계는 새 국가
  코드를 따로 만들지 않고 그 시드·`md_country.iso_code` FK를 그대로 쓴다.
- `md_unit`: S1이 `md_unit`에 `currency`·`scale` 열을 더하고 `usd/usd_m/usd_b/krw/krw_m/krw_b/pct`를
  등록한다(D-12/D-22). 이 설계의 `fact_financial_statement`는 **`unit_code` TEXT NOT NULL REFERENCES
  `md_unit(code)`**를 사용하고, 표시 배율은 **중복 열을 두지 않는다** — `md_unit.scale`(예: `usd_m` → 1000000)을
  그대로 읽는다. `md_unit`에 없는 통화·배율 단위는 S2 마이그레이션이 manifest 기반으로 추가 등록한다
  (ISO 4217 통화별 `<cur>`, `<cur>_m`, `<cur>_b` 및 `pct`, `shares`, `shares_m`, `per_share_<cur>`, `ratio`).
- `md_currency`: 통화 FK는 `currency` TEXT NOT NULL REFERENCES `md_currency(iso_code)`(UNIQUE 존재).
  S1·S2 공통으로 ISO 4217 전체 시드(활성 통화 약 180개)를 manifest 기반 추가 전용 `INSERT OR IGNORE`로
  확장한다 — 기존 12행 유지. `md_unit.currency`와 `fact_financial_statement.currency`는 같은 ISO 코드다.
- **마이그레이션 의존성·순서**: S1 마이그레이션(국가 249 시드, `md_unit` `currency`/`scale` 열 + 단위 7종,
  `fact_market_country_observation`)이 먼저 적용된 뒤 S2(이 설계) 마이그레이션이 적용된다. S2 마이그레이션은
  선행 조건을 점검(`md_unit`에 `scale` 열 존재, `md_country` 시드 ≥ 240)하고 없으면 명시적 오류로 중단한다.
  두 마이그레이션을 한 PR에 넣더라도 파일명·번호 순서를 S1 → S2로 고정한다(ADR-0014).
- **`unit_scale` 중복 제거**: 본문의 `unit_scale` 표기는 `md_unit.scale`을 뜻한다. 별도 `unit_scale`
  열은 만들지 않는다(스키마 드리프트 방지). `raw_payload`에는 원문 단위 문자열(예: `"USD in millions"`)을 보존한다.

**`fact_financial_statement`** (새 테이블, additive):

| 열 | 타입·제약 | 뜻 |
|---|---|---|
| `id` | TEXT PK | ULID |
| `company_id` | TEXT NOT NULL → `md_company(id)` | 대상 회사 |
| `period_id` | TEXT NOT NULL → `md_period(id)` | `period_end`에서 파생한 canonical 기간 키 |
| `period_start`, `period_end` | TEXT NOT NULL | ISO 날짜(권위 값은 `period_end`; §4.4) |
| `period_kind` | TEXT NOT NULL CHECK IN (`instant`,`duration`) | XBRL 기간 유형 |
| `fiscal_year` | INTEGER NOT NULL | 회계연도 |
| `fiscal_period` | TEXT NULL CHECK IN (`FY`,`Q1`,`Q2`,`Q3`,`Q4`,`H1`,`H2`) | 회계 분기/반기 표지 |
| `fiscal_year_end` | TEXT NULL | 회계연도 말일 `MM-DD` |
| `duration_days` | INTEGER NULL | duration 일수(52/53주 364/371 포함); instant는 NULL |
| `account_id` | TEXT NOT NULL → `md_account(id)` | 정규 계정 |
| `concept_tag` | TEXT NOT NULL | XBRL concept(`us-gaap:Revenues`, `ifrs-full:Revenue`) |
| `dimensions_json` | TEXT NOT NULL DEFAULT `'[]'` | 정렬된 차원 JSON(비어 있으면 차원 없음) |
| `dimensions_hash` | TEXT NOT NULL | `dimensions_json` SHA-256(차원 없음 상수 포함) |
| `dimension_scope` | TEXT NOT NULL CHECK IN (`consolidated`,`segment`,`parent_only`,`other`,`unknown`) | 연결/별도/부문 범위 |
| `is_consolidated` | INTEGER NOT NULL CHECK IN (0,1) | 연결 여부(추측 금지; 미표기는 0+`unknown`) |
| `value` | INTEGER NOT NULL | 정확한 정수 값(검증된 경우만; 비정수 거부) |
| `unit_code` | TEXT NOT NULL → `md_unit(code)` | S1 `md_unit` FK; 배율은 `md_unit.scale` |
| `unit_kind` | TEXT NOT NULL CHECK IN (`monetary`,`shares`,`per_share`,`ratio`) | 단위 종류; v1 비율 입력은 `monetary`만 |
| `currency` | TEXT NOT NULL → `md_currency(iso_code)` | 공시 통화(ISO 4217) |
| `decimals` | INTEGER NULL | XBRL `decimals` 원문(정확성 메타; 표시·검증용) |
| `accounting_standard` | TEXT NOT NULL CHECK IN (`US_GAAP`, `IFRS`, `LOCAL_GAAP`, `NOT_STATED`) | namespace 파생 |
| `fact_origin` | TEXT NOT NULL CHECK IN (`stated`, `derived`) | 공시 값 / 파생 값 |
| `derivation_json` | TEXT NULL | `derived`일 때 `{formula, inputs:[fact_id…], op, unit_code, currency}`; `stated`면 NULL |
| `derivation_note` | TEXT NULL | 사람용 산식 요약(선택) |
| `source_id` | TEXT NOT NULL → `md_source(id)` | 소스 행 |
| `reliability_grade` | TEXT NOT NULL CHECK IN (`A`,`B`,`C`) | 소스 등급 스냅샷; **`md_source` 등급과 트리거로 일치 강제**(§7.2) |
| `verification_state` | TEXT NOT NULL CHECK IN (`verified`,`unverified`,`html_extracted`,`unparseable`) | A/B=`verified`(B는 기준 충족), C=`unverified`, 본문 추출=`html_extracted`, 파싱 실패=`unparseable` |
| `filing_kind` | TEXT NOT NULL CHECK IN (`10-K`,`10-K/A`,`10-Q`,`10-Q/A`,`20-F`,`20-F/A`,`40-F`,`40-F/A`,`6-K`,`annual_report`,`interim_report`,`other`) | 공시 종류(수정공시 포함) |
| `filing_id` | TEXT NOT NULL | 정규화 accession(`0000320193-24-000123`) 또는 회사번호+공시번호 |
| `filing_url` | TEXT NOT NULL | 정규화된 공시 원문 URL(§4.5 빌더) |
| `filing_date` | TEXT NOT NULL | 공시일(ISO 날짜) |
| `accepted_at` | TEXT NULL | SEC acceptance datetime(정규화 ISO 8601) |
| `is_amendment` | INTEGER NOT NULL DEFAULT 0 | 수정공시(10-K/A, 20-F/A 등) 여부 |
| `amends_filing_id` | TEXT NULL | 수정 대상 원본 `filing_id` |
| `superseded_by` | TEXT NULL | 이 행을 대체한 fact 행 `id`(또는 같은 논리 사실의 최신 `filing_id`) |
| `filing_sequence` | INTEGER NOT NULL DEFAULT 1 | 같은 공시 계열의 접수 순번 |
| `is_active` | INTEGER NOT NULL DEFAULT 1 | 우선순위 계산 결과 현재 유효 사실 여부(원본은 보존) |
| `revision_no` | INTEGER NOT NULL DEFAULT 1 | 같은 논리 사실의 수정·재제출 버전 인덱스 |
| `fetched_at` | TEXT NOT NULL | 수집 시각 |
| `created_at` | TEXT NOT NULL | 생성 시각 |

- **유니크 키**: `UNIQUE(source_id, filing_id, concept_tag, dimensions_hash, period_start, period_end, currency, unit_code, fact_origin)`.
  같은 공시·태그·기간·단위·origin의 중복 삽입을 막는다. `filing_id`는 정규화(대문자, 하이픈 포함 accession)로
  저장한다.
- **인덱스**: `idx_ffs_company_latest ON (company_id, period_id, account_id, concept_tag, dimensions_hash, unit_code, revision_no DESC)`;
  `idx_ffs_company_period ON (company_id, period_end)`; `idx_ffs_filing ON (source_id, filing_id)`;
  `idx_ffs_active ON (company_id, is_active)`.
- **수정공시·제출 우선순위(OV-F-05)**: 최신 `accepted_at`/`filing_date`·수정본 우선. 같은 논리 사실
  (회사·기간·계정·concept·차원·단위)에 복수 fact가 있으면 ① 수정공시(`is_amendment=1`)가 원본을 대체,
  ② `accepted_at` 늦은 쪽이 이김(동률이면 `filing_sequence` 높은 쪽), ③ 원본 행은 삭제하지 않고
  `is_active=0`·`superseded_by=새 fact id`로 보존한다. 수정공시가 원본보다 먼저 수집되면 원본 수집 시
  `is_active=0`으로 들어간다. `AMENDMENT_SUPERSEDED` 사유는 대체된 원본 조회 시 표시한다.
  `filing_url`·`filing_id` 정규화: accession은 하이픈 있는 표준형, CIK은 10자리, URL은 §4.5 빌더 결과만 저장.

- **정확 수치 표현(OV-F-06, O7 해소)**: XBRL fact의 `val`은 원문 JSON 숫자/문자열과 `decimals`를
  `raw_payload`에 그대로 보존한다. 저장 `value`는 `val`을 공시 단위(`md_unit.scale` 반영)의 **정수**로
  정확히 변환되는 경우에만 기록한다. 변환 규칙: 10진 문자열로 파싱(floating-point 금지) → 소수부가 0이면
  정수 채택, 0이 아니면 **거부**(`UNPARSEABLE_FILING` 또는 `value` 저장 거부 + 상세) — 절단·반올림 금지.
  `unit_kind`: `monetary`(금액), `shares`(주식수), `per_share`(EPS 등 주당 — v1 저장만 또는 제외),
  `ratio`(비율). **v1 비율·밸류에이션 입력은 `unit_kind='monetary'`만 사용한다.** EPS 등 소수 값이 필요한
  경우 `per_share`로 원문 문자열·`decimals`와 함께 저장하되 비율 계산에는 쓰지 않는다(추후 마이그레이션으로
  정밀 스케일 도입 가능). 비정수 monetary 값(예: 우연히 소수 표기된 금액)은 저장하지 않고 사유를 남긴다.
- `value` 정수 범위 초과(64-bit)는 저장 전 검증하고 초과 시 거부한다.

**`company_financial_source_link`** (새 테이블, additive) — 회사×소스 해석·수집 상태(최신 투영):

| 열 | 뜻 |
|---|---|
| `id`, `company_id` → `md_company(id)`, `source_id` → `md_source(id)` | `UNIQUE(company_id, source_id)` |
| `identifier_kind`, `identifier_value` | `cik` / `company_number` 등 |
| `resolution_state` | `resolved` / `ambiguous` / `unresolved` / `no_official_source` |
| `resolution_path` | `deterministic` / `human` |
| `resolved_by`, `resolved_at` | 사람 선택 또는 결정론 실행 주체 |
| `candidates_json` | 모호할 때 후보 목록(이름·식별자·거래소) |
| `resolution_request_json` | 사람이 공급한 관할·상장 힌트 payload(§2.2) |
| `last_fetch_at`, `last_filing_date` | 최근 수집 상태 |
| `last_failure_code`, `last_failure_detail` | 단일 enum 사유 코드(§10.1) + 상세 |
| `created_at`, `updated_at` | |

- **부분 유니크**: `CREATE UNIQUE INDEX ux_cfsl_resolved_identifier ON company_financial_source_link(source_id, identifier_kind, identifier_value) WHERE resolution_state = 'resolved'`.
- **시도 이력(append-only)**: `company_financial_source_resolution_attempt(id, company_id, source_id,
  attempted_at, input_json, candidates_json, outcome_code, outcome_detail, actor)` — 사람 선택·자동 해석·실패를
  모두 append로 남긴다(ADR-0012 감사 로그와 이중). 감사 action 이름은 §10.4.

**`financial_source_fetch_attempt`** (append-only, 새 테이블) — 수집 시도마다
`id, company_id, source_id, attempted_at, resource_type(index|companyfacts|companyconcept|filing), resource_key,
http_status, outcome_code, outcome_detail, fact_count, derived_count, request_cost, actor, created_at`.

**`financial_source_cache`** — §4.5 캐시 테이블(TTL 24h/30d, O4 확정).

**소스 레지스트리 모듈** `lib/financial-source-registry.ts`(§2.3, 설계 파일명)

**읽기 seam(OV-F-08)**: `vw_financial_statement_eligible` SQL view(또는 동등 repository
`lib/financial-statement-facts.ts`)는 **활성(`is_active=1`)·등급 일치(A/B)·`verification_state='verified'`·
`dimensions_json='[]'`·`is_consolidated=1` 행만 반환**한다:

```sql
CREATE VIEW vw_financial_statement_eligible AS
SELECT ffs.*
FROM fact_financial_statement ffs
JOIN md_source s ON s.id = ffs.source_id
WHERE s.reliability_grade IN ('A', 'B')
  AND ffs.reliability_grade = s.reliability_grade
  AND ffs.verification_state = 'verified'
  AND ffs.is_active = 1
  AND ffs.dimensions_json = '[]'
  AND ffs.is_consolidated = 1;
```

`html_extracted`·`unparseable`·C등급·비활성·수정 대체된 행은 반환하지 않는다. 등급·검증 상태는
**`md_source` 조인으로 파생**하고, 동시에 `reliability_grade` 스냅샷 일치를 트리거로 강제한다(소스 등급
변경 시 불일치 행 방지: `BEFORE UPDATE ON md_source`에서 참조 행이 있으면 등급 변경 거부 또는
`AFTER UPDATE`에서 기존 행 동기화 — 재작성 시 불일치 시 실패). 비율·밸류에이션·WACC 모듈은 **테이블
직접 접근 금지** — seam만 호출한다(가드 테스트로 강제, §12).

---

## 6. 결정 D5 — 통화·단위·FX (OV-F-04, OV-F-07)

- **공시 통화로 저장한다.** 수집 시점에 환율을 곱하거나 나누지 않는다. `fact_financial_statement.currency`가
  공시 통화이고 `unit_code` → `md_unit(code)`(S1 D-12/D-22와 동일 표현), 배율은 `md_unit.scale`이다.
- **하나의 FX 헬퍼**: 새 `lib/financial-fx.ts`의 `convertStatementAmount({amount, fromCurrency,
  toCurrency, asOfDate})`가 유일한 환산 입구다. 기존 FX 경로(`entry_market_fx`·`fx_policy` 기록 환율)에서
  **기록된 환율과 기준일(as-of)**을 요구하고 반환에 `{rate, rateDate, sourceSeriesId}`를 포함한다.
  기록된 환율이 없거나 기준일이 없으면 **환산하지 않고 `FX_RATE_MISSING` 사유로 거부**한다 — KRW 숫자를
  만들어내지 않는다.
- 화면·응답은 통화와 단위를 함께 표시한다(예: `USD 백만`). 통화를 섞어 합산하는 표시는 하지 않는다.
- 기존 DART 사실(원, KRW)과 통화 규약이 다르므로 소비처는 두 테이블을 합산하지 않는다.

### 6.1 소비처 전수와 중립 사실 입력 계약 (OV-F-07)

**중립 입력 모델**(`StatementFactInput`, `lib/financial-statement-facts.ts`):
`{ companyId, sourceCode, filingId, filingUrl, filingDate, periodStart, periodEnd, periodKind, fiscalYear,
fiscalPeriod, accountCode (IFRS 정규 코드), conceptTag, dimensionsHash, dimensionScope, value (정수),
unitCode, unitScale (md_unit.scale), unitKind, currency (ISO 4217), accountingStandard, factOrigin,
derivationJson?, verificationState, reliabilityGrade, isActive }`.
**한국어 계정명·KRW 가정 금지**: 소비처는 `accountCode`(IFRS 코드)와 `currency`/`unitCode`로만 매칭하고,
금액 비교 전 통화 일치를 확인한다. 통화가 다르면 FX 헬퍼로 환산(기록 환율 필수)하거나 "비교 불가"를 표시한다.
DART 소비처는 기존 `fact_financial` 코드 경로를 그대로 두되, 신규 해외 입력은 아래 계약으로만 들어간다.

| 소비처 | 읽는 계약 | 동작 |
|---|---|---|
| `lib/company-financials.ts` (S8 재무분석·비율) | seam `vw_financial_statement_eligible` → `StatementFactInput[]`; 같은 회사·통화·회계기준·기간 정의 사실만 | 통화·기준 일치 시에만 비율 계산; 불일치 → 계산하지 않고 사유(`CURRENCY_MISMATCH`/비교 불가) 표시. `unit_kind='monetary'`만. |
| `app/api/projects/[id]/financial-analysis/route.ts` | 동일 seam(프로젝트의 대상 회사 사실) | 해외 사실 블록 + 출처 메타 반환; 미확보는 `not_available`+사유 |
| `app/api/companies/[companyId]/financials/route.ts` | seam + provenance 필드 | 사실별 출처·공시일·URL·통화·기준·stated/derived·검증상태 반환; 미확보 사유 포함 |
| `db/lib/credit-interest-facts.ts` (경로는 구현 시 확인) | seam에서 이자보상용 계정(영업이익·이자비용 등) | 통화·기간 일치 시 이자보상배율 입력 제공; 없으면 "not available"+사유, 추정 금지 |
| `db/lib/wacc-reference.ts` (경로는 구현 시 확인) | seam에서 WACC 참조 입력(베타·세율 외 재무 사실) | A등급 verified 사실만; 없으면 기존 기본값 유지 + 사유 표시, 추정 등급 생성 금지 |
| `db/lib/tax-rate-reference.ts` (경로는 구현 시 확인) | seam에서 세전이익·법인세비용 | 유효세율 계산(같은 통화·기간); 없으면 not available |
| `lib/business-case-generator.ts` | seam → 사업성 모델의 기준 회사 재무 | 통화 일치 시 사용, 아니면 FX 기록 환율 또는 미확보; LLM 추정 수치 금지 |
| `lib/brownfield-eval-bulk.ts` | seam → 대상 회사 재무 rubric 입력 | verified 사실만; 없으면 판정 보류 사유 |
| `lib/company-profile-pipeline.ts` | seam → 프로필 프롬프트용 사실 블록 | 출처·통화·기준·기간을 프롬프트에 포함; 없으면 "재무 공시 미확보"; LLM이 수치를 채우지 않음 |
| 피어 벤치마킹(구현 시 기존 피어 모듈) | seam → 피어 사실 + FX 헬퍼 | 통화 환산 시 환율·기준일 표시; 동일 정의 비교만; 실패 시 비교 불가 |

- **국내 DART 경로는 불변이다.** `dart-client.ts`, `dart-financial-facts.ts`, `fact_financial`, 기존
  비율 계산의 DART 입력은 바뀌지 않는다.
- 해외 수집은 동기 요청이 아니라 기존 백그라운드 작업·수집 실행 패턴을 따른다(구현 시 기존 작업 큐 재사용).
- **소비처별 테스트 의무**: 위 각 소비처마다 ① verified A 사실 입력 시 계산/표시 ② B/C/HTML/미확보 시
  not available+사유 ③ 통화 불일치 시 FX 기록 환율 없으면 거부 ④ DART 회귀 불변을 고정하는 테스트를 둔다(§12).

### 6.2 S1 시장 관측 사실과의 경계 (OV-F-16)

- **`fact_market_country_observation`(S1, 산업 시장 관측)과 `fact_financial_statement`(S2, 기업 재무제표)은
  서로 다른 사실 계열(disjoint fact families)이다.** 한 테이블의 행을 다른 테이블의 사실로 복사·승격하지
  않는다.
- **허용 조인**: 표시·조회 목적의 ISO 국가 코드(`md_country.iso_code`)·통화/단위(`md_currency.iso_code`,
  `md_unit.code`) 정합성 확인용 조인만 허용한다. `fact_market_country_observation`의 값을 기업 재무
  사실(매출·이익 등)로 조인·합산·비율 입력에 쓰는 것은 **금지**한다.
- **S1의 `captured_from` ∈ (`llm_prior`, `web_research`, `user`)은 비재무(non-financial) 관측이다.**
  특히 `llm_prior`·`web_research` 시장 관측은 **절대 재무제표 사실이 될 수 없고** 밸류에이션 입력(매출·
  마진·성장률의 재무 기준값)을 시드할 수 없다. S1의 시장 규모는 시장 맥락으로만 표시하고, 기업 재무
  입력은 S2 seam에서만 온다.
- **통화·단위 정렬**: 두 테이블 모두 `md_unit.code` FK, `md_currency.iso_code`, `md_country.iso_code`를
  공유한다(S1 D-12/D-14/D-22).
- **S2 → S1 매핑/의존 순서**: S1 마이그레이션(국가·단위·시장 관측 테이블) → S2 마이그레이션(재무 사실
  테이블·레지스트리·해외 소스) 순. S1은 S2 테이블에 의존하지 않는다. S2가 S1에서 읽는 것은 마스터
  데이터(`md_country`, `md_unit`, `md_currency`)뿐이다. S1 재무 섹션 소비처는 S2 seam을 호출해 해외
  플레이어 재무를 표시하며, S1 시장 관측 행을 재무 사실로 재해석하지 않는다.

---

## 7. 결정 D6 — 신뢰성과 정직성 (OV-F-08, OV-F-19)

| 규칙 | 내용 |
|---|---|
| 공식 공시 없는 숫자 없음 | `verified` 사실은 A(규제기관) 또는 B(검증 기준 충족 감사보고서)에서만 나온다. v1은 A만 작성한다. |
| C는 단독 근거 불가·v1 스키마 전용 | C 등급 행은 `unverified`로만 존재 가능하고 writer·API가 없으며 **비율·밸류에이션 계산에서 제외**한다. |
| D는 재무 사실이 아니다 | 일반 웹·LLM 추정은 사실 테이블·출처 테이블에 들어오지 않는다. LLM 요약은 인용이 아니라 설명으로만. |
| 모든 표시 숫자에 출처·공시일 | 화면·API 응답의 각 수치에 소스, 공시일, 공시 종류/링크, 통화, 단위, 회계기준, `stated/derived`, 검증 상태를 붙인다. |
| 미확보는 미확보로 | 데이터가 없으면 빈칸·0·추정 대신 "미확보"로 표시하고 사유(§10)를 남긴다. |
| 기간·단위 일치 | 비교·비율은 같은 통화·같은 회계기준·같은 기간 정의·같은 dimension 범위의 사실끼리만 한다. 다르면 "비교 불가" 사유를 표시한다. |
| LLM 서술 숫자 검증 | LLM이 생성한 서술에 수치가 들어가면 seam 사실과 **문자열·정수 대조로 검증**하거나(일치) 그 수치를 "(추정)"으로 표시하고 계산 입력에 쓰지 않는다. 사실에 없는 LLM 수치는 재무 수치로 표시 금지. |

### 7.1 읽기 seam 강제

- `lib/financial-statement-facts.ts`(및 `vw_financial_statement_eligible`)만 `fact_financial_statement`를 읽는다.
  비율·밸류에이션·WACC·프로필 등 소비 모듈의 직접 SQL/테이블 접근은 **금지**한다. 가드 테스트
  `tests/unit/overseas-financial-read-seam.test.ts`가 소비 모듈 소스에서 `fact_financial_statement` 직접
  참조를 스캔해 실패시킨다.

### 7.2 등급 파생·일관성 (OV-F-19)

- seam은 `md_source`와의 조인으로 `reliability_grade`를 파생한다(A/B만, `verification_state='verified'`만).
- 저장 시점 일관성: `fact_financial_statement.reliability_grade = md_source.reliability_grade`를
  CHECK 불가능한 cross-table 제약 대신 **SQLite 트리거**(INSERT/UPDATE에서 일치 검증, `md_source` UPDATE 시
  참조 행이 있으면 등급 변경 거부)로 강제한다. 테스트로 트리거 동작을 고정한다.
- B 등급은 `verified`로 저장되려면 §2.1 검증 기준 레코드(`approval_evidence_ref`)가 `md_source_registry`에
  있어야 한다. v1엔 B writer가 없다.

---

## 8. 결정 D7 — 통합 지점 요약

- 소비처 전수·계약·테스트는 §6.1, S1 경계는 §6.2에 있다. 요약하면 기업 프로필 파이프라인, S8 재무분석·비율,
  피어 벤치마킹, WACC 신용 입력, S1 경쟁/재무 섹션 모두 **seam(`StatementFactInput`)으로만** 읽는다.
- S1 시장 범위(`market_geography`)와의 교차 참조는 표시·조회 목적에 한한다(§6.2).
- 국내 DART 경로 불변.

---

## 9. API 계약과 UI 출처 표시 (OV-F-09)

### 9.1 API 엔드포인트

공통: 인증은 기존 세션 인증 정책, 권한은 `viewer`(조회) / `analyst`(해석·수집·관할 편집) / `admin`(레지스트리·승인).
성공 응답은 `{ "data": ..., "meta": ... }`, 오류는 공통 envelope
`{ "error": { "code": "<ERROR_CODE>", "message": "...", "details": {...}, "requestId": "..." } }`.

| Method | Path | 권한 | 요청 | 응답 | 멱등성 |
|---|---|---|---|---|---|
| `POST` | `/api/companies/[companyId]/financial-sources/resolve` | `analyst` | `{source_code?, hints?}` | `{link{resolution_state, source_code, candidates?, failure_code?}, attempts}` | `Idempotency-Key` 헤더(24h 보관); 동일 키 재요청 시 동일 결과 반환 |
| `GET` | `/api/companies/[companyId]/financial-sources` | `viewer` | 쿼리 `source_code?` | 레지스트리 상태 배열 `{source_code, tier, tier_state, resolution_state, identifier_kind/value, last_fetch_at, last_filing_date, last_failure_code, attribution}` | — |
| `GET` | `/api/companies/[companyId]/financial-sources/candidates` | `viewer` | `source_code` 필수 | `{candidates:[{name, identifier_kind, identifier_value, exchange?, score_label}], expires_at}` | — |
| `POST` | `/api/companies/[companyId]/financial-sources/choose` | `analyst` | `{source_code, identifier_kind, identifier_value, idempotency_note?}` | `{link{resolution_state:"resolved", resolution_path:"human", resolved_by, resolved_at}}` | `Idempotency-Key`; 후보 목록에 없는 값은 422 `CANDIDATE_NOT_LISTED` |
| `POST` | `/api/companies/[companyId]/financial-sources/fetch` | `analyst` | `{source_code, periods?, forms?}` | `{attempt_id, status:"queued|completed|failed", outcome_code, fact_count, derived_count}` | `Idempotency-Key`; 같은 회사·소스·기간 중복 실행은 기존 attempt 반환 |
| `GET` | `/api/companies/[companyId]/financial-sources/failures` | `viewer` | `cursor?, limit=50, source_code?, code?` | 페이지 `{items:[{attempt_id, attempted_at, outcome_code, outcome_detail, resource_type}], next_cursor}` | — |
| `GET` | `/api/companies/[companyId]/financials` | `viewer` | `period_end?`, `account_code?`, `currency?`, `include_derived=true` | `{facts:[ProvenanceFact], missing:[{account_code, reason_code}], meta{currency_consistency}}` | — |
| `GET` | `/api/financial-source-registry` | `viewer` | — | 레지스트리 레코드 목록(§2.3 공개 필드; 승인 증빙 내부 ref는 마스킹) | — |
| `PATCH` | `/api/companies/[companyId]` | `analyst` | `{country_iso?, ticker?, exchange?, listing_jurisdictions?}` | 갱신된 관할 힌트; 검증 실패 400 `INVALID_ISO_CODE` | 조건부(`If-Match`/updated_at) |

- **`ProvenanceFact`**: `{accountCode, conceptTag, value, unitCode, unitScale, unitKind, currency,
  accountingStandard, factOrigin, derivation?, periodStart, periodEnd, periodKind, fiscalYear, fiscalPeriod,
  source:{code, displayName, tier, attribution}, filing:{id, kind, url, date, acceptedAt}, reliabilityGrade,
  verificationState, isActive, stale}`.
- **오류 코드(API envelope)**: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_ISO_CODE`,
  `CANDIDATE_NOT_LISTED`, `SOURCE_NOT_ENABLED`, `JURISDICTION_MISSING`, `IDENTIFIER_NOT_FOUND`,
  `IDENTIFIER_AMBIGUOUS`, `NO_OFFICIAL_SOURCE`, `FETCH_IN_PROGRESS`, `FETCH_RATE_LIMITED`,
  `REQUEST_BUDGET_EXHAUSTED`, `IDEMPOTENCY_CONFLICT`, `INTERNAL_ERROR`.
- **페이지네이션**: 커서 기반 `?cursor=&limit=`(기본 50, 최대 200), 응답 `meta.next_cursor`. 실패·사실 목록 모두 적용.
- **멱등성**: 쓰기 엔드포인트는 `Idempotency-Key` 헤더를 받아 `(companyId, route, key)`로 응답 저장(24h);
  같은 키·다른 body는 409 `IDEMPOTENCY_CONFLICT`.
- **요율 제한·예산**: fetch 라우트는 `REQUEST_BUDGET_EXHAUSTED`(§10.2) 시 429 + `Retry-After` 반환.
- 기존 `openapi.yaml`은 이 단계에서 변경하지 않는다(forward-design; 구현 PR에서 반영).

### 9.2 UI 출처 표시 계약

모든 해외 재무 수치 컴포넌트는 다음을 표시한다:

| 표시 항목 | 규칙 |
|---|---|
| 출처 | 소스 표시명 + 등급(A/B) + 레지스트리 `attribution_text` |
| 공시일·링크 | `filing_date` + `filing_url` 링크(정규화 URL), 공시 종류(`10-K`/`20-F` 등) |
| 통화·단위 | 통화 ISO 코드 + 단위 표시(`USD 백만`), `unit_kind` 구분 |
| 회계기준 | `US_GAAP` / `IFRS` / `LOCAL_GAAP` / `NOT_STATED` |
| stated/derived | `stated` 또는 `derived` 배지 + derived면 산식 툴팁 |
| 검증 상태 | `verified` / `unverified` / `html_extracted` / `unparseable` 표지 |
| stale | `stale=true`면 "공시 지연" 배지 + 최신 공시일 |
| 미확보 | 빈칸·0 대신 "미확보" + `reason_code` 사람용 문구(§10.1) |
| 수정 대체 | 대체된 원본 값 조회 시 `AMENDMENT_SUPERSEDED` 표지 |

UI 테스트: 각 상태(정상·stale·미확보·C·derived·수정 대체) 렌더 스냅샷과 접근성 라벨을 고정한다(§12).

---

## 10. 결정 D8 — 운영 제약과 실패 사유 (OV-F-13, OV-F-17)

### 10.1 단일 사유 코드 enum

사유 코드는 **단일 원천** `lib/financial-source-reason-codes.ts`(enum + 사람용 메시지 키)로 정의하고
DB(`last_failure_code`, `outcome_code`)·API 오류 `details.reason_code`·UI 문구·테스트가 같은 값을 쓴다.
**총 16종**이다(구 문서의 "5종/6종" 불일치 정정).

| # | 코드 | 상황 | 저장 위치 | 대체/표시 |
|---|---|---|---|---|
| 1 | `JURISDICTION_MISSING` | `country_iso`·상장 힌트가 모두 없음 | `company_financial_source_link.resolution_state=unresolved` + `last_failure_code`, attempt | 관할 입력 요청; 추측 금지 |
| 2 | `NO_OFFICIAL_SOURCE` | 적격 활성 소스 없음 | `resolution_state=no_official_source` + 사유 | "공식 공시 없음" |
| 3 | `IDENTIFIER_NOT_FOUND` | 소스에서 식별자 0건(비상장·민간·자회사만 확인 포함) | `resolution_state=unresolved` | 미확보 |
| 4 | `IDENTIFIER_AMBIGUOUS` | 후보 2개 이상(구 회사명·SPAC 합병 전후 포함) | `resolution_state=ambiguous` + `candidates_json` | 사람 선택 대기 |
| 5 | `SOURCE_DISABLED` | 레지스트리 `tier_state` ≠ `enabled` | fetch attempt | 수집 안 함 |
| 6 | `HTML_ONLY_NO_XBRL` | XBRL 없이 HTML/PDF만 존재 | fetch attempt + `last_failure_code` | 미확보(v1) |
| 7 | `UNSUPPORTED_TAXONOMY` | whitelist 밖 namespace/concept | fetch attempt, `staging_unmapped` | 저장 안 함 |
| 8 | `UNPARSEABLE_FILING` | 구조화 데이터 파싱 실패·기간/값 검증 실패(비정수 등) | fetch attempt; 해당 사실 미저장(또는 `verification_state='unparseable'` 기록) | 미확보 |
| 9 | `PARTIAL_COVERAGE` | 일부 기간·계정·차원만 확보 | fetch attempt + facts missing 목록 | 확보분만 표시, 누락 사유 표시 |
| 10 | `AMENDMENT_SUPERSEDED` | 원본이 수정공시로 대체됨 | fact `is_active=0`·`superseded_by` + 조회 응답 메타 | 최신본 표시·원본 보존 |
| 11 | `STALE_FILING` | 최신 공시일이 기준(§10.3)보다 오래됨 | `last_failure_code` + 표시 메타 `stale=true` | "공시 지연" 배지 |
| 12 | `CURRENCY_MISMATCH` | 사실 통화·단위가 공시 선언 또는 소비처 기대와 불일치 | fetch attempt 거부 또는 소비처 응답 사유 | 환산 추측 금지 |
| 13 | `FETCH_RATE_LIMITED` | 429/503·요율 제한 초과 | fetch attempt | 재시도 가능 표시 |
| 14 | `FETCH_FAILED` | 네트워크·HTTP 오류·UA 설정 누락 | fetch attempt | 재시도 가능 표시 |
| 15 | `REQUEST_BUDGET_EXHAUSTED` | 실행당 요청 예산 소진 | fetch attempt | 부분 결과·재시도 표시 |
| 16 | `FX_RATE_MISSING` | 환산 요청에 기록 환율·기준일 없음 | 소비처 응답 사유(저장 안 함) | 환산 거부 |

- 어떤 실패 모드에서도 **LLM 추정으로 채우지 않는다.** 값이 없으면 미확보다.
- 실패는 `company_financial_source_link`, fetch/resolution attempt, 감사 로그에 남긴다.

### 10.2 운영 절

- **작업 등록·소유자·런북**: 해외 수집은 기존 백그라운드 작업 큐에 `overseas-financial-source-fetch`
  (회사·소스 단위)와 `overseas-financial-source-resolve` 작업을 등록한다. 작업 소유자(accountable):
  `financial-analyst`(도메인) + `backend-engineer`(실행), 운영 런북은 구현 PR에서
  `docs/manuals/operations/overseas-financial-sourcing-runbook.md`(제안 경로)로 작성. 큐 등록·실행은
  기존 스케줄러 규약을 따른다.
- **실행당 요청 예산·동시성**: 한 실행(회사·소스)의 SEC 요청 예산은 **20 요청**(submissions 1 + companyfacts 1
  + companyconcept 최대 18), 동시성 2, 전역 10 req/s 토큰 버킷. 예산 초과 시 부분 결과 저장 후
  `REQUEST_BUDGET_EXHAUSTED`로 종료. 재시도는 최대 3회·지수 백오프.
- **메트릭·알림**: ① 요청 수·429/5xx 비율 ② 수집 성공/실패 사유 코드별 카운트 ③ `STALE_FILING` 회사 수
  ④ seam 읽기 실패·환율 누락(`FX_RATE_MISSING`) 카운트 ⑤ 캐시 히트율·만료 수. 알림 임계: 429 비율 1시간
  내 > 5%, `FETCH_FAILED` 연속 5회, `REQUEST_BUDGET_EXHAUSTED` 3회/시간. 기존 모니터링 파이프라인에 연결.
- **감사 action 이름**(append-only 감사 로그): `FINANCIAL_SOURCE_RESOLUTION_ATTEMPT`,
  `FINANCIAL_SOURCE_IDENTIFIER_CHOSEN`, `FINANCIAL_SOURCE_FETCH_STARTED`, `FINANCIAL_SOURCE_FETCH_COMPLETED`,
  `FINANCIAL_SOURCE_FETCH_FAILED`, `COMPANY_JURISDICTION_UPDATED`, `SOURCE_REGISTRY_APPROVED`,
  `FINANCIAL_STATEMENT_READ`(선택).
- **캐시·원문 보관·삭제**: `financial_source_cache` TTL(색인 24h, 공시 30d) 만료 후 삭제 작업. `raw_payload`는
  fact 행과 함께 보관(감사·재현 목적)하되 보관 기간은 구현 시 정책(제안 2년)으로 정하고 삭제 잡을 둔다.
  원문에서 User-Agent·연락처·쿠키·인증 헤더는 저장 전에 제거·마스킹한다.
- **UA 연락처 PII 제외**: UA 설정값(연락처 이메일 포함)은 **로그·API 응답·오류 메시지·감사 상세·캐시
  payload에 기록하지 않는다.** 진단에는 키 이름(`ua_config_key`)만 남기고 값은 마스킹한다.
- **라이선스·출처·ToS 저장**: 레지스트리 레코드의 `tos_url`, `license_spdx`, `license_text_ref`,
  `attribution_text`로 저장하고, API `ProvenanceFact.source.attribution`으로 노출한다. ToS 변경은
  레지스트리 PR로 갱신하고 감사 기록을 남긴다.

### 10.3 STALE 기준

`STALE_FILING`은 **최신 유효 공시일이 오늘 기준 15개월(450일)을 초과**할 때 표시한다(연간보고서 주기 +
지연 여유). 회계연도 말일 기준으로는 최신 `period_end`가 **최근 2개 회계연도 이내**가 아니면 stale로
표시한다. 두 조건은 OR이며, saver/seam 응답의 `stale` 불리언과 `last_filing_date`로 계산한다(구현 시
상수는 `lib/financial-source-reason-codes.ts` 옆 설정 상수로 둔다).

---

## 11. 테스트 계획 (구현됨 — OV-F-15)

단위·통합 테스트(파일명은 제안). **CI는 오프라인**이며 모든 외부 응답은 저장된 픽스처를 쓴다.

| 파일 | 고정하는 것 |
|---|---|
| `tests/unit/financial-source-registry.test.ts` | 관할·상장 힌트→우선순위 소스 결정론(US 상장/FPI→SEC, 충돌 시 사람 대기), `US`→`sec_edgar`, 미등록 관할→`NO_OFFICIAL_SOURCE`, 등급 A/B/C/D 자격, C 스키마 전용·writer 없음, B 검증 기준 레코드 없으면 verified 불가, D는 소스 행 없음, 레지스트리 레코드 필수 필드·manifest 시드 |
| `tests/unit/overseas-entity-resolution.test.ts` | 정규화(NFC·case·접미사·CIK 10자리), 정확히 하나일 때만 자동 확정, 2개 이상→`IDENTIFIER_AMBIGUOUS`+후보, 0개→`IDENTIFIER_NOT_FOUND`, 관할 없음→`JURISDICTION_MISSING`, `UNIQUE(source_id, identifier_kind, identifier_value)` resolved 충돌 차단, append-only attempt 기록, 구 회사명·자회사·민간·SPAC 결과 |
| `tests/unit/overseas-financial-xbrl.test.ts` | companyfacts/companyconcept 픽스처: dimension fact(`dimensions_json`,`dimension_scope`,`is_consolidated`) 저장·v1 비율 제외, amendments/restatements(10-K/A·20-F/A) 최신 우선·원본 `is_active=0`·`superseded_by`, comparative years 수집, 52/53주(364/371일) 기간 구성, 10-Q YTD vs 분기 distinction·derived `derivation_json` 검증, 20-F `ifrs-full`, 40-F, 다통화·다단위(`md_unit.scale`), taxonomy whitelist(`US_GAAP`/`IFRS`/`UNSUPPORTED_TAXONOMY`), 비정수 값 거부(절단 없음), `unit_kind` |
| `tests/unit/overseas-financial-periods.test.ts` | `md_period` 결정론 id `p_<type>_<start>_<end>`, unique index, `period_end` 권위, `fiscal_year_end`, DART 달력 헬퍼 미사용 |
| `tests/unit/sec-adapter.test.ts` | 허용 호스트·safeFetch allowlist, 10 req/s limiter, 429/503 + `Retry-After` 백오프, UA 템플릿·연락처 누락 시 차단, endpoints·submissions 페이지네이션, accession/filing_url 빌더, 캐시 TTL 24h/30d, 오프라인 픽스처 구조 검증 |
| `tests/unit/overseas-financial-facts.test.ts` | concept→`md_account` 매핑, 미매핑→`staging_unmapped`, `stated/derived` 표시·구조화 `derivation_json` 검증(입력 id·재계산 일치), provenance 필수 필드(NOT NULL), 통화·단위 FK(`md_currency`,`md_unit`)와 scale 일치, 유니크 키 중복 차단, `unit_kind` 제약 |
| `tests/unit/overseas-financial-ratios.test.ts` | C(`unverified`)·HTML·unparseable 사실은 비율·밸류에이션에서 제외, 통화 불일치 시 비교 불가 사유, FX 헬퍼 기록 환율 없으면 `FX_RATE_MISSING` 거부·있으면 rate/date 포함, DART 비율 결과 불변 |
| `tests/unit/overseas-financial-read-seam.test.ts` | seam(view/repository)은 A/B·verified·active·연결·차원 없음만 반환, 비율/밸류에이션/WACC/프로필 모듈의 `fact_financial_statement` 직접 접근 금지 가드, 등급 일치 트리거 동작, S1 `llm_prior`/`web_research` 관측이 재무 입력으로 쓰이지 않음 |
| `tests/unit/overseas-financial-consumers.test.ts` | 소비처별(company-financials, financial-analysis API, financials API, credit-interest, wacc-reference, tax-rate-reference, business-case-generator, brownfield-eval-bulk, company-profile-pipeline, peer) 각각 verified 사용/미확보 사유/통화 환산 거부/LLM 서술 수치 검증 또는 추정 표시 |
| `tests/unit/overseas-financial-failure-modes.test.ts` | 단일 사유 코드 **16종** 전체 기록·매핑, LLM 대체 없음, 미확보 응답에 추정값 없음, `STALE_FILING` 450일·2회계연도 기준, `REQUEST_BUDGET_EXHAUSTED` 예산 동작 |
| `tests/unit/overseas-financial-api.test.ts` | 각 엔드포인트 method/권한/요청·응답 스키마, 오류 envelope 코드, `Idempotency-Key` 동작·충돌, cursor 페이지네이션, `country_iso` 편집 검증·감사, 사람 선택 API |
| `tests/unit/overseas-financial-ui.test.ts` | 출처·공시일/링크·통화·기준·stated/derived·stale·검증상태·미확보 사유·수정 대체 표시 |
| `tests/unit/overseas-financial-migration.test.ts` | S1→S2 마이그레이션 순서·선행조건 점검, 전체 시드(md_country 249·md_currency ISO 4217·md_unit) FK 무결성, 기존 `fact_financial` DART 행·인덱스 불변(스냅샷 비교), 새 테이블 additive, `md_company.country_iso` NULL 허용, 롤백이 새 소스 ID만 삭제(기존 `seed_src_dart` 등 불변), 재적용 멱등성, `schema.prisma` 재생성(구현 시) |

- 픽스처: `tests/fixtures/sec/{companyfacts,companyconcept,submissions}/` — 실제 응답 축소·익명화본.
  companyfacts는 us-gaap, ifrs-full, 다통화·다단위, 차원 fact, comparative years, 10-K/A·20-F/A, 52/53주,
  10-Q YTD/분기 케이스 포함.
- 구현 완료(2026-12-15)로 `docs/specs/registry.json`의 스펙 상태를 `implemented`로 갱신했다.
  스펙 등록 파일은 `docs/specs/entries/2026-12-15-overseas-financial-sourcing-design.json`이다.

---

## 12. 마이그레이션·하위 호환 (OV-F-14)

- **additive만. 의존 순서 고정(ADR-0014)**:
  1. **선행(S1)**: `db/migrations/<s1>_country_market_observations.sql` — `md_country` 전체 ISO 시드(24→약 249),
     `md_unit`에 `currency`/`scale` 열 + 단위 코드 등록, `fact_market_country_observation` 등 S1 객체.
  2. **S2(이 설계)**: `db/migrations/<s2>_overseas_financial_sourcing.sql` — `md_country` 미적용·`md_unit.scale`
     부재 시 사전 점검 실패; `md_source` 해외 소스 행 시드(`seed_src_sec_edgar` 등), `md_source_registry`
     및 manifest 시드, `md_currency` ISO 4217 전체 시드(추가 전용), `md_unit` 추가 단위 코드, `md_company`
     관할·상장 힌트 열(모두 NULL), `fact_financial_statement`, `company_financial_source_link`,
     `company_financial_source_resolution_attempt`, `financial_source_fetch_attempt`, `financial_source_cache`,
     읽기 view, 인덱스·트리거.
  - 한 PR에 넣더라도 파일명·적용 순서를 S1 → S2로 고정한다.
- **`fact_financial` 불변**: 기존 행·인덱스·CHECK·조회는 **변경 없음**. 백필 없음. 기존 DART 회사
  국가 값·과거 해외 데이터를 채우지 않는다.
- **레거시 읽기**: `country_iso` NULL이면 해외 수집 비활성. 기존 국내 화면·API·비율은 동일하다.
- **`schema.prisma`**: 마이그레이션 PR에서 ADR-0211에 따라 재생성한다(구현 시).
- **되돌리기(롤백)**: DDL은 신규 객체만 DROP(view·트리거 포함). 시드 삭제는 **이 설계가 추가한 새 소스 ID만**
  명시적으로 삭제한다 — 예:
  `DELETE FROM md_source_registry WHERE id IN ('seed_srcreg_sec_edgar', ...)` /
  `DELETE FROM md_source WHERE id IN ('seed_src_sec_edgar', 'seed_src_companies_house', ...)`.
  **`DELETE ... WHERE id LIKE 'seed_src_%'`는 금지**(기존 DART·ECOS·KRX·KOSIS·LAW·OPENDATA 시드를 지운다).
  `md_country`·`md_currency`·`md_unit` 추가 시드는 S1·공유 자산이므로 이 마이그레이션 롤백에서 삭제하지
  않는다(필요 시 별도 S1 롤백 절차).
- **멱등성·롤백 테스트**: 마이그레이션 재적용(멱등), 롤백 후 기존 시드 행 수·기존 `fact_financial` 행/인덱스
  스냅샷 동일, 전체 시드 FK 무결성(§11 마이그레이션 테스트).
- **`md_company.country_iso` 편집 경로**: API `PATCH /api/companies/[companyId]`(+UI 편집), ISO alpha-2 형식
  및 `md_country` 존재 검증, `analyst`/`admin` 권한, 성공 시 감사 `COMPANY_JURISDICTION_UPDATED`(이전·새값·행위자).
  직접 SQL 쓰기 금지. `listing_jurisdictions_json`의 각 코드도 같은 검증을 통과해야 한다.

---

## 13. 열린 결정 (O1–O7, 개정 후 상태)

| # | 결정 | 상태·확정 내용 | 구현 전 하드 선행조건? |
|---|---|---|---|
| O1 | v1 관할 목록 | **해소**: v1 약속은 US SEC EDGAR(`enabled`). 단 SEC는 미국 상장·CIK가 확인되는 FPI(전 관할 domicile)에도 적격(§2.2). 나머지 관할은 `reserved` 행. | 아니오(확정) |
| O2 | `fact_financial` 확장 vs 새 테이블 | **해소**: 새 테이블 `fact_financial_statement`, `fact_financial` 불변. | 아니오(확정) |
| O3 | XBRL concept → `md_account` 매핑 깊이 | **해소(2026-12-15, DEC-20261215-01 "O3 resolution")**: v1 매핑표 확정 — `us-gaap`·`ifrs-full` concept을 핵심 계정 9종에 매핑한다: 매출(`ifrs-full_Revenue` ← `us-gaap:Revenues`/`RevenueFromContractWithCustomerExcludingAssessedTax`/…·`ifrs-full:Revenue`), 영업이익(`ifrs-full_ProfitLossFromOperatingActivities` ← `OperatingIncomeLoss`·`ProfitLossFromOperatingActivities`), 순이익(`ifrs-full_ProfitLoss` ← `NetIncomeLoss`·`ProfitLoss`), 자산(`ifrs-full_Assets` ← `Assets`), 부채(`ifrs-full_Liabilities` ← `Liabilities`), 자본(`ifrs-full_Equity` ← `StockholdersEquity`·`Equity`), 현금(`ifrs-full_CashAndCashEquivalents` ← `CashAndCashEquivalentsAtCarryingValue`·`CashAndCashEquivalents`, 0218 계정 시드 추가), 이자비용(`ifrs-full_InterestExpense` ← `InterestExpense`·`InterestExpenseNonoperating`·`InterestExpense`; `FinanceCosts`는 기존 `ifrs-full_FinanceCosts`), 주식수(`ifrs-full_NumberOfSharesOutstanding` ← `CommonStockSharesOutstanding`·`NumberOfSharesOutstanding`, 0218 계정 시드 추가) + 보조(세전이익·매출원가·판관비). 매핑표는 `app/web-next/lib/financial-xbrl-mapping.ts` 단일 원천이며 미매핑 concept은 `staging_unmapped`에 남기고 계정을 자동 생성하지 않는다. `us-gaap`→`US_GAAP`, `ifrs-full`→`IFRS`, 그 외 namespace는 `UNSUPPORTED_TAXONOMY`. | 아니오(확정) |
| O4 | 캐시 TTL | **해소**: 색인 24시간, 공시 원문(companyfacts/concept 포함) 30일(§4.5). | 아니오(확정) |
| O5 | 새 소스·관할 레지스트리 승인자 | **해소**: PM + owner(서면 위임 시 data-architect), 감사 기록 `SOURCE_REGISTRY_APPROVED`(§2.3). | 아니오(확정) |
| O6 | 본문(HTML/PDF) 추출 사실의 등급 | **해소(스키마)**: `verification_state`에 `html_extracted`·`unparseable`을 두고 v1은 작성자 없음·`HTML_ONLY_NO_XBRL` 기록. B/HTML 활성화는 별도 승인. | 아니오(확정, 후속 구현) |
| O7 | 소수 값(EPS 등) 저장 형태 | **해소**: `value`는 정확 정수만(비정수 거부), `unit_kind`(`monetary`/`shares`/`per_share`/`ratio`)로 구분. v1 비율·밸류에이션은 `unit_kind='monetary'`만. `per_share`는 원문·`decimals` 보존이며 계산 미사용. | 아니오(확정) |

- **구현 착수 하드 선행조건 O3는 2026-12-15에 해소됐다**(위 표, DEC-20261215-01 "O3 resolution"). O1·O2·O4·O5·O6·O7도 이 개정으로 확정됐다 — 남은 하드 선행조건은 없다.
  다만 외부 SEC API 사양·요율 제한·ToS는 구현 시 재확인(설계 검증 범위).

---

## 14. 명시적 비목표 (Non-goals)

- LLM·웹 검색으로 재무 수치를 **추정·보완·대체**하는 것.
- 수집 시점 **환율 환산** 또는 통화 혼합 합산.
- **모든 관할을 v1에 넣는 것** — v1 약속은 미국 SEC EDGAR(미국 상장·CIK 경로의 FPI 포함) 하나다.
- 기존 DART 데이터·`fact_financial` **백필·재작성**.
- 집계 사이트(C)·유료/로그인 벽 사이트를 자격증명 없이 스크래핑하는 것. v1의 C·B는 스키마 전용.
- 차원(segment) XBRL 사실의 v1 저장·비율 사용(차원 없는 연결 사실만).
- HTML/PDF 본문 추출 사실의 v1 작성.
- 전체 XBRL/US GAAP·IFRS 태그 사전의 완전 매핑(v1은 핵심 계정부터).
- 실시간 공시 감시·자동 재수집 스케줄러(후속 작업).
- 비상장·민간기업 재무를 공식 공시 없이 추정하는 것.
- S8/S1 화면 구조의 전면 개편 — 이 설계는 출처 표시 계약을 더하는 데 그친다.
- `openapi.yaml` 변경(이 설계 단계에서는 API 계약을 forward-design으로만 적는다).
