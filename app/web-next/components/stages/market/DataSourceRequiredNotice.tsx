"use client";

// S1 external-grounding gate notice (design 2026-12-15-s1-data-source-required-gate-design
// D-10, DEC-20261215-06). Two modes:
//  - "empty": zero grounded versions (status=data_source_required) — replaces the
//    report entirely so no fabricated/incomplete matrix is rendered.
//  - "retained": a grounded prior version remains while the latest attempt needs
//    data — banner above the still-valid report.
// The required-materials checklist, external-reference registration form and the
// rerun action are shared by both modes. The rerun action delegates to the existing
// shared rerun path (geography confirmation popup included); no direct /rerun POST
// lives here.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { api, ApiError } from "../../../lib/api.ts";
import type { REQUIRED_MATERIAL_FIELDS } from "../../../lib/s1-grounding.ts";

type ChecklistKey =
  | "checklistScope"
  | "checklistBaseYear"
  | "checklistBaseSize"
  | "checklistCagr"
  | "checklistSourceLabel"
  | "checklistSourceUrl"
  | "checklistDefinition";

const CHECKLIST: ReadonlyArray<{ field: (typeof REQUIRED_MATERIAL_FIELDS)[number]; key: ChecklistKey }> = [
  { field: "market_scope", key: "checklistScope" },
  { field: "base_year", key: "checklistBaseYear" },
  { field: "base_size_b", key: "checklistBaseSize" },
  { field: "cagr", key: "checklistCagr" },
  { field: "source_label", key: "checklistSourceLabel" },
  { field: "source_url", key: "checklistSourceUrl" },
  { field: "market_definition_evidence", key: "checklistDefinition" },
];

type RefGeography = "" | "domestic" | "global";

interface RefForm {
  source_label: string;
  source_url: string;
  target_year: string;
  external_cagr_pct: string;
  external_size_b: string;
  market_geography: RefGeography;
  base_year: string;
  base_size_b: string;
}

export function DataSourceRequiredNotice({
  analysisId,
  industryId,
  status,
  hasGroundedVersions,
  latestGroundedVersionNo,
  geography,
  mode,
  onRerun,
  canCurate = true,
}: {
  analysisId: string;
  industryId: string;
  status: string;
  hasGroundedVersions: boolean;
  latestGroundedVersionNo: number | null;
  geography?: "domestic" | "global" | null;
  mode: "empty" | "retained";
  onRerun?: () => void;
  /** Optional actor capability gate; MarketReport passes the authenticated role. */
  canCurate?: boolean;
}) {
  const t = useTranslations("stages.s1.dataSourceRequired");
  const tcPanel = useTranslations("stages.s1.calibrationPanel");
  const ts = useTranslations("market.sizing");
  const tc = useTranslations("common");
  const [refForm, setRefForm] = useState<RefForm>(() => ({
    source_label: "",
    source_url: "",
    target_year: "2030",
    external_cagr_pct: "",
    external_size_b: "",
    market_geography: geography === "domestic" || geography === "global" ? geography : "",
    base_year: "",
    base_size_b: "",
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function saveReference() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await api.put(`/api/market-overview/industry/${encodeURIComponent(industryId)}/external-reference`, {
        source_label: refForm.source_label,
        source_url: refForm.source_url || null,
        target_year: Number(refForm.target_year),
        external_cagr_pct: refForm.external_cagr_pct ? Number(refForm.external_cagr_pct) : undefined,
        external_size_b: refForm.external_size_b ? Number(refForm.external_size_b) : null,
        market_geography: refForm.market_geography || undefined,
        base_year: refForm.base_year ? Number(refForm.base_year) : undefined,
        base_size_b: refForm.base_size_b ? Number(refForm.base_size_b) : undefined,
      });
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === "reference_incoherent") {
        setError(ts("errors.referenceIncoherent"));
      } else if (
        err instanceof ApiError &&
        (err.code === "market_geography_required" || err.code === "invalid_market_geography")
      ) {
        setError(ts("errors.marketGeographyRequired"));
      } else {
        setError(err instanceof Error ? err.message : tcPanel("failedToRecordTheExternal"));
      }
    } finally {
      setBusy(false);
    }
  }

  const canSubmitReference =
    !busy &&
    refForm.source_label.trim() !== "" &&
    refForm.market_geography !== "" &&
    refForm.target_year.trim() !== "" &&
    (refForm.external_cagr_pct.trim() !== "" ||
      refForm.base_size_b.trim() !== "" ||
      refForm.external_size_b.trim() !== "");

  const retainedVersion = latestGroundedVersionNo ?? "";

  return (
    <section
      aria-label={t("title")}
      className="market-section sizing-step"
      data-testid="data-source-required-notice"
      data-mode={mode}
      data-status={status}
      data-has-grounded-versions={hasGroundedVersions ? "true" : "false"}
      data-geography={geography ?? ""}
      data-analysis-id={analysisId}
    >
      <div role="status" aria-live="polite">
        {mode === "retained" ? (
          <h2 className="text-[length:var(--fs-body)] m-0 mb-1">{t("retainedBanner", { p1: retainedVersion })}</h2>
        ) : (
          <h2 className="text-[length:var(--fs-body)] m-0 mb-1">{t("title")}</h2>
        )}
        <p className="mt-0 mb-1 text-[length:var(--fs-caption)]">{t("body")}</p>
        <p className="mt-0 mb-2 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">{t("noVersionBumped")}</p>
      </div>

      <h3 className="text-[length:var(--fs-body)] mt-2 mb-1">{t("checklistTitle")}</h3>
      <ul className="sizing-note-list" aria-label={t("checklistTitle")}>
        {CHECKLIST.map((item) => (
          <li key={item.field}>{t(item.key)}</li>
        ))}
      </ul>

      {canCurate && (
        <>
          <h3 className="text-[length:var(--fs-body)] mt-3 mb-1">{t("registerReference")}</h3>
          <p className="mt-0 mb-1 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">{t("formHint")}</p>
          <form
            className="sizing-new-form mb-2"
            aria-label={t("registerReference")}
            data-testid="data-source-required-reference-form"
            onSubmit={(e) => {
              e.preventDefault();
              void saveReference();
            }}
          >
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{tcPanel("sourceReportNameInstitution")}</span>
                <input
                  name="source_label"
                  value={refForm.source_label}
                  onChange={(e) => setRefForm({ ...refForm, source_label: e.target.value })}
                  className="sizing-new-input"
                  style={{ width: "min(100%, 14rem)" }}
                  required
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{tcPanel("urlOptional")}</span>
                <input
                  name="source_url"
                  value={refForm.source_url}
                  onChange={(e) => setRefForm({ ...refForm, source_url: e.target.value })}
                  className="sizing-new-input"
                  style={{ width: "min(100%, 12rem)" }}
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{ts("geography.label")}</span>
                <select
                  name="market_geography"
                  aria-label={ts("geography.label")}
                  value={refForm.market_geography}
                  onChange={(e) => setRefForm({ ...refForm, market_geography: e.target.value as RefGeography })}
                  className="sizing-new-input sizing-new-input-sm"
                  required
                  data-testid="external-reference-geography"
                >
                  <option value="">{ts("geography.required")}</option>
                  <option value="domestic">{ts("geography.domestic")}</option>
                  <option value="global">{ts("geography.global")}</option>
                </select>
              </label>
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{ts("pinning.originalYear")}</span>
                <input
                  name="base_year"
                  value={refForm.base_year}
                  onChange={(e) => setRefForm({ ...refForm, base_year: e.target.value })}
                  className="sizing-new-input"
                  style={{ width: "min(100%, 5rem)" }}
                  placeholder="2026"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{ts("pinning.originalSize")}</span>
                <input
                  name="base_size_b"
                  value={refForm.base_size_b}
                  onChange={(e) => setRefForm({ ...refForm, base_size_b: e.target.value })}
                  className="sizing-new-input"
                  style={{ width: "min(100%, 7rem)" }}
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{tcPanel("targetYear")}</span>
                <input
                  name="target_year"
                  value={refForm.target_year}
                  onChange={(e) => setRefForm({ ...refForm, target_year: e.target.value })}
                  className="sizing-new-input"
                  style={{ width: "min(100%, 5rem)" }}
                  required
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{tcPanel("externalCagr")}</span>
                <input
                  name="external_cagr_pct"
                  value={refForm.external_cagr_pct}
                  onChange={(e) => setRefForm({ ...refForm, external_cagr_pct: e.target.value })}
                  className="sizing-new-input"
                  style={{ width: "min(100%, 7rem)" }}
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                <span>{tcPanel("sizeOptional")}</span>
                <input
                  name="external_size_b"
                  value={refForm.external_size_b}
                  onChange={(e) => setRefForm({ ...refForm, external_size_b: e.target.value })}
                  className="sizing-new-input"
                  style={{ width: "min(100%, 8rem)" }}
                />
              </label>
              <button type="submit" className="btn-ghost btn-sm" disabled={!canSubmitReference}>
                {busy ? tc("saving") : tc("record")}
              </button>
            </div>
          </form>
          {saved && (
            <p role="status" className="mt-0 mb-2 text-[length:var(--fs-caption)] text-[color:var(--green-fg)]">
              {t("referenceSaved")}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-0 mb-2 text-[length:var(--fs-caption)] text-[color:var(--red-fg)]">
              {error}
            </p>
          )}
          <button type="button" className="btn-primary" disabled={!onRerun} onClick={() => onRerun?.()}>
            {t("rerunAfterReference")}
          </button>
        </>
      )}
    </section>
  );
}
