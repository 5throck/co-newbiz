// Table column sizing presets for the S1 market screens
// (2026-10-11-table-column-sizing-system, batch 2).

/**
 * 경쟁 구조 — 주요 기업 (SizingMarketTabs) — 산업 적응형 동적 컬럼 프리셋
 * (Amendment 2026-12-12: 콘텐츠 비중에 따른 폭 재조정).
 * 첫 열(기업)은 16% 고정. 가운데 열(포지션·기술유형·용량·진행상태·속성 컬럼)은
 * 중간 예산 (100−16−36=48)%를 열 수로 나눈 값에 12% 상한(cap)을 적용한다 —
 * 칩·용량 수치·짧은 열거값은 12%면 충분하다. 마지막 열(비고)은 AI 근거 문장이라는
 * 최장 콘텐츠를 담으므로 나머지 전부를 흡수하되 36% 하한(floor)을 보장한다.
 * 중간 열 4개까지는 상한 12%가 그대로 적용되고(비고 36–72%), 5개부터는 균등 분할값이
 * 상한 아래로 자연 압축된다(예: 5개 → 9.6%, 비고 36% 고정). extra ≤ 0 분기 [80, 20]은 변경 없음.
 */
export function competitiveColPct(extra: number): number[] {
  if (extra <= 0) return [80, 20]; // 중간 열이 없을 때 — 변경 없음
  const first = 16; // 기업 — 회사명, 변경 없음
  const notesFloor = 36; // 비고 — 기존 고정 20에서 상향
  const middleCap = 12; // 가운데 열 — 기존 64% 균등 분할에서 상한 도입
  const share = Math.min(middleCap, Math.floor(((100 - first - notesFloor) / extra) * 100) / 100);
  const middles = Array.from({ length: extra }, () => share);
  const notes = Math.round((100 - first - share * extra) * 100) / 100; // 나머지 + 반올림 오차 흡수
  return [first, ...middles, notes];
}

/**
 * 가치사슬 연계 링크 (SizingStructureTab) — 관계/산업/hop/계수β/시차/근거
 * (+관리 when curatable). n = 6 → [13, 18, 13, 18, 12, 26]; n = 7 → [12, 16, 12, 16, 10, 22, 12];
 * other counts fall back to an equal split (the sizing guard sweeps n = 1..20).
 */
export function chainLinkColPct(n: number): number[] {
  if (n === 6) return [13, 18, 13, 18, 12, 26];
  if (n === 7) return [12, 16, 12, 16, 10, 22, 12];
  return Array.from({ length: Math.max(n, 1) }, () => 100 / Math.max(n, 1));
}
