---
lang: ko
lang_reason: source-material
---

# 프로젝트 문서

`docs/` 인덱스 — co-newbiz 시스템의 거버넌스 문서, 엔지니어링 명세, 운영 기록.
파일은 주제별 하위 폴더로 구성되며, 코드 의존성이 있는 4개 파일만 `docs/`
최상위에 그대로 둔다(`context.md`, `phase-definitions.md`, `process-flow.md`,
`skill-graph.{md,json,overrides.json}` — 아래 표 참조).
프로젝트 정체성과 표준은 [`context.md`](context.md)에서 시작하고, 변형별
설정은 [`co-newbiz.context.md`](co-newbiz.context.md)에 있다.

## 주제 폴더

| 폴더 | 내용 |
|------|------|
| [`architecture/`](architecture/) | 엔지니어링 계약 — SRS, API 명세, OpenAPI, DB 스키마, UI 명세, MCP 통합(저장소 stdio 서버 + npm 배포: npmjs.com 주 채널, GitHub Packages 보조 채널) |
| [`governance/`](governance/) | 프로세스·거버넌스 운영 — 프로세스 맵, RACI, RAG 프레임워크, 운영 주기, 추적성 매트릭스 |
| [`security/`](security/) | 보안 모델, 베이스라인, 정책 |
| [`design-system/`](design-system/) | 디자인 가이드와 철학·토큰·컴포넌트·표준화면·접근성 페이지 |
| [`dd/`](dd/) | 실사 방법론 — 개요, 도메인 가이드, 발견사항 규칙, waiver, 밸류에이션 브릿지, 모범 사례 |
| [`planning/`](planning/) | 개발 계획, 전환 계획, 웹 구현 계획, 파일럿 조사 |
| [`guidelines/`](guidelines/) | 권장 등급 실무 가이드 — 전문가 인터뷰, 프록시 체인 홉 분류 |
| [`adr/`](adr/) | 아키텍처 결정 기록 — 인덱스는 `adr/README.md`, [memory/MEMORY.md](../memory/MEMORY.md)에도 미러링 |
| [`audits/`](audits/) | 준비도·컴플라이언스 감사 보고서 |
| [`decisions/`](decisions/) | 날짜별 의사결정 기록 (임계값 승인, 어휘, 안건 팩) |
| [`designs/`](designs/) | 주요 작업 라운드의 설계 문서(기록본) |
| [`lifecycle/`](lifecycle/) | 에이전트/스킬/스크립트 거버넌스 기록 (`agents/` 1:1 대응) |
| [`manuals/`](manuals/) | 3개 청중용 사용자 가이드 — business / admin / operations — 와 MCP 사용자 안내서(`mcp-user-guide.md`)·MCP 관리자 안내서(`mcp-admin-guide.md`), 각각 한국어판(`*_ko.md`) 포함. 한국어판은 Humanize KR로 다듬어집니다(2026-11-19 배치); 인앱 위키 페이지 역시 마찬가지입니다. |
| [`pilots/`](pilots/) | 절차를 검증한 실제 케이스 수동 파일럿 기록 |
| [`research/`](research/) | 출처를 갖춘 외부 조사 입력자료 |
| [`runbooks/`](runbooks/) | 운영 런북 (배포, 백업/복원) |

## 주제별 핵심 문서

- **정체성·표준** — [`context.md`](context.md),
  [`co-newbiz.context.md`](co-newbiz.context.md),
  [`VERSION_MANIFEST.md`](VERSION_MANIFEST.md)
- **계약** — [`architecture/srs.md`](architecture/srs.md),
  [`architecture/api-spec.md`](architecture/api-spec.md),
  [`architecture/openapi.yaml`](architecture/openapi.yaml),
  [`architecture/db-schema.md`](architecture/db-schema.md),
  [`architecture/ui-spec.md`](architecture/ui-spec.md),
  [`architecture/mcp-integration.md`](architecture/mcp-integration.md)
- **거버넌스** — [`governance/process-map.md`](governance/process-map.md),
  [`governance/raci.md`](governance/raci.md),
  [`governance/rag-framework.md`](governance/rag-framework.md),
  [`governance/governance-operations.md`](governance/governance-operations.md),
  [`governance/ops-cadence.md`](governance/ops-cadence.md),
  [`governance/traceability-matrix.md`](governance/traceability-matrix.md)
- **보안** — [`security/security-model.md`](security/security-model.md),
  [`security/security-baseline.md`](security/security-baseline.md),
  [`security/security.md`](security/security.md)
- **디자인** — [`design-system/design-guide.md`](design-system/design-guide.md)와 같은 폴더의
  철학·토큰·컴포넌트·표준화면·접근성 페이지
- **실사** — [`dd/`](dd/) 아래 7개 문서, 시작은
  [`dd/dd-overview.md`](dd/dd-overview.md)
- **S1 자료 출처 게이트·참조 시점 창·입력/재분석 시장 범위·S2~S8 S1 기준선** — 설계 **구현 2026-12-15**(S2 설계는 **Phase 1 구현, Phase 2–3 예정**); ADR-0219~0222 **Accepted (2026-12-15)** —
  [`adr/0219-s1-data-source-required-gate.md`](adr/0219-s1-data-source-required-gate.md),
  [`adr/0220-s2-s8-s1-reference-baseline.md`](adr/0220-s2-s8-s1-reference-baseline.md),
  [`adr/0221-s1-source-horizon-and-legacy-reference-retirement.md`](adr/0221-s1-source-horizon-and-legacy-reference-retirement.md),
  [`adr/0222-s1-analysis-intake-and-rerun-geography-flow.md`](adr/0222-s1-analysis-intake-and-rerun-geography-flow.md)
- **S1 외부 출처 검색·확보 강화** — 설계 **구현 (2026-12-15)**; ADR-0223 **Accepted (2026-12-15, 구현 2026-12-15)** —
  [`designs/2026-12-15-s1-search-source-acquisition-design.md`](designs/2026-12-15-s1-search-source-acquisition-design.md)
  (시장별 로케일 라우팅·다회차 검색, SSRF/robots 안전 페이지·PDF 추출과 인용·수치 검증, 인용 추적, 자동 저장 없는 보조 출처 확보, `/flows` 검색 관측),
  [`adr/0223-s1-external-source-search-and-citation-verification.md`](adr/0223-s1-external-source-search-and-citation-verification.md)
- **S1 출처 도메인 레지스트리 관리자 관리(DB)** — ADR-0225 **Accepted (2026-12-15, 구현 2026-12-15)**; ADR-0223 D-4 확장 —
  [`adr/0225-s1-source-domain-registry-admin.md`](adr/0225-s1-source-domain-registry-admin.md) 및
  [`designs/2026-12-15-s1-search-source-acquisition-design.md` §11.5](designs/2026-12-15-s1-search-source-acquisition-design.md)
  (마이그레이션 `0223_s1_source_domains.sql`: `s1_source_domain` 표, 시드 101건, `financial_disclosure` 포함 8개 범주; 관리자 전용 목록·등록·부분 수정 API와 후보 제안; 삭제 없이 `active=false` 비활성화; 런타임은 활성 행을 읽고 JSON 폴백; 레지스트리는 힌트일 뿐 배제 필터 아님; 관리자 경로는 MCP 비노출. **이번 작업에서는 마이그레이션 0223을 라이브 DB에 적용하지 않음**)
- **S1 산업 삭제 정책** — 설계 **개정·구현 2026-12-15**; ADR-0224 **Accepted (2026-12-15)** —
  [`adr/0224-s1-industry-deletion-policy.md`](adr/0224-s1-industry-deletion-policy.md) 및
  [`designs/2026-09-14-s1-industry-delete-cascade-design.md`](designs/2026-09-14-s1-industry-delete-cascade-design.md)
  (미사용 S1 산업은 삭제, 미승격 S2 파생은 감사와 함께 연쇄 삭제, 승격·확정 사용은 `409 industry_in_use`로 차단)
- **산업 KSIC/고정 부분 수정과 MCP 도구** — 설계 **구현 (2026-12-15)**; ADR-0226 **Accepted (2026-12-15, 구현 2026-12-15)** —
  [`designs/2026-12-15-mcp-industry-ksic-update-design.md`](designs/2026-12-15-mcp-industry-ksic-update-design.md) 및
  [`adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md`](adr/0226-s1-industry-ksic-partial-update-and-mcp-tool.md)
  (바꿀 필드만 전송; `ksic_code` 생략 시 유지, `null`/빈 문자열은 해제; 새 `update_market_industry` 도구; 스키마 변경 없음)
- **사용자 제공 시장 자료 출처 등록 MCP 도구** — 설계 **구현 (2026-12-15)**; ADR-0227 **Accepted (2026-12-15, 구현 2026-12-15)** —
  [`designs/2026-12-15-mcp-record-market-external-reference-design.md`](designs/2026-12-15-mcp-record-market-external-reference-design.md) 및
  [`adr/0227-mcp-record-market-external-reference.md`](adr/0227-mcp-record-market-external-reference.md)
  (새 `record_market_external_reference` 도구가 외부 참조 `PUT`을 감싼다; 호출한 사용자의 참조로 기록한 뒤 `rerun_market_analysis`; 폐기는 열지 않음; 스키마 변경 없음)
- **산업 영문명 자동 제안** — 설계 **작업 트리 구현 (2026-12-16)**; ADR-0229 **Proposed (2026-12-16, PM 승인 대기)** —
  [`designs/2026-12-15-industry-name-en-auto-design.md`](designs/2026-12-15-industry-name-en-auto-design.md) 및
  [`adr/0229-industry-name-en-auto-suggestion.md`](adr/0229-industry-name-en-auto-suggestion.md)
  (`PATCH …/industry/{industryId}`가 `name_en`을 받는다; 사람이 정하지 않은 영문명일 때만 생성·이름 변경 시 LLM이 제안; S1 질의에서 표시 태그 제거; 스키마 변경 없음)
- **권역 조정 비고와 전역 4-B/5-B 표시 후속** — 설계 **구현 (2026-12-15)** —
  [`designs/2026-12-15-s1-region-adjustment-notes-display-design.md`](designs/2026-12-15-s1-region-adjustment-notes-display-design.md)
  (반복되는 주요 조정 조항을 표 아래 공통 비고 행으로 통합) 및
  [2026-12-14 지리 분해 설계](designs/2026-12-14-s1-geographic-splits-design.md)의 2026-12-15 구현 후속
  (읽기 시점 전역 4-B/5-B 그룹화; 저장 페이로드는 불변, 파이프라인 파서 필터링은 미포함)
- **S1 산정 방법론** — [CAGR 구간 분할](designs/2026-12-13-cagr-leg-segmentation-design.md),
  [규모 가중 전방 수요 성장률](designs/2026-12-13-forward-demand-growth-weighted-mean-design.md),
  [권역 사전](designs/2026-12-14-region-share-benchmark-prior-design.md),
  [세그먼트 축 출처 우선 규칙](designs/2026-12-14-segment-axis-source-first-design.md),
  [S1 지리 분해](designs/2026-12-14-s1-geographic-splits-design.md),
  [앵커 소스 중복 통합](designs/2026-12-11-anchor-source-dedup-design.md)(검증 소스 개정 구현 2026-12-14);
  [ADR-0215](adr/0215-s1-region-split-grounded-or-ungrounded.md), [ADR-0216](adr/0216-cagr-never-across-a-proven-direction-change.md),
  [`DEC-20261214-07`](decisions/DEC-20261214-07.md), [`DEC-20261214-08`](decisions/DEC-20261214-08.md)
- **UI 명세 관리·PR 자동화** — [UI 명세 드리프트 검사](designs/2026-12-14-ui-spec-drift-check-design.md) **구현 2026-12-14**,
  [UI 명세 §13 유예 종결](designs/2026-12-15-ui-spec-13-deferral-closure-design.md) **구현 2026-12-15**;
  [자동 병합 명시적 옵트인](designs/2026-12-13-auto-merge-explicit-opt-in-design.md) **구현 2026-12-14**,
  [`DEC-20261213-01`](decisions/DEC-20261213-01.md)

## 최상위 파일 (코드 의존성 — 이동 금지)

| 파일 | `docs/` 최상위에 두는 이유 |
|------|---------------------------|
| [`context.md`](context.md) | `scripts/verify-scripts.ts`의 `findWorkspaceRoot()`가 루트 마커로 사용 |
| [`phase-definitions.md`](phase-definitions.md) | `scripts/team-builder.ts`의 `updateWorkflowDocs()`가 이 정확한 경로에 기록 |
| [`process-flow.md`](process-flow.md) | `scripts/co-newbiz/generate-process-flow.ts`와 `app/web-next/lib/process-flow.ts`가 읽고 씀 |
| [`skill-graph.md`](skill-graph.md) / [`.json`](skill-graph.json) / [`.overrides.json`](skill-graph.overrides.json) | `scripts/generate-skill-graph.ts`, `scripts/verify-skill-graph.ts`, `/sync` 파이프라인이 읽고 씀 |

## 아키텍처 결정 기록 (ADR)

ADR은 Context / Decision / Consequences 형식으로 중요한 결정을 기록합니다.
권위 있는 인덱스는 [`adr/README.md`](adr/README.md)입니다.

### 수명주기

| 상태 | 의미 |
|--------|---------|
| Proposed | 검토 중 |
| Accepted | 현행 방식 |
| Deprecated | 더 이상 권장하지 않음 |
| Superseded | 더 최신 ADR로 대체됨 |

신규 ADR은 `scripts/co-newbiz/adr-new.ts`를 따릅니다 (번호 체계와 트리거
목록은 design §7); `adr-governance` 스킬 참조.
