import { createHash } from "node:crypto";

import type { SourceFetchResult } from "./source-fetch.ts";

const PUBLISHER = "MarketsandMarkets";
const EDITION = "TC8139";
const HOST = "www.marketsandmarkets.com";
const ROOT_PATH = "/Market-Reports/operational-technology-ot-security-market-18524133.html";
const GEO_PATH = "/Market-Reports/geography/operational-technology-ot-security-market";
const BUDGET_MS = 18_000;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_PAGES = 24;
const CONCURRENCY = 6;
const PILOT_REGIONS = ["Asia-Pacific", "North-America", "Europe", "Latin-America"];
const PILOT_COUNTRIES = [
  "China",
  "India",
  "Japan",
  "Canada",
  "us",
  "Brazil",
  "Mexico",
  "uae",
  "South-Africa",
  "germany",
  "UK",
  "France",
  "italy",
];

type Coverage =
  | "evidence_found"
  | "listed_only"
  | "no_public_evidence"
  | "unavailable"
  | "edition_unconfirmed"
  | "not_fetched";

interface PageLocator {
  key: string;
  url: string;
  level: "world" | "region" | "country";
  geography: string;
}

interface PublicTableEvidence {
  locator: string;
  header: string;
  rows: string[];
  truncated: boolean;
}

export interface PublisherPageEvidence {
  geography: string;
  level: PageLocator["level"];
  url: string;
  basis: "pilot" | "submitted" | "publisher_link";
  status: Coverage;
  title?: string;
  reason?: string;
  fetched_at?: string;
  evidence_digest?: string;
  overview_excerpts: string[];
  tables: PublicTableEvidence[];
  listed_tables: string[];
  possible_conflicts?: { overview: string; table: string; basis: "same_unit" | "table_unit_unconfirmed" }[];
}

export interface PublisherSeriesEvidence {
  publisher: string;
  edition: string;
  status: "review_required" | "partial";
  search_method: "pilot_scope_and_publisher_links";
  page_budget: number;
  limits_hit: ("page_budget" | "time_budget")[];
  pages: PublisherPageEvidence[];
}

function locator(value: string): PageLocator | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !["marketsandmarkets.com", HOST].includes(url.hostname.toLowerCase()) ||
      url.username ||
      url.password ||
      url.port
    )
      return null;
    const path = url.pathname.replace(/\/$/, "");
    if (path.toLowerCase() === ROOT_PATH.toLowerCase())
      return {
        key: "world",
        url: `https://${HOST}${ROOT_PATH}`,
        level: "world",
        geography: "World",
      };
    const prefix = `${GEO_PATH}/`;
    if (!path.toLowerCase().startsWith(prefix.toLowerCase())) return null;
    const slug = path.slice(prefix.length);
    if (!/^[a-z][a-z-]{1,35}$/i.test(slug)) return null;
    const geography = slug.toLowerCase();
    return {
      key: geography,
      url: `https://${HOST}${prefix}${slug}`,
      level: /^(asia-pacific|north-america|europe|latin-america|middle-east-and-africa)$/.test(geography)
        ? "region"
        : "country",
      geography: slug.replace(/-/g, " "),
    };
  } catch {
    return null;
  }
}

export function supportsPublisherSeriesUrl(url: string): boolean {
  return locator(url) !== null;
}

function boundedText(value: string, maximum = 700) {
  return value.replace(/\s+/g, " ").trim().slice(0, maximum);
}

function publicTableEvidence(text: string): PublicTableEvidence[] {
  return text
    .split(/\n\s*\n/)
    .flatMap((block, index) => {
      const rows = block
        .split("\n")
        .map((row) => boundedText(row))
        .filter(Boolean);
      const headerIndex = rows.findIndex((row) => /\b2026\b.*\b2031\b/i.test(row) && row.includes("|"));
      if (headerIndex < 0) return [];
      const content = rows.slice(headerIndex + 1).filter(
        (row) =>
          row
            .split("|")
            .slice(1)
            .filter((cell) => /^\s*[$€£]?[\d,.]+\s*%?\s*$/.test(cell)).length >= 2,
      );
      if (content.length === 0) return [];
      return [
        {
          locator: `table:${index + 1}:header_row:${headerIndex + 1}`,
          header: rows[headerIndex],
          rows: content.slice(0, 12),
          truncated: content.length > 12 || rows.some((row) => row.length >= 700),
        },
      ];
    })
    .slice(0, 4);
}

function overviewExcerpts(fetch: SourceFetchResult) {
  const lines = fetch.text.split("\n").filter((line) => line.trim());
  const cards = lines.flatMap((line, index) =>
    /^(?:USD|\$)\s*[\d,.]+\s*(?:BN|MN|billion|million)\s*$/i.test(line.trim()) &&
    /market size.*\b(?:2026|2031)\b/i.test(lines[index + 1] ?? "")
      ? [boundedText(`${line} · ${lines[index + 1]}`)]
      : [],
  );
  const sentences = (fetch.text + "\n" + fetch.tablesText).split(/\n+|(?<=[.!?])\s+(?=[A-Z])/);
  const candidates = sentences
    .map((text) => boundedText(text))
    .filter(
      (text) =>
        /\b(?:2026|2031)\b/.test(text) &&
        /(?:USD|\$|CAGR)/i.test(text) &&
        /\b(?:OT security|operational technology|base year|forecast|market size|CAGR)\b/i.test(text) &&
        !/^(?:FIGURE|TABLE)\s+\d+/i.test(text),
    );
  return [...new Set([...cards, ...candidates])].slice(0, 8);
}

function conflictCandidates(
  page: PublisherPageEvidence,
  tableText: string,
): NonNullable<PublisherPageEvidence["possible_conflicts"]> {
  const headline = page.overview_excerpts.find((line) =>
    /(?:USD|\$)\s*[\d,.]+\s*(?:BN|MN|billion|million)[^.!?]*2026/i.test(line),
  );
  if (!headline) return [];
  const sourceAmount = headline.match(/(?:USD|\$)\s*([\d,.]+)\s*(BN|MN|billion|million)/i);
  if (!sourceAmount) return [];
  const scale = /^(?:BN|billion)$/i.test(sourceAmount[2]) ? 1000 : 1;
  const observed = Number(sourceAmount[1].replace(/,/g, "")) * scale;

  const scopeTemplate = tableText
    .split("\n")
    .find((line) => /Market Size Base Year \(Billions\)\s*\|.*USD.*2026/i.test(line));
  const result: NonNullable<PublisherPageEvidence["possible_conflicts"]> = [];
  if (page.level === "world" && scopeTemplate) {
    const templateAmount = scopeTemplate.match(/USD\s*([\d,.]+)/i);
    if (templateAmount && Math.abs(Number(templateAmount[1].replace(/,/g, "")) * 1000 - observed) > 1) {
      result.push({ overview: headline, table: boundedText(scopeTemplate), basis: "same_unit" });
    }
  }

  for (const table of page.tables) {
    const total = table.rows.find((row) => /^total\s*\|/i.test(row));
    const baseColumn = table.header.split("|").findIndex((column) => /\b2026\b/.test(column));
    if (!total || baseColumn < 0) continue;
    const raw = total.split("|")[baseColumn]?.trim() ?? "";
    const number = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(number) || number <= 0) continue;
    const headerInMillions = /USD.{0,12}million|USD\s*M\b/i.test(table.header);
    // TC8139 vertical tables typically omit the unit from the header. Treat a
    // plausible difference as a review candidate and keep the raw values.
    if (number / observed > 0.05 && number / observed < 20 && Math.abs(number - observed) > 1) {
      result.push({
        overview: headline,
        table: total,
        basis: headerInMillions ? "same_unit" : "table_unit_unconfirmed",
      });
    }
  }
  return result;
}

function editionContent(fetch: SourceFetchResult): boolean {
  const title = fetch.title ?? "";
  const combined = `${title}\n${fetch.text}\n${fetch.tablesText}`;
  return (
    /(?:operational technology.{0,12}security|OT security) market/i.test(title) &&
    (/\bTC\s*8139\b/i.test(combined) ||
      /\b2026\s*(?:[-–—]|to|through)\s*2031\b/i.test(combined) ||
      publicTableEvidence(fetch.tablesText).length > 0)
  );
}

export async function inspectPublisherSeries(
  input: string,
  deps: { fetch: (url: string, remainingMs: number) => Promise<SourceFetchResult>; now?: () => number },
): Promise<PublisherSeriesEvidence> {
  const now = deps.now ?? Date.now;
  const deadline = now() + BUDGET_MS;
  const queue: Array<{ page: PageLocator; evidence: PublisherPageEvidence }> = [];
  const seen = new Set<string>();
  let pageBudgetExceeded = false;
  function enqueue(url: string, basis: PublisherPageEvidence["basis"]) {
    const page = locator(url);
    if (!page || seen.has(page.key)) return;
    if (queue.length >= MAX_PAGES) {
      pageBudgetExceeded = true;
      return;
    }
    seen.add(page.key);
    queue.push({
      page,
      evidence: {
        geography: page.geography,
        level: page.level,
        url: page.url,
        basis,
        status: "not_fetched",
        overview_excerpts: [],
        tables: [],
        listed_tables: [],
      },
    });
  }

  enqueue(input, "submitted");
  enqueue(`https://${HOST}${ROOT_PATH}`, "pilot");
  for (const slug of [...PILOT_REGIONS, ...PILOT_COUNTRIES]) enqueue(`https://${HOST}${GEO_PATH}/${slug}`, "pilot");

  let offset = 0;
  while (offset < queue.length && now() < deadline) {
    const batch = queue.slice(offset, offset + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async ({ page, evidence }) => {
        const remaining = Math.min(FETCH_TIMEOUT_MS, deadline - now());
        if (remaining <= 0) return null;
        try {
          const fetch = await deps.fetch(page.url, remaining);
          if (fetch.status !== "ok") {
            evidence.status = "unavailable";
            evidence.reason = fetch.reason ?? "inaccessible";
            return null;
          }
          const finalPage = locator(fetch.finalUrl);
          if (!finalPage || finalPage.key !== page.key || !editionContent(fetch)) {
            evidence.status = "edition_unconfirmed";
            evidence.reason = "destination_or_report_mismatch";
            return null;
          }
          evidence.title = boundedText(fetch.title ?? page.geography, 300);
          evidence.fetched_at = fetch.fetchedAt;
          evidence.evidence_digest = createHash("sha256")
            .update(fetch.text)
            .update("\0")
            .update(fetch.tablesText)
            .digest("hex");
          evidence.overview_excerpts = overviewExcerpts(fetch);
          evidence.tables = publicTableEvidence(fetch.tablesText);
          const possibleConflicts = conflictCandidates(evidence, fetch.tablesText);
          if (possibleConflicts.length) evidence.possible_conflicts = possibleConflicts;
          evidence.listed_tables = [
            ...new Set(
              fetch.text
                .split("\n")
                .map((line) => boundedText(line))
                .filter(
                  (line) => /\bTABLE\s+\d+\b/i.test(line) && /(?:by vertical|by country|by geography)/i.test(line),
                ),
            ),
          ].slice(0, 12);
          evidence.status =
            evidence.tables.length || evidence.overview_excerpts.length
              ? "evidence_found"
              : evidence.listed_tables.length
                ? "listed_only"
                : "no_public_evidence";
          return fetch;
        } catch {
          evidence.status = "unavailable";
          evidence.reason = "connection_failed";
          return null;
        }
      }),
    );
    offset += batch.length;
    for (const fetch of results) for (const { href } of fetch?.links ?? []) enqueue(href, "publisher_link");
  }

  const pages = queue.map(({ evidence }) => evidence);
  for (const page of pages) if (page.status === "not_fetched") page.reason = "time_budget_exhausted";
  return {
    publisher: PUBLISHER,
    edition: EDITION,
    search_method: "pilot_scope_and_publisher_links",
    page_budget: MAX_PAGES,
    limits_hit: [
      ...(pageBudgetExceeded ? ["page_budget" as const] : []),
      ...(pages.some((page) => page.status === "not_fetched") ? ["time_budget" as const] : []),
    ],
    status:
      pageBudgetExceeded || pages.some((page) => page.status !== "evidence_found") ? "partial" : "review_required",
    pages,
  };
}
