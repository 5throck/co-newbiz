#!/usr/bin/env bun
// @version 1.0.0
/**
 * locale-coverage — read-only ops report for localized_content coverage
 * (ADR-0230 / design 2026-12-16-llm-output-locale §11.4).
 *
 * For each entity (or one explicit entity id) verifies that every active
 * locale in app/web-next/i18n/locales.json has exactly one current
 * (non-superseded) row for every manifest narrative field. The same
 * `checkLocaleCoverage()` function powers tests/unit/locale-coverage.test.ts.
 * Never writes.
 *
 * Usage:
 *   bun scripts/co-newbiz/locale-coverage.ts [--db-path <path>] [--entity-type market_sizing_version] [--entity-id <id>] [--json]
 *
 * Exit: 0 = every checked entity is covered; 1 = coverage issues found or error.
 */
import type { Database } from "bun:sqlite";
import { getDb } from "../../db/client.ts";
import { defaultLocaleConfig, type LocaleConfig } from "../../app/web-next/i18n/config.ts";
import {
  checkEntityTypeCoverage,
  checkLocaleCoverage,
  type LocaleCoverageEntityResult,
} from "../../app/web-next/lib/localization/coverage.ts";

export const SCRIPT_VERSION = "1.0.0";

export interface LocaleCoverageReport {
  script: "locale-coverage";
  script_version: string;
  entityType: string;
  activeLocales: string[];
  checked: number;
  ok: boolean;
  entities: LocaleCoverageEntityResult[];
}

export function buildLocaleCoverageReport(
  db: Database,
  opts: { entityType?: string; entityId?: string; config?: LocaleConfig } = {},
): LocaleCoverageReport {
  const entityType = opts.entityType ?? "market_sizing_version";
  const config = opts.config ?? defaultLocaleConfig;
  const activeLocales = config.localeEntries.filter((e) => e.status === "active").map((e) => e.code);
  const entities = opts.entityId
    ? [checkLocaleCoverage(db, { entityType, entityId: opts.entityId, config })]
    : checkEntityTypeCoverage(db, entityType, config);
  return {
    script: "locale-coverage",
    script_version: SCRIPT_VERSION,
    entityType,
    activeLocales,
    checked: entities.length,
    ok: entities.every((e) => e.ok),
    entities,
  };
}

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    const dbPath = argValue(args, "--db-path");
    const entityType = argValue(args, "--entity-type");
    const entityId = argValue(args, "--entity-id");
    const json = args.includes("--json");
    const db = getDb(dbPath) as Database;
    const report = buildLocaleCoverageReport(db, { entityType, entityId });
    if (json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      const status = report.ok ? "PASS" : "FAIL";
      console.log(
        `locale-coverage ${status}: ${report.checked} ${report.entityType} entity(ies), ` +
          `active locales [${report.activeLocales.join(",")}]`,
      );
      for (const entity of report.entities) {
        if (entity.ok) continue;
        const summary = entity.issues
          .slice(0, 5)
          .map((issue) => `${issue.locale}${issue.fieldPath}(${issue.code})`)
          .join(", ");
        console.log(`  ${entity.entityId}: ${entity.issues.length} issue(s)${summary ? ` — ${summary}` : ""}`);
      }
    }
    process.exit(report.ok ? 0 : 1);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
