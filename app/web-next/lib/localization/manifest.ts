// Localization field manifest (ADR-0230 / design 2026-12-16-llm-output-locale
// §7.3). Declares, per entity_type, the RFC 6901 JSON-Pointer patterns of the
// narrative fields that are stored per locale in `localized_content`.
//
// Rules (design §7.3 / §8): only narrative text is listed. Numbers, enum/code
// values, ids, URLs, citation tags and verbatim evidence quotes are never in a
// manifest. Deterministic code-built text is not narrative either — it is
// stored as a ProseRef (`{ code, params }`) and rendered from catalogs.
//
// `legacyProseFields` lists the deterministic prose paths carried by versions
// stored before PR 7 (still rendered as stored at read time). PR 10's backfill
// uses those patterns to machine-translate old versions; PR 7 only declares
// them so the manifest is ready.
//
// Because versions are immutable, array indices in a stored version are stable;
// wildcard `*` patterns resolve once per element and return the concrete index.

export interface EntityManifest {
  /** Narrative paths (JSON Pointer patterns; `*` matches one array index/key). */
  readonly narrativeFields: readonly string[];
  /** Deterministic prose paths found in legacy (pre-PR-7) payloads. */
  readonly legacyProseFields: readonly string[];
  /** Where the artifact is stored. Version-table entities (`market_sizing_version`)
   * back the localization backfill script; `inline` entities live inside
   * another row (committee minutes in process_run.meta_json) and are written by
   * their own write path. Default: version_table. */
  readonly storage?: "version_table" | "inline";
}

export interface LocalizedField {
  /** Concrete RFC 6901 JSON Pointer into the entity payload. */
  path: string;
  text: string;
}

export interface LegacyProseField extends LocalizedField {
  fieldKind: "legacy_prose";
}

const MARKET_SIZING_VERSION_MANIFEST: EntityManifest = {
  narrativeFields: [
    "/stepSummaries/*/summary",
    "/matrix/chainDirection/note",
    "/matrix/chainDirection/relatedIndustries/*/note",
    "/matrix/competitive/structure",
    "/matrix/competitive/players/*/note",
    "/matrix/competitive/players/*/note/params/note",
    "/matrix/competitive/players/*/attributes/*/value",
    "/matrix/qualitative/opportunityFactors/*",
    "/matrix/qualitative/riskFactors/*",
    "/matrix/limitations/*",
    "/matrix/externalForecast/gapAnalysis",
    "/matrix/externalForecast/newDrivers/*",
    "/matrix/crossValidation/*/claim",
    "/matrix/crossValidation/*/evidence",
    "/matrix/verificationLedger/*/claim",
    "/matrix/verificationLedger/*/note",
    "/matrix/killCriteriaProposals/*/name",
    "/matrix/killCriteriaProposals/*/thresholdText",
    "/matrix/killCriteriaProposals/*/rationale",
    "/matrix/demandPipeline/*/status",
    "/matrix/regulatoryComparison/*/status",
    "/matrix/regions/*/adjustment/params/modelSentence",
  ],
  legacyProseFields: [
    "/matrix/consistency/tolerance",
    "/matrix/externalForecast/note",
    "/matrix/externalForecast/gapAnalysis",
    "/matrix/chainGrade/note",
    "/matrix/ragCapRecommendation/rationale",
    "/matrix/sectionConfidence/*/section",
    "/matrix/sectionConfidence/*/note",
    "/matrix/competitive/structure",
    "/matrix/competitive/players/*/note",
    "/matrix/chainDirection/note",
    "/matrix/chainDirection/relatedIndustries/*/note",
    "/matrix/limitations/*",
    "/matrix/qualitative/opportunityFactors/*",
    "/matrix/qualitative/riskFactors/*",
    "/matrix/regions/*/adjustment",
    "/matrix/anchor/sources/*/note",
    "/matrix/anchor/sources/*/note/*",
    "/matrix/anchor/sources/*/methodology",
    "/matrix/sourcePinning/degradation/detail",
    "/stepSummaries/*/pendingInputs/*",
    "/matrix/crossValidation/*/claim",
    "/matrix/crossValidation/*/evidence",
    "/matrix/verificationLedger/*/claim",
    "/matrix/verificationLedger/*/note",
    "/matrix/killCriteriaProposals/*/name",
    "/matrix/killCriteriaProposals/*/thresholdText",
    "/matrix/killCriteriaProposals/*/rationale",
    "/matrix/demandPipeline/*/status",
    "/matrix/regulatoryComparison/*/status",
  ],
};

/**
 * Committee minutes (ADR-0230 / design 2026-12-16-llm-output-locale §12 row
 * 12). The stored artifact is process_run.meta_json (agenda + minutes_draft),
 * projected at write/read time to `{ meta: { outputLocale }, agenda,
 * minutesDraft }`. Only model-written narrative is listed — deterministic
 * labels are ProseRef codes / catalog lookups, verbatim quotes, vote reasons,
 * consensus proposals, seat names, ids and enums are never manifest fields.
 */
const COMMITTEE_MINUTES_MANIFEST: EntityManifest = {
  storage: "inline",
  narrativeFields: [
    "/agenda/*/title",
    "/minutesDraft/json/discussion/*/exchanges/*/summary",
    "/minutesDraft/json/discussion/*/resolution_note",
    "/minutesDraft/json/agreements/*/text",
    "/minutesDraft/json/open_questions/*/text",
    "/minutesDraft/json/open_questions/*/owner_role",
    "/minutesDraft/json/action_items/*/text",
    "/minutesDraft/json/action_items/*/owner_role",
    "/minutesDraft/json/issues/*/title",
    "/minutesDraft/json/open_items/*/text",
  ],
  legacyProseFields: [
    "/agenda/*/title",
    "/minutesDraft/json/discussion/*/exchanges/*/summary",
    "/minutesDraft/json/discussion/*/resolution_note",
    "/minutesDraft/json/agreements/*/text",
    "/minutesDraft/json/open_questions/*/text",
    "/minutesDraft/json/open_questions/*/owner_role",
    "/minutesDraft/json/action_items/*/text",
    "/minutesDraft/json/action_items/*/owner_role",
    "/minutesDraft/json/issues/*/title",
    "/minutesDraft/json/open_items/*/text",
  ],
};

export const LOCALIZATION_MANIFEST: Readonly<Record<string, EntityManifest>> = {
  market_sizing_version: MARKET_SIZING_VERSION_MANIFEST,
  committee_minutes: COMMITTEE_MINUTES_MANIFEST,
};

/** Alias for consumers that read the manifest as a map. */
export const MANIFEST = LOCALIZATION_MANIFEST;

export function manifestFor(entityType: string): EntityManifest | undefined {
  return LOCALIZATION_MANIFEST[entityType];
}

function unescapePointerToken(token: string): string {
  return token.replace(/~1/g, "/").replace(/~0/g, "~");
}

function escapePointerToken(token: string): string {
  return token.replace(/~/g, "~0").replace(/\//g, "~1");
}

function parsePattern(pattern: string): string[] {
  if (pattern === "") return [];
  if (!pattern.startsWith("/")) throw new Error(`manifest: JSON Pointer pattern must start with '/': ${pattern}`);
  return pattern.slice(1).split("/").map(unescapePointerToken);
}

/** Collect every string reachable by a pointer pattern. `*` matches one array
 * index (or object key). Only string leaves are returned — a path landing on an
 * object/array (for example a ProseRef stored where legacy prose used to be)
 * yields nothing, so deterministic codes are never treated as narrative. */
function collectPattern(
  value: unknown,
  tokens: string[],
  depth: number,
  basePath: string,
  out: Map<string, string>,
): void {
  if (depth === tokens.length) {
    if (typeof value === "string" && value.trim() !== "") {
      if (!out.has(basePath)) out.set(basePath, value);
    }
    return;
  }
  const token = tokens[depth];
  if (Array.isArray(value)) {
    if (token === "*") {
      value.forEach((item, i) => {
        collectPattern(item, tokens, depth + 1, `${basePath}/${i}`, out);
      });
      return;
    }
    const idx = /^\d+$/.test(token) ? Number(token) : -1;
    if (idx >= 0 && idx < value.length) {
      collectPattern(value[idx], tokens, depth + 1, `${basePath}/${idx}`, out);
    }
    return;
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    if (token === "*") {
      for (const [key, child] of Object.entries(record)) {
        collectPattern(child, tokens, depth + 1, `${basePath}/${escapePointerToken(key)}`, out);
      }
      return;
    }
    if (Object.hasOwn(record, token)) {
      collectPattern(record[token], tokens, depth + 1, `${basePath}/${escapePointerToken(token)}`, out);
    }
  }
}

function extractByPatterns(payload: unknown, patterns: readonly string[]): LocalizedField[] {
  const out = new Map<string, string>();
  for (const pattern of patterns) {
    collectPattern(payload, parsePattern(pattern), 0, "", out);
  }
  return [...out.entries()].map(([path, text]) => ({ path, text }));
}

/** Extract `{ path, text }` pairs for the manifest's narrative fields.
 * Objects/arrays and empty strings are skipped; deterministic ProseRef objects
 * never match because a ProseRef is not a string leaf. */
export function localizedFields(entityType: string, payload: unknown): LocalizedField[] {
  const manifest = manifestFor(entityType);
  if (!manifest) return [];
  return extractByPatterns(payload, manifest.narrativeFields);
}

/** Extract legacy deterministic prose paths from a pre-PR-7 payload (for the
 * PR-10 localization backfill). Never used to write source rows for new runs. */
export function legacyProseFields(entityType: string, payload: unknown): LegacyProseField[] {
  const manifest = manifestFor(entityType);
  if (!manifest) return [];
  return extractByPatterns(payload, manifest.legacyProseFields).map((field) => ({
    ...field,
    fieldKind: "legacy_prose" as const,
  }));
}

/** Registry prompt key that produced a manifest field, where one prompt is
 * unambiguously responsible (written as `localized_content.prompt_key`). */
export function promptKeyForField(entityType: string, fieldPath: string): string | null {
  if (entityType === "committee_minutes") {
    if (/^\/agenda\//.test(fieldPath)) return "committee.agenda";
    if (/^\/minutesDraft\/json\/(issues|open_items)\//.test(fieldPath)) return "committee.minutes_turns";
    return "committee.minutes";
  }
  if (entityType !== "market_sizing_version") return null;
  if (/^\/stepSummaries\/\d+\/summary$/.test(fieldPath)) return "s1.sizing_summarize";
  if (/^\/matrix\/crossValidation\//.test(fieldPath) || /^\/matrix\/verificationLedger\//.test(fieldPath)) {
    return "s1.sizing_ask_json.cross_validation";
  }
  if (/^\/matrix\/killCriteriaProposals\//.test(fieldPath)) return "s1.sizing_ask_json.kill_criteria";
  if (/^\/matrix\/externalForecast\/(gapAnalysis|newDrivers\/)/.test(fieldPath)) {
    return "s1.sizing_ask_json.gap_analysis";
  }
  if (/^\/matrix\/limitations\//.test(fieldPath)) return "s1.sizing_ask_json.limitations";
  if (/^\/matrix\/demandPipeline\//.test(fieldPath)) return "s1.sizing_ask_json.demand_pipeline";
  if (/^\/matrix\/regulatoryComparison\//.test(fieldPath)) return "s1.sizing_ask_json.regulatory_comparison";
  if (/^\/matrix\/chainDirection\//.test(fieldPath)) return "s1.sizing_ask_json.value_chain_position";
  if (/^\/matrix\/competitive\//.test(fieldPath)) return "s1.sizing_ask_json.competitive_structure";
  if (/^\/matrix\/qualitative\//.test(fieldPath)) return "s1.sizing_ask_json.qualitative_analysis";
  if (/^\/matrix\/regions\/\d+\/adjustment\/params\/modelSentence$/.test(fieldPath)) return null;
  return null;
}
