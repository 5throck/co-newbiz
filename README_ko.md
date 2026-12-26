---
sync_version: 1
translated_from_hash: c0e96b23c915d24018752bed7202f070e4eb760c43cecfa92d65ae1eea2e9fc1
lang: ko
lang_reason: source-material
---

# co-newbiz

> **언어**: [English](README.md) · **한국어**
> **상태**: 🔧 활발한 개발 중 — v1.0.0
> 신사업 검토(new-business-review) AI 팀이자 시스템. 신사업 개발의 규정·절차·가이드라인·체크리스트와 그 상시 운영을 소유하고(axis A), 이를 시스템으로 구현·유지하며(axis B), 그 위에서 실제 딜 리뷰를 수행한다(axis C). 직접 시장 데이터가 없는 산업을 위한 proxy-chain 수요 추정과 함께 Green Field(신설)와 Brown Field(M&A)를 다룬다.

## 개요

`co-newbiz`는 신사업 검토 — Green Field(신설)와 Brown Field(M&A) — 를 위한 AI 에이전트 팀이자 시스템이다. 신사업 개발의 거버넌스(규정, 절차, 가이드라인, 체크리스트 — axis A)를 소유하고, 그 거버넌스를 시스템으로 구현·유지하며(axis B), 양자 위에서 실제 딜 리뷰를 수행한다(axis C). 이 팀의 시그니처 역량은 직접 시장 데이터가 없는 산업을 위한 proxy-chain 수요 추정이다(예: 크랭크축 → 선박용 엔진 → 선박, CGT/BHP/ton 단위환산 포함). 여기서 나오는 data-confidence 등급이 모든 하류 RAG 평가의 상한을 제한한다.

전체 아키텍처와 표준은 [docs/context.md](docs/context.md)를 참고하세요.

## 저장소 구조

```
co-newbiz/
  agents/            도메인 에이전트(기능, 기술, 산업, 지역) + _core/_shared
  policies/          그룹 및 개별 법인(entity) 수준 규정
  procedures/        references: + overrides를 갖춘 shared/entity/region/group 절차
  checklists/        게이트 체크리스트, 항목 단위 mandatory:true/false
  templates/         산출물 템플릿(IC 메모 등)
  glossary/          비즈니스/재무/법무/기술/산업 용어 집합
  region-profiles/   지역별 규제·인센티브 프로필 (Stage 2+)
  process/           flow.spec.yaml — 프로세스 SSOT (12단계 S1~S12, 7개 게이트, v2.2.0)
  docs/              주제별 하위 폴더(meta/ architecture/ governance/ security/ design/ dd/
                     planning/ guidelines/ manuals/ adr/ research/ runbooks/ ...) — 별도 생성
                     사이트 없이 /library에서 전부 실시간 렌더링됨 (ADR-0108)
  memory/            세션 로그와 회의록
```

검토 흐름은 12단계 스테이지-게이트 체인입니다(S1 시장분석 ... S11 투자심사·실행 → S12 사후관리). S10 투자구조 설계 단계에서 비히클(SPC 포함)·4대 축 검토·자금조달 sources & uses 균형을 다룹니다. AI 에이전트가 제안하고 모든 게이트 결정은 사람이 내립니다. `process/flow.spec.yaml`과 `docs/governance/process-map.md` 참고.

## 빠른 시작

이것은 워크스페이스 템플릿의 beta 변형입니다. `templates/common`에서 상속하며 변형별 맞춤 설정을 포함합니다.

### Claude Code 사용자:

자세한 지침은 `CLAUDE.md`를 참고하세요.

### Gemini CLI 사용자:

자세한 지침은 `GEMINI.md`를 참고하세요.

### 내부 데모

`bun run demo`는 프로덕션 빌드를 빈 포트(7748·7749 제외)에서 시작하며, 버려지는 SQLite 데이터베이스에 S1~S12 Brownfield 데모 딜(사람 결정 기록 포함)과 Greenfield E2E 딜을 시드한다. LLM·DART·웹 검색 설정은 비워 두어 모든 실행기가 결정적 폴백으로 동작한다. 실행 전에 `bun install`을 저장소 루트와 `app/web-next`에서 실행해야 한다.

**훈련 시나리오 — 첫 쇼케이스 슬라이스 구현됨** — 전용 훈련 인스턴스(`CO_NEWBIZ_DEPLOYMENT_PROFILE=training`, 별도 SQLite 데이터베이스와 포트)에서 관리자 콘솔 `/admin/training`이 두 쇼케이스 시나리오 `bf-s1-s12`·`gf-s1-s12`를 적용·제거·초기화한다(ADR-0238, `docs/designs/2026-12-19-training-demo-scenarios-design.md`). 적용·제거·초기화는 현재 관리자 비밀번호 재인증을 요구하고 작업 전 백업을 만들며 한 트랜잭션으로 실행되고, 학습자 페르소나 계정과 훈련 관리자 계정의 일회용 자격 증명을 반환하며 소유 원장으로 행을 제거한다. 잔존 불변 행은 gate-integrity KPI에서 제외된다. 설정·강사 문서는 [`docs/training/`](docs/training/README.md)와 [`docs/runbooks/training-environment_ko.md`](docs/runbooks/training-environment_ko.md)에 있다. 현재 한계: 쇼케이스 전용(연습 체크포인트 예정), 한국어·영어 UI만(현지화된 시나리오 콘텐츠·일본어 런타임 예정), 위키 훈련 페이지·투영 예정, 훈련 프로필의 스케줄 작업·연동 자동 차단 미연결(수동 격리 필요). 위 `bun run demo` 동작은 그대로다.

## 팀 미션

**미션:** 신사업 검토 AI 팀이자 시스템. 신사업 개발의 규정·절차·가이드라인·체크리스트와 그 상시 운영을 소유하고(axis A), 이를 시스템으로 구현·유지하며(axis B), 그 위에서 실제 딜 리뷰를 수행한다(axis C). 직접 시장 데이터가 없는 산업을 위한 proxy-chain 수요 추정과 함께 Green Field(신설)와 Brown Field(M&A)를 다룬다.

## AI 팀 소개

당신의 파트너는 각기 고유한 역할을 가진 전문 에이전트들입니다. **프로젝트 매니저(PM)**가 유일한 진입점이며 나머지 팀을 조율합니다.

| 에이전트 | 역할 | 티어 | 모델 |
|---------|------|------|------|
| **antitrust-agent** | Antitrust 및 기업결합 통제 리뷰: 시장 정의, HHI 계산, 다중 관할 대응 | high | inherit |
| **backend-engineer** | Next.js Route Handler REST API, 인증, MCP 서버, analysis-engine CLI, 모니터링 | medium | inherit |
| **brownfield-agent** | M&A 리뷰 리드: 타깃 스크리닝, 딜 구조화, 부문 분리(carve-out) 평가 | high | inherit |
| **certification-agent** | 인증 및 규제 대응 — 허가(permit)와 구조적으로 분리하여 관리 | high | inherit |
| **commercial-dd-agent** | 상업적 DD: 고객 집중도, 가격 결정력, 채널 체크 | medium | inherit |
| **compliance-officer** | 거버넌스 운영 소유: 팀이 작성한 규칙을 실제로 굴리는 상시 업무 | high | inherit |
| **customer-retention-agent** | 인수 후 고객 이탈 리스크: 경영권 변동 조항 스캐닝, 고객 관련 리스크 평가 | medium | inherit |
| **data-architect** | ERD, 마스터 데이터 거버넌스, 정규화, 인덱싱, 마이그레이션, 이식성 | high | inherit |
| **dba** | 데이터베이스 운영: 백업/복원, 월간 복구 훈련, 성능 튜닝 | medium | inherit |
| **docs-writer** | 4개 도메인 전반의 문서 포맷팅과 언어 정책 집행 | medium | inherit |
| **financial-analyst** | 과거 재무 분석, 동종 비교 벤치마킹, 실적 품질(QoE) 분석, 성장 전망 | high | inherit |
| **frontend-engineer** | Next.js(App Router) UI, Recharts 시각화, RAG 대시보드, 관리 콘솔 | medium | inherit |
| **glossary-curator** | 용어집 소유: 등록, 검토, 중복 병합, 4개 도구 연동 | medium | inherit |
| **greenfield-agent** | 신설 리뷰 리드: 입지 선정, 인프라 평가, 인재 확보 | high | inherit |
| **group-review-agent** | 개별 법인 리뷰와 구별되는 그룹 레벨 리뷰: 포트폴리오 적합성, 그룹 내 정합성 | high | inherit |
| **hr-integration-agent** | 임원 보상 리뷰, 임직원 급여·복리후생 형평성 분석, 노무 관련 검토 | high | inherit |
| **incentive-agent** | 양방향 정책 혜택 관리: 지역 세제·인프라 지원 소싱 및 사후 관리 | medium | inherit |
| **industry-lead** | 산업 도메인 리드: 로스터 전반에서 쓰이는 산업 프로필 시스템 소유 | high | inherit |
| **infra-automation-engineer** | OS 설정, 서비스 등록, 예약 수집 스케줄러 | medium | inherit |
| **legal-counsel** | 국내외 법령, 계약, 규제 자문 | high | inherit |
| **market-intelligence-agent** | TAM/SAM/SOM 산정, 수요 전망, 경쟁사 증설 추적 | high | inherit |
| **partnership-agent** | 파트너 소싱 전략, 컴플라이언스 스크리닝을 포함한 파트너 실사 | medium | inherit |
| **platform-lead** | 기술(technical) 도메인 리드 | high | inherit |
| **pm** | 신사업 검토 리드(New Business Review Lead) — 4개 도메인 리드를 조율하고 스테이지 게이트를 집행하며 ADR을 승인 | high | inherit |
| **pmi-agent** | 인수 후 통합(PMI) 기획: 시너지 실현 추적과 통합 리스크 관리 | medium | inherit |
| **process-governance-manager** | 기능(functional) 도메인 리드 | high | inherit |
| **quant-methodologist** | proxy 산업 체인 방법론 소유: 단위 환산, 회귀 캘리브레이션 | high | inherit |
| **region-lead** | 지역 도메인 리드: 국내외를 포괄하는 지역 프로필 시스템 소유 | high | inherit |
| **release-engineer** | 빌드 및 배포 파이프라인, 마이그레이션 실행 순서, 롤백 절차 | medium | inherit |
| **risk-officer** | 레드팀(red-team) 기능 | high | inherit |
| **security-engineer** | 위협 모델링, 보안 베이스라인, 취약점·시크릿 관리 | high | inherit |
| **sre** | 모니터링과 알림, 로그 파이프라인, 사고 대응 및 사후 분석 | medium | inherit |
| **technical-dd-agent** | 기술 DD: 현장 방문, 잔여 설비 수명, TRL 평가 | medium | inherit |
| **valuation-agent** | DCF/NPV/IRR/Payback/DSCR 모델링, 실측·사용자 입력 기반 WACC 조립 | high | inherit |

## 스킬

팀은 120개 이상의 워크플로 스킬(거버넌스 문서 작성, 실사 플레이북, 재무 분석, 플랫폼 운영)을 갖추고 있습니다. 관리되는 인덱스는 [skills/SKILLS.md](skills/SKILLS.md)에 있으며, 개별 스킬 지침은 `skills/<name>/SKILL.md`와 그 미러 복사본(`.claude/skills/`, `.gemini/skills/`, `.agents/skills/`)에 있습니다. 한국어 산출물은 출력 전에 Humanize KR 외부 의존성을 통해 다듬어집니다(스킬 `humanize-polish`, 스펙 `humanize-polish`).

## 세션 시작 체크리스트

1. [docs/context.md](docs/context.md)와 여기서 링크하는 설계 기록(design of record)을 읽을 것.
2. 현재 Stage를 확인할 것(설계서 §10 실행 순서 기준 — 코드보다 프로세스/거버넌스 문서가 먼저).
3. 새 작업을 시작하기 전에 `memory/MEMORY.md`에서 최신 세션·회의 항목을 확인할 것.
4. 모든 요청은 PM으로 라우팅 — 아래 참조.

## 멀티 에이전트 워크플로

PM이 **New Business Review Lead**로서 모든 전문가를 직접 디스패치하는 대신 4명의 도메인 리드(`process-governance-manager`, `platform-lead`, `industry-lead`, `region-lead`)를 조율합니다. 전체 역할 오버라이드와 3개 동등 축(거버넌스 소유, 시스템 구축, 딜 리뷰)은 [CLAUDE.md](CLAUDE.md)를 참고하세요.

## 협업 방법

협업 방식은 품질을 극대화하고 충돌을 방지하도록 구조화되어 있습니다. 표준 워크플로는 다음과 같습니다:

### A. PM 게이트웨이

항상 요청을 시작할 때 **PM**과 먼저 대화하세요. 전문 에이전트를 직접 호출하지 마세요. PM이 요청을 분석하고 적절한 전문가를 불러옵니다.

### B. 표준 워크플로 단계

1. **팀 구성:** PM이 필요한 전문 에이전트/스킬을 생성합니다.
2. **분류:** PM이 요청을 분류하고 읽기 전용 에이전트를 병렬로 배치합니다.
3. **분석:** PM이 조사 결과를 요구사항 + 완료 기준으로 종합합니다.
4. **설계:** 아키텍트가 구현 계획 + ADR을 작성합니다.
5. **구현:** 전문가가 구현하고, PM은 실패 시 최대 3회까지 반복합니다.
6. **마무리:** PM이 결정을 기록하고 `/sync`를 실행한 뒤 PR을 엽니다.

### C. 사용 가능한 명령어

일상적인 작업은 슬래시 명령어(Claude Code 및 Gemini CLI에서 Skill로 등록됨)로 구동됩니다:

- `/sync "feat: ..."` — 전체 파이프라인: memlog → changelog → audit → commit → PR.
- `/changelog "..."` — `CHANGELOG.md`에 항목 추가.
- `/memlog "summary"` — 오늘 세션 로그에 요약 추가.
- `/meeting` — 구조화된 인라인 다중 에이전트 토론 진행.

## 변형 유형

**유형**: web | cli | api | mcp

이 변형은 신사업 검토 거버넌스 팀과 그 지원 시스템을 구현합니다: 정책·절차·체크리스트 작성 및 운영, SQLite 기반 Next.js Route Handler REST API, 그 위의 MCP 서버, Python 연산 레이어, Green Field 및 Brown Field 딜 리뷰 워크플로. (원래 ADR-0010에 따라 Hono + React/Vite + ECharts로 구축되었으나, ADR-0069/0070(2026-08-26 승인)에 따라 Next.js + Prisma + Tailwind + Recharts로 이관되었습니다.)

stdio MCP 서버는 npm 패키지 `@co-newbiz/co-newbiz-mcp`로도 배포합니다. 주 배포 채널은 npmjs.com이라 저장소 체크아웃도 토큰도 필요 없습니다 — `bunx @co-newbiz/co-newbiz-mcp`로 설치하며 선행 조건은 `bun` 설치뿐입니다(`.npmrc`도, 개인 액세스 토큰도 필요 없습니다). 동일 버전을 GitHub Packages에도 보조 채널로 발행하며, 이 경로는 `@co-newbiz` 스코프 매핑과 `read:packages` 개인 액세스 토큰을 함께 요구합니다.

> ⚠️ 프로토타입 변형 — 프로덕션 용도가 아닙니다.

에이전트/스킬/스크립트 수명주기 규칙은 [AGENTS.md](AGENTS.md) §8(Lifecycle Management)과 `docs/context.md`를 참조하세요.

## 라이선스

내부 워크스페이스 프로젝트 — 외부 배포용이 아닙니다. 상위 `ai_workspace` 저장소와 동일한 약관의 적용을 받습니다.

---

*최근 업데이트: 2026-08-24*
*Last Updated: 2026-12-27*

<!-- COMMON-DISCLAIMER:START sha256=f8cbf02cb27e -->
### 책임과 면책 안내

여기에서 사용하는 워크스페이스 템플릿은 도구입니다. 결과물은 의사 결정을 돕는 자료이며, 전문 자문이 아닙니다.

다음 사항의 책임은 템플릿을 도입한 개인이나 회사에 있습니다.

- 템플릿과 결과물을 사용하는 방식
- 데이터의 수집, 보관, 처리, 공유
- 적용되는 법령과 규정의 준수
- 활동에 필요한 인허가
- 결과물을 참고했는지와 관계없이 내리는 모든 결정

보증과 책임 조건은 LICENSE 파일에 있습니다.
<!-- COMMON-DISCLAIMER:END -->
