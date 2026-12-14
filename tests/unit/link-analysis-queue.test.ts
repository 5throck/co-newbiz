// Linked-industry queue pure helpers (design 2026-12-15-s1-new-analysis-geography-value-chain-design §5.1).
import { describe, expect, test } from "bun:test";
import {
  LINKED_RELATIONS,
  MAX_QUEUE_SELECTIONS,
  buildLinkedQueuePayloads,
  canProceedFromGeographyStep,
  canSubmitNewAnalysisForm,
  canToggleQueueSelection,
  initialLinkModalStep,
  isQueueableRelation,
  queueableLinkedNames,
} from "../../app/web-next/lib/link-analysis-queue.ts";

const cand = (name_ko: string, relation: string, locked = false) => ({ name_ko, relation, locked });

describe("link-analysis-queue helpers", () => {
  test("1. initialLinkModalStep — new never uses the geography step; only legacy rerun does", () => {
    expect(initialLinkModalStep(null, null)).toBe("candidates");
    expect(initialLinkModalStep(null, "domestic")).toBe("candidates");
    expect(initialLinkModalStep("a1", "domestic")).toBe("candidates");
    expect(initialLinkModalStep("a1", "global")).toBe("candidates");
    expect(initialLinkModalStep("a1", null)).toBe("geography");
  });

  test("2. canSubmitNewAnalysisForm requires a name and a geography", () => {
    expect(canSubmitNewAnalysisForm("", "global")).toBe(false);
    expect(canSubmitNewAnalysisForm("   ", "global")).toBe(false);
    expect(canSubmitNewAnalysisForm("로봇", "")).toBe(false);
    expect(canSubmitNewAnalysisForm("로봇", "global")).toBe(true);
    expect(canSubmitNewAnalysisForm("로봇", "domestic")).toBe(true);
  });

  test("3. canProceedFromGeographyStep requires domestic or global", () => {
    expect(canProceedFromGeographyStep("")).toBe(false);
    expect(canProceedFromGeographyStep("domestic")).toBe(true);
    expect(canProceedFromGeographyStep("global")).toBe(true);
  });

  test("4. queueableLinkedNames excludes locked, primary and non-whitelisted; keeps candidate-list order", () => {
    const candidates = [
      cand("잠금", "전방", true),
      cand("비허용", "대체"),
      cand("대상", "전방"),
      cand("후방산업", "후방"),
      cand("전방산업", "전방"),
    ];
    const selected = new Set(["전방산업", "잠금", "비허용", "대상", "후방산업"]);
    expect(queueableLinkedNames(selected, candidates, "대상")).toEqual(["후방산업", "전방산업"]);
  });

  test("5. cap (Q-3) counts only newly queued non-locked whitelisted candidates", () => {
    const candidates = [
      cand("잠금1", "전방", true),
      cand("잠금2", "후방", true),
      cand("산업1", "전방"),
      cand("산업2", "전전방"),
      cand("산업3", "후방"),
      cand("산업4", "후후방"),
      cand("산업5", "전방"),
      cand("산업6", "후방"),
    ];
    // locked candidates are preselected but never consume the cap
    const selected = new Set(["잠금1", "잠금2"]);
    expect(queueableLinkedNames(selected, candidates, "대상")).toEqual([]);
    expect(canToggleQueueSelection(selected, candidates, "대상", "잠금1")).toBe(false);
    for (const name of ["산업1", "산업2", "산업3", "산업4", "산업5"]) {
      expect(canToggleQueueSelection(selected, candidates, "대상", name)).toBe(true);
      selected.add(name);
    }
    expect(queueableLinkedNames(selected, candidates, "대상").length).toBe(MAX_QUEUE_SELECTIONS);
    expect(canToggleQueueSelection(selected, candidates, "대상", "산업6")).toBe(false);
    // deselecting an already selected item is always allowed
    expect(canToggleQueueSelection(selected, candidates, "대상", "산업1")).toBe(true);
    // the locked candidates themselves stay fixed
    expect(canToggleQueueSelection(selected, candidates, "대상", "잠금2")).toBe(false);
    // button count equals the queueable count (locked excluded)
    expect(queueableLinkedNames(selected, candidates, "대상")).toHaveLength(5);
  });

  test("6. buildLinkedQueuePayloads — empty selection, anchor, geography, candidate order", () => {
    const candidates = [
      cand("잠금", "전방", true),
      cand("후방산업", "후방"),
      cand("비허용", "연관"),
      cand("전방산업", "전방"),
    ];
    expect(
      buildLinkedQueuePayloads({
        primaryName: "대상",
        anchorAnalysisId: "an-1",
        marketGeography: "domestic",
        candidates,
        selected: new Set(["잠금"]),
      }),
    ).toEqual([]);

    const payloads = buildLinkedQueuePayloads({
      primaryName: "대상",
      anchorAnalysisId: "an-1",
      marketGeography: "global",
      candidates,
      selected: new Set(["전방산업", "잠금", "비허용", "후방산업"]),
    });
    expect(payloads).toEqual([
      {
        name_ko: "후방산업",
        after_analysis_id: "an-1",
        linked_relation: "후방",
        market_geography: "global",
      },
      {
        name_ko: "전방산업",
        after_analysis_id: "an-1",
        linked_relation: "전방",
        market_geography: "global",
      },
    ]);
    expect(payloads.every((p) => p.market_geography === "global")).toBe(true);
  });

  test("7. isQueueableRelation accepts only the four server relations", () => {
    for (const r of LINKED_RELATIONS) expect(isQueueableRelation(r)).toBe(true);
    expect(LINKED_RELATIONS).toEqual(["전방", "전전방", "후방", "후후방"]);
    expect(isQueueableRelation("대체")).toBe(false);
    expect(isQueueableRelation("연관")).toBe(false);
    expect(isQueueableRelation("")).toBe(false);
  });
});
