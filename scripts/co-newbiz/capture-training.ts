// @version 1.0.0
// Parameterization helpers for manual-capture.ts: scenario + locale selection,
// configurable output/manifest paths, and locale-aware capture metadata.
// Pure functions (no browser/DB) so they are unit-testable; the capture runner
// delegates its CLI, path and metadata decisions here.
import { existsSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { getScenarioDef } from "../../app/web-next/lib/training/catalog.ts";

export type CaptureLocale = "ko" | "en" | "ja";
export type CaptureActor = "analyst" | "admin" | "anon" | "password-change";

export const CAPTURE_LOCALES: readonly CaptureLocale[] = ["ko", "en", "ja"];

export const CAPTURE_LOCALE_INTL_TAG: Record<CaptureLocale, string> = {
  ko: "ko-KR",
  en: "en-US",
  ja: "ja-JP",
};

export interface CaptureStep {
  click?: string;
  openOnly?: boolean;
  fill?: { selector: string; text: string };
  waitFor?: string;
  scrollTo?: string;
}

export interface CaptureLocaleMetadata {
  caption?: string;
  state?: string;
  page?: string;
}

export interface CaptureEntry {
  id: string;
  file: string;
  url: string;
  as: CaptureActor;
  state: string;
  waitFor?: string;
  steps?: CaptureStep[];
  crop?: string;
  highlight?: string;
  fullPage?: boolean;
  blur?: string[];
  page: string;
  caption: string;
  skip?: string;
  /** Locale metadata keyed by capture locale; overrides caption/state/page for that locale. */
  locales?: Partial<Record<CaptureLocale, CaptureLocaleMetadata>>;
}

export interface CaptureManifest {
  generated_for: string;
  locale?: string;
  viewport: { width: number; height: number };
  captures: CaptureEntry[];
}

export interface CaptureArgs {
  list: boolean;
  only: string[];
  scenario: string;
  locale: CaptureLocale;
  outDir?: string;
  manifest?: string;
  metadataOut?: string;
}

export interface CapturePaths {
  scenario: string;
  locale: CaptureLocale;
  intlTag: string;
  outDir: string;
  imagesDir: string;
  manifestPath: string;
  manifestFallback: boolean;
  metadataOut: string | null;
}

export interface ResolvedCaptureMetadata {
  caption: string;
  state: string;
  page: string;
}

export interface CaptureMetadataDocument {
  scenario: string;
  locale: CaptureLocale;
  intl_tag: string;
  manifest: string;
  generated_for: string;
  captures: Array<{
    id: string;
    file: string;
    page: string;
    caption: string;
    state: string;
    locale: CaptureLocale;
  }>;
}

function isCaptureLocale(value: string): value is CaptureLocale {
  return (CAPTURE_LOCALES as readonly string[]).includes(value);
}

export function parseCaptureArgs(argv: readonly string[]): CaptureArgs {
  const only: string[] = [];
  let scenario = "legacy";
  let locale: CaptureLocale = "ko";
  let outDir: string | undefined;
  let manifest: string | undefined;
  let metadataOut: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--only" && argv[i + 1]) {
      only.push(
        ...argv[++i]!.split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      );
    } else if (arg === "--scenario" && argv[i + 1]) {
      scenario = argv[++i]!.trim();
      if (!scenario) throw new Error("--scenario requires a non-empty scenario id");
    } else if (arg === "--locale" && argv[i + 1]) {
      const value = argv[++i]!.trim();
      if (!isCaptureLocale(value)) {
        throw new Error(`Unsupported --locale '${value}'. Supported locales: ${CAPTURE_LOCALES.join(", ")}.`);
      }
      locale = value;
    } else if (arg === "--out-dir" && argv[i + 1]) {
      outDir = argv[++i]!.trim();
    } else if (arg === "--manifest" && argv[i + 1]) {
      manifest = argv[++i]!.trim();
    } else if (arg === "--metadata-out" && argv[i + 1]) {
      metadataOut = argv[++i]!.trim();
    }
  }
  return { list: argv.includes("--list"), only, scenario, locale, outDir, manifest, metadataOut };
}

function resolvePath(repoRoot: string, target: string): string {
  return isAbsolute(target) ? resolve(target) : resolve(repoRoot, target);
}

export function resolveCapturePaths(repoRoot: string, args: CaptureArgs): CapturePaths {
  const outDir = resolvePath(repoRoot, args.outDir ?? join("docs", "wiki", args.locale));
  const scenarioManifest =
    args.scenario !== "legacy" ? join("training", "captures", `${args.scenario}.manifest.json`) : null;
  let manifestPath: string;
  let manifestFallback = false;
  if (args.manifest) {
    manifestPath = resolvePath(repoRoot, args.manifest);
  } else if (scenarioManifest && existsSync(resolve(repoRoot, scenarioManifest))) {
    manifestPath = resolve(repoRoot, scenarioManifest);
  } else if (args.locale === "ko") {
    manifestPath = resolve(repoRoot, join("docs", "wiki", "ko", "capture-manifest.json"));
  } else {
    const localeManifest = resolve(repoRoot, join("docs", "wiki", args.locale, "capture-manifest.json"));
    if (existsSync(localeManifest)) {
      manifestPath = localeManifest;
    } else {
      manifestPath = resolve(repoRoot, join("docs", "wiki", "ko", "capture-manifest.json"));
      manifestFallback = true;
    }
  }
  return {
    scenario: args.scenario,
    locale: args.locale,
    intlTag: CAPTURE_LOCALE_INTL_TAG[args.locale],
    outDir,
    imagesDir: join(outDir, "images"),
    manifestPath,
    manifestFallback,
    metadataOut: args.metadataOut ? resolvePath(repoRoot, args.metadataOut) : null,
  };
}

/** Locale-aware metadata resolution: per-locale overrides win, base fields are the fallback. */
export function resolveCaptureMetadata(entry: CaptureEntry, locale: CaptureLocale): ResolvedCaptureMetadata {
  const localized = entry.locales?.[locale];
  return {
    caption: localized?.caption ?? entry.caption,
    state: localized?.state ?? entry.state,
    page: localized?.page ?? entry.page,
  };
}

export function localStorageManifest(manifest: CaptureManifest, locale: CaptureLocale): CaptureManifest {
  return {
    ...manifest,
    locale: CAPTURE_LOCALE_INTL_TAG[locale],
    captures: manifest.captures.map((entry) => {
      const meta = resolveCaptureMetadata(entry, locale);
      return { ...entry, caption: meta.caption, state: meta.state, page: meta.page };
    }),
  };
}

export function buildCaptureMetadataDocument(opts: {
  scenario: string;
  locale: CaptureLocale;
  manifestPath: string;
  manifest: CaptureManifest;
}): CaptureMetadataDocument {
  return {
    scenario: opts.scenario,
    locale: opts.locale,
    intl_tag: CAPTURE_LOCALE_INTL_TAG[opts.locale],
    manifest: opts.manifestPath,
    generated_for: opts.manifest.generated_for,
    captures: opts.manifest.captures.map((entry) => {
      const meta = resolveCaptureMetadata(entry, opts.locale);
      return {
        id: entry.id,
        file: entry.file,
        page: meta.page,
        caption: meta.caption,
        state: meta.state,
        locale: opts.locale,
      };
    }),
  };
}

export interface ScenarioCaptureSeedPlan {
  scenarioId: string;
  track: "brownfield" | "greenfield";
  mode: "showcase" | "practice";
  checkpoint: string | null;
  idPrefix?: string;
  committeeDemo: boolean;
  ids: Record<string, string>;
  tokens: Record<string, string>;
}

/** Resolve catalog-driven seed metadata and manifest tokens for a training scenario. */
export function scenarioCaptureSeedPlan(scenarioId: string): ScenarioCaptureSeedPlan | null {
  const def = getScenarioDef(scenarioId);
  if (!def) return null;
  const prefix = def.idPrefix ?? (def.track === "brownfield" ? "demo-s1-s12" : "demo-gf");
  const tokens: Record<string, string> = {
    bfOpp: def.seed.opportunityId,
    bfProj: def.seed.projectId,
    bfTarget: `${prefix}-target-1`,
    bfCompany: def.seed.companyId,
    gfOpp: def.seed.opportunityId,
    gfProj: def.seed.projectId,
  };
  return {
    scenarioId: def.id,
    track: def.track,
    mode: def.mode,
    checkpoint: def.checkpoint,
    ...(def.idPrefix ? { idPrefix: def.idPrefix } : {}),
    committeeDemo: def.committeeDemo,
    ids: { ...def.seed },
    tokens,
  };
}

/** True when a capture ID matches the repeatable --only prefix filter. */
export function matchesOnly(id: string, only: readonly string[]): boolean {
  return only.length === 0 || only.some((p) => id.startsWith(p));
}

export function isKnownCaptureLocale(value: string): value is CaptureLocale {
  return isCaptureLocale(value);
}

export type { CaptureArgs as CaptureCliArgs };
export const captureTrainingInternals = { join, resolve };
