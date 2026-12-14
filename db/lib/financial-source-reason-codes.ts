// @version 1.0.0
/**
 * Single source of the 16 financial-source reason codes (design
 * 2026-12-15-overseas-financial-sourcing §10.1, OV-F-13). DB columns
 * (`last_failure_code`, `outcome_code`), API error details, UI copy and tests
 * all use these strings; never invent a parallel code elsewhere.
 */
export const FINANCIAL_SOURCE_REASON_CODES = [
  "JURISDICTION_MISSING",
  "NO_OFFICIAL_SOURCE",
  "IDENTIFIER_NOT_FOUND",
  "IDENTIFIER_AMBIGUOUS",
  "SOURCE_DISABLED",
  "HTML_ONLY_NO_XBRL",
  "UNSUPPORTED_TAXONOMY",
  "UNPARSEABLE_FILING",
  "PARTIAL_COVERAGE",
  "AMENDMENT_SUPERSEDED",
  "STALE_FILING",
  "CURRENCY_MISMATCH",
  "FETCH_RATE_LIMITED",
  "FETCH_FAILED",
  "REQUEST_BUDGET_EXHAUSTED",
  "FX_RATE_MISSING",
] as const;

export type FinancialSourceReasonCode = (typeof FINANCIAL_SOURCE_REASON_CODES)[number];

export const FINANCIAL_SOURCE_REASON_CODE_COUNT = FINANCIAL_SOURCE_REASON_CODES.length;

/** Human-readable (Korean) copy per code — UI and API `details.reason_code` label. */
export const FINANCIAL_SOURCE_REASON_MESSAGES: Readonly<Record<FinancialSourceReasonCode, string>> = {
  JURISDICTION_MISSING: "관할·상장 힌트가 없어 공식 공시 시스템을 정할 수 없습니다.",
  NO_OFFICIAL_SOURCE: "이 회사에 사용할 수 있는 공식 공시 소스가 없습니다.",
  IDENTIFIER_NOT_FOUND: "공식 공시 시스템에서 식별자를 찾지 못했습니다.",
  IDENTIFIER_AMBIGUOUS: "후보가 여러 개라 사람이 선택해야 합니다.",
  SOURCE_DISABLED: "소스 레지스트리에서 이 소스는 비활성 상태입니다.",
  HTML_ONLY_NO_XBRL: "구조화 XBRL 공시가 없고 HTML/PDF 공시만 있습니다.",
  UNSUPPORTED_TAXONOMY: "허용하지 않거나 매핑되지 않은 XBRL taxonomy/concept입니다.",
  UNPARSEABLE_FILING: "구조화 공시를 파싱하거나 값을 검증하지 못했습니다.",
  PARTIAL_COVERAGE: "일부 기간·계정·차원의 사실만 확보했습니다.",
  AMENDMENT_SUPERSEDED: "이 사실은 수정공시로 대체되었습니다.",
  STALE_FILING: "최신 유효 공시가 오래되어 지연되었습니다.",
  CURRENCY_MISMATCH: "사실의 통화·단위가 공시 선언 또는 기대와 다릅니다.",
  FETCH_RATE_LIMITED: "요청이 요율 제한에 걸렸습니다. 다시 시도할 수 있습니다.",
  FETCH_FAILED: "수집에 실패했습니다. 다시 시도할 수 있습니다.",
  REQUEST_BUDGET_EXHAUSTED: "이번 실행의 요청 예산을 모두 사용했습니다.",
  FX_RATE_MISSING: "기록된 환율과 기준일이 없어 환산하지 않았습니다.",
};

export function isFinancialSourceReasonCode(value: unknown): value is FinancialSourceReasonCode {
  return typeof value === "string" && (FINANCIAL_SOURCE_REASON_CODES as readonly string[]).includes(value);
}

/** STALE_FILING thresholds (design §10.3): filing age > 450 days OR latest period_end older than 2 fiscal years. */
export const STALE_FILING_MAX_AGE_DAYS = 450;
export const STALE_FILING_MAX_FISCAL_YEARS = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface StaleFilingInput {
  /** Latest active filing date (ISO date or datetime), null if none. */
  latestFilingDate: string | null;
  /** Latest active period_end (ISO date), null if none. */
  latestPeriodEnd: string | null;
  /** Evaluation date/time (defaults to now). */
  asOf?: Date;
}

export function isStaleFiling(input: StaleFilingInput): boolean {
  const asOf = input.asOf ?? new Date();
  if (input.latestFilingDate) {
    const filed = Date.parse(input.latestFilingDate);
    if (!Number.isNaN(filed)) {
      const ageDays = (asOf.getTime() - filed) / DAY_MS;
      if (ageDays > STALE_FILING_MAX_AGE_DAYS) return true;
    }
  }
  if (input.latestPeriodEnd) {
    const periodEnd = Date.parse(input.latestPeriodEnd);
    if (!Number.isNaN(periodEnd)) {
      // Two fiscal years before asOf (calendar approximation per design §10.3).
      const cutoff = new Date(asOf.getTime());
      cutoff.setUTCFullYear(cutoff.getUTCFullYear() - STALE_FILING_MAX_FISCAL_YEARS);
      if (periodEnd < cutoff.getTime()) return true;
    }
  }
  return false;
}
