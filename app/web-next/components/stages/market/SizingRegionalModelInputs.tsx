import { useTranslations } from "next-intl";

import { formatPct } from "../../../lib/format.ts";
import { segmentsOf, type SizingMatrix } from "../../../lib/market-sizing.ts";

export function SizingRegionalModelInputs({ matrix }: { matrix: SizingMatrix }) {
  const t = useTranslations("stages.s1.sizingMarketTabs");
  const regionalModel = matrix.sourcedRegionalModel;
  if (!regionalModel) return null;
  const segments = segmentsOf(matrix);
  const hasMixPriors = regionalModel.regions.some((region) => region.mix_priors?.length);
  return (
    <details data-testid="sourced-regional-model" className="mt-2">
      <summary>{t("regionalModelInputs")}</summary>
      <p>{t(hasMixPriors ? "regionalMixPriorNormalization" : "regionalModelNormalization")}</p>
      {regionalModel.segment_forecast_basis && <p className="mt-1">{regionalModel.segment_forecast_basis.rationale}</p>}
      <ul className="sizing-note-list">
        {regionalModel.regions.map((region) => (
          <li key={region.code}>
            <strong>{region.label}</strong> (
            {t(region.allocation === "fixed" ? "regionalModelFixed" : "regionalModelRelative")})
            <span className="block">{region.rationale}</span>
            {[region.base_terms, region.forecast_terms].map((terms) => (
              <span className="block" key={terms[0].year}>
                {terms[0].year} ·{" "}
                {terms
                  .map((term) => {
                    const source = regionalModel.sources.find((item) => item.key === term.source_key);
                    return `${term.operation === "add" ? "+" : "−"} $${term.usd_b}B (${source?.label ?? term.source_key})`;
                  })
                  .join(" ")}
              </span>
            ))}
            {hasMixPriors &&
              (region.mix_priors?.length ? (
                <ul className="ml-4">
                  {region.mix_priors.map((prior) => {
                    const source = regionalModel.sources.find((item) => item.key === prior.source_key);
                    const segment = segments.find((item) => item.code === prior.segment_code);
                    const balanced = matrix.regions.find((item) => item.code === region.code)?.mix[prior.segment_code];
                    return (
                      <li key={prior.segment_code}>
                        {segment?.label ?? prior.segment_code} ·{" "}
                        {t(prior.basis === "derived" ? "regionalMixDerivedPrior" : "regionalMixReportedPrior", {
                          share: formatPct(prior.share_pct, { unit: "percent" }),
                          source: source?.label ?? prior.source_key,
                        })}
                        {balanced !== undefined && (
                          <> · {t("regionalMixBalancedShare", { share: formatPct(balanced, { unit: "percent" }) })}</>
                        )}
                        <span className="block text-[color:var(--muted-fg)]">{prior.rationale}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <span className="block">{t("regionalMixFallback")}</span>
              ))}
          </li>
        ))}
      </ul>
    </details>
  );
}
