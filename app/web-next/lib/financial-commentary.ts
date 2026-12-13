// financial-commentary.ts — deterministic commentary layer for the company
// financials screen (Phase 1 of ADR-0116; the "해설 레이어" from the approved
// 2026-09-11 company-financials mockup). Financial performance analysis is
// dense, so every headline number ships with a plain-language sentence and
// threshold-based callouts. Pure rules over the derived analysis — no LLM,
// no randomness; missing inputs yield explicit nulls, never guesses.
import { cagrLegs, type CagrLeg, type CagrLegSeries } from "./cagr-legs.ts";
import type { FinancialAnalysis, FinancialRatioRow } from "./company-financials.ts";

export interface SummaryCard {
  key: "revenue_cagr" | "operating_margin" | "debt_ratio" | "roe";
  label: string;
  /** null when the analysis cannot compute it — the UI shows N/A. */
  value: number | null;
  format: "percent" | "ratio";
  trend: "up" | "down" | "flat" | null;
  trendText: string | null;
  say: string;
}

export interface Callout {
  tone: "warn" | "good" | "info";
  text: string;
}

export interface MetricCommentary {
  key: string;
  name: string;
  sub: string;
  say: string;
}

export interface FinancialCommentary {
  summary: SummaryCard[];
  callouts: Callout[];
  metrics: MetricCommentary[];
}

const pct = (v: number): string => `${(v * 100).toFixed(1)}%`;
const signedPct = (v: number): string => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%p`;
/** 구간 CAGR 표기 — 부호를 드러낸다(구간 문장은 방향과 부호를 함께 말한다). */
const signPct = (v: number): string => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

/** 방향 단어 — 구간 문장이 어느 쪽으로 움직였는지 말할 때 쓴다. */
const DIRECTION_WORD = { up: "상승", down: "하강", flat: "보합" } as const;

/** 매출 계열을 추세 우선 구간 분할에 넘긴다 (design 2026-12-13-cagr-leg-segmentation). */
function cagrLegsOf(series: Map<string, number>): CagrLegSeries {
  return cagrLegs([...series.entries()].map(([period, value]) => ({ period, value })));
}

/** 한 구간을 "2021→2023 연평균 +17.3% (상승)"으로 인쇄한다 — 연도는 항상 함께. */
function legPhrase(leg: CagrLeg): string {
  return `${leg.fromPeriod}→${leg.toPeriod} 연평균 ${leg.cagr === null ? "산출 불가" : signPct(leg.cagr)} (${DIRECTION_WORD[leg.direction]})`;
}

/** 모든 구간을 "2021→2023 연평균 +17.3% 상승한 뒤 2023→2025 … 하락"으로 잇는다. */
function legsClause(legs: CagrLeg[]): string {
  return legs.map((leg) => legPhrase(leg)).join(", ");
}

/** 전환점이 채택된 계열의 문장 — 변이점을 먼저 말하고 그 기준으로 구간을 인쇄한다. */
function splitCagrSentence(subject: string, breakPeriod: string, legs: CagrLeg[]): string {
  // biome-ignore format: keep the sentence on one line — i18n-lint counts Korean lines
  return `${subject} 매출 — ${breakPeriod}년 변이점: ${legsClause(legs)}. 추세가 뚜렷하게 꺾여 단일 CAGR을 표시하지 않습니다 — 구간별 값을 보세요.`;
}

/** 기울기 방향과 종점 CAGR의 부호가 다를 때 그 불일치를 숨기지 않는다(설계 §3.2). */
function trendNumberMismatchSentence(subject: string, direction: "up" | "down", headline: number): string {
  // biome-ignore format: keep the sentence on one line — i18n-lint counts Korean lines
  return `${subject} 매출의 기울기는 ${DIRECTION_WORD[direction]} 추세이나 종점 기준 연평균 CAGR은 ${signPct(headline)}입니다 — 기간 중 ${direction === "down" ? "반등이 전체 값을 끌어올렸습니다" : "반락이 전체 값을 끌어내렸습니다"}.`;
}

function stdevOfGrowth(series: Map<string, number>): number | null {
  const years = [...series.keys()].sort();
  const growths: number[] = [];
  for (let i = 1; i < years.length; i++) {
    const prev = series.get(years[i - 1]);
    const cur = series.get(years[i]);
    if (!prev || !cur || prev <= 0) continue;
    growths.push(cur / prev - 1);
  }
  if (growths.length < 2) return null;
  const mean = growths.reduce((a, b) => a + b, 0) / growths.length;
  return Math.sqrt(growths.reduce((a, b) => a + (b - mean) ** 2, 0) / growths.length);
}

function seriesMap(analysis: FinancialAnalysis, key: string): Map<string, number> {
  const s = analysis.series.find((x) => x.key === key);
  return new Map(
    (s?.points ?? [])
      .filter((p): p is { year: string; value: number } => p.value !== null)
      .map((p) => [p.year, p.value]),
  );
}

function ratioTrend(
  rows: FinancialRatioRow[],
  pick: (r: FinancialRatioRow) => number | null,
): { current: number | null; delta: number | null; streak: "up" | "down" | "flat" | null } {
  const vals = rows.map(pick).filter((v): v is number => v !== null && v !== undefined);
  const current = vals.length > 0 ? vals[vals.length - 1] : null;
  const delta = vals.length >= 2 ? vals[vals.length - 1] - vals[vals.length - 2] : null;
  let streak: "up" | "down" | "flat" | null = null;
  for (let i = vals.length - 1; i >= 1; i--) {
    const step = vals[i] - vals[i - 1];
    const dir = step > 0.0005 ? "up" : step < -0.0005 ? "down" : "flat";
    if (streak === null) streak = dir;
    else if (streak !== dir) break;
  }
  return { current, delta, streak };
}

/** Build the commentary layer. `subjectRole` only affects wording (인수 대상 vs
 *  분석 기준 회사); rules are identical for both. */
export function buildFinancialCommentary(
  analysis: FinancialAnalysis,
  subjectRole: "target" | "baseline" = "target",
): FinancialCommentary {
  const out: FinancialCommentary = { summary: [], callouts: [], metrics: [] };
  const rev = seriesMap(analysis, "revenue");
  const years = analysis.years;
  const lastYear = years[years.length - 1] ?? null;
  const revLegs = cagrLegsOf(rev);
  const revCagr = revLegs.headline;
  const revSplit = revLegs.status === "one_break";
  const revSubject = subjectRole === "target" ? "대상 회사" : "분석 기준 회사";
  const lastLeg = revLegs.legs[revLegs.legs.length - 1];
  const trendDirection = revLegs.overallTrend?.direction ?? null;
  const mismatch =
    !revSplit &&
    revCagr !== null &&
    revCagr !== 0 &&
    (trendDirection === "up" || trendDirection === "down") &&
    (trendDirection === "up") !== revCagr > 0;

  const { current: opMargin, delta: opMarginDelta } = ratioTrend(analysis.ratios, (r) => r.operatingMargin ?? null);
  const {
    current: debtRatio,
    delta: debtDelta,
    streak: debtStreak,
  } = ratioTrend(analysis.ratios, (r) => r.debtRatio ?? null);
  const { current: roe, delta: roeDelta } = ratioTrend(analysis.ratios, (r) => r.roe ?? null);
  const revGrowthLatest =
    analysis.ratios.length >= 1 ? (analysis.ratios[analysis.ratios.length - 1].revenueGrowth ?? null) : null;

  out.summary.push({
    key: "revenue_cagr",
    // biome-ignore format: keep the label on one line — i18n-lint counts Korean lines
    label: revSplit ? `매출액 구간별 CAGR (${revLegs.legs.length}구간)` : revCagr !== null ? `매출액 ${rev.size}년 CAGR` : "매출액 CAGR",
    value: revSplit ? null : revCagr,
    format: "percent",
    trend: revSplit ? lastLeg.direction : revCagr === null ? null : revCagr > 0 ? "up" : revCagr < 0 ? "down" : "flat",
    trendText: revSplit
      ? `${lastLeg.direction === "down" ? "▼" : "▲"} 최근 구간 ${lastLeg.fromPeriod}→${lastLeg.toPeriod} ${lastLeg.cagr === null ? "산출 불가" : signPct(lastLeg.cagr)}`
      : revGrowthLatest !== null && revCagr !== null
        ? `${revGrowthLatest >= 0 ? "▲" : "▼"} 최근 연도 ${pct(revGrowthLatest)}`
        : null,
    say: revSplit
      ? splitCagrSentence(revSubject, revLegs.breakPeriod ?? lastLeg.fromPeriod, revLegs.legs)
      : revCagr === null
        ? "매출 계열이 2년 미만이어서 CAGR을 계산할 수 없습니다 — DART 동기화를 확인하세요."
        : // biome-ignore format: keep the sentence on one line — i18n-lint counts Korean lines
          `${revSubject}의 매출이 연평균 ${pct(revCagr)} 수준으로 ${revCagr >= 0.1 ? "두 자릿수" : revCagr >= 0 ? "완만한" : "마이너스"} 성장 추세입니다.${mismatch && trendDirection !== null ? ` ${trendNumberMismatchSentence(revSubject, trendDirection, revCagr)}` : ""}`,
  });
  out.summary.push({
    key: "operating_margin",
    label: `영업이익률 (${lastYear ?? "최근"})`,
    value: opMargin,
    format: "percent",
    trend: opMarginDelta === null ? null : opMarginDelta > 0 ? "up" : opMarginDelta < 0 ? "down" : "flat",
    trendText:
      opMarginDelta !== null ? `${opMarginDelta >= 0 ? "▲" : "▼"} 전년 대비 ${signedPct(opMarginDelta)}` : null,
    say:
      opMargin === null
        ? "매출액 또는 영업이익 계열이 없어 계산할 수 없습니다."
        : // biome-ignore format: keep the branches on one line — i18n-lint counts Korean lines
          opMargin >= 0.1 ? "업계 선두 수준의 수익성입니다." : opMargin >= 0.05 ? "수익성이 안정권에 있으나 업계 선두(10~12%) 대비 여지가 있습니다." : "수익성이 낮은 편입니다 — 원가·판관비 구조를 실사에서 확인하세요.",
  });
  out.summary.push({
    key: "debt_ratio",
    label: `부채비율 (${lastYear ?? "최근"})`,
    value: debtRatio,
    format: "ratio",
    trend: debtDelta === null ? null : debtDelta > 0 ? "up" : debtDelta < 0 ? "down" : "flat",
    trendText: debtDelta !== null ? `${debtDelta >= 0 ? "▲" : "▼"} 전년 대비 ${(debtDelta * 100).toFixed(0)}%p` : null,
    say:
      debtRatio === null
        ? "부채·자본 총계가 없어 계산할 수 없습니다."
        : // biome-ignore format: keep the branches on one line — i18n-lint counts Korean lines
          debtRatio >= 1.5 ? "부채 의존도가 높습니다 — 인수 후 자본구조 개선 수단을 점검하세요." : debtRatio >= 1.0 ? "설비투자 등으로 타인자본 비중이 커진 상태입니다 — 추세와 상환 계획을 확인하세요." : "재무 건전성이 양호한 편입니다.",
  });
  out.summary.push({
    key: "roe",
    label: `ROE (${lastYear ?? "최근"})`,
    value: roe,
    format: "percent",
    trend: roeDelta === null ? null : roeDelta > 0 ? "up" : roeDelta < 0 ? "down" : "flat",
    trendText: roeDelta !== null ? `${roeDelta >= 0 ? "▲" : "▼"} 전년 대비 ${signedPct(roeDelta)}` : null,
    say:
      roe === null
        ? "순이익 또는 자본 계열이 없어 계산할 수 없습니다."
        : // biome-ignore format: keep the branches on one line — i18n-lint counts Korean lines
          roe >= 0.1 ? "자본 대비 수익 창출력이 양호합니다." : "자본 대비 수익성은 보통 수준입니다 — 부채비율과 함께 해석이 필요합니다.",
  });

  // Callouts — threshold rules, most severe first.
  if (debtRatio !== null && debtStreak === "up" && debtRatio >= 1.0) {
    out.callouts.push({
      tone: "warn",
      text: `주의 — 부채비율이 ${debtStreak === "up" ? "연속 상승" : "상승"} 중(현재 ${(debtRatio * 100).toFixed(0)}%). 유상증자·대출 상환 계획 등 인수 후 자본구조 개선 수단을 실사(S9)에서 확인하세요.`,
    });
  }
  if (opMargin !== null && opMarginDelta !== null && opMarginDelta > 0.005 && opMargin < 0.1) {
    out.callouts.push({
      tone: "info",
      text: `참고 — 영업이익률이 전년 대비 ${signedPct(opMarginDelta)} 개선 중입니다. 원가율 안정화 여부를 후속 분기 실적으로 확인하세요.`,
    });
  }
  if (revCagr !== null && revCagr >= 0.1) {
    out.callouts.push({
      tone: "good",
      text: "긍정 — 매출이 연평균 두 자릿수로 성장하고 있어 외형 성장 모멘텀이 유지되고 있습니다.",
    });
  }

  // Per-metric commentary rows.
  const revFirst = [...rev.entries()].sort(([a], [b]) => a.localeCompare(b));
  out.metrics.push({
    key: "growth",
    name: "성장성",
    sub: "매출액 연평균 증가율",
    say:
      rev.size >= 2 && revFirst.length >= 2
        ? // biome-ignore format: keep the sentence on one line — i18n-lint counts Korean lines
          `${rev.size}년간 매출이 ${revFirst[0][1].toFixed(0)}억원 → ${revFirst[revFirst.length - 1][1].toFixed(0)}억원${revSplit ? ` — ${revLegs.breakPeriod}년 변이점: ${legsClause(revLegs.legs)}.` : `으로 ${revCagr !== null ? `연평균 ${pct(revCagr)}` : "변화"} 추세입니다.`} 시장 성장률과의 격차는 사업성 분석의 성장률 근거로 사용됩니다.`
        : "매출 계열이 2년 미만이라 추세 해설을 제공할 수 없습니다.",
  });
  out.metrics.push({
    key: "profitability",
    name: "수익성",
    sub: "영업이익률 추이",
    say:
      opMargin !== null
        ? `최근 영업이익률은 ${pct(opMargin)}${opMarginDelta !== null ? ` (전년 대비 ${signedPct(opMarginDelta)})` : ""}입니다. 매출 성장 대비 비용 관리 상태를 의미하며, 업계 선두 기업(10~12%) 대비 수준을 함께 보세요.`
        : "영업이익 계열이 없어 해설을 제공할 수 없습니다.",
  });
  out.metrics.push({
    key: "solvency",
    name: "재무 건전성",
    sub: "부채비율 = 부채총계 / 자본총계",
    say:
      debtRatio !== null
        ? `부채비율은 현재 ${(debtRatio * 100).toFixed(0)}%입니다. WACC 참조의 관측 D/E가 이 값(부채총계/자본총계)에서 계산되며, 목표 자본구조는 프로젝트 WACC 세션에서 사람이 확정합니다.`
        : "부채·자본 계열이 없어 해설을 제공할 수 없습니다.",
  });
  out.metrics.push({
    key: "excess_return",
    name: "수익 잉여력",
    sub: "ROE = 당기순이익 / 자본총계",
    say:
      roe !== null
        ? `ROE는 ${pct(roe)}${roeDelta !== null ? ` (전년 대비 ${signedPct(roeDelta)})` : ""}입니다. 부채가 ROE를 떠받치는 왜곡이 없는지 부채비율과 함께 해석하세요.`
        : "순이익 계열이 없어 해설을 제공할 수 없습니다.",
  });
  return out;
}

/** Volatility inputs reused by Phase 2's growth model — historical revenue
 *  CAGR and YoY standard deviation, or explicit nulls. Exported here so the
 *  company fact layer owns the derivation once. */
export function historicalGrowthStats(analysis: FinancialAnalysis): {
  cagr: number | null;
  revenueVol: number | null;
  /** Which rate `cagr` is: `single` = the whole span, `last_leg` = the recent leg of a
   *  broken trend (design 2026-12-13-cagr-leg-segmentation §3.4.2 — the growth anchor is
   *  never silently dropped: a reversed series anchors on its last leg and says so). */
  cagrBasis: "single" | "last_leg";
  cagrBreakPeriod: string | null;
  cagrLegs: Array<{ fromPeriod: string; toPeriod: string; cagrPct: number | null }>;
} {
  const rev = seriesMap(analysis, "revenue");
  const legs = cagrLegsOf(rev);
  const split = legs.status === "one_break";
  const lastLeg = split ? legs.legs[legs.legs.length - 1] : null;
  return {
    cagr: split ? (lastLeg?.cagr ?? null) : legs.headline,
    revenueVol: stdevOfGrowth(rev),
    cagrBasis: split ? "last_leg" : "single",
    cagrBreakPeriod: split ? legs.breakPeriod : null,
    cagrLegs: split
      ? legs.legs.map((leg) => ({
          fromPeriod: leg.fromPeriod,
          toPeriod: leg.toPeriod,
          cagrPct: leg.cagr === null ? null : leg.cagr * 100,
        }))
      : [],
  };
}
