---
title: "훈련 데모 시나리오 — 한국어 문서 안내"
lang: ko
doc_type: training-index
updated: "2026-12-19"
review_status: draft
---

# 훈련 데모 시나리오 — 한국어 문서 안내

> **현행 구현 안내(2026-12-19)** — 첫 수직 슬라이스는 전용 훈련 배포 프로필 가드(`CO_NEWBIZ_DEPLOYMENT_PROFILE=training`), `/admin/training`, 두 **쇼케이스** 시나리오 `bf-s1-s12`·`gf-s1-s12`(적용·제거·초기화, 소유 원장, KPI 제외, 훈련 계정), 그리고 훈련 프로필 차단(스케줄러 틱·작업은 `training_profile_skipped` 반환, 외부 연동은 `training_blocked`로 자동 차단, 시작 시 설정된 연동 환경 변수 이름만 경고)을 구현했습니다. **연습 체크포인트** 시나리오 4개(`bf-practice-s4`, `bf-practice-s11`, `gf-practice-s4`, `gf-practice-s11`)가 구현되었습니다(카탈로그 v1.0.0). `bf-practice-s8`, `gf-practice-s5`, `gf-practice-s8`는 예정입니다. 연습 실행은 번호가 붙은 학습자별 계정(`-01`..`-NN`, `learners` 1~8)을 만듭니다. 학습자별 딜 복사본은 문서화된 미구현 격차로, 연습 실행당 하나의 시나리오 접두사 딜 복사본을 번호 계정들이 공유합니다. 애플리케이션 UI 카탈로그는 현재 **한국어와 영어만** 지원합니다(일본어 카탈로그 없음, `ja` UI 로케일 비활성). 이 디렉터리의 한국어·영어·일본어 훈련 문서는 시나리오와 사용 안내서의 완성된 목표 문서이며, 일본어 런타임·위키 전면 현지화는 다국어 설계 PR(ADR-0236/ADR-0237)에서 진행 예정입니다. 시나리오 서술은 아직 `localized_content`에 시드되지 않았습니다. 일부 간접 저수준 표면은 보호되지 않으므로 수동 격리를 심층 방어로 계속 권장합니다([setup.md](setup.md) 참조).

## 1. 시나리오 카탈로그

| 시나리오 ID | 트랙 | 모드 | 체크포인트 | 현재 상태 | 트랙 문서 |
|---|---|---|---|---|---|
| `bf-s1-s12` | 브라운필드 | 쇼케이스 | — | 구현됨(v1.0.0, 쇼케이스 전용) | [브라운필드](scenarios/brownfield.md) |
| `gf-s1-s12` | 그린필드 | 쇼케이스 | — | 구현됨(v1.0.0, 쇼케이스 전용) | [그린필드](scenarios/greenfield.md) |

**구현된 연습 시나리오:** `bf-practice-s4`, `bf-practice-s11`, `gf-practice-s4`, `gf-practice-s11`. **예정:** `bf-practice-s8`, `gf-practice-s5`, `gf-practice-s8`. 관리자 콘솔에는 쇼케이스 2개와 구현된 연습 체크포인트 4개가 표시됩니다.

## 2. 선행 조건

- 전용 훈련 인스턴스와 SQLite 데이터베이스 — 공유·개발·운영 데이터베이스를 쓰지 않습니다. 프로세스 환경 변수에 `CO_NEWBIZ_DEPLOYMENT_PROFILE=training`을 두고 전용 `CO_NEWBIZ_DB_PATH`(권장 `db/data/co-newbiz-training.sqlite`)를 지정합니다.
- 별도 포트(권장 `7750`, `7748`·`7749` 사용 금지).
- 쓰기 가능한 백업 디렉터리를 `CO_NEWBIZ_BACKUP_DIR`로 지정(기본값 `db/backups`).
- 외부 연동 설정은 비우고 스케줄 작업은 비활성 또는 미등록 상태로 둡니다(심층 방어 권장) — 훈련 프로필도 작업·연동을 자동 차단(`training_profile_skipped` / `training_blocked`)하지만 일부 간접 저수준 표면은 보호되지 않습니다.
- 훈련 인스턴스의 관리자 계정(새 훈련 데이터베이스는 첫 부팅 때 데이터베이스 옆 일회용 비밀번호 파일과 함께 초기 `admin` 계정을 만듭니다).

## 3. 문서 구성

| 파일 | 목적 |
|---|---|
| [`setup.md`](setup.md) | 환경 설정, 격리, `/admin/training` 운영, 계정·자격 증명, 백업·복원, 문제 해결, 한계 |
| [`guidelines.md`](guidelines.md) | 강사 가이드라인: 학습 목표, 페르소나 매핑, 일정·시간 배분, 실습, 평가, 초기화, 개인정보·보안, 접근성 |
| [`scenarios/brownfield.md`](scenarios/brownfield.md) | 브라운필드 트랙 안내서: `bf-s1-s12` 시드 상태, 기대 관문, 실습, 매뉴얼·캡처 링크, 예정 체크포인트 |
| [`scenarios/greenfield.md`](scenarios/greenfield.md) | 그린필드 트랙 안내서: `gf-s1-s12` 시드 상태, 기대 관문, 실습, 매뉴얼·캡처 링크, 예정 체크포인트 |
| [`../README.md`](../README.md) | 훈련 문서 전체의 영어 진입 색인 |

## 4. SSOT와 문서 책임

- **시나리오 구현(`app/web-next/lib/training/catalog.ts`와 기존 시드)** 이 현재 두 쇼케이스 시나리오(고정 엔티티 ID, 기대 관문, 계정)의 기계 판독 가능한 정의입니다.
- **사용 안내서의 목표는 위키**(`docs/wiki`, `/wiki`에서 렌더링)입니다. 현재 위키는 한국어 전용이며 훈련 전용 페이지가 없고, 이 문서 묶음도 아직 `/wiki/training/<locale>/...`로 투영되지 않았습니다.
- **`setup.md`** 는 환경 설정, 적용·제거·초기화 작업, 계정·자격 증명 수명주기, 격리 가드, 백업·복원, 문제 해결의 SSOT입니다.
- **`guidelines.md`** 는 강사 진행(학습 목표, 일정·시간 배분, 페르소나 매핑, 평가, 반별 초기화, 흔한 실수, 접근성, 개인정보·보안 규칙)의 SSOT입니다.
- **`scenarios/brownfield.md`·`scenarios/greenfield.md`** 는 시드 엔티티, 기대 상태, 실습과 정답, 매뉴얼·캡처 참조를 다루는 강사·운영자용 안내서입니다. 화면별 클릭 순서를 되풀이하지 않고 위키 페이지로 연결합니다.
- **`docs/manuals/*`** 는 역할별 관리자·운영·업무 매뉴얼이며(사용 안내서가 아님) 관련되는 곳에서만 상호 링크합니다.

## 5. 현재 공백과 예정 단계

- **체크포인트 구현됨, 학습자별 딜 복사본은 미구현.** 쇼케이스 `learners`는 1로 고정됩니다. 연습 실행은 `learners` 1~8과 번호 학습자별 계정을 지원하지만 연습 실행당 하나의 시나리오 접두사 딜 복사본을 공유합니다(코호트 지원 없음).
- **현지화.** 시나리오 서술이 `localized_content`에 아직 시드되지 않으며(`localized_rows: 0`), UI 카탈로그는 한국어·영어만 있습니다(`ja` 카탈로그 없음, 활성 `ja` UI 로케일 없음). 일본어 훈련 문서는 목표 콘텐츠로 제공되며, 일본어 런타임·위키 전면 현지화는 다국어 설계 PR에서 진행 예정입니다.
- **훈련 프로필 차단.** 구현됨: 스케줄러 틱·작업은 부작용 전에 `training_profile_skipped`를 반환하고, 외부 연동 클라이언트(LLM, OTel, 웹 리서치/검색/가져오기, DART, 공공데이터 수집기, 알림 이메일·웹훅)는 `training_blocked`로 자동 차단(fail closed)되며, 시작 시 설정된 연동 환경 변수 이름만 경고합니다. 직접 작업 핸들러 호출, 레거시 `watch-run.ts`, 저수준 기본값 같은 일부 간접 저수준 표면은 보호되지 않으므로 전용 데이터베이스, 외부 키 환경 변수의 명시적 공백 설정, 스케줄 작업 비활성 또는 미등록의 수동 격리를 심층 방어로 계속 권장합니다.
- **시드 출처.** 시드된 사람 행위 행은 소유 원장에 기록되어 gate-integrity KPI에서 제외되지만, 시드 행위에 대한 적용 관리자 감사 귀속 재작성은 아직 남아 있습니다(현재 `demo-seed` 같은 시드 픽스처 행위자가 기록됨). 업무 API의 `seeded` 플래그와 UI "Seeded" 배지도 아직 연결되지 않았습니다.
- **위키·문서 투영.** 훈련 위키 페이지, `/wiki/training/<locale>/...` 투영과 위키 전면 현지화는 아직 구현되지 않았습니다. 이 디렉터리의 파일은 현재 저장소 문서이며, 관리자 화면은 `docs/training/`을 텍스트 안내로만 가리킵니다(인앱 링크 아님).
- **고정 ID 재시드.** 현재 시드는 고정 ID(`demo-s1-s12-*`, `demo-gf-*`)를 사용합니다. 재적용·초기화는 새 실행 범위 ID를 만드는 대신 이전 제거 실행의 잔존 원장 행을 복사하고 톰스톤 처리된 프로젝트를 복원합니다.
- **캡처 파이프라인.** 시나리오·로케일 매개변수 캡처 스크립트와 훈련 캡처 매니페스트는 이 슬라이스에 포함되지 않습니다. 트랙 문서의 캡처 ID는 설계의 목표 식별자입니다.
- **예외 경로 범위.** 브라운필드는 보조 중단 기회, 본 체인의 GO 전 HOLD, waiver, 해제된 선행 조건을 포함합니다. 그린필드에는 별도 예외 딜이 없습니다. 전체 예외 모듈 카탈로그와 연습 체크포인트는 예정입니다.

## 6. 관련 기록

- 설계: [훈련 데모 시나리오 설계](../../designs/2026-12-19-training-demo-scenarios-design.md)
- ADR: [ADR-0238 — 훈련 데모 시나리오와 훈련 프로필](../../adr/0238-training-demo-scenarios-and-training-profile.md)
- 런북: [훈련 환경](../../runbooks/training-environment.md) · 한국어 대응 문서 `docs/runbooks/training-environment_ko.md`
- 매뉴얼: [관리자 매뉴얼](../../manuals/admin-manual.md) · [운영 매뉴얼](../../manuals/operations-manual.md)
- 기존 위키 진입점(한국어): [`docs/wiki/ko/Home.md`](../../wiki/ko/Home.md)
