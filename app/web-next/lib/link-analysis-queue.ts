// Linked-industry queue selection and payload helpers (design
// 2026-12-15-s1-new-analysis-geography-value-chain-design D-1..D-12).
// Pure, React-free module — unit tested by tests/unit/link-analysis-queue.test.ts.
import { KO_DATA } from "./ko-data-values.ts";

export const LINKED_RELATIONS = [
  KO_DATA.relationDown,
  KO_DATA.relationDown2,
  KO_DATA.relationUp,
  KO_DATA.relationUp2,
] as const;
export type LinkedRelation = (typeof LINKED_RELATIONS)[number];

/** Red-team guardrail — the waiting-queue cap for newly queued non-locked candidates. */
export const MAX_QUEUE_SELECTIONS = 5;

export type MarketGeographyValue = "domestic" | "global";
export type LinkModalStep = "geography" | "candidates";

export function isQueueableRelation(r: string): r is LinkedRelation {
  return (LINKED_RELATIONS as readonly string[]).includes(r);
}

/**
 * New analysis (rerunAnalysisId === null) never uses the geography step — the
 * form already confirmed the geography and the modal opens at "candidates".
 * Re-analysis opens at "geography" only for a legacy row (storedGeography null).
 */
export function initialLinkModalStep(
  rerunAnalysisId: string | null,
  storedGeography: MarketGeographyValue | null,
): LinkModalStep {
  if (rerunAnalysisId !== null && storedGeography === null) return "geography";
  return "candidates";
}

/** New-analysis form submit gate: name required + geography selected. */
export function canSubmitNewAnalysisForm(name: string, geography: "" | MarketGeographyValue): boolean {
  return name.trim().length > 0 && geography !== "";
}

/** Legacy rerun geography step "다음" gate. */
export function canProceedFromGeographyStep(geo: "" | MarketGeographyValue): boolean {
  return geo !== "";
}

export interface QueueCandidate {
  name_ko: string;
  locked: boolean;
  relation: string;
}

/**
 * Names selected in this submission that actually get newly queued, in
 * candidate-list order: non-locked, not the primary, and whitelisted relation.
 * Locked candidates are preselected in `selected` but never consume the cap (Q-3).
 */
export function queueableLinkedNames(
  selected: ReadonlySet<string>,
  candidates: ReadonlyArray<QueueCandidate>,
  primaryName: string,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (seen.has(c.name_ko)) continue;
    if (!selected.has(c.name_ko)) continue;
    if (c.locked || c.name_ko === primaryName || !isQueueableRelation(c.relation)) continue;
    seen.add(c.name_ko);
    out.push(c.name_ko);
  }
  return out;
}

/**
 * Toggle permission: deselecting an already selected item is always allowed;
 * a locked candidate is pinned (selection and deselection both refused); a new
 * item is allowed only while the queueable count is below MAX_QUEUE_SELECTIONS.
 */
export function canToggleQueueSelection(
  selected: ReadonlySet<string>,
  candidates: ReadonlyArray<QueueCandidate>,
  primaryName: string,
  name: string,
): boolean {
  const candidate = candidates.find((c) => c.name_ko === name);
  if (!candidate) return false;
  if (candidate.locked) return false;
  if (selected.has(name)) return true;
  if (name === primaryName || !isQueueableRelation(candidate.relation)) return false;
  return queueableLinkedNames(selected, candidates, primaryName).length < MAX_QUEUE_SELECTIONS;
}

export interface LinkedQueuePayload {
  name_ko: string;
  after_analysis_id: string;
  linked_relation: LinkedRelation;
  market_geography: MarketGeographyValue;
}

/** Payloads for POST /api/market-overview/analyses — candidate-list order, same geography. */
export function buildLinkedQueuePayloads(input: {
  primaryName: string;
  anchorAnalysisId: string;
  marketGeography: MarketGeographyValue;
  candidates: ReadonlyArray<QueueCandidate>;
  selected: ReadonlySet<string>;
}): LinkedQueuePayload[] {
  const names = new Set(queueableLinkedNames(input.selected, input.candidates, input.primaryName));
  const out: LinkedQueuePayload[] = [];
  const seen = new Set<string>();
  for (const c of input.candidates) {
    if (seen.has(c.name_ko) || !names.has(c.name_ko)) continue;
    if (!isQueueableRelation(c.relation)) continue;
    seen.add(c.name_ko);
    out.push({
      name_ko: c.name_ko,
      after_analysis_id: input.anchorAnalysisId,
      linked_relation: c.relation,
      market_geography: input.marketGeography,
    });
  }
  return out;
}
