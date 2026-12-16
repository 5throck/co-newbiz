// ADR-0128 — 런타임 PM 에이전트 질의 엔드포인트. 모든 LLM 질의는 이 seam을
// 거친 에이전트 실행으로 처리되고 런 장부(llm_call_log)에 기록된다. 산출물은
// 제안 전용 — 결정·기록은 기존 인간 게이트 UI를 통해서만 가능하다(경계 #2).
import { getDb } from "../../../../../../db/client.ts";
import { appendAudit } from "../../../../../../db/lib/access-control.ts";
import { authenticate, requireBusinessActor } from "../../../../lib/auth.ts";
import { badRequest, ok } from "../../../../lib/envelope.ts";
import { routeTask } from "../../../../lib/pm-router.ts";
import { resolveRequestLocale } from "../../../../lib/request-locale.ts";
import { runOpportunityEvaluationChain, chainAsk } from "../../../../lib/agent-chains.ts";
import { completeOrFallback } from "../../../../lib/llm.ts";
import { renderPrompt } from "../../../../lib/prompts.ts";
import { prose } from "../../../../lib/localization/prose.ts";
import { translateProseRef } from "../../../../lib/localization/server-prose.ts";
import { AGENT_REGISTRY } from "../../../../lib/agent-registry.generated.ts";

interface OppLite {
  id: string;
  name: string;
  market_scope: string | null;
  rationale: string | null;
  attractiveness_score: number | null;
  synergy_score: number | null;
}

export async function POST(request: Request) {
  const auth = authenticate(request);
  if (!auth.ok) return auth.response;
  const ctxUser = auth.auth;
  const denied = requireBusinessActor(ctxUser, "write", {
    viewerMessage: "Agent queries require the analyst role or higher.",
  });
  if (denied) return denied;

  // Resolve the output locale before the request body is consumed (the resolver
  // reads a cloned body to honor an explicit `locale` value).
  const outputLocale = await resolveRequestLocale(request, { userId: ctxUser.userId });
  const body = (await request.json().catch(() => null)) as {
    query?: string;
    opportunityId?: string;
    projectId?: string;
    industryName?: string;
  } | null;
  const query = body?.query?.trim();
  if (!query) return badRequest("query_required", "query is required.");

  const routeCtx = {
    opportunityId: body?.opportunityId,
    projectId: body?.projectId,
    industryName: body?.industryName,
  };

  const decision = await routeTask(query, routeCtx, outputLocale);
  const db = getDb();

  // ── 체인 모드: 기회 종합 평가 ──
  if (decision.mode === "chain" && decision.chain === "opportunity_evaluation") {
    const oppId = routeCtx.opportunityId;
    if (!oppId)
      return badRequest("context_required", "The opportunity assessment chain requires the opportunityId context.");
    const opp = db
      .query(
        "SELECT id, name, market_scope, rationale, attractiveness_score, synergy_score FROM opportunity WHERE id = ? AND deleted_at IS NULL",
      )
      .get(oppId) as OppLite | undefined;
    if (!opp) return badRequest("context_invalid", "Opportunity not found.");

    const factorRow = db.query("SELECT factors_json FROM opportunity WHERE id = ?").get(oppId) as
      | { factors_json: string | null }
      | undefined;
    let factors = { opportunity: [] as string[], risk: [] as string[] };
    if (factorRow?.factors_json) {
      try {
        const parsed = JSON.parse(factorRow.factors_json) as { opportunity?: string[]; risk?: string[] };
        factors = { opportunity: parsed.opportunity ?? [], risk: parsed.risk ?? [] };
      } catch {
        /* 파싱 실패 — 빈 요인 */
      }
    }

    const result = await runOpportunityEvaluationChain(
      {
        opportunityId: opp.id,
        name: opp.name,
        marketScope: opp.market_scope,
        rationale: opp.rationale,
        attractivenessScore: opp.attractiveness_score,
        factors,
      },
      chainAsk,
      { outputLocale },
    );
    appendAudit(db, {
      actor: ctxUser.userId,
      action: "agent_chain_run",
      target: `${decision.chain}:${oppId}`,
      now: new Date().toISOString(),
    });
    return ok(
      {
        mode: "chain" as const,
        chain: result.chain,
        answer: result.answer,
        steps: result.steps,
        proposalOnly: true,
      },
      200,
    );
  }

  // ── 단일 에이전트 모드 ──
  const entry = AGENT_REGISTRY.find((a) => a.key === decision.agentKey);
  const contextLines = [
    routeCtx.opportunityId
      ? (() => {
          const opp = db
            .query(
              "SELECT id, name, market_scope, status, attractiveness_score, synergy_score, rationale FROM opportunity WHERE id = ? AND deleted_at IS NULL",
            )
            .get(routeCtx.opportunityId) as (OppLite & { status: string }) | undefined;
          return opp
            ? `Opportunity: ${opp.name} (status ${opp.status}, attractiveness ${opp.attractiveness_score ?? "—"}, synergy ${opp.synergy_score ?? "—"})\nRationale: ${opp.rationale ?? "none"}`
            : null;
        })()
      : null,
    routeCtx.industryName ? `Industry: ${routeCtx.industryName}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const rendered = renderPrompt("pm.agent_query", {
    outputLocale,
    agentKey: decision.agentKey ?? "pm",
    params: {
      hasAgent: Boolean(entry),
      agentName: entry?.name ?? "",
      agentKey: entry?.key ?? "",
      agentRole: entry?.role ?? "",
      hasContext: contextLines.length > 0,
      contextLines,
      query,
    },
  });
  const res = await completeOrFallback(
    rendered.messages,
    () => translateProseRef(prose("payload.agent_query.fallback"), outputLocale),
    {
      maxTokens: 1400,
      agent: {
        ...rendered.agent,
        contextType: routeCtx.opportunityId
          ? "opportunity"
          : routeCtx.projectId
            ? "project"
            : routeCtx.industryName
              ? "industry"
              : undefined,
        contextId: routeCtx.opportunityId ?? routeCtx.projectId,
      },
    },
  );

  appendAudit(db, {
    actor: ctxUser.userId,
    action: "agent_query",
    target: `${decision.agentKey ?? "pm"}:${query.slice(0, 40)}`,
    now: new Date().toISOString(),
  });
  return ok(
    {
      mode: "single" as const,
      agentKey: decision.agentKey ?? "pm",
      task: decision.task,
      answer: res.text,
      source: res.source,
      classifiedBy: decision.classifiedBy,
      proposalOnly: true,
    },
    200,
  );
}
