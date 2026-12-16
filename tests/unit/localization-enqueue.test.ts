// Eager localization enqueue (ADR-0230 / design §9.2 Q1, §11.4, §12 row 8):
// after a source write one localize_artifact job is enqueued per other active
// eagerLocalization locale, idempotently; preview/non-eager locales are not
// eagerly localized; pending-field computation skips fresh and human_edited.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createLocaleConfig, type LocaleRegistry } from "../../app/web-next/i18n/config.ts";
import { localizationMemoryDb, seedVersionSourceRows, insertLocalizedRow } from "./helpers/localization-db.ts";
import {
  eagerLocalizationLocales,
  enqueueEagerLocalizationJobs,
  enqueueLocalizationJob,
  findActiveLocalizationJob,
  pendingLocalizationFields,
} from "../../app/web-next/lib/localization/enqueue.ts";

describe("eager localization jobs", () => {
  test("enqueues one localize_artifact job for each other active eager locale and is idempotent", () => {
    const db = localizationMemoryDb();
    const { entityId } = seedVersionSourceRows(db);
    const jobs = enqueueEagerLocalizationJobs(db, {
      entityType: "market_sizing_version",
      entityId,
      sourceLocale: "ko",
      createdBy: "market-sizing-pipeline",
    });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.reused).toBe(false);
    const row = db.query("SELECT * FROM execution_job WHERE id = ?").get(jobs[0]!.job.id) as {
      kind: string;
      resource_class: string;
      payload_json: string;
      timeout_sec: number;
      created_by: string;
    };
    expect(row.kind).toBe("localize_artifact");
    expect(row.resource_class).toBe("llm");
    expect(row.timeout_sec).toBe(900);
    expect(row.created_by).toBe("market-sizing-pipeline");
    const payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    expect(payload).toEqual({
      entityType: "market_sizing_version",
      entityId,
      targetLocale: "en",
      outputLocale: "ko",
    });
    const again = enqueueEagerLocalizationJobs(db, {
      entityType: "market_sizing_version",
      entityId,
      sourceLocale: "ko",
      createdBy: "market-sizing-pipeline",
    });
    expect(again).toHaveLength(1);
    expect(again[0]!.reused).toBe(true);
    expect(again[0]!.job.id).toBe(jobs[0]!.job.id);
    expect(
      (db.query("SELECT COUNT(*) AS n FROM execution_job WHERE kind = 'localize_artifact'").get() as { n: number }).n,
    ).toBe(1);
    expect(findActiveLocalizationJob(db, "market_sizing_version", entityId, "en")?.id).toBe(jobs[0]!.job.id);
  });

  test("source locale en enqueues ko; a preview/eager=false locale is not eagerly localized (§11.4)", () => {
    expect(eagerLocalizationLocales("en")).toEqual(["ko"]);
    const base = JSON.parse(
      readFileSync(join(import.meta.dirname, "../../app/web-next/i18n/locales.json"), "utf8"),
    ) as LocaleRegistry;
    const jaEntry = {
      code: "ja",
      status: "preview" as const,
      intlTag: "ja-JP",
      direction: "ltr" as const,
      endonym: "日本語",
      englishName: "Japanese",
      llmLanguageName: "Japanese",
      fallback: ["en", "ko"],
      eagerLocalization: false,
    };
    const previewConfig = createLocaleConfig({ ...base, locales: [...base.locales, jaEntry] });
    expect(eagerLocalizationLocales("ko", previewConfig)).toEqual(["en"]);
    const activeConfig = createLocaleConfig({
      ...base,
      locales: [...base.locales, { ...jaEntry, status: "active", eagerLocalization: true }],
    });
    expect(eagerLocalizationLocales("ko", activeConfig)).toEqual(["en", "ja"]);
    const db = localizationMemoryDb();
    const { entityId } = seedVersionSourceRows(db);
    const jobs = enqueueEagerLocalizationJobs(db, {
      entityType: "market_sizing_version",
      entityId,
      sourceLocale: "ko",
      createdBy: "test",
      config: activeConfig,
    });
    expect(jobs.map((j) => JSON.parse(j.job.payload_json).targetLocale)).toEqual(["en", "ja"]);
  });

  test("pendingLocalizationFields skips fresh matching rows and human_edited rows", () => {
    const db = localizationMemoryDb();
    const { entityId } = seedVersionSourceRows(db);
    const sourceRows = db
      .query(
        "SELECT field_path, content_hash FROM localized_content WHERE entity_id = ? AND locale = 'ko' AND is_source = 1 ORDER BY field_path",
      )
      .all(entityId) as Array<{ field_path: string; content_hash: string }>;
    expect(sourceRows.length).toBeGreaterThan(1);
    const [freshPath, humanPath] = [sourceRows[0]!.field_path, sourceRows[1]!.field_path];
    insertLocalizedRow(db, {
      entityId,
      fieldPath: freshPath,
      locale: "en",
      content: "Fresh translation",
      status: "fresh",
      sourceHash: sourceRows[0]!.content_hash,
    });
    insertLocalizedRow(db, {
      entityId,
      fieldPath: humanPath,
      locale: "en",
      content: "Human edit",
      provenance: "human_edited",
      status: "fresh",
      sourceHash: "stale-source-hash",
    });
    const pending = pendingLocalizationFields(db, "market_sizing_version", entityId, "en");
    expect(pending).not.toContain(freshPath);
    expect(pending).not.toContain(humanPath);
    expect(pending.length).toBe(sourceRows.length - 2);
    expect(pendingLocalizationFields(db, "market_sizing_version", entityId, "ko")).toEqual([]);
    expect(() =>
      enqueueLocalizationJob(db, {
        entityType: "unknown_entity",
        entityId,
        targetLocale: "en",
        createdBy: "test",
      }),
    ).toThrow(/unknown entityType/);
  });
});
