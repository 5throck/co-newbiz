// 그룹/계열사 분석 파이프라인 — 계열사 프로파일 7단계 (flow.spec S3의 입력).
//   1. DART 재무제표·사업보고서 입수 (dart-client 재사용)
//   2. 외부 리서치 — 증권사 애널리스트 리포트·산업 동향·경쟁사 (web-research 재사용)
//   3. LLM 강점/약점/기회/위협(SWOT)/사업 평가 (근거 출처 명기, 결정론 폴백)
//   4. LLM 경쟁 포지셔닝 (실패해도 버전 저장을 막지 않는다)
//   5. 공시·리서치 원문 대조 — DART 사업보고서 원문 + 경쟁사별 타겟 리서치로
//      경쟁 주장 판정 (company-profile-crosscheck, 실패해도 버전 저장을 막지 않는다)
//   6. 결정론 합성 — 재무 비율·추세, S1 매트릭스 산업 연계, 섹션별 신뢰도,
//      검증 원장, RAG 상한 (LLM 없음 — ADR-0093)
//   7. company_profile_version에 버전 누적 (append-only, ADR-0005 패턴)
import type { getDb } from "../../../db/client.ts";
import {
  resolveCorpCode,
  validateCorpCode,
  fetchFinancials,
  isDartConfigured,
  type DartFinancials,
} from "../lib/dart-client.ts";
import { completeOrFallback, isLlmConfigured } from "./llm.ts";
import { PCT_EMPTY, formatPct } from "./format.ts";
import {
  isWebResearchConfigured,
  providerFailureCauses,
  researchSourcesDetailed,
  type ProviderDiag,
  type WebSource,
} from "./web-research.ts";
import { noResearchDegradedReason } from "./profile-degraded.ts";
import { deriveFinancialAnalysis, type FinancialAnalysis } from "./company-financials.ts";
import { isRatioEligible, listEligibleStatementFacts, type StatementFactInput } from "./financial-statement-facts.ts";
import {
  crossCheckCompetitive,
  deriveCompetitiveSectionGrade,
  mapVerdictToLedger,
  type CompetitiveCrossCheck,
} from "./company-profile-crosscheck.ts";
import { ulid } from "../../../db/lib/ulid.ts";
import { renderPrompt } from "./prompts.ts";
import { defaultLocale, isLocale, type Locale } from "../i18n/config.ts";
import { stageText } from "./stage-prose.ts";
import { insertLocalizedSourceRows } from "./localization/source-writes.ts";
import { enqueueEagerLocalizationJobs } from "./localization/enqueue.ts";
import {
  fetchUserSources,
  sanitizeUntrusted,
  toRecord,
  MAX_NOTE_CHARS,
  MAX_USER_URLS,
  type FetchedUserSource,
  type SafeFetchDeps,
  type UserSourceRecord,
} from "./safe-fetch-text.ts";
import { activeUserSources } from "./profile-analyst-sources.ts";

/** S1과 동일한 3단 검증 상태 (ADR-0092 decision 6의 검증 원장 표준) */
export type LedgerStatus = "confirmed" | "could_not_verify" | "needs_judgement";

export interface CompanyProfilePayload {
  companyName: string;
  dartCorpCode: string | null;
  dartFinancials: {
    available?: boolean;
    year?: string;
    /** 저장 페이로드는 DartFinancials를 통째로 퍼옮긴 것(:557 스프레드) — dart-client v1.3.0부터
     *  항목에 연도별 작성 기준 fsDiv가 실린다 (연도별 단일 기준 폴백) */
    items?: Array<{ name: string; value: number; fsDiv?: "CFS" | "BFS" }>;
    reportUrl?: string;
    error?: string;
    fsDiv?: "CFS" | "BFS" | "mixed";
  };
  strengths: string[];
  weaknesses: string[];
  businessAssessment: string;
  industryExposure: string[];
  /** LLM 평가 실패로 폴백 저장된 경우 사유 — null이면 정상 분석 */
  degraded?: string | null;
  /** `provided: true` marks an analyst-supplied URL (ADR-0172 amendment 4), not a search result. */
  researchSources: Array<{ title: string; url: string; snippet?: string; provided?: boolean }>;
  dataSources: {
    dart: boolean;
    dartYear: string | null;
    webResearchCount: number;
    /** Analyst-supplied URLs (count of all given) — separate from webResearchCount. */
    userSourceCount?: number;
    /** Per-URL fetch outcome of the analyst-supplied URLs; text is never stored. */
    userSources?: UserSourceRecord[];
    /** True when an analyst note was supplied. */
    analystNote?: boolean;
    /** True when the chain-integrated Playwright headless provider rescued a fully-blocked search
     * (design 2026-11-13-profile-headless-fallback §4) — provenance for the same webResearchCount. */
    webResearchPlaywright?: boolean;
  };
  /** The analyst's free-text company note, stored with the version so a regeneration can prefill it. */
  userNote?: string;
  /** Items an analyst edited by hand (kept in the payload so screens can show a "분석가 수정" chip). */
  analystEdited?: {
    industryExposure: string[];
    strengths: string[];
    weaknesses: string[];
    businessAssessment: boolean;
  };
  analystEditLog?: Array<{ fields: string[]; reason: string; source?: string; editedBy: string; editedAt: string }>;
  stepSummaries: Array<{ step: number; title: string; summary: string; source: string }>;
  // ── ADR-0093 (schemaVersion 2) 확장 — 전부 optional, 구 v1 payload와 공존 ──
  // schemaVersion 3: competitive.crossCheck 추가 (공시·리서치 원문 대조)
  /** 결정론 재무 분석 (비율·추세) — lib/company-financials.ts 참조 */
  financialAnalysis?: import("./company-financials.ts").FinancialAnalysis;
  /** Overseas verified-statement block sent to the prompt + narrative number check (§6.1, §7). */
  overseasFinancials?: {
    available: boolean;
    block: string;
    reason: string | null;
    narrativeValidation?: NarrativeNumberValidation | null;
  };
  /** SWOT 기회/위협 — strengths/weaknesses는 기존 대표 필드 유지 */
  swot?: { opportunities: string[]; threats: string[] };
  /** 항목별 근거 태그 (design 2026-11-13-profile-headless-fallback §6, additive — schemaVersion 3 호환).
   *  item 배열과 인덱스 정렬: "financial" = DART 공시 수치에서 직접 도출, "estimate" = 그 외(리서치·
   *  분석가 근거·LLM 지식). LLM이 단계 3에서 태깅하고 정규화기가 화이트리스트한다. */
  itemBasis?: {
    strengths?: Array<"financial" | "estimate">;
    weaknesses?: Array<"financial" | "estimate">;
    opportunities?: Array<"financial" | "estimate">;
    threats?: Array<"financial" | "estimate">;
  };
  /** 경쟁 포지셔닝 (LLM, 단계 4) + 공시·리서치 원문 대조 (단계 5, schemaVersion 3) */
  competitive?: {
    competitors: Array<{ name: string; note: string }>;
    positioning: string;
    degraded?: string | null;
    crossCheck?: CompetitiveCrossCheck;
  };
  /** S1 시장분석 매트릭스와의 산업 연계 (단계 5 결정론) */
  industryLinkage?: Array<{
    industry: string;
    industryId: string | null;
    matrixFound: boolean;
    anchorTotalUsdB?: number | null;
    cagr?: number | null;
    externalGapPercent?: number | null;
    qualitativeLinks?: { opportunityFactors: string[]; riskFactors: string[] };
    note?: string;
  }>;
  /** 섹션별 데이터 신뢰도 등급 — S1 표준 (단계 5 결정론) */
  sectionConfidence?: Array<{ section: string; grade: "A" | "B" | "B-" | "C" | "C-" | "D"; note: string }>;
  /** 검증 원장 — 확인/확인불가/판단필요 (S1 표준) */
  verificationLedger?: Array<{ item: string; status: LedgerStatus; evidence: string }>;
  /** RAG 상한 권고 — 데이터 신뢰도가 전체 등급을 캡핑 (경계 #4) */
  ragCapRecommendation?: { grade: "green" | "amber" | "red"; rationale: string };
  schemaVersion?: number;
  /** Source output locale captured at analyze-request time (design §4.2). */
  outputLocale?: Locale;
  meta?: { outputLocale?: Locale };
}

const now = () => new Date().toISOString();

type Db = ReturnType<typeof getDb>;

/**
 * 파이프라인 실행 대상 — 그룹/계열사(company_group_member) 또는 일반 회사
 * (md_company, 브라운필드 후보 등). 일반화(2026-09-15, 사용자 요청 "일반화하는게
 * 바람직할 듯 해") 이전에는 memberId만 받았다 — company_profile_version은
 * member_id/company_id 중 subject.kind에 맞는 컬럼에 저장된다(마이그레이션 0105).
 */
export type ProfileSubject =
  | { kind: "member"; id: string; companyName: string; dartCorpCode: string | null; groupName: string }
  | { kind: "company"; id: string; companyName: string; dartCorpCode: string | null; groupName?: undefined };

export function resolveMemberSubject(db: Db, memberId: string): ProfileSubject {
  const member = db
    .query(
      `SELECT m.id, m.company_name, m.dart_corp_code, g.name AS group_name
       FROM company_group_member m JOIN company_group g ON g.id = m.group_id WHERE m.id = ?`,
    )
    .get(memberId) as { id: string; company_name: string; dart_corp_code: string | null; group_name: string } | null;
  if (!member) throw new Error(`company_group_member ${memberId} not found`);
  return {
    kind: "member",
    id: member.id,
    companyName: member.company_name,
    dartCorpCode: member.dart_corp_code,
    groupName: member.group_name,
  };
}

export function resolveCompanySubject(db: Db, companyId: string): ProfileSubject {
  const company = db.query("SELECT id, name_ko, dart_corp_code FROM md_company WHERE id = ?").get(companyId) as {
    id: string;
    name_ko: string;
    dart_corp_code: string | null;
  } | null;
  if (!company) throw new Error(`md_company ${companyId} not found`);
  return { kind: "company", id: company.id, companyName: company.name_ko, dartCorpCode: company.dart_corp_code };
}

const jobKey = (subject: Pick<ProfileSubject, "kind" | "id">) => `${subject.kind}:${subject.id}`;

// ── In-process 작업 상태 ──
// 파이프라인은 analyze 라우트에서 fire-and-forget으로 실행된다. 실패를 여기서
// 기록하지 않으면 라우트의 .catch(console.error)만 남고, profile 폴링은
// version이 없다는 이유로 영원히 "in_progress"를 돌려 분석이 끝을 알 수 없다.
export interface ProfileJobStatus {
  status: "running" | "failed";
  /** Per-URL outcome of analyst-supplied sources, once fetched (no bodies). */
  userSources?: UserSourceRecord[];
  error?: string;
  startedAt: string;
  failedAt?: string;
}

const profileJobs = new Map<string, ProfileJobStatus>();

export function getProfileJobStatus(subject: Pick<ProfileSubject, "kind" | "id">): ProfileJobStatus | null {
  return profileJobs.get(jobKey(subject)) ?? null;
}

/** 테스트 시퀀스 — 라우트 응답의 failed 보고를 직접 시딩해 검증한다 (_internalNow 선례). */
export const _profileJobs = profileJobs;

/** analyze 라우트용 실행기 — running/failed 상태를 기록하고 성공 시 지운다(이후 status는 completed가 version 유무로 판정). */
export function startCompanyProfilePipeline(
  db: Db,
  subject: ProfileSubject,
  userId: string,
  options: ProfileRunOptions = {},
): void {
  const key = jobKey(subject);
  profileJobs.set(key, { status: "running", startedAt: now() });
  void runCompanyProfilePipeline(db, subject, userId, options)
    .then(() => {
      profileJobs.delete(key);
    })
    .catch((err: unknown) => {
      profileJobs.set(key, {
        status: "failed",
        error: err instanceof Error ? err.message.slice(0, 300) : String(err),
        startedAt: profileJobs.get(key)?.startedAt ?? now(),
        failedAt: now(),
      });
      console.error("company profile pipeline failed:", err);
    });
}

/** Analyst-supplied evidence (ADR-0172 amendment 4) plus test seams. */
export interface ProfileRunOptions {
  sourceUrls?: string[];
  companyNote?: string;
  deps?: { fetch?: SafeFetchDeps; complete?: typeof completeOrFallback };
  /** Requester output locale captured at analyze-request time (default: ko). */
  outputLocale?: string | null;
}

/** Citation ids the model may use: [U1].. for fetched user sources with a body, [N] for the analyst note. */
interface UserEvidence {
  sources: FetchedUserSource[];
  note: string;
  /** Usable = a note, or at least one source with a real body. A URL-only/thin source cannot back a claim. */
  usable: boolean;
  block: string;
}

function buildUserEvidence(sources: FetchedUserSource[], noteRaw: string): UserEvidence {
  const note = sanitizeUntrusted(noteRaw).trim().slice(0, MAX_NOTE_CHARS);
  const parts: string[] = [];
  sources.forEach((src, i) => {
    const id = `U${i + 1}`;
    if (src.status === "ok")
      parts.push(
        `[${id}] ${sanitizeUntrusted(src.title ?? "")} (${sanitizeUntrusted(src.url || "excerpt entered directly by the analyst")})\n${sanitizeUntrusted(src.text)}`,
      );
    else if (src.status === "thin")
      parts.push(
        `[${id}] ${sanitizeUntrusted(src.url)} — body could not be read (URL recorded only). May be cited only for facts that the analyst note [N] states`,
      );
  });
  if (note) parts.push(`[N] Analyst introduction note\n${note}`);
  const usable = Boolean(note) || sources.some((x) => x.status === "ok");
  const block = parts.length ? `<<<USER_EVIDENCE\n${parts.join("\n\n")}\nUSER_EVIDENCE>>>` : "";
  return { sources, note, usable, block };
}

const CITE_RE = /\[(U\d+|N)\]/g;
/** Evidence text for a claim when it cites a valid analyst-provided id; null when uncited (stays needs_judgement). */
function userCitationEvidence(text: string, ev: UserEvidence): string | null {
  const ids = [...text.matchAll(CITE_RE)].map((m) => m[1]);
  const noteCited = ids.includes("N") && Boolean(ev.note);
  const urls: string[] = [];
  for (const id of ids) {
    if (id === "N") continue;
    const src = ev.sources[Number(id.slice(1)) - 1];
    if (!src) continue;
    // A thin source has no readable body: it only counts together with a valid note citation.
    if (src.status === "ok" || (src.status === "thin" && noteCited)) urls.push(src.url || src.title || id);
  }
  if (urls.length === 0 && !noteCited) return null;
  return [...new Set(urls), ...(noteCited ? ["분석가 소개 메모"] : [])].join(", ");
}

/** Headless-Chrome fallback budget (design 2026-11-13-profile-headless-fallback §4): one overall
 * search deadline and at most two Playwright queries per run — constants, adjustable later. */
const PROFILE_SEARCH_DEADLINE_MS = 30_000;
const PROFILE_PLAYWRIGHT_QUERIES = 2;

/** Per-item grounding tag of a SWOT/strength/weakness item (design §6): "financial" only when the
 * LLM derived the item directly from the DART block figures, "estimate" otherwise. */
export type ItemBasis = "financial" | "estimate";

/** SWOT item as the step-3 LLM returns it: object {t, b} or a legacy bare string. */
export interface NormalizedSwotItems {
  items: string[];
  basis: ItemBasis[];
}

/**
 * Basis normalization for one item array (pure, exported for tests — design §6.4 / test plan case 4):
 * objects with a non-empty t string are accepted (t kept verbatim, b whitelisted — anything but
 * "financial" becomes "estimate"); bare legacy strings pass through as today with "estimate";
 * empty/absent text is dropped. Index alignment between items and basis is preserved, and the
 * 5-item cap matches the existing arr() truncation.
 */
export function normalizeSwotItems(v: unknown, cap = 5): NormalizedSwotItems {
  const items: string[] = [];
  const basis: ItemBasis[] = [];
  if (Array.isArray(v)) {
    for (const x of v) {
      if (typeof x === "string") {
        if (x.trim().length === 0) continue;
        items.push(x);
        basis.push("estimate");
      } else if (x && typeof x === "object") {
        const t = typeof (x as { t?: unknown }).t === "string" ? (x as { t: string }).t : "";
        if (t.trim().length === 0) continue;
        items.push(t);
        basis.push((x as { b?: unknown }).b === "financial" ? "financial" : "estimate");
      }
    }
  }
  return { items: items.slice(0, cap), basis: basis.slice(0, cap) };
}

// ── Overseas verified-statement prompt block + LLM narrative validation (§6.1, §7) ──

export interface OverseasFinancialPromptBlock {
  available: boolean;
  block: string;
  reason: string | null;
  facts: StatementFactInput[];
}

/**
 * Deterministic prompt block for verified overseas statement facts. Every
 * number carries its source / filing date / currency / accounting standard /
 * stated-derived label. When no facts exist the block explicitly says
 * "재무 공시 미확보" so the LLM never fills numbers in.
 */
export function buildOverseasFinancialPromptBlock(db: Db, companyId: string | null): OverseasFinancialPromptBlock {
  if (!companyId) {
    return {
      available: false,
      block: "Financial disclosure unavailable (no company identifier)",
      reason: "no_company",
      facts: [],
    };
  }
  const facts = listEligibleStatementFacts(db, { companyId, monetaryOnly: true }).filter(isRatioEligible);
  if (facts.length === 0) {
    return {
      available: false,
      block: "Financial disclosure unavailable — verified overseas statement facts: none.",
      reason: "no_verified_statement_facts",
      facts: [],
    };
  }
  const lines = facts.slice(0, 40).map((f) => {
    const unit = `${f.currency} ${f.unitCode} (scale ${f.unitScale})`;
    const origin = f.factOrigin === "derived" ? `derived:${f.derivationNote ?? f.derivationJson ?? ""}` : "stated";
    return `- ${f.accountCode} | ${f.periodStart}~${f.periodEnd} | ${f.value} ${unit} | ${f.accountingStandard} | ${origin} | source=${f.sourceDisplayName ?? f.sourceCode} [${f.sourceCode}/${f.sourceTier}] | filing=${f.filingKind} ${f.filingDate} ${f.filingUrl} | verification=${f.verificationState}${f.stale ? " | STALE_FILING" : ""}`;
  });
  return {
    available: true,
    block: `Overseas financial disclosure (verified, with source metadata — numbers in this block may be cited; do not estimate numbers outside the list):\n${lines.join("\n")}`,
    reason: null,
    facts,
  };
}

function normalizeNumericToken(token: string): string {
  const cleaned = token.replace(/,/g, "");
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return cleaned;
  return Number.isInteger(num) ? String(num) : String(num);
}

export interface NarrativeNumberValidation {
  checked: number;
  verified: string[];
  unverified: string[];
  /** Narrative with unverified numbers tagged "(추정)" (never used as calculation input). */
  annotated: string;
}

/**
 * Verify numbers in an LLM-generated narrative against the seam facts by
 * string/integer comparison. Numbers with no matching fact are tagged
 * "(추정)" and reported as unverified — they must never feed calculations.
 */
export function validateNarrativeNumbers(narrative: string, facts: StatementFactInput[]): NarrativeNumberValidation {
  const allowed = new Set<string>();
  for (const f of facts) {
    allowed.add(normalizeNumericToken(String(f.value)));
    if (f.unitScale && f.unitScale !== 1) {
      allowed.add(normalizeNumericToken(String(f.value * f.unitScale)));
    }
  }
  const verified: string[] = [];
  const unverified: string[] = [];
  const annotated = narrative.replace(/(?<![\d.])(\d[\d,]*(?:\.\d+)?)(%?)(?![\d.])/g, (match, numPart: string) => {
    const norm = normalizeNumericToken(numPart);
    // Calendar years are temporal context, not financial claims.
    if (/^(19|20|21)\d{2}$/.test(norm)) return match;
    if (allowed.has(norm)) {
      verified.push(numPart);
      return match;
    }
    unverified.push(numPart);
    return `${match} (estimated)`;
  });
  return { checked: verified.length + unverified.length, verified, unverified, annotated };
}

/**
 * Compact deterministic DART block for the step-3 user prompt (design §6.2, only when dart.found):
 * per-year revenue / operating profit / net profit plus the derived ratios, bounded to a fixed set
 * of accounts so the prompt cannot grow with the account list. Empty when there is nothing to show.
 */
function dartFinancialBlock(dart: DartFinancials, fa: FinancialAnalysis): string {
  if (!dart.found) return "";
  const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  const pct = (v: number | null | undefined) => (v === null || v === undefined ? PCT_EMPTY : formatPct(v));
  const parts: string[] = [];
  for (const key of ["revenue", "operatingProfit", "netIncome"] as const) {
    const s = fa.series.find((x) => x.key === key);
    if (!s) continue;
    const pts = s.points.filter((p): p is { year: string; value: number } => p.value !== null);
    if (pts.length > 0) parts.push(`${key}(100M KRW): ${pts.map((p) => `${p.year} ${num(p.value)}`).join(", ")}`);
  }
  const ratios = fa.ratios.filter(
    (r) => r.revenueGrowth != null || r.operatingMargin != null || r.roe != null || r.debtRatio != null,
  );
  if (ratios.length > 0) {
    parts.push(
      `Ratios: ${ratios
        .map(
          (r) =>
            `${r.year} revenue growth ${pct(r.revenueGrowth)} · operating margin ${pct(r.operatingMargin)} · ROE ${pct(r.roe)} · debt ratio ${pct(r.debtRatio)}`,
        )
        .join(", ")}`,
    );
  }
  if (fa.notes.length > 0) parts.push(`Notes: ${fa.notes.join(" ")}`);
  if (parts.length === 0) return "";
  return `DART financial disclosure (verified raw data — numbers in this block may be cited):\n${parts.map((p) => `- ${p}`).join("\n")}`;
}

/**
 * Ledger entry for one strength/weakness item (design §6.6): a valid analyst citation stays
 * confirmed; a financial-grounded item keeps needs_judgement but names the grounding — an LLM
 * inference FROM verified disclosure data is not a confirmed disclosure fact (non-negotiable #4);
 * anything else keeps the plain estimate wording.
 */
function basisLedgerEntry(item: string, cite: string | null, basis: ItemBasis | undefined, years: string[]) {
  if (cite) return { item, status: "confirmed" as const, evidence: cite };
  return {
    item,
    status: "needs_judgement" as const,
    evidence:
      basis === "financial"
        ? `재무 기반 — ${years.join("/")} DART 재무에서 도출(LLM 추론)`
        : "LLM 추정 — 분석가 확인 필요",
  };
}

/** Deterministic S1-matrix linkage of the exposed industries (also reused after an analyst edit of 산업 노출). */
export function deriveIndustryLinkage(
  db: Db,
  industryExposure: string[],
): NonNullable<CompanyProfilePayload["industryLinkage"]> {
  const industryLinkage: NonNullable<CompanyProfilePayload["industryLinkage"]> = [];
  for (const exposure of industryExposure) {
    const ind = (db.query("SELECT id, name_ko FROM md_industry WHERE name_ko = ? LIMIT 1").get(exposure) ??
      db.query("SELECT id, name_ko FROM md_industry WHERE name_ko LIKE ('%' || ? || '%') LIMIT 1").get(exposure)) as
      | { id: string; name_ko: string }
      | undefined;
    if (!ind) {
      industryLinkage.push({
        industry: exposure,
        industryId: null,
        matrixFound: false,
        note: "S1 시장분석 매트릭스 없음 — /market에서 분석 가능",
      });
      continue;
    }
    const version = db
      .query(
        `SELECT v.payload FROM market_sizing_version v
       JOIN market_sizing_analysis a ON a.id = v.analysis_id
       WHERE a.industry_id = ? AND a.status = 'completed'
       ORDER BY v.version_no DESC LIMIT 1`,
      )
      .get(ind.id) as { payload: string } | undefined;
    if (!version) {
      industryLinkage.push({
        industry: ind.name_ko,
        industryId: ind.id,
        matrixFound: false,
        note: "완료된 S1 분석 없음",
      });
      continue;
    }
    const m =
      (
        JSON.parse(version.payload) as {
          matrix?: {
            anchor?: { total?: number };
            consistency?: { bottomUpCagr?: number };
            externalForecast?: { gapPct?: number };
            qualitative?: { opportunityFactors?: string[]; riskFactors?: string[] };
          };
        }
      ).matrix ?? {};
    industryLinkage.push({
      industry: ind.name_ko,
      industryId: ind.id,
      matrixFound: true,
      anchorTotalUsdB: m.anchor?.total ?? null,
      cagr: m.consistency?.bottomUpCagr ?? null,
      // escalatedCagrPct 필드는 제거되었다 (design 2026-11-13-calibration-
      // loop-convergence §3.2) — 에스컬레이션 삭제로 산출되지 않는다.
      externalGapPercent: m.externalForecast?.gapPct ?? null,
      qualitativeLinks: {
        opportunityFactors: m.qualitative?.opportunityFactors?.slice(0, 3) ?? [],
        riskFactors: m.qualitative?.riskFactors?.slice(0, 3) ?? [],
      },
    });
  }
  return industryLinkage;
}

export async function runCompanyProfilePipeline(
  db: Db,
  subject: ProfileSubject,
  userId: string,
  options: ProfileRunOptions = {},
): Promise<void> {
  const outputLocale: Locale = isLocale(options.outputLocale) ? options.outputLocale : defaultLocale;
  const company = subject.companyName;
  const complete = options.deps?.complete ?? completeOrFallback;
  const stepSummaries: CompanyProfilePayload["stepSummaries"] = [];
  const summarize = async (step: number, title: string, summary: string) => {
    const source = isWebResearchConfigured() || isDartConfigured() ? "llm" : "synthesis";
    stepSummaries.push({ step, title, summary, source });
  };

  // ── Step 1: DART 재무 입수 (corp_code는 교차검증 통과 코드만 사용·저장) ──
  let corpCode = subject.dartCorpCode ?? null;
  let codeNote: string | null = null;
  if (corpCode) {
    const v = await validateCorpCode(corpCode, company);
    if (v.validated === false) {
      codeNote = `저장된 DART 고유번호 ${corpCode}가 이 회사와 불일치(실제: ${v.corpName ?? "미확인"}) — 폴백 체인으로 재해석합니다.`;
      corpCode = null;
    }
  }
  if (!corpCode && isDartConfigured()) {
    const r = await resolveCorpCode(company);
    if (r.corpCode && r.validated !== false) {
      corpCode = r.corpCode;
      codeNote = `고유번호 ${r.corpCode}를 ${r.resolvedVia} 경로로 해소 (교차검증 ${r.validated ? "통과" : "불가"})`;
    } else {
      codeNote = "고유번호 해소 실패 — 비상장(리서치 기반)으로 진행";
    }
  }
  const dart: DartFinancials = corpCode
    ? await fetchFinancials(corpCode, { years: 5 })
    : {
        corpCode: "",
        found: false,
        items: [],
        error: isDartConfigured() ? (codeNote ?? "corp code 미확인 — 비상장 또는 검색 실패") : "DART_API_KEY 미구성",
      };
  // 교차검증 통과 코드만 영속화 — 잘못된 코드가 DB에 남지 않는다.
  if (corpCode && corpCode !== subject.dartCorpCode && dart.found) {
    if (subject.kind === "member")
      db.run("UPDATE company_group_member SET dart_corp_code = ? WHERE id = ?", [corpCode, subject.id]);
    else db.run("UPDATE md_company SET dart_corp_code = ? WHERE id = ?", [corpCode, subject.id]);
  }
  // 연도 커버리지 — 최신 사업보고서가 어느 해인지/이후 미제출임을 명시한다
  const yearsFound = [...new Set((dart.items ?? []).map((i) => i.year ?? ""))].filter(Boolean).sort().reverse();
  const latestBusinessYear = new Date().getFullYear() - 1;
  let coverageNote = "";
  if (dart.found && yearsFound.length > 0 && Number(yearsFound[0]) < latestBusinessYear) {
    coverageNote = ` 참고: ${yearsFound[0]}년 사업보고서가 마지막 제출입니다 — 이후 사업보고서 미제출(013).`;
  }
  await summarize(
    1,
    "DART 재무제표·사업보고서 입수",
    (codeNote ? `${codeNote}. ` : "") +
      (dart.found
        ? `사업보고서 재무 입수: ${yearsFound.join(" / ")}년 (${dart.items.length}개 계정).${coverageNote}`
        : `DART 미입수 — ${dart.error ?? "사유 없음"} (웹 리서치로 보강).`),
  );

  // ── Step 2: 외부 리서치 (애널리스트 리포트·산업 동향·경쟁사) ──
  let research: WebSource[] = [];
  let researchProviders: ProviderDiag[] = [];
  // Headless-Chrome fallback (design 2026-11-13-profile-headless-fallback §4, DEC-20261113-06 D-A):
  // the chain-integrated Playwright provider engages ONLY when every configured provider returned
  // nothing (web-research.ts runs it last, after zero merged sources), deadline-bounded, and
  // respects the WEB_SEARCH_PLAYWRIGHT_ENABLED opt-out. Headless sources flow through the SAME
  // research array — citations, researchSources, webResearchCount and the holding-check
  // "researched" classification all work unchanged. The search-UNCONFIGURED branch stays out
  // of v1 (isWebResearchConfigured() === false still skips research entirely).
  let playwrightRescued = false;
  if (isWebResearchConfigured()) {
    const detailed = await researchSourcesDetailed(
      [
        `${company} 애널리스트 리포트 리서치`,
        `${company} analyst report competitive position`,
        ...(subject.groupName ? [`${subject.groupName} 그룹 산업 동향`] : []),
        `${company} 사업 부문 경쟁력 실적`,
        `${company} 경쟁사 비교 주요 경쟁자`,
      ],
      12,
      {
        playwright: true,
        deadlineAt: Date.now() + PROFILE_SEARCH_DEADLINE_MS,
        playwrightQueries: PROFILE_PLAYWRIGHT_QUERIES,
      },
    );
    research = detailed.sources;
    researchProviders = detailed.providers;
    // Provenance (brownfield searchNote wording, adapted): a successful headless rescue is stated
    // in the step summary, flagged in dataSources, and rendered as a header chip.
    playwrightRescued =
      research.length > 0 && researchProviders.some((p) => p.name === "playwright" && p.status === "ok");
  }
  // 분석가 제공 근거(URL·메모) — 외부 검색이 막히거나 틀릴 때의 보강. 본문은 저장·로그하지 않는다.
  const givenUrls = (options.sourceUrls ?? []).slice(0, MAX_USER_URLS);
  const fetchedSources = givenUrls.length > 0 ? await fetchUserSources(givenUrls, options.deps?.fetch) : [];
  // Hand-entered excerpts (출처 추가) persist with the profile until removed; they join regeneration as [Un] evidence.
  const priorProfile = loadLatestProfile(db, subject);
  const manualSources: FetchedUserSource[] = activeUserSources(priorProfile)
    .filter((x) => x.manual)
    .map((x) => ({ ...x, text: sanitizeUntrusted(x.excerpt ?? "") }));
  const userSources: FetchedUserSource[] = [
    ...fetchedSources.map((x) => ({ ...x, provided: true as const })),
    ...manualSources,
  ];
  // The note persists with the profile: an absent request note keeps the previous one only when the UI sent none explicitly.
  const evidence = buildUserEvidence(userSources, options.companyNote ?? "");
  if (userSources.length > 0) {
    const job = profileJobs.get(jobKey(subject));
    if (job) job.userSources = userSources.map(toRecord);
  }
  // 검색 근거 0건 — 정성 항목(강점·약점·평가·SWOT·경쟁사)은 LLM 추정이다. 아래 degraded로 표시하고 검색 제공자 진단을 남긴다.
  // 분석가 제공 근거(메모 또는 본문을 읽은 출처)가 하나라도 쓰였으면 근거 없음이 아니다.
  // DART가 성공한 회차는 그 사실을 사유 안에 명시한다(D-B — 태웅 케이스: DART와 리서치가
  // 함께 실패한 것처럼 읽히지 않도록). 접두사는 하위 소비자가 의존하므로 유지된다.
  const noResearchReason =
    research.length === 0 && !evidence.usable
      ? noResearchDegradedReason(providerFailureCauses(researchProviders), isWebResearchConfigured(), {
          found: dart.found,
          years: yearsFound.join(" / "),
          accounts: dart.items.length,
        })
      : null;
  const researchContext = research.length
    ? research.map((s, i) => `[${i + 1}] ${s.title} (${s.url})\n${s.snippet}`).join("\n\n")
    : "(웹 리서치 미구성 — LLM 지식 기반)";
  const userSummary =
    userSources.length > 0 || evidence.note
      ? ` 분석가 제공 근거: 출처 ${userSources.filter((x) => x.status === "ok").length}/${userSources.length}건 수집${userSources.some((x) => x.status === "thin") ? `, 본문 부족 ${userSources.filter((x) => x.status === "thin").length}건` : ""}${userSources.some((x) => x.status === "failed") ? `, 실패 ${userSources.filter((x) => x.status === "failed").length}건` : ""}${evidence.note ? ", 소개 메모 있음" : ""}.`
      : "";
  const playwrightNote = playwrightRescued
    ? stageText(outputLocale, "s3", "company_profile.note.playwright_fallback", {
        causes: providerFailureCauses(researchProviders).join(", "),
      })
    : "";
  await summarize(
    2,
    "외부 리서치 입수",
    (research.length > 0
      ? `출처 ${research.length}건 (애널리스트 리포트·산업 동향·실적).`
      : noResearchReason
        ? `출처 0건 — ${noResearchReason}.`
        : "검색 출처 0건.") +
      playwrightNote +
      userSummary,
  );

  // ── Step 3: LLM 강점/약점/기회/위협(SWOT)/사업 평가 ──
  // D-C (design 2026-11-13-profile-headless-fallback §6.2): the LLM can only tag an item "financial"
  // when it actually sees the figures — the deterministic analysis is computed early (reused at its
  // step-6 site) and a compact bounded block is appended to the prompt when DART succeeded.
  const financialAnalysis = deriveFinancialAnalysis(dart);
  const dartBlock = dartFinancialBlock(dart, financialAnalysis);
  const overseasBlock = buildOverseasFinancialPromptBlock(db, subject.kind === "company" ? subject.id : null);
  const qualRendered = renderPrompt("company_profile.qualitative", {
    outputLocale,
    params: {
      company,
      hasGroup: Boolean(subject.groupName),
      groupName: subject.groupName ?? "",
      hasAnalystEvidence: Boolean(evidence.block),
      dartLine: dart.found ? `${dart.year} financials, ${dart.items.length} accounts` : "not available",
      hasDartBlock: Boolean(dartBlock),
      dartBlock,
      overseasBlock: overseasBlock.block,
      researchContext,
      evidenceBlock: evidence.block,
    },
  });
  const qualJson = await complete(
    qualRendered.messages,
    () =>
      JSON.stringify({
        strengths: [stageText(outputLocale, "s3", "company_profile.fallback.strength_unconfigured")],
        weaknesses: [stageText(outputLocale, "s3", "company_profile.fallback.weakness_unconfigured")],
        opportunities: ["[[needs_verification]]"],
        threats: ["[[needs_verification]]"],
        businessAssessment: stageText(outputLocale, "s3", "company_profile.fallback.assessment_unconfigured"),
        industryExposure: [],
      }),
    { maxTokens: 2000, agent: qualRendered.agent },
  );
  let strengths: string[] = [];
  let weaknesses: string[] = [];
  let opportunities: string[] = [];
  let threats: string[] = [];
  let strengthsBasis: ItemBasis[] = [];
  let weaknessesBasis: ItemBasis[] = [];
  let opportunitiesBasis: ItemBasis[] = [];
  let threatsBasis: ItemBasis[] = [];
  let businessAssessment = "";
  let industryExposure: string[] = [];
  let dartConflict = "";
  let degraded: string | null = null; // LLM 평가 실패 사유 — null이면 정상 (ADR 없이 2026-09-02 사용자 지시)
  try {
    const parsed = JSON.parse(
      qualJson.text.slice(qualJson.text.indexOf("{"), qualJson.text.lastIndexOf("}") + 1),
    ) as Record<string, unknown>;
    const arr = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 5) : [];
    const swotS = normalizeSwotItems(parsed.strengths);
    strengths = swotS.items;
    strengthsBasis = swotS.basis;
    const swotW = normalizeSwotItems(parsed.weaknesses);
    weaknesses = swotW.items;
    weaknessesBasis = swotW.basis;
    const swotO = normalizeSwotItems(parsed.opportunities);
    opportunities = swotO.items;
    opportunitiesBasis = swotO.basis;
    const swotT = normalizeSwotItems(parsed.threats);
    threats = swotT.items;
    threatsBasis = swotT.basis;
    industryExposure = arr(parsed.industryExposure);
    if (typeof parsed.businessAssessment === "string") businessAssessment = parsed.businessAssessment;
    if (typeof parsed.dartConflict === "string")
      dartConflict = sanitizeUntrusted(parsed.dartConflict).trim().slice(0, 300);
  } catch (err) {
    degraded = `LLM 응답 파싱 실패 (${err instanceof Error ? err.message.slice(0, 60) : "알 수 없는 오류"})`;
  }
  // 근거 태그 정직화 (QA 2026-11-14): DART 블록이 프롬프트에 들어간 적이 없으면(미입수)
  // "financial" 태그는 근거 없는 주장이다 — 전부 estimate로 하향한다. 그래야
  // basisLedgerEntry가 빈 연도의 재무 근거 문구("재무 기반 — DART 재무에서 도출")를
  // 만들 수 없다. DART 성공 회차에서만 financial 태그가 생존한다.
  if (!dart.found) {
    strengthsBasis = strengthsBasis.map(() => "estimate");
    weaknessesBasis = weaknessesBasis.map(() => "estimate");
    opportunitiesBasis = opportunitiesBasis.map(() => "estimate");
    threatsBasis = threatsBasis.map(() => "estimate");
  }
  // 정적 폴백 문구가 저장된 경우 — 실제 상황을 반영해 정직하게 표기
  if (strengths.length === 1 && strengths[0]?.includes("미구성")) {
    degraded =
      research.length > 0
        ? stageText(outputLocale, "s3", "company_profile.degraded.llm_failed_with_research", {
            count: research.length,
          })
        : stageText(outputLocale, "s3", "company_profile.degraded.unconfigured");
    strengths = [stageText(outputLocale, "s3", "company_profile.fallback.strength_failed", { count: research.length })];
    weaknesses = [stageText(outputLocale, "s3", "company_profile.fallback.weakness_failed")];
    if (!businessAssessment)
      businessAssessment = stageText(outputLocale, "s3", "company_profile.fallback.assessment_failed");
  }
  // LLM 실패(llmDegraded)와 검색 근거 없음(noResearchReason)은 구분한다: 이전 정상 버전 보호(ADR-0132)·RAG 문구는 LLM 실패만 따른다.
  const llmDegraded = degraded;
  degraded = degraded ?? noResearchReason;
  // 항목별 근거 태그 페이로드 (D-C §6.4, additive — schemaVersion 3 호환): item 배열과 인덱스 정렬.
  // 태그 가능한 항목이 하나도 없으면(폴백·파싱 실패·구 LLM 응답) 필드 자체를 생략한다 —
  // 구 페이로드와 동일한 렌더링 경로를 유지한다.
  const itemBasis: CompanyProfilePayload["itemBasis"] =
    strengthsBasis.length + weaknessesBasis.length + opportunitiesBasis.length + threatsBasis.length > 0
      ? {
          ...(strengthsBasis.length > 0 ? { strengths: strengthsBasis } : {}),
          ...(weaknessesBasis.length > 0 ? { weaknesses: weaknessesBasis } : {}),
          ...(opportunitiesBasis.length > 0 ? { opportunities: opportunitiesBasis } : {}),
          ...(threatsBasis.length > 0 ? { threats: threatsBasis } : {}),
        }
      : undefined;
  await summarize(
    3,
    "강점/약점·기회/위협(SWOT)·사업 평가",
    llmDegraded
      ? `폴백 저장 — ${llmDegraded}`
      : `강점 ${strengths.length}개·약점 ${weaknesses.length}개·기회 ${opportunities.length}개·위협 ${threats.length}개 도출 (출처 ${research.length}건 기반).`,
  );

  // ── Step 4: 경쟁 포지셔닝 (LLM — 실패해도 버전 저장을 막지 않는다) ──
  const compRendered = renderPrompt("company_profile.competitive", {
    outputLocale,
    params: {
      company,
      hasAnalystEvidence: Boolean(evidence.block),
      researchContext,
      evidenceBlock: evidence.block,
    },
  });
  const compJson = await complete(compRendered.messages, () => JSON.stringify({ competitors: [], positioning: "" }), {
    maxTokens: 1200,
    agent: compRendered.agent,
  });
  let competitive: CompanyProfilePayload["competitive"] | undefined;
  try {
    const parsed = JSON.parse(
      compJson.text.slice(compJson.text.indexOf("{"), compJson.text.lastIndexOf("}") + 1),
    ) as Record<string, unknown>;
    const competitors = (
      Array.isArray(parsed.competitors) ? (parsed.competitors as Array<Record<string, unknown>>) : []
    )
      .map((c) => ({
        name: typeof c.name === "string" ? c.name.trim() : "",
        note: typeof c.note === "string" ? c.note.trim() : "",
      }))
      .filter((c) => c.name)
      .slice(0, 6);
    if (competitors.length > 0 || (typeof parsed.positioning === "string" && parsed.positioning.trim())) {
      competitive = {
        competitors,
        positioning: typeof parsed.positioning === "string" ? parsed.positioning.trim() : "",
      };
    }
  } catch {
    competitive = { competitors: [], positioning: "", degraded: "LLM 응답 파싱 실패 — 재분석 시 재생성됩니다" };
  }
  await summarize(
    4,
    "경쟁 포지셔닝",
    competitive && !competitive.degraded
      ? `경쟁사 ${competitive.competitors.length}개·포지셔닝 평가 도출.`
      : "경쟁 포지셔닝 미생성 — 재분석 시 재생성됩니다.",
  );

  // ── Step 5: 공시·리서치 원문 대조 (LLM 판정 — 실패해도 버전 저장을 막지 않는다) ──
  let crossCheck: CompetitiveCrossCheck | undefined;
  if (competitive && !competitive.degraded) {
    try {
      crossCheck = await crossCheckCompetitive({ company, corpCode, competitive }, outputLocale);
      competitive = { ...competitive, crossCheck };
    } catch (err) {
      console.error("competitive cross-check failed (non-fatal):", err);
    }
  }
  const verdictCount = (v: string) => crossCheck?.claims.filter((c) => c.verdict === v).length ?? 0;
  await summarize(
    5,
    "공시·리서치 원문 대조",
    !crossCheck
      ? "대조 생략 — 경쟁 포지셔닝 미생성."
      : crossCheck.status === "cross_checked"
        ? `DART 사업보고서(${crossCheck.dartReport?.rceptNo ?? "-"}) 원문 대조 — 확인 ${verdictCount("confirmed")}·방향성 ${verdictCount("directional")}·상충 ${verdictCount("contradicted")}·검증불가 ${verdictCount("unverified")}건.`
        : (crossCheck.note ?? "대조 미실시."),
  );

  // ── Step 6: 결정론 합성 (LLM 없음) — 재무 분석·산업 연계·신뢰도·검증 원장·RAG 상한 ──
  if (coverageNote) financialAnalysis.notes.push(coverageNote.trim());

  const industryLinkage = deriveIndustryLinkage(db, industryExposure);

  // 섹션별 신뢰도 — 산출 근거 등급에서 결정론 부여 (S1 단계 7-A 표준)
  const sectionConfidence: CompanyProfilePayload["sectionConfidence"] = [
    {
      section: "재무 (DART)",
      grade: dart.found ? "B" : "D",
      note: dart.found
        ? `공시 원문 기반 (${yearsFound.join("/")}) — 원계정, 비율은 파생 계산`
        : (dart.error ?? "DART 미입수"),
    },
    {
      section: "강점·약점·사업 평가",
      grade: research.length >= 3 || evidence.usable ? "B-" : "D",
      note:
        research.length >= 3
          ? `웹 리서치 ${research.length}건${evidence.usable ? " + 분석가 제공 근거" : ""} 기반 — LLM 요약, 원문 확인 전`
          : evidence.usable
            ? "분석가 제공 근거(출처·메모) 기반 — 인용된 항목만 확인, 나머지는 LLM 추정"
            : "리서치 부족 — LLM 지식 의존",
    },
    {
      section: "기회·위협 (SWOT)",
      grade: research.length >= 3 ? "C" : "D",
      note: "LLM 추정 — 분석가 확인 전 (S1 정성요인 연계 참조)",
    },
    { section: "경쟁 포지셔닝", ...deriveCompetitiveSectionGrade(competitive, crossCheck) },
    {
      section: "산업 연계 (S1 매트릭스)",
      grade: industryLinkage.some((l) => l.matrixFound) ? "B" : "C-",
      note: industryLinkage.some((l) => l.matrixFound)
        ? "S1 완료 매트릭스의 실측 수치 연결"
        : "연결된 S1 매트릭스 없음",
    },
  ];

  // 검증 원장 — 침묵은 승인으로 읽지 않는다 (S1 표준)
  // 업로드 파일(신용평가서 등)은 company_profile_version.source_ref에 기록된다.
  // subject.kind에 맞는 컬럼(member_id/company_id, 마이그레이션 0105)만 조회한다.
  const subjectColumn = subject.kind === "member" ? "member_id" : "company_id";
  const uploadedRef =
    (
      db
        .query(
          `SELECT source_ref FROM company_profile_version WHERE ${subjectColumn} = ? AND source_ref IS NOT NULL AND source_ref NOT IN ('analyst_edit','analyst_source') ORDER BY version_no DESC LIMIT 1`,
        )
        .get(subject.id) as { source_ref: string } | undefined
    )?.source_ref ?? null;
  // Predicate results extracted once — the same call guards and feeds each ledger
  // entry, so there is no double evaluation and no non-null assertion.
  const businessCitation = userCitationEvidence(businessAssessment, evidence);
  const positioningClaim = crossCheck?.claims.find((cl) => cl.claim.startsWith("경쟁 포지셔닝:"));
  const verificationLedger: CompanyProfilePayload["verificationLedger"] = [
    dart.found
      ? {
          item: `DART 재무제표 입수 (${yearsFound.join("/")}, ${dart.items.length}계정)`,
          status: "confirmed",
          evidence: dart.reportUrl ?? `corp_code ${corpCode}`,
        }
      : { item: "DART 재무제표 입수", status: "could_not_verify", evidence: dart.error ?? "사유 없음" },
    {
      item: "신용평가서 (업로드 파일)",
      status: "could_not_verify",
      evidence: uploadedRef ? "파일이 업로드돼 있으나 현재 파이프라인이 본문을 반영하지 않음" : "업로드된 파일 없음",
    },
    ...userSources.map((x) => ({
      item: `분석가 제공 출처: ${x.url.slice(0, 100)}`,
      status: x.status === "ok" ? ("confirmed" as const) : ("could_not_verify" as const),
      evidence:
        x.status === "ok"
          ? `분석가가 제공 — 본문 ${x.charCount}자 수집`
          : x.status === "thin"
            ? "본문 부족 — 출처 주소로만 기록(분석가 메모가 말하는 사실에 한해 인용)"
            : `수집 실패 — ${x.reason ?? "사유 없음"}`,
    })),
    ...(evidence.usable
      ? [
          {
            item: "사업 평가",
            ...(businessCitation
              ? { status: "confirmed" as const, evidence: businessCitation }
              : { status: "needs_judgement" as const, evidence: "LLM 추정 — 분석가 근거 인용 없음" }),
          },
        ]
      : []),
    ...(dartConflict && dart.found
      ? [
          {
            item: "출처와 공시 정보 불일치",
            status: "needs_judgement" as const,
            evidence: `${dartConflict} — 분석가 근거와 DART 공시 모두 보존, 사람이 판단`,
          },
        ]
      : []),
    ...strengths.flatMap((s, i) =>
      s.includes("평가 실패")
        ? []
        : [
            basisLedgerEntry(
              `강점: ${s.slice(0, 60)}`,
              userCitationEvidence(s, evidence),
              strengthsBasis[i],
              yearsFound,
            ),
          ],
    ),
    ...weaknesses.flatMap((s, i) =>
      s.includes("재분석")
        ? []
        : [
            basisLedgerEntry(
              `약점: ${s.slice(0, 60)}`,
              userCitationEvidence(s, evidence),
              weaknessesBasis[i],
              yearsFound,
            ),
          ],
    ),
    ...industryLinkage
      .filter((l) => l.matrixFound)
      .map((l) => ({
        item: `S1 매트릭스 연계: ${l.industry}`,
        status: "confirmed" as const,
        evidence: "완료된 S1 분석 버전에서 직접 조회",
      })),
    // 경쟁 주장 대조 — 단계 5 판정을 원장으로 (상충도 판단필요로: 자동 판정 없음, ADR-0093)
    ...(competitive && !competitive.degraded
      ? competitive.competitors.map((c) => {
          const verdict = crossCheck?.claims.find((cl) => cl.claim.startsWith(`경쟁사 ${c.name}:`));
          return {
            item: `경쟁사: ${c.name}`,
            status: mapVerdictToLedger(verdict?.verdict),
            evidence: verdict
              ? `${verdict.source} 근거 — ${verdict.evidence.slice(0, 120)}`
              : "LLM 추정 — 공시·리서치 대조 미실시 또는 판정 없음",
          };
        })
      : []),
    ...(competitive && !competitive.degraded && competitive.positioning
      ? [
          {
            item: "경쟁 포지셔닝 서술",
            status: mapVerdictToLedger(positioningClaim?.verdict),
            evidence: positioningClaim
              ? `${positioningClaim.source} 근거 — 판정은 참고용, 분석가 확정 필요`
              : "LLM 추정 — 공시·리서치 대조 미실시 또는 판정 없음",
          },
        ]
      : []),
  ];

  // RAG 상한 — 데이터 신뢰도가 전체 등급을 캡핑 (경계 #4). 분석가 서명 없이 green 불가.
  const ragCapRecommendation: CompanyProfilePayload["ragCapRecommendation"] = llmDegraded
    ? { grade: "red", rationale: `폴백 저장 — ${llmDegraded}. 재분석 후 재평가.` }
    : !dart.found && research.length === 0 && !evidence.usable
      ? { grade: "red", rationale: "DART·웹 리서치 모두 미입수 — 근거 없는 LLM 지식만 사용됨. 재분석 필요." }
      : {
          grade: "amber",
          rationale: noResearchReason
            ? "DART 공시 기반 + 정성 항목은 검색 근거 없는 AI 추정(미검증) — 분석가 확정 전까지 상한 Amber."
            : research.length === 0 && evidence.usable
              ? "분석가 제공 근거(출처·메모) 기반 — 인용된 항목만 확인, 분석가 확정 전까지 상한 Amber."
              : "DART 공시 기반 + LLM/웹 리서치 혼합 — 분석가 확정 전까지 상한 Amber.",
        };

  await summarize(
    6,
    "결정론 합성 — 재무 분석·산업 연계·신뢰도",
    `재무 비율·추세 ${financialAnalysis.available ? `${financialAnalysis.years.length}개년` : "미산출(데이터 부족)"}, 산업 연계 ${industryLinkage.filter((l) => l.matrixFound).length}/${industryLinkage.length}건 매칭, RAG 상한 ${ragCapRecommendation.grade.toUpperCase()}.`,
  );

  // §7 LLM narrative validation: numbers not present in the verified seam facts
  // are tagged "(추정)" and never treated as financial facts.
  let overseasNarrativeValidation: NarrativeNumberValidation | null = null;
  if (overseasBlock.facts.length > 0) {
    const annotate = (text: string) => validateNarrativeNumbers(text, overseasBlock.facts).annotated;
    businessAssessment = annotate(businessAssessment);
    strengths = strengths.map(annotate);
    weaknesses = weaknesses.map(annotate);
    opportunities = opportunities.map(annotate);
    threats = threats.map(annotate);
    overseasNarrativeValidation = validateNarrativeNumbers(
      [businessAssessment, ...strengths, ...weaknesses].join("\n"),
      overseasBlock.facts,
    );
  }

  // ── Step 7: 버전 누적 저장 ──
  const payload: CompanyProfilePayload = {
    companyName: company,
    dartCorpCode: corpCode ?? subject.dartCorpCode,
    // available 키 필수 — UI가 이 키로 DART 입수 여부를 판정한다 (synergy-pipeline과 동일 계약)
    dartFinancials: { ...dart, available: dart.found },
    strengths,
    weaknesses,
    businessAssessment,
    industryExposure,
    researchSources: [
      ...userSources.map((x) => ({
        title: x.title || x.url,
        url: x.url,
        snippet:
          x.status === "ok"
            ? "분석가 제공 출처"
            : x.status === "thin"
              ? "분석가 제공 출처(본문 부족 — 주소만 기록)"
              : `분석가 제공 출처(수집 실패: ${x.reason ?? ""})`,
        provided: true,
      })),
      ...research.map((s) => ({ title: s.title, url: s.url, snippet: s.snippet.slice(0, 200) })),
    ],
    degraded,
    dataSources: {
      dart: dart.found,
      dartYear: dart.found ? (dart.year ?? null) : null,
      webResearchCount: research.length,
      userSourceCount: userSources.length,
      userSources: userSources.map(toRecord),
      analystNote: Boolean(evidence.note),
      ...(playwrightRescued ? { webResearchPlaywright: true } : {}),
    },
    ...(evidence.note ? { userNote: evidence.note } : {}),
    stepSummaries,
    // ADR-0093 확장 (schemaVersion 2) + 경쟁 대조 (schemaVersion 3)
    financialAnalysis,
    overseasFinancials: {
      available: overseasBlock.available,
      block: overseasBlock.block,
      reason: overseasBlock.reason,
      narrativeValidation: overseasNarrativeValidation,
    },
    swot: { opportunities, threats },
    ...(itemBasis ? { itemBasis } : {}),
    competitive,
    industryLinkage,
    sectionConfidence,
    verificationLedger,
    ragCapRecommendation,
    schemaVersion: 3,
  };
  const priorVersion = db
    .query(`SELECT payload FROM company_profile_version WHERE ${subjectColumn} = ? ORDER BY version_no DESC LIMIT 1`)
    .get(subject.id) as { payload: string } | undefined;
  const priorDegraded = priorVersion
    ? (() => {
        try {
          return (
            (JSON.parse(priorVersion.payload) as { profile?: { degraded?: string | null } }).profile?.degraded ?? null
          );
        } catch {
          return "unparseable";
        }
      })()
    : undefined;
  // ADR-0132 — 이전 버전이 정상(degraded=null)이었는데 이번 재분석이 LLM
  // 미구성이 아닌 실제 호출 실패로 저하됐다면, 저하된 버전을 새로 쌓지 않고
  // 이전 버전을 그대로 유지한다(ADR-0131과 동일 원칙).
  if (priorVersion !== undefined && priorDegraded === null && llmDegraded && isLlmConfigured()) {
    throw new Error(
      stageText(outputLocale, "s3", "company_profile.error.llm_failed_keep_prior", { reason: llmDegraded }),
    );
  }
  const nextVersionNo =
    ((
      db.query(`SELECT MAX(version_no) m FROM company_profile_version WHERE ${subjectColumn} = ?`).get(subject.id) as {
        m: number | null;
      }
    ).m ?? 0) + 1;
  // 7단계 요약은 저장 '이전'에 push해야 이번 버전 payload에 포함된다.
  await summarize(
    7,
    "버전 누적 저장",
    `company_profile_version v${nextVersionNo} 저장 (append-only — 선행 버전은 의사결정 인용을 위해 보존).`,
  );
  payload.stepSummaries = stepSummaries;
  payload.outputLocale = outputLocale;
  payload.meta = { outputLocale };
  const versionId = ulid();
  const createdAt = now();
  db.transaction(() => {
    db.run(
      `INSERT INTO company_profile_version (id, ${subjectColumn}, version_no, payload, source_ref, created_by, created_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        versionId,
        subject.id,
        nextVersionNo,
        JSON.stringify({ methodology: "company-profile v3", schemaVersion: 3, profile: payload }),
        null,
        userId,
        createdAt,
      ],
    );
    insertLocalizedSourceRows(db, {
      entityType: "company_profile_version",
      entityId: versionId,
      payload,
      locale: outputLocale,
      createdBy: userId,
      createdAt,
    });
  })();
  try {
    enqueueEagerLocalizationJobs(db, {
      entityType: "company_profile_version",
      entityId: versionId,
      sourceLocale: outputLocale,
      createdBy: userId,
    });
  } catch (err) {
    console.warn(
      `[company-profile-pipeline] eager localization enqueue failed for ${versionId}:`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

export function loadLatestProfileWithVersion(
  db: Db,
  subject: Pick<ProfileSubject, "kind" | "id">,
): { profile: CompanyProfilePayload; versionId: string; createdAt: string } | null {
  const column = subject.kind === "member" ? "member_id" : "company_id";
  const row = db
    .query(
      `SELECT id, payload, created_at FROM company_profile_version WHERE ${column} = ? ORDER BY version_no DESC LIMIT 1`,
    )
    .get(subject.id) as { id: string; payload: string; created_at: string } | undefined;
  if (!row) return null;
  try {
    const profile = (JSON.parse(row.payload) as { profile?: CompanyProfilePayload }).profile ?? null;
    if (!profile) return null;
    return { profile, versionId: row.id, createdAt: row.created_at };
  } catch {
    return null;
  }
}

export function loadLatestProfile(db: Db, subject: Pick<ProfileSubject, "kind" | "id">): CompanyProfilePayload | null {
  const column = subject.kind === "member" ? "member_id" : "company_id";
  const row = db
    .query(`SELECT payload FROM company_profile_version WHERE ${column} = ? ORDER BY version_no DESC LIMIT 1`)
    .get(subject.id) as { payload: string } | undefined;
  if (!row) return null;
  try {
    return (JSON.parse(row.payload) as { profile?: CompanyProfilePayload }).profile ?? null;
  } catch {
    return null;
  }
}

export const _internalNow = now;
