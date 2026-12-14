"use client";

// Split from components/stages/MarketAnalysisStage.tsx (Wave U-3 decomposition); behavior unchanged.
// 2026-12-15 geography/value-chain revision: modal step machine, deferred candidate
// fetch, linked queueing for both new and rerun modes, legacy rerun geography step.
import { useState, useCallback, useRef } from "react";
import { api } from "../../../lib/api.ts";
import type { useMarketData } from "./useMarketData.ts";
import { useTranslations } from "next-intl";
import {
  canProceedFromGeographyStep,
  canToggleQueueSelection,
  buildLinkedQueuePayloads,
  initialLinkModalStep,
  type LinkModalStep,
  type MarketGeographyValue,
} from "../../../lib/link-analysis-queue.ts";

interface RelatedCandidate {
  name_ko: string;
  industry_id: string | null;
  relation: string;
  note: string | null;
  source: "link" | "analysis" | "proxy";
  linkSource?: string;
  linkStatus?: string;
  // ADR-0129 — 이미 등록된 활성 proxy_link 행에서 온 후보인지. locked 후보는
  // 재분석 시 자동 반영되므로 해제할 수 없고(선택 해제 불가), 기본 선택됨.
  locked: boolean;
}

interface LinkModalState {
  open: boolean;
  primaryName: string; // 이번에 분석(또는 재분석)할 대상
  rerunAnalysisId: string | null; // 재분석 모드일 때 대상 분석 id
  step: LinkModalStep;
  candidatesLoaded: boolean; // 후보 조회 시작 여부(1회만 조회)
  storedGeography: MarketGeographyValue | null; // 재분석 저장 범위(상속). null = 레거시 NULL·조회 실패·신규
  propagationItemId: string | null;
  candidates: RelatedCandidate[];
  industryKnown: boolean; // 대상이 산업 마스터에 등록되어 있는지
  selected: Set<string>;
  loading: boolean;
  running: boolean;
  // 방법론 패널 P0 — 대체/보완 관계는 사슬 후보에서 분리해 "대체 위협"으로 표출한다.
  substitutes: Array<{ name_ko: string; relation: string; note: string | null }>;
  /** 확정된/입력 중인 시장 범위. 신규: 폼에서 전달된 값. 레거시 재분석: 1단계 select 값. */
  marketGeography: "" | MarketGeographyValue;
}

const emptyLinkModal = (): LinkModalState => ({
  open: false,
  primaryName: "",
  rerunAnalysisId: null,
  step: "candidates",
  candidatesLoaded: false,
  storedGeography: null,
  propagationItemId: null,
  candidates: [],
  industryKnown: false,
  selected: new Set(),
  loading: false,
  running: false,
  substitutes: [],
  marketGeography: "",
});

export function useMarketLinking(prev: ReturnType<typeof useMarketData>) {
  const t = useTranslations("stages.s1.useMarketLinking");
  const ts = useTranslations("market.sizing");
  const tc = useTranslations("common");
  const {
    setError,
    newCode,
    setNewName,
    setNewCode,
    setNewGeography,
    setKsicResults,
    setShowNewForm,
    refreshOverview,
    setLinkNotice,
    urlSync,
    router,
    setLocalIndustry,
    setDetail,
  } = prev;

  // ── 가치사슬 연계 후보 모달 (S1 분석·재분석 범위 선택) ──
  const [linkModal, setLinkModal] = useState<LinkModalState>(emptyLinkModal);
  const epochRef = useRef(0);

  // ADR-0129 — 서버가 붙여준 linkSource/linkStatus로 "이미 등록된 활성 연계"
  // 여부를 판정하고, locked 후보는 기본 선택 상태로 미리 채운다.
  function markLocked(candidates: RelatedCandidate[]): RelatedCandidate[] {
    return candidates.map((c) => ({ ...c, locked: c.linkSource !== undefined && c.linkStatus === "active" }));
  }
  function preselectLocked(candidates: RelatedCandidate[]): Set<string> {
    return new Set(candidates.filter((c) => c.locked).map((c) => c.name_ko));
  }

  async function fetchCandidates(primaryName: string, epoch: number) {
    try {
      const r = await api.get<{
        industry: { id: string } | null;
        candidates: RelatedCandidate[];
        substitutes?: Array<{ name_ko: string; relation: string; note: string | null }>;
      }>(`/api/market-overview/related-candidates?name=${encodeURIComponent(primaryName)}`);
      if (epochRef.current !== epoch) return;
      if (r.data.candidates.length > 0 || (r.data.substitutes?.length ?? 0) > 0) {
        const candidates = markLocked(r.data.candidates);
        setLinkModal((p) => ({
          ...p,
          loading: false,
          candidatesLoaded: true,
          industryKnown: r.data.industry !== null,
          candidates,
          selected: preselectLocked(candidates),
          substitutes: r.data.substitutes ?? [],
        }));
        return;
      }
      // 저장된 후보(연계 링크·과거 분석)가 없으면 1차 가치사슬 연계 산업 분석을
      // 자동 실행해 관련 산업과 연관성을 먼저 보여준다 (사용자 결정 사항).
      setLinkModal((p) => ({ ...p, loading: true, industryKnown: r.data.industry !== null }));
      const p = await api.post<{
        industry: { id: string } | null;
        candidates: RelatedCandidate[];
        substitutes?: Array<{ name_ko: string; relation: string; note: string | null }>;
      }>("/api/market-overview/related-candidates", { name: primaryName });
      if (epochRef.current !== epoch) return;
      const candidates = markLocked(p.data.candidates);
      setLinkModal((prevState) => ({
        ...prevState,
        loading: false,
        candidatesLoaded: true,
        industryKnown: p.data.industry !== null,
        candidates,
        selected: preselectLocked(candidates),
        substitutes: p.data.substitutes ?? [],
      }));
    } catch {
      if (epochRef.current !== epoch) return;
      setLinkModal((p) => ({ ...p, loading: false }));
    }
  }

  function resetLinkModal() {
    epochRef.current += 1;
    setLinkModal(emptyLinkModal());
  }

  function closeLinkModal() {
    if (linkModal.running) return;
    resetLinkModal();
  }

  async function openLinkModal(
    primaryName: string,
    rerunAnalysisId: string | null = null,
    opts?: { marketGeography?: MarketGeographyValue; propagationItemId?: string | null },
  ) {
    const epoch = ++epochRef.current;
    if (rerunAnalysisId === null) {
      const geography = opts?.marketGeography;
      if (!geography) {
        setError(ts("geography.required"));
        return;
      }
      setLinkModal({
        ...emptyLinkModal(),
        open: true,
        primaryName,
        rerunAnalysisId: null,
        step: initialLinkModalStep(null, null),
        candidatesLoaded: true,
        storedGeography: null,
        propagationItemId: null,
        loading: true,
        marketGeography: geography,
      });
      await fetchCandidates(primaryName, epoch);
      return;
    }

    // 재분석: 목록 lookup으로 저장 범위를 확인한다. 조회 실패는 fail-safe로
    // 레거시 NULL과 동일하게 지리 확인 단계를 노출한다.
    let storedGeography: MarketGeographyValue | null = null;
    try {
      const r = await api.get<{ analyses: Array<{ id: string; market_geography?: string | null }> }>(
        "/api/market-overview/analyses",
      );
      const row = r.data.analyses.find((a) => a.id === rerunAnalysisId);
      if (row?.market_geography === "domestic" || row?.market_geography === "global") {
        storedGeography = row.market_geography;
      }
    } catch {
      storedGeography = null;
    }
    if (epochRef.current !== epoch) return;

    const step = initialLinkModalStep(rerunAnalysisId, storedGeography);
    const candidateStep = step === "candidates";
    setLinkModal({
      ...emptyLinkModal(),
      open: true,
      primaryName,
      rerunAnalysisId,
      step,
      candidatesLoaded: candidateStep,
      storedGeography,
      propagationItemId: opts?.propagationItemId ?? null,
      loading: candidateStep,
      marketGeography: candidateStep ? (storedGeography ?? "") : "",
    });
    if (candidateStep) {
      await fetchCandidates(primaryName, epoch);
    }
  }

  function nextFromGeographyStep() {
    if (!canProceedFromGeographyStep(linkModal.marketGeography)) return;
    if (linkModal.running) return;
    const shouldFetch = !linkModal.candidatesLoaded;
    setLinkModal((prevState) => ({
      ...prevState,
      step: "candidates",
      ...(shouldFetch ? { candidatesLoaded: true, loading: true } : {}),
    }));
    if (shouldFetch) void fetchCandidates(linkModal.primaryName, epochRef.current);
  }

  function backToGeographyStep() {
    if (linkModal.running) return;
    if (linkModal.rerunAnalysisId === null || linkModal.storedGeography !== null) return;
    setLinkModal((prevState) => ({ ...prevState, step: "geography" }));
  }

  // 1차 가치사슬 연계 산업 분석 재실행 — 모달 안에서 수동으로 다시 돌릴 수 있다.
  async function rerunProxyAnalysis() {
    if (linkModal.loading || linkModal.running) return;
    const epoch = epochRef.current;
    setLinkModal((prev) => ({ ...prev, loading: true }));
    try {
      const p = await api.post<{
        industry: { id: string } | null;
        candidates: RelatedCandidate[];
        substitutes?: Array<{ name_ko: string; relation: string; note: string | null }>;
      }>("/api/market-overview/related-candidates", { name: linkModal.primaryName });
      if (epochRef.current !== epoch) return;
      const candidates = markLocked(p.data.candidates);
      setLinkModal((prev) => ({
        ...prev,
        loading: false,
        candidatesLoaded: true,
        industryKnown: p.data.industry !== null,
        candidates,
        substitutes: p.data.substitutes ?? [],
        // 재실행으로 새로 온 locked 후보도 선택 목록에 포함시키되, 사용자가
        // 이미 직접 고른(비-locked) 선택은 유지한다.
        selected: new Set([...prev.selected, ...preselectLocked(candidates)]),
      }));
    } catch {
      if (epochRef.current !== epoch) return;
      setLinkModal((prev) => ({ ...prev, loading: false }));
    }
  }

  // 레드팀 가드레일 — 대기 큐 상한: 무제한 큐는 비용·시간 폭탄이 된다.
  // 잠금 후보·primary·비허용 관계는 상한에서 제외한다(Q-3, D-5).
  function toggleCandidate(name: string, locked: boolean) {
    if (locked) return; // 등록된 연계 후보는 재분석에 자동 반영되어 해제할 수 없다.
    setLinkModal((prev) => {
      const selected = new Set(prev.selected);
      if (selected.has(name)) selected.delete(name);
      else {
        if (!canToggleQueueSelection(selected, prev.candidates, prev.primaryName, name)) return prev;
        selected.add(name);
      }
      return { ...prev, selected };
    });
  }

  async function runWithSelections() {
    if (linkModal.running) return;
    const geography = linkModal.storedGeography ?? linkModal.marketGeography;
    if (!geography) {
      setError(ts("geography.required"));
      return;
    }
    setLinkModal((prev) => ({ ...prev, running: true }));
    setError(null);
    try {
      let anchorId: string;
      let effectiveGeography: MarketGeographyValue = geography;
      if (linkModal.rerunAnalysisId) {
        // 재분석: 저장 범위 보유면 본문에 범위 미전송(상속), 레거시 NULL이면 명시 선언 전송(D-16)
        const rerunRes = await api.post<{
          analysis_id: string;
          status: string;
          reused?: boolean;
          market_geography?: string | null;
        }>(`/api/market-overview/analyses/${encodeURIComponent(linkModal.rerunAnalysisId)}/rerun`, {
          ...(linkModal.storedGeography === null ? { market_geography: geography } : {}),
          ...(linkModal.propagationItemId ? { propagation_item_id: linkModal.propagationItemId } : {}),
        });
        anchorId = rerunRes.data.analysis_id;
        effectiveGeography =
          rerunRes.data.market_geography === "domestic" || rerunRes.data.market_geography === "global"
            ? rerunRes.data.market_geography
            : geography;
      } else {
        const res = await api.post<{ analysis_id: string; reused?: boolean; market_geography?: string }>(
          "/api/market-overview/analyses",
          {
            name_ko: linkModal.primaryName,
            ksic_code: newCode.trim() || undefined,
            market_geography: geography,
          },
        );
        // D-10: 대상 생성/재사용 성공 시 신규 폼 초기화
        setNewName("");
        setNewCode("");
        setNewGeography("");
        setKsicResults(null);
        setShowNewForm(false);
        anchorId = res.data.analysis_id;
        // reused:true여도 연계를 모두 큐잉한다(Q-1, D-18).
      }
      const payloads = buildLinkedQueuePayloads({
        primaryName: linkModal.primaryName,
        anchorAnalysisId: anchorId,
        marketGeography: effectiveGeography,
        candidates: linkModal.candidates,
        selected: linkModal.selected,
      });
      let extraCount = 0;
      for (const payload of payloads) {
        try {
          await api.post("/api/market-overview/analyses", payload);
          extraCount++; // 신규 생성(202/201)과 대상 산업 재사용(200 reused) 모두 성공으로 센다
        } catch (err) {
          await refreshOverview();
          resetLinkModal();
          if (extraCount > 0) {
            setLinkNotice(t("p1LinkedIndustryIesQueued", { p1: extraCount, p2: linkModal.primaryName }));
          }
          setError(
            t("linkedQueuePartialFailure", {
              p1: extraCount,
              p2: payload.name_ko,
              p3: err instanceof Error ? err.message : tc("analysisStartFailed"),
            }),
          );
          return;
        }
      }
      await refreshOverview();
      resetLinkModal();
      if (extraCount > 0) {
        setLinkNotice(t("p1LinkedIndustryIesQueued", { p1: extraCount, p2: linkModal.primaryName }));
      }
    } catch (err) {
      // 대상 POST 실패 — 범위 불일치 409(active_analysis_geography_mismatch) 포함.
      // 모달 유지(2단계), running=false. 레거시 재분석이면 "이전"으로 1단계 복귀 가능.
      setError(err instanceof Error ? err.message : tc("analysisStartFailed"));
      setLinkModal((prev) => ({ ...prev, running: false }));
    }
  }

  const backToList = useCallback(() => {
    if (urlSync) router.replace("/market");
    else setLocalIndustry(null);
    setDetail(null);
  }, [urlSync, router, setLocalIndustry, setDetail]);

  // 재분석: 실패 재시작 또는 분석일 경과에 따른 데이터 갱신. 새 버전으로 쌓임.
  const STALE_DAYS = 90;
  const relDate = (d: string | null) => {
    if (!d) return null;
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
    if (days <= 0) return t("today");
    if (days < 30) return t("p1DAgo", { p1: days });
    if (days < 365) return t("p1MoAgo", { p1: Math.floor(days / 30) });
    return t("p1YrAgo", { p1: Math.floor(days / 365) });
  };
  async function rerunAnalysis(analysisId: string, industryName: string) {
    // 재분석도 연관 산업 선택 모달을 거친다 — 저장 범위 보유/레거시 분기는 openLinkModal이 판정한다.
    await openLinkModal(industryName, analysisId);
  }
  return {
    backToList,
    STALE_DAYS,
    openLinkModal,
    relDate,
    rerunAnalysis,
    linkModal,
    setLinkModal,
    closeLinkModal,
    nextFromGeographyStep,
    backToGeographyStep,
    toggleCandidate,
    rerunProxyAnalysis,
    runWithSelections,
  };
}
