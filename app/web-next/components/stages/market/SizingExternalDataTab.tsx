import { useTranslations } from "next-intl";
import { useState } from "react";

import type { SizingReportState } from "./useSizingReport.ts";
import { GeographicEvidenceTable } from "./SizingGeographicEvidence.tsx";
import { SourceDecisionTable } from "./SizingSourceDecisions.tsx";

type SourceFilter = "all" | "adopted" | "comparison" | "excluded";
type ObservationFilter = "all" | "conflict" | "reported" | "calculated";

export function SizingExternalDataTab({ ctx }: { ctx: SizingReportState }) {
  const t = useTranslations("stages.s1.sizingMarketTabs");
  const { tab, matrix } = ctx;
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [observationFilter, setObservationFilter] = useState<ObservationFilter>("all");
  if (tab !== "external") return null;
  const model = matrix.sourcedRegionalModel;
  const decisions = matrix.anchor.sourceDecisions ?? [];
  const observations = model?.geographic_observations ?? [];
  if (!model && decisions.length === 0) {
    return (
      <section aria-label={t("externalDataTitle")} className="market-section sizing-step">
        <h3 className="sizing-step-title text-[length:var(--fs-body)]">{t("externalDataTitle")}</h3>
        <p className="text-[color:var(--muted-fg)] italic text-[length:var(--fs-body)]">{t("externalDataEmpty")}</p>
      </section>
    );
  }
  const filteredDecisions =
    sourceFilter === "all" ? decisions : decisions.filter((decision) => decision.disposition === sourceFilter);
  const filteredObservations =
    observationFilter === "all"
      ? observations
      : observations.filter((observation) => {
          if (observationFilter === "conflict") return Boolean(observation.conflict_group);
          return observation.basis === observationFilter;
        });
  const sourceFilters: SourceFilter[] = ["all", "adopted", "comparison", "excluded"];
  const observationFilters: ObservationFilter[] = ["all", "conflict", "reported", "calculated"];
  return (
    <section aria-label={t("externalDataTitle")} className="market-section sizing-step">
      <h3 className="sizing-step-title text-[length:var(--fs-body)]">{t("externalDataTitle")}</h3>
      <p className="mb-3 text-[color:var(--muted-fg)] text-[length:var(--fs-body)]">{t("externalDataIntro")}</p>
      {decisions.length > 0 && (
        <>
          <h4 className="font-medium">
            {t("baseMarketSizingWithSources")} ({filteredDecisions.length}/{decisions.length})
          </h4>
          <div className="mb-2 flex flex-wrap gap-1">
            {sourceFilters.map((filter) => (
              <button
                key={filter}
                type="button"
                className={`btn-ghost btn-sm ${sourceFilter === filter ? "font-semibold underline" : ""}`}
                aria-pressed={sourceFilter === filter}
                onClick={() => setSourceFilter(filter)}
              >
                {t(`externalDataFilter.${filter}`)}
              </button>
            ))}
          </div>
          <SourceDecisionTable decisions={filteredDecisions} />
        </>
      )}
      {observations.length > 0 && (
        <div className="mt-5">
          <h4 className="font-medium">
            {t("geographicSourceEvidence")} ({filteredObservations.length}/{observations.length})
          </h4>
          <div className="mb-2 flex flex-wrap gap-1">
            {observationFilters.map((filter) => (
              <button
                key={filter}
                type="button"
                className={`btn-ghost btn-sm ${observationFilter === filter ? "font-semibold underline" : ""}`}
                aria-pressed={observationFilter === filter}
                onClick={() => setObservationFilter(filter)}
              >
                {t(`geographicFilter.${filter}`)}
              </button>
            ))}
          </div>
          <GeographicEvidenceTable matrix={matrix} observations={filteredObservations} />
        </div>
      )}
    </section>
  );
}
