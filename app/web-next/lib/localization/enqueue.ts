// Localization job enqueue helpers (ADR-0230 / design 2026-12-16-llm-output-locale
// §9.2-§9.3): eager enqueue after a source write and idempotent on-demand enqueue
// for POST /api/localization/requests. One active (queued/running) job per
// entity + target locale; completed localization is detected from current rows.
import type { Database } from "bun:sqlite";
import { submitJob, type ExecutionJobRow } from "../execution-jobs.ts";
import { defaultLocale, defaultLocaleConfig, type Locale, type LocaleConfig } from "../../i18n/config.ts";
import { manifestFor } from "./manifest.ts";
import { loadCurrentLocalizedRows, resolveEntitySourceLocale } from "./read.ts";
import { LOCALIZATION_JOB_KIND } from "./job.ts";

export interface EnqueueLocalizationArgs {
  entityType: string;
  entityId: string;
  targetLocale: Locale;
  fields?: string[] | null;
  createdBy: string;
  /** Submitter's resolved locale captured on the job payload (PR 4 convention). */
  outputLocale?: Locale;
  config?: LocaleConfig;
  /** Optional per-job token cap carried on the job payload (backfill batches). */
  tokenCap?: number;
  /** Optional batch id (script-driven localize-backfill batches). */
  batchId?: string;
}

export interface EnqueueLocalizationResult {
  job: ExecutionJobRow;
  reused: boolean;
}

/** Active locales that must be localized eagerly on a new artifact (status
 * active + eagerLocalization true, excluding the artifact's source locale). */
export function eagerLocalizationLocales(sourceLocale: string, config: LocaleConfig = defaultLocaleConfig): Locale[] {
  return config.localeEntries
    .filter((entry) => entry.status === "active" && entry.eagerLocalization && entry.code !== sourceLocale)
    .map((entry) => entry.code);
}

/** Field paths that still need a translation row for `targetLocale`:
 * source rows minus fresh rows with matching source_hash and human_edited rows. */
export function pendingLocalizationFields(
  db: Database,
  entityType: string,
  entityId: string,
  targetLocale: Locale,
  fields?: string[] | null,
  config: LocaleConfig = defaultLocaleConfig,
): string[] {
  const rows = loadCurrentLocalizedRows(db, entityType, entityId);
  const sourceLocale = resolveEntitySourceLocale(rows, config);
  if (targetLocale === sourceLocale) return [];
  const sourceRows = rows.filter((row) => row.is_source === 1 && row.locale === sourceLocale);
  const targetByPath = new Map(
    rows.filter((row) => row.locale === targetLocale).map((row) => [row.field_path, row] as const),
  );
  const selectedSet = fields && fields.length > 0 ? new Set(fields) : null;
  const pending: string[] = [];
  for (const source of sourceRows) {
    if (selectedSet && !selectedSet.has(source.field_path)) continue;
    const existing = targetByPath.get(source.field_path);
    if (existing && existing.provenance === "human_edited") continue;
    if (existing && existing.status === "fresh" && existing.source_hash === source.content_hash) continue;
    pending.push(source.field_path);
  }
  return pending.sort();
}

/** Existing queued/running localization job for the same entity + target locale. */
export function findActiveLocalizationJob(
  db: Database,
  entityType: string,
  entityId: string,
  targetLocale: string,
): ExecutionJobRow | null {
  const row = db
    .query(
      `SELECT * FROM execution_job
       WHERE kind = ? AND status IN ('queued','running')
         AND json_extract(payload_json, '$.entityType') = ?
         AND json_extract(payload_json, '$.entityId') = ?
         AND COALESCE(json_extract(payload_json, '$.targetLocale'), json_extract(payload_json, '$.target_locale')) = ?
       ORDER BY created_at ASC, id ASC LIMIT 1`,
    )
    .get(LOCALIZATION_JOB_KIND, entityType, entityId, targetLocale) as ExecutionJobRow | null;
  return row ?? null;
}

/** Enqueue one localization job idempotently: reuses an active queued/running
 * job for the same entity + target locale instead of stacking duplicates. */
export function enqueueLocalizationJob(db: Database, args: EnqueueLocalizationArgs): EnqueueLocalizationResult {
  const config = args.config ?? defaultLocaleConfig;
  if (!manifestFor(args.entityType)) {
    throw new Error(`localize_artifact: unknown entityType '${args.entityType}' (no localization manifest).`);
  }
  if (!config.isLocale(args.targetLocale)) {
    throw new Error(`localize_artifact: unsupported targetLocale '${args.targetLocale}'.`);
  }
  if (args.tokenCap !== undefined && (!Number.isInteger(args.tokenCap) || args.tokenCap <= 0)) {
    throw new Error("localize_artifact: tokenCap must be a positive integer when provided.");
  }
  const existing = findActiveLocalizationJob(db, args.entityType, args.entityId, args.targetLocale);
  if (existing) return { job: existing, reused: true };
  const fields = args.fields && args.fields.length > 0 ? [...new Set(args.fields)] : undefined;
  const job = submitJob(db, {
    kind: LOCALIZATION_JOB_KIND,
    payload: {
      entityType: args.entityType,
      entityId: args.entityId,
      targetLocale: args.targetLocale,
      ...(fields ? { fields } : {}),
      ...(args.tokenCap !== undefined ? { tokenCap: args.tokenCap } : {}),
      ...(args.batchId ? { batchId: args.batchId } : {}),
    },
    resourceClass: "llm",
    createdBy: args.createdBy,
    timeoutSec: 900,
    outputLocale: args.outputLocale ?? defaultLocale,
  });
  return { job, reused: false };
}

/** Eager localization (§9.2, Q1): after a source write, enqueue one job for
 * every other active eagerLocalization locale. Safe to call in a try/catch —
 * a failed enqueue must not fail an already committed artifact write. */
export function enqueueEagerLocalizationJobs(
  db: Database,
  args: {
    entityType: string;
    entityId: string;
    sourceLocale: string | null | undefined;
    createdBy: string;
    config?: LocaleConfig;
  },
): EnqueueLocalizationResult[] {
  const config = args.config ?? defaultLocaleConfig;
  const sourceLocale = config.isLocale(args.sourceLocale) ? (args.sourceLocale as string) : config.defaultLocale;
  const out: EnqueueLocalizationResult[] = [];
  for (const targetLocale of eagerLocalizationLocales(sourceLocale, config)) {
    out.push(
      enqueueLocalizationJob(db, {
        entityType: args.entityType,
        entityId: args.entityId,
        targetLocale,
        createdBy: args.createdBy,
        outputLocale: sourceLocale,
        config,
      }),
    );
  }
  return out;
}

/** Per-user in-memory sliding-window rate limit for POST /api/localization/requests
 * (10 requests / 60 s — the search-assist convention). */
export const LOCALIZATION_REQUEST_RATE_LIMIT_MAX = 10;
export const LOCALIZATION_REQUEST_RATE_LIMIT_WINDOW_MS = 60_000;
const rateBuckets = new Map<string, number[]>();

export function checkLocalizationRequestRateLimit(
  userId: string,
  now: number = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const existing = rateBuckets.get(userId) ?? [];
  const withinWindow = existing.filter((t) => now - t < LOCALIZATION_REQUEST_RATE_LIMIT_WINDOW_MS);
  if (withinWindow.length >= LOCALIZATION_REQUEST_RATE_LIMIT_MAX) {
    rateBuckets.set(userId, withinWindow);
    const oldest = withinWindow[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((LOCALIZATION_REQUEST_RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1_000),
    );
    return { allowed: false, retryAfterSeconds };
  }
  withinWindow.push(now);
  rateBuckets.set(userId, withinWindow);
  if (rateBuckets.size > 5_000) {
    for (const [key, stamps] of rateBuckets) {
      if (stamps.length === 0 || now - stamps[stamps.length - 1] >= LOCALIZATION_REQUEST_RATE_LIMIT_WINDOW_MS) {
        rateBuckets.delete(key);
      }
    }
  }
  return { allowed: true };
}

/** Test seam: clear rate-limit buckets. */
export function resetLocalizationRequestRateLimits(): void {
  rateBuckets.clear();
}
