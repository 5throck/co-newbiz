"use client";

import { useCallback, useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePopover } from "../lib/usePopover.ts";
import { api, type GlossaryTerm as GlossaryTermData } from "../lib/api.ts";
import { masterLocale } from "../i18n/config.ts";
import { dedupTermNames } from "../lib/labels.ts";

// Glossary tooltip — ui-spec.md §1/§3: dashed-underline term, click/hover
// popover, definition_ko + why_it_matters_ko (definition alone doesn't
// answer "so what" for a first-time reader). A <button> (not a <span>) so
// the popover is reachable and dismissible by keyboard.
//
// Definitions exist only in Korean today (glossary/*.yaml, ADR-0108 keeps
// content translation a separate decision). In a non-Korean UI the popover
// says so honestly, tags the Korean body with lang="ko" for assistive tech,
// and shows the term's localized name first instead of the old "ko (en)" order.

/** Popover body, exported for the locale render tests (ko/en notice fallback). */
export function GlossaryTermPopover({ data }: { data: GlossaryTermData }) {
  const t = useTranslations("components.glossaryTerm");
  const locale = useLocale();
  const names = dedupTermNames(data.ko, data.en);
  const inSourceLocale = locale === masterLocale;
  const enName = data.en.trim();
  const primary = inSourceLocale ? names.primary : enName || names.primary;
  const secondary = inSourceLocale
    ? names.secondary
    : names.primary && names.primary.toLowerCase() !== primary.toLowerCase()
      ? names.primary
      : null;
  return (
    <>
      <strong>
        {primary || data.ko}
        {secondary ? (
          <>
            {" ("}
            <span lang={inSourceLocale ? undefined : masterLocale}>{secondary}</span>
            {")"}
          </>
        ) : null}
      </strong>
      {!inSourceLocale && <p className="glossary-fallback-note">{t("koreanOnlyNotice")}</p>}
      <p lang={masterLocale}>{data.definition_ko}</p>
      <p className="glossary-why" lang={masterLocale}>
        {data.why_it_matters_ko}
      </p>
    </>
  );
}

export function GlossaryTerm({ term, children }: { term: string; children: React.ReactNode }) {
  const t = useTranslations("components.glossaryTerm");
  const [data, setData] = useState<GlossaryTermData | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const popoverId = useId();
  const { wrapperRef, popoverRef } = usePopover(open, () => setOpen(false));

  const load = useCallback(async () => {
    if (data || loading) return;
    setLoading(true);
    try {
      const res = await api.get<GlossaryTermData>(`/api/glossary/${encodeURIComponent(term)}`);
      setData(res.data);
    } catch {
      /* term not registered — the click still opens, showing a fallback */
    } finally {
      setLoading(false);
    }
  }, [term, data, loading]);

  return (
    <span ref={wrapperRef} className="glossary-term-wrap">
      <button
        type="button"
        className="glossary-term"
        aria-describedby={open ? popoverId : undefined}
        aria-expanded={open}
        onMouseEnter={load}
        onFocus={load}
        onClick={() => {
          load();
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        {children}
      </button>
      {open && (
        <span ref={popoverRef} role="tooltip" id={popoverId} className="glossary-popover">
          {data ? <GlossaryTermPopover data={data} /> : <span>{t("unregistered")}</span>}
        </span>
      )}
    </span>
  );
}
