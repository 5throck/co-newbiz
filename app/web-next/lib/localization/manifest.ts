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

/** S2 opportunity factors stored inline on the opportunity row (`factors_json`,
 * mutable). Only factor narrative text is listed; source kinds/ids stay as is. */
const OPPORTUNITY_FACTORS_MANIFEST: EntityManifest = {
  storage: "inline",
  narrativeFields: ["/opportunity/*", "/risk/*"],
  legacyProseFields: ["/opportunity/*", "/risk/*"],
};

/** S2 business-model sketch version (ADR-0230 / design §12 row 13).
 * Model narrative and item text may be machine-translated; ERRC action codes,
 * schema numbers and ids are never manifest fields. Deterministic fallback
 * prose is a ProseRef object and is skipped by the string-leaf walk. */
const OPPORTUNITY_SKETCH_VERSION_MANIFEST: EntityManifest = {
  narrativeFields: [
    "/canvas/*/*/text",
    "/canvas/*/*/why",
    "/errc/*/*/item",
    "/errc/*/*/why",
    "/marketEntry/*",
    "/keyRisks/*",
    "/scenarios/*/name",
    "/scenarios/*/assumption",
  ],
  legacyProseFields: [
    "/canvas/*/*/text",
    "/canvas/*/*/why",
    "/marketEntry/*",
    "/keyRisks/*",
    "/scenarios/*/name",
    "/scenarios/*/assumption",
  ],
};

/** S3 synergy consistency version (design §12 row 13). Only narrative fields
 * are listed; scores, factor codes, verdict vocabularies, source URLs and
 * citation numbers stay as stored. Deterministic step summaries and fallback
 * strings are stored as ProseRef objects and skipped by the string-leaf walk;
 * legacy stored prose is listed for the backfill and badge path. */
const SYNERGY_VERSION_MANIFEST: EntityManifest = {
  narrativeFields: [
    "/financialStrengths/*",
    "/financialWeaknesses/*",
    "/businessAssessment",
    "/marketLinkage/synergyAreas/*/area",
    "/marketLinkage/synergyAreas/*/rationale",
    "/marketLinkage/synergyAreas/*/opportunity",
    "/marketLinkage/synergyAreas/*/risk",
    "/shortList/*/reason",
    "/stepSummaries/*/summary",
    "/synergyRationale",
    "/capabilityCoverageNote",
    "/scoreAdjustment/reason",
  ],
  legacyProseFields: [
    "/financialStrengths/*",
    "/financialWeaknesses/*",
    "/businessAssessment",
    "/marketLinkage/synergyAreas/*/area",
    "/marketLinkage/synergyAreas/*/rationale",
    "/marketLinkage/synergyAreas/*/opportunity",
    "/marketLinkage/synergyAreas/*/risk",
    "/shortList/*/reason",
    "/stepSummaries/*/title",
    "/stepSummaries/*/summary",
    "/synergyRationale",
    "/capabilityCoverageNote",
    "/scoreAdjustment/reason",
  ],
};

/** S3 group/affiliate company profile version (design §12 row 13). Model
 * narrative fields only; financial figures, ratios, tags and ids stay intact. */
const COMPANY_PROFILE_VERSION_MANIFEST: EntityManifest = {
  narrativeFields: [
    "/strengths/*",
    "/weaknesses/*",
    "/businessAssessment",
    "/swot/opportunities/*",
    "/swot/threats/*",
    "/competitive/competitors/*/note",
    "/competitive/positioning",
  ],
  legacyProseFields: [
    "/strengths/*",
    "/weaknesses/*",
    "/businessAssessment",
    "/swot/opportunities/*",
    "/swot/threats/*",
    "/competitive/competitors/*/note",
    "/competitive/positioning",
    "/stepSummaries/*/summary",
    "/ragCapRecommendation/rationale",
    "/sectionConfidence/*/note",
  ],
};

/** S6 Target Universe definition stored inline on the opportunity row
 * (`target_universe_json`, mutable). Only the definition prose is narrative;
 * direction/evidence records, bounds and keys stay as stored. */
const OPPORTUNITY_TARGET_UNIVERSE_MANIFEST: EntityManifest = {
  storage: "inline",
  narrativeFields: ["/definition", "/criteria/*", "/scope", "/financial_criteria"],
  legacyProseFields: ["/definition", "/criteria/*", "/scope", "/financial_criteria"],
};

/** S7 deal-shape evaluation rows (opportunity_deal_shape_evaluation, append-only
 * superseded chain). Only the recorded rationale is narrative; shape/intent
 * vocabularies, viability flags and evidence refs stay as stored. */
const OPPORTUNITY_DEAL_SHAPE_EVALUATION_MANIFEST: EntityManifest = {
  storage: "inline",
  narrativeFields: ["/rationale"],
  legacyProseFields: ["/rationale"],
};

/** S9 industry-tailored DD checklist custom items (`project_checklist_item_custom`,
 * mutable rows). Only the model-written label and rationale are narrative;
 * domain/status/source provenance stay as stored. Human-proposed items carry
 * user data and get no generated source rows. */
const PROJECT_CHECKLIST_ITEM_CUSTOM_MANIFEST: EntityManifest = {
  storage: "inline",
  narrativeFields: ["/item_label", "/rationale"],
  legacyProseFields: ["/item_label", "/rationale"],
};

/** S6/S7 bulk evaluation draft version (ADR-0230 / design §12 row 16 follow-up).
 * The immutable draft payload is assembled by the financial rubric or the
 * technical screening draft; only the per-item narrative reason/note are
 * translated. Metrics, citations, criterion snapshots, evidence refs and ids
 * stay as stored. */
const BROWNFIELD_EVAL_DRAFT_VERSION_MANIFEST: EntityManifest = {
  narrativeFields: ["/items/*/reason", "/items/*/note"],
  legacyProseFields: ["/items/*/reason", "/items/*/note"],
};

export const LOCALIZATION_MANIFEST: Readonly<Record<string, EntityManifest>> = {
  market_sizing_version: MARKET_SIZING_VERSION_MANIFEST,
  committee_minutes: COMMITTEE_MINUTES_MANIFEST,
  opportunity_factors: OPPORTUNITY_FACTORS_MANIFEST,
  opportunity_sketch_version: OPPORTUNITY_SKETCH_VERSION_MANIFEST,
  synergy_version: SYNERGY_VERSION_MANIFEST,
  company_profile_version: COMPANY_PROFILE_VERSION_MANIFEST,
  opportunity_target_universe: OPPORTUNITY_TARGET_UNIVERSE_MANIFEST,
  opportunity_deal_shape_evaluation: OPPORTUNITY_DEAL_SHAPE_EVALUATION_MANIFEST,
  project_checklist_item_custom: PROJECT_CHECKLIST_ITEM_CUSTOM_MANIFEST,
  brownfield_eval_draft_version: BROWNFIELD_EVAL_DRAFT_VERSION_MANIFEST,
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
  if (entityType === "opportunity_factors") return "s2.opportunity_factors";
  if (entityType === "opportunity_target_universe") return "s6.universe_criteria_draft";
  if (entityType === "opportunity_deal_shape_evaluation") return null;
  if (entityType === "project_checklist_item_custom") return "s9.dd_tailor";
  if (entityType === "brownfield_eval_draft_version") return null;
  if (entityType === "opportunity_sketch_version") return "opportunity.sketch";
  if (entityType === "synergy_version") {
    if (/^\/(financialStrengths|financialWeaknesses|businessAssessment)/.test(fieldPath)) return "s3.synergy_fa";
    if (/^\/marketLinkage\/synergyAreas\//.test(fieldPath)) return "s3.synergy_synergy";
    if (/^\/shortList\//.test(fieldPath)) return "s3.synergy_ic.shortlist";
    if (/^\/stepSummaries\//.test(fieldPath)) return "s3.synergy_fa";
    return null;
  }
  if (entityType === "company_profile_version") {
    if (/^\/competitive\//.test(fieldPath)) return "company_profile.competitive";
    return "company_profile.qualitative";
  }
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
