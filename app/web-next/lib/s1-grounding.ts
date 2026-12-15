// @version 1.0.0
/**
 * S1 external-grounding predicates (design
 * 2026-12-15-s1-data-source-required-gate-design D-1/D-3/D-7, DEC-20261215-06).
 *
 * Pure module — no DB, no I/O, no LLM imports — shared by the pipeline selector
 * (market-pinning), the region-prior selection, the read-time guard
 * (s1-reference + API routes), the cleanup script (reset-ungrounded-s1) and the
 * unit tests.
 *
 * Core rule (H-P0): a numeric S1 anchor needs POSITIVE external grounding — a
 * verified web/research source with a URL or a valid human-recorded external
 * reference. LLM priors, recollections, and ungrounded pool candidates are
 * ineligible everywhere a number is made.
 */

export const DATA_SOURCE_REQUIRED_CODE = "data_source_required";

export const REQUIRED_MATERIAL_FIELDS = [
  "market_scope",
  "base_year",
  "base_size_b",
  "cagr",
  "source_label",
  "source_url",
  "market_definition_evidence",
] as const;

export type RequiredMaterialField = (typeof REQUIRED_MATERIAL_FIELDS)[number];

export type CandidateGroundingSkip = "llm_prior_ineligible" | "ungrounded_source";

export interface CandidateGroundingInput {
  origin?: "recorded_reference" | "pool";
  capturedFrom?: "user" | "web_research" | "llm_prior";
  sourceType?: string | null;
  evidenceClass?: "verified" | "recollection";
  web?: boolean;
  url?: string | null;
}

/**
 * Input stage H-P0 — true only when a positive external-grounding condition
 * holds. LLM prior / recollection is always ineligible; a valid human-recorded
 * external reference (DEC-03 rules already checked before selection) passes; a
 * verified web research item must carry evidenceClass verified, web=true and a
 * non-empty URL.
 */
export function externalGroundingOfCandidate(c: CandidateGroundingInput): {
  grounded: boolean;
  reason?: CandidateGroundingSkip;
} {
  const sourceType = (c.sourceType ?? "").trim().toLowerCase();
  if (sourceType === "llm_prior" || c.evidenceClass === "recollection" || c.capturedFrom === "llm_prior") {
    return { grounded: false, reason: "llm_prior_ineligible" };
  }
  // Valid human-recorded external reference (already validated by DEC-03 rules before selection).
  if (c.origin === "recorded_reference" && c.capturedFrom === "user") {
    return { grounded: true };
  }
  // Verified web research: must carry evidenceClass verified, web=true, non-empty URL.
  const hasUrl = typeof c.url === "string" && c.url.trim() !== "";
  if (c.web === true && c.evidenceClass === "verified" && hasUrl) {
    return { grounded: true };
  }
  return { grounded: false, reason: "ungrounded_source" };
}

export type StoredGroundingReason =
  | "llm_prior_primary"
  | "recollection_primary"
  | "pool_without_url"
  | "legacy_synthesized"
  | "legacy_no_external_source"
  | "unparseable_payload";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * D-7 deterministic stored-version predicate — shared by the runtime
 * data_source_required quarantine, the read-time guard, the cleanup script and
 * the tests. Field presence only: no heuristics, no LLM.
 */
export function classifyStoredVersionGrounding(payload: string | Record<string, unknown> | null | undefined): {
  grounded: boolean;
  reason?: StoredGroundingReason;
} {
  let root: Record<string, unknown> | null = null;
  if (typeof payload === "string") {
    try {
      const parsed = JSON.parse(payload) as unknown;
      if (isRecord(parsed)) root = parsed;
    } catch {
      return { grounded: false, reason: "unparseable_payload" };
    }
  } else if (isRecord(payload)) {
    root = payload;
  }
  const matrix = root && isRecord(root.matrix) ? root.matrix : null;
  if (!matrix) return { grounded: false, reason: "unparseable_payload" };

  const primarySource = isRecord(matrix.primarySource) ? matrix.primarySource : null;
  const anchor = isRecord(matrix.anchor) ? matrix.anchor : null;
  const anchorSources = anchor && Array.isArray(anchor.sources) ? anchor.sources : [];

  if (primarySource) {
    const raw = isRecord(primarySource.raw) ? primarySource.raw : {};
    const sourceType = typeof raw.sourceType === "string" ? raw.sourceType.trim().toLowerCase() : "";
    if (sourceType === "llm_prior") return { grounded: false, reason: "llm_prior_primary" };

    const label = typeof primarySource.label === "string" ? primarySource.label : null;
    const matchingRecollection =
      label !== null &&
      anchorSources.some((s) => isRecord(s) && s.label === label && s.evidenceClass === "recollection");
    if (matchingRecollection) return { grounded: false, reason: "recollection_primary" };

    const origin = primarySource.origin;
    if (origin === "recorded_reference") return { grounded: true };
    if (origin === "pool") {
      const url = typeof primarySource.url === "string" ? primarySource.url.trim() : "";
      if (url !== "") return { grounded: true };
      return { grounded: false, reason: "pool_without_url" };
    }
    return { grounded: false, reason: "unparseable_payload" };
  }

  // Pre-pinning legacy (no primarySource): synthesized fallback or no
  // anchor.sources[] entry with a non-empty sourceUrl (excluding recollection)
  // is ungrounded. externalForecast.sourceUrl alone is NOT anchor grounding;
  // provenance / stepSummaries.source are not discriminators.
  if (matrix.synthesized === true) return { grounded: false, reason: "legacy_synthesized" };
  const hasGroundedAnchorUrl = anchorSources.some(
    (s) =>
      isRecord(s) && typeof s.sourceUrl === "string" && s.sourceUrl.trim() !== "" && s.evidenceClass !== "recollection",
  );
  if (hasGroundedAnchorUrl) return { grounded: true };
  return { grounded: false, reason: "legacy_no_external_source" };
}

/** ASCII code token discriminator for error_message / UI state (D-3/D-10). */
export function isDataSourceRequiredMessage(message: string | null | undefined): boolean {
  return typeof message === "string" && message.includes(DATA_SOURCE_REQUIRED_CODE);
}

export interface AnalysisDataState {
  required: boolean;
  code: typeof DATA_SOURCE_REQUIRED_CODE | null;
  has_grounded_versions: boolean;
  latest_grounded_version_no: number | null;
  required_materials: readonly RequiredMaterialField[];
  invalidated_versions?: number;
}

/** D-10 data_state contract computed from analysis row + grounded version summary. */
export function buildAnalysisDataState(input: {
  status: string;
  errorMessage: string | null | undefined;
  hasGroundedVersions: boolean;
  latestGroundedVersionNo: number | null;
  invalidatedVersions?: number;
}): AnalysisDataState {
  const required = input.status === DATA_SOURCE_REQUIRED_CODE || isDataSourceRequiredMessage(input.errorMessage);
  return {
    required,
    code: required ? DATA_SOURCE_REQUIRED_CODE : null,
    has_grounded_versions: input.hasGroundedVersions,
    latest_grounded_version_no: input.latestGroundedVersionNo,
    required_materials: REQUIRED_MATERIAL_FIELDS,
    ...(input.invalidatedVersions !== undefined && input.invalidatedVersions > 0
      ? { invalidated_versions: input.invalidatedVersions }
      : {}),
  };
}

/** Fixed D-3 error_message prefix (<= 2000 chars; pure text, no extra prose). */
export function dataSourceRequiredErrorMessage(geography: "domestic" | "global" | string | null | undefined): string {
  const scope = geography === "domestic" ? "국내" : "국외";
  return (
    `시장 분석 자료 필요(data_source_required) — 외부 근거가 있는 시장 분석 출처가 없습니다(시장 범위: ${scope}). ` +
    "필요한 자료: 시장 범위(국내/국외), 기준연도(base_year), 기준 시장규모(base_size_b), CAGR, 출처명·URL, 시장 정의·범위 근거. " +
    "외부 참조를 등록하거나 출처를 제공한 뒤 재분석하세요."
  );
}
