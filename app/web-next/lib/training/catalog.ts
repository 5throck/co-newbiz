// Training scenario catalog: two showcase scenarios (bf-s1-s12, gf-s1-s12) and
// four practice checkpoint scenarios (bf/gf-practice-s4, bf/gf-practice-s11).
// Practice runs use scenario-prefixed deal IDs and numbered per-learner accounts;
// per-learner deal copies are a documented gap (single deal copy shared per run).
import { canonicalJson, sha256Hex } from "../gate-canonical.ts";
// Scenario definitions (including ko/en/ja catalog prose) live in a data file so
// the source-code Korean-literal baseline does not grow (i18n-lint, ADR-0230).
import scenarioData from "./scenarios.json";
import type { PlannedAccount, TrainingScenarioDef, TrainingScenarioPublic } from "./types.ts";

const SCENARIOS: readonly TrainingScenarioDef[] = scenarioData as readonly TrainingScenarioDef[];

export interface TrainingScenarioCatalogEntry extends TrainingScenarioDef {
  manifest_hash: string;
}

function manifestHash(def: TrainingScenarioDef): string {
  return sha256Hex(
    canonicalJson({
      id: def.id,
      version: def.version,
      track: def.track,
      mode: def.mode,
      checkpoint: def.checkpoint,
      modules: def.modules,
      idPrefix: def.idPrefix ?? null,
      seed: def.seed,
      expectedGates: def.expectedGates,
      committeeDemo: def.committeeDemo,
    }),
  );
}

export function listScenarioDefs(): TrainingScenarioCatalogEntry[] {
  return SCENARIOS.map((def) => ({ ...def, manifest_hash: manifestHash(def) }));
}

export function getScenarioDef(scenarioId: string): TrainingScenarioCatalogEntry | null {
  const def = SCENARIOS.find((s) => s.id === scenarioId);
  return def ? { ...def, manifest_hash: manifestHash(def) } : null;
}

export function scenarioPublic(def: TrainingScenarioCatalogEntry): TrainingScenarioPublic {
  return {
    id: def.id,
    version: def.version,
    title: def.title,
    description: def.description,
    track: def.track,
    mode: def.mode,
    checkpoint: def.checkpoint,
    modules: def.modules,
    ledgerModuleId: def.ledgerModuleId,
    seed: def.seed,
    expectedGates: def.expectedGates,
    committeeDemo: def.committeeDemo,
    manifest_hash: def.manifest_hash,
  };
}

export interface LearnerPersona {
  key: string;
  role: "analyst" | "viewer";
  projectRole: "lead" | "member";
  humanRole?: "entity-ic-reviewer" | "group-ic-reviewer";
  label: string;
}

export const LEARNER_PERSONAS: readonly LearnerPersona[] = [
  { key: "lead", role: "analyst", projectRole: "lead", label: "Lead" },
  { key: "analyst", role: "analyst", projectRole: "member", label: "Analyst" },
  { key: "viewer", role: "viewer", projectRole: "member", label: "Viewer" },
  {
    key: "entity-reviewer",
    role: "analyst",
    projectRole: "member",
    humanRole: "entity-ic-reviewer",
    label: "Entity Reviewer",
  },
  {
    key: "group-reviewer",
    role: "analyst",
    projectRole: "member",
    humanRole: "group-ic-reviewer",
    label: "Group Reviewer",
  },
];

/** Legacy system-fixture accounts created/used by the existing proven seeds (pragmatic fixed-ID approach). */
export const LEGACY_FIXTURE_USER_IDS = [
  "demo-seed",
  "demo-entity-reviewer",
  "demo-group-reviewer",
  "demo-admin",
] as const;

export function legacyFixtureSet(): ReadonlySet<string> {
  return new Set(LEGACY_FIXTURE_USER_IDS);
}

/**
 * Planned accounts: 5 learner personas per learner + training admin + 4 seed
 * fixture accounts. Showcase uses one unsuffixed persona set; practice runs
 * create numbered sets (01..learners) with distinct credentials.
 */
export function plannedAccounts(def: TrainingScenarioCatalogEntry, learners = 1): PlannedAccount[] {
  const out: PlannedAccount[] = [];
  if (def.mode === "practice") {
    for (let nn = 1; nn <= learners; nn++) {
      const suffix = String(nn).padStart(2, "0");
      for (const p of LEARNER_PERSONAS) {
        out.push({
          user_id: `trn-${def.id}-${p.key}-${suffix}`,
          persona_key: p.key,
          account_kind: "learner",
          role: p.role,
          learner_no: nn,
          display_name: `Training ${def.id} ${p.label} (${suffix})`,
          project_role: p.projectRole,
          ...(p.humanRole ? { human_role: p.humanRole } : {}),
        });
      }
    }
  } else {
    for (const p of LEARNER_PERSONAS) {
      out.push({
        user_id: `trn-${def.id}-${p.key}`,
        persona_key: p.key,
        account_kind: "learner",
        role: p.role,
        learner_no: null,
        display_name: `Training ${def.id} ${p.label}`,
        project_role: p.projectRole,
        ...(p.humanRole ? { human_role: p.humanRole } : {}),
      });
    }
  }
  out.push({
    user_id: `trn-${def.id}-admin`,
    persona_key: "admin",
    account_kind: "admin",
    role: "admin",
    learner_no: null,
    display_name: `Training ${def.id} Admin`,
  });
  // Existing seed fixtures (disabled, no-login) — recorded as training-owned
  // system fixtures so collisions and removal are decided without prefix scans.
  for (const [userId, personaKey, role, projectRole, humanRole] of [
    ["demo-seed", "seed-maker", "analyst", "lead", undefined],
    ["demo-entity-reviewer", "seed-entity-reviewer", "analyst", "member", "entity-ic-reviewer"],
    ["demo-group-reviewer", "seed-group-reviewer", "analyst", "member", "group-ic-reviewer"],
    ["demo-admin", "seed-admin", "admin", undefined, undefined],
  ] as const) {
    out.push({
      user_id: userId,
      persona_key: personaKey,
      account_kind: "system_fixture",
      role,
      learner_no: null,
      display_name: `${userId} (training fixture, no login)`,
      ...(projectRole ? { project_role: projectRole } : {}),
      ...(humanRole ? { human_role: humanRole } : {}),
      legacy_fixture: true,
    });
  }
  return out;
}

const TRAINING_SUPPORTED_LOCALES: ReadonlySet<string> = new Set(["ko", "en", "ja"]);

export function isTrainingLocaleSupported(value: string): boolean {
  return TRAINING_SUPPORTED_LOCALES.has(value);
}

export function defaultLocaleFor(def: TrainingScenarioDef): string {
  void def;
  return "ko";
}
