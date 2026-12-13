"use client";

// 가치사슬 전파 패널 (design 2026-12-12-s1-consistency-design §6.3, 결정 5 조각 1 ②).
//
// A 산업의 보정·재분석이 B 산업의 숫자와 관련된다는 사실을 B의 소유자에게 알린다.
// **A의 보정은 B의 저장 버전을 다시 쓰지 않는다** — 여기서 하는 일은 보여주기와
// 두 가지 사람 행동뿐이다:
//   - 반영: 기존 `/rerun`(+ `propagation_item_id`)으로 재분석을 시작한다(자동 아님),
//   - 무시: 사유를 적어야 닫힌다(사유 없는 무시는 서버가 400으로 거절한다).
// 방향: 원점이 B의 고객이면 "반영 필요"(노란 칩), 공급자면 "참고"(회색 칩 — 흐르는
// 수치가 없는 안내). 문구는 전부 카탈로그가 소유한다(`stages.s1.propagationPanel`).
import { useEffect, useState } from "react";
import { api } from "../../../lib/api.ts";
import { useTranslations } from "next-intl";
import type { PropagationCounts, PropagationItem, PropagationPairView, PropagationSummaryView } from "./types.ts";

export type { PropagationCounts, PropagationItem, PropagationPairView, PropagationSummaryView };

/** 목록 행의 칩 — 순수 표시 컴포넌트(테스트가 두 로케일로 렌더한다). */
export function PropagationChip({ counts }: { counts?: PropagationCounts | null }) {
  const t = useTranslations("stages.s1.industryTable");
  if (!counts || counts.open <= 0) return null;
  if (counts.needs_action > 0) {
    return (
      <span className="status-chip status-amber" data-testid="propagation-chip" title={t("propagationNeededTitle")}>
        {t("propagationNeeded")}
        {counts.needs_action > 1 ? ` ${counts.needs_action}` : ""}
      </span>
    );
  }
  return (
    <span
      className="status-chip status-not-started"
      data-testid="propagation-chip-reference"
      title={t("propagationReferenceTitle")}
    >
      {t("propagationReference")}
    </span>
  );
}

const fmt = (v: number | null, digits = 2): string => (v == null ? "—" : v.toFixed(digits));

const pairText = (p: PropagationPairView | undefined, digits = 2): string =>
  `${fmt(p?.from ?? null, digits)} → ${fmt(p?.to ?? null, digits)}`;

const pctText = (p: PropagationPairView | undefined): string => pairText(p, 1);

/**
 * 순수 패널 — 데이터와 콜백만 받는다(렌더 테스트가 이 컴포넌트를 쓴다).
 * 컨테이너(`PropagationPanel`)가 서버 호출과 로컬 상태를 맡는다.
 */
export function PropagationPanelView({
  items,
  canAct,
  busyId,
  error,
  dismissCandidate,
  dismissReason,
  onStartDismiss,
  onCancelDismiss,
  onReasonChange,
  onRerun,
  onDismiss,
  title,
  actionNeededLabel,
  referenceLabel,
  rerunLabel,
  dismissLabel,
  confirmDismissLabel,
  cancelLabel,
  reasonLabel,
  reasonPlaceholder,
  anchorLabel,
  bottomUpLabel,
  weightedLabel,
}: {
  items: PropagationItem[];
  canAct: boolean;
  busyId: string | null;
  error: string | null;
  dismissCandidate: string | null;
  dismissReason: string;
  onStartDismiss: (id: string) => void;
  onCancelDismiss: () => void;
  onReasonChange: (value: string) => void;
  onRerun: (id: string) => void;
  onDismiss: (id: string) => void;
  title: string;
  actionNeededLabel: string;
  referenceLabel: string;
  rerunLabel: string;
  dismissLabel: string;
  confirmDismissLabel: string;
  cancelLabel: string;
  reasonLabel: string;
  reasonPlaceholder: string;
  anchorLabel: string;
  bottomUpLabel: string;
  weightedLabel: string;
}) {
  const live = items.filter((i) => i.state === "open" || i.state === "rerun_started");
  if (live.length === 0) return null;
  return (
    <section aria-label={title} className="market-section sizing-step" data-testid="propagation-panel">
      <h3 className="sizing-step-title text-[length:var(--fs-body)]">{title}</h3>
      {error && (
        <p role="alert" className="text-[color:var(--red-fg)] text-[length:var(--fs-caption)]">
          {error}
        </p>
      )}
      <ul className="market-section sizing-note-list" style={{ listStyle: "none", padding: 0 }}>
        {live.map((item) => {
          const actionNeeded = item.kind === "action_needed";
          const open = item.state === "open";
          return (
            <li key={item.id} className="py-2" data-testid={`propagation-item-${item.kind}`}>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className={actionNeeded ? "status-chip status-amber" : "status-chip status-not-started"}>
                  {actionNeeded ? actionNeededLabel : referenceLabel}
                </span>
                <strong>{item.root_industry_name ?? item.root_industry_id}</strong>
                <span className="text-[length:var(--fs-caption)] text-[color:var(--muted-fg)]">
                  {item.relation} · {item.depth}
                </span>
              </div>
              {item.summary && (
                <p className="text-[length:var(--fs-caption)] tabular-nums" data-testid="propagation-summary">
                  {`${anchorLabel} ${pairText(item.summary.anchor)} · ${bottomUpLabel} ${pctText(item.summary.bottomUpCagr)}% · ${weightedLabel} ${pctText(item.summary.weightedCagr)}%`}
                </p>
              )}
              {item.last_error && (
                <p className="text-[length:var(--fs-caption)] text-[color:var(--red-fg)]" role="alert">
                  {item.last_error}
                </p>
              )}
              {actionNeeded && canAct && open && (
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    disabled={busyId !== null}
                    onClick={() => onRerun(item.id)}
                  >
                    {rerunLabel}
                  </button>
                  {dismissCandidate === item.id ? (
                    <>
                      <label className="text-[length:var(--fs-caption)]">
                        {reasonLabel}{" "}
                        <input
                          value={dismissReason}
                          onChange={(e) => onReasonChange(e.target.value)}
                          placeholder={reasonPlaceholder}
                          className="sizing-new-input sizing-new-input-sm"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={busyId !== null || dismissReason.trim().length === 0}
                        onClick={() => onDismiss(item.id)}
                      >
                        {confirmDismissLabel}
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={busyId !== null}
                        onClick={onCancelDismiss}
                      >
                        {cancelLabel}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={busyId !== null}
                      onClick={() => onStartDismiss(item.id)}
                    >
                      {dismissLabel}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 서버 호출 + 로컬 상태 — 리포트에 마운트되는 컨테이너. */
export function PropagationPanel({
  analysisId,
  items,
  canAct,
}: {
  analysisId: string | null;
  items: PropagationItem[] | null | undefined;
  canAct: boolean;
}) {
  const t = useTranslations("stages.s1.propagationPanel");
  const [current, setCurrent] = useState<PropagationItem[]>(items ?? []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dismissCandidate, setDismissCandidate] = useState<string | null>(null);
  const [dismissReason, setDismissReason] = useState("");

  useEffect(() => {
    setCurrent(items ?? []);
  }, [items]);

  async function rerun(id: string) {
    if (!analysisId) return;
    setBusyId(id);
    setError(null);
    try {
      await api.post(`/api/market-overview/analyses/${encodeURIComponent(analysisId)}/rerun`, {
        propagation_item_id: id,
      });
      setCurrent((cur) => cur.map((i) => (i.id === id ? { ...i, state: "rerun_started", last_error: null } : i)));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("requestFailed"));
    } finally {
      setBusyId(null);
    }
  }

  async function dismiss(id: string) {
    const reason = dismissReason.trim();
    if (!reason) return;
    setBusyId(id);
    setError(null);
    try {
      await api.patch(`/api/market-overview/propagation/${encodeURIComponent(id)}`, { reason });
      setCurrent((cur) => cur.map((i) => (i.id === id ? { ...i, state: "dismissed", dismissed_reason: reason } : i)));
      setDismissCandidate(null);
      setDismissReason("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("requestFailed"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PropagationPanelView
      items={current}
      canAct={canAct}
      busyId={busyId}
      error={error}
      dismissCandidate={dismissCandidate}
      dismissReason={dismissReason}
      onStartDismiss={(id) => {
        setDismissCandidate(id);
        setDismissReason("");
      }}
      onCancelDismiss={() => setDismissCandidate(null)}
      onReasonChange={setDismissReason}
      onRerun={(id) => void rerun(id)}
      onDismiss={(id) => void dismiss(id)}
      title={t("title")}
      actionNeededLabel={t("actionNeeded")}
      referenceLabel={t("reference")}
      rerunLabel={t("rerun")}
      dismissLabel={t("dismiss")}
      confirmDismissLabel={t("confirmDismiss")}
      cancelLabel={t("cancel")}
      reasonLabel={t("reasonLabel")}
      reasonPlaceholder={t("reasonPlaceholder")}
      anchorLabel={t("anchorLabel")}
      bottomUpLabel={t("bottomUpLabel")}
      weightedLabel={t("weightedLabel")}
    />
  );
}
