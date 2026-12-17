"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { marked } from "marked";
import { api } from "../../lib/api.ts";
import { SectionToolbar } from "../../components/layout.tsx";
import { ReviewBadgeChip } from "../../components/ReviewBadge.tsx";
import type { ReviewStatus } from "../../lib/checklist-review-status.ts";
import type { LibraryDocSummary } from "../../lib/library.ts";
import { defaultLocale } from "../../i18n/config.ts";

// 문서 허브 — 정책집·절차서·체크리스트·매뉴얼·참고문서·템플릿·디자인·DD 실사
// 문서 전체를 저장소 원본에서 실시간으로 읽어 열람하는 단일 화면(ADR-0108).
// 예전에는 이 화면과 별도로 정적 빌드되는 knowledge-hub 포털이 있었으나,
// 두 표면이 같은 원본을 서로 다른 방식으로 복제해 SSOT가 깨지는 문제가 있어
// 폐기하고 이 화면 하나로 합쳤다.

type Category =
  | "checklist"
  | "manual"
  | "policy"
  | "procedure"
  | "reference"
  | "template"
  | "design"
  | "dd"
  | "runbook"
  | "guideline";

interface DocSummary {
  id: string;
  category: Category;
  title: string;
  file: string;
  gate?: string;
  enforceability?: string;
  version?: string;
  owner_agent?: string;
  item_count?: number;
  lang: LibraryDocSummary["lang"];
}

interface DocContent {
  id: string;
  title: string;
  file: string;
  content: string;
  version?: string;
  enforceability?: string;
  owner_agent?: string;
  review_items?: Array<{ id: string; review_status?: ReviewStatus; reviewer?: string; verified_on?: string }>;
}

// ── 문서 열람 탭 ─────────────────────────────────────────────────────────
// `marked`로 렌더링(표 포함 CommonMark 전체 지원) — 이전의 손수 만든 파서는
// 표 문법이 없어 design/dd 문서(표를 광범위하게 씀)가 깨져 보였다. 렌더 대상은
// 저장소에 커밋된 내부 문서(정책/절차/체크리스트/설계 가이드)뿐이고 사용자
// 입력이 이 경로로 들어올 방법이 없으므로(lib/library.ts는 고정 파일 목록만
// 읽음, 쓰기 경로 없음) XSS 표면이 아니다 — 이전 손수 파서도 동일 신뢰 모델로
// dangerouslySetInnerHTML을 이미 쓰고 있었다.
function MarkdownView({ text }: { text: string }) {
  const stripped = text.startsWith("---\n") ? text.slice(text.indexOf("\n---", 4) + 4).replace(/^\n+/, "") : text;
  const html = marked.parse(stripped, { async: false });
  // biome-ignore lint/security/noDangerouslySetInnerHtml: content comes from the static generated projection of committed docs (no user input, no write path)
  return <div className="library-doc-body" dangerouslySetInnerHTML={{ __html: html }} />;
}

function DocViewer({
  docs,
  allDocs,
  initialDocId,
}: {
  docs: DocSummary[];
  allDocs: DocSummary[];
  initialDocId?: string | null;
}) {
  // initialDocId — /wiki 등 다른 화면의 딥링크(?doc=<id>)로 특정 문서를 연 채로
  // 시작하는 마운트 훅(2026-10-23 위키 인앱 뷰어 설계 D5 규칙 4). 이후 전환은
  // 기존대로 이 화면 안에서만 일어난다.
  const t = useTranslations("pages.library");
  const tc = useTranslations("common");
  const [selectedId, setSelectedId] = useState<string | null>(initialDocId ?? null);
  const [detail, setDetail] = useState<DocContent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    setError(null);
    api
      .get<DocContent>(`/api/library/${selectedId}`)
      .then((r) => setDetail(r.data))
      .catch((err) => setError(err instanceof Error ? err.message : tc("errors.loadFailed")));
  }, [selectedId, tc]);

  // 페어 문서 전환 — frontmatter의 `counterpart:` 파일을 같은 카테고리 목록에서 찾는다.
  const counterpartDoc = useMemo(() => {
    if (!detail) return null;
    const m = detail.content.match(/^counterpart:\s*(\S+)\s*$/m);
    if (!m) return null;
    const targetFile = detail.file.replace(/[^/]+$/, m[1]);
    return allDocs.find((d) => d.file === targetFile) ?? null;
  }, [detail, allDocs]);

  return (
    <div className="library-layout">
      <div className="library-list-pane">
        <ul className="library-doc-list">
          {docs.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                className={`library-doc-item ${selectedId === d.id ? "library-doc-item-active" : ""}`}
                onClick={() => setSelectedId(d.id)}
              >
                <span className="library-doc-title">{d.title}</span>
                <span className="library-doc-meta">
                  <span className="library-doc-lang">{d.lang.toUpperCase()}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="library-content-pane">
        {!selectedId ? (
          <p className="text-[color:var(--muted-fg)] italic">{t("selectPrompt")}</p>
        ) : error ? (
          <p role="alert" className="text-[color:var(--red-fg)]">
            {error}
          </p>
        ) : !detail ? (
          <p>{tc("loading")}</p>
        ) : (
          <>
            <div className="library-content-head">
              <h2 className="library-content-title">{detail.title}</h2>
              {counterpartDoc && (
                <button type="button" className="library-tab" onClick={() => setSelectedId(counterpartDoc.id)}>
                  {counterpartDoc.lang === defaultLocale ? t("viewInKorean") : t("viewInEnglish")}
                </button>
              )}
              <code className="library-doc-path">{detail.file}</code>
            </div>
            {detail.review_items && detail.review_items.length > 0 && (
              <ul
                className="flex flex-wrap gap-x-3 gap-y-1 mb-3 text-[length:var(--fs-caption)]"
                aria-label={t("reviewStatusAria")}
              >
                {detail.review_items.map((i) => (
                  <li key={i.id}>
                    <span className="tabular-nums">{i.id}</span>
                    <ReviewBadgeChip item={i} />
                  </li>
                ))}
              </ul>
            )}
            <MarkdownView text={detail.content} />
          </>
        )}
      </div>
    </div>
  );
}

// 탭 순서. lib/library.ts의 LibraryCategory와 1:1 대응 — 라벨은
// pages.library.cat* 키로 렌더 시점에 해석한다.
const CATEGORY_TABS: Array<{ category: Category; key: string }> = [
  { category: "policy", key: "catPolicy" },
  { category: "procedure", key: "catProcedure" },
  { category: "checklist", key: "catChecklist" },
  { category: "manual", key: "catManual" },
  { category: "runbook", key: "catRunbook" },
  { category: "guideline", key: "catGuideline" },
  { category: "reference", key: "catReference" },
  { category: "template", key: "catTemplate" },
  { category: "design", key: "catDesign" },
  { category: "dd", key: "catDd" },
];

// 언어 필터 — 기본값은 전체. 문서는 ko/en 페어 파일로 관리되고 언어가 섞인
// 문서는 없으므로 필터는 ko/en만 좁혀 본다.
type LangFilter = LibraryDocSummary["lang"] | "all";
const LANG_OPTIONS: Array<{ value: LangFilter; key: string }> = [
  { value: "all", key: "langAll" },
  { value: "ko", key: "langKo" },
  { value: "en", key: "langEn" },
];

// ── 페이지 ─────────────────────────────────────────────────────────────────
export function LibraryView() {
  const t = useTranslations("pages.library");
  const tc = useTranslations("common");
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [docCategory, setDocCategory] = useState<Category>("policy");
  const [langFilter, setLangFilter] = useState<LangFilter>("all");
  // ?doc=<id> 딥링크 — 위키의 폴더 밖 매뉴얼 링크가 이 표면으로 온다(설계 D5-4/D7a).
  const deepLinkDocId = useSearchParams().get("doc");

  useEffect(() => {
    api
      .get<DocSummary[]>("/api/library")
      .then((r) => setDocs(r.data))
      .catch((err) => setError(err instanceof Error ? err.message : tc("errors.loadFailed")));
  }, [tc]);

  // 딥링크 문서가 현재 카테고리 탭에 안 보이면 해당 문서의 탭으로 옮겨 준다.
  useEffect(() => {
    const doc = (docs ?? []).find((d) => d.id === deepLinkDocId);
    if (doc) setDocCategory(doc.category);
  }, [docs, deepLinkDocId]);

  const docList = useMemo(
    () =>
      (docs ?? []).filter(
        (d): d is DocSummary => d.category === docCategory && (langFilter === "all" || d.lang === langFilter),
      ),
    [docs, docCategory, langFilter],
  );

  const categoryKey = CATEGORY_TABS.find((tab) => tab.category === docCategory)?.key;

  return (
    <main>
      <h1>{t("heading")}</h1>
      <p className="mt-[0.15rem] mb-3 text-[color:var(--muted-fg)] text-[length:var(--fs-body)]">{t("intro")}</p>
      {error && (
        <p role="alert" className="text-[color:var(--red-fg)]">
          {error}
        </p>
      )}
      {docs === null ? (
        <p>{tc("loading")}</p>
      ) : (
        <>
          <div className="library-tabs" role="tablist" aria-label={t("tabsAria")}>
            {CATEGORY_TABS.map(({ category, key }) => (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={docCategory === category}
                className={`library-tab ${docCategory === category ? "library-tab-active" : ""}`}
                onClick={() => setDocCategory(category)}
              >
                {t(key)}
              </button>
            ))}
          </div>
          <SectionToolbar
            title={categoryKey ? t(categoryKey) : docCategory}
            icon="📄"
            count={docList.length}
            filters={
              <label className="section-meta">
                {t("langLabel")}{" "}
                <select
                  value={langFilter}
                  onChange={(e) => setLangFilter(e.target.value as LangFilter)}
                  className="sizing-new-input sizing-new-input-sm"
                  aria-label={t("langFilterAria")}
                >
                  {LANG_OPTIONS.map(({ value, key }) => (
                    <option key={value} value={value}>
                      {t(key)}
                    </option>
                  ))}
                </select>
              </label>
            }
          />
          <DocViewer docs={docList} allDocs={docs} initialDocId={deepLinkDocId} />
        </>
      )}
    </main>
  );
}

// useSearchParams는 정적 렌더 시 Suspense 경계를 요구한다(route-decision과 같은 규약).
export default function LibraryPage() {
  return (
    <Suspense fallback={null}>
      <LibraryView />
    </Suspense>
  );
}
