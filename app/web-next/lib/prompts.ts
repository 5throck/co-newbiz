// 프롬프트 레지스트리 접근 헬퍼 — 호출 지점은 키로만 프롬프트·에이전트 메타를 참조한다.
// SSOT: prompts/prompts.json (→ prompts.generated.ts, 재생성 스크립트로만 갱신).
import { PROMPTS, type PromptKey } from "./prompts.generated.ts";
import type { AgentCallMeta, LlmMessage } from "./llm.ts";

export type { PromptKey };

/** 키에 해당하는 시스템 프롬프트 원문. */
export function promptSystem(key: PromptKey): string {
  return PROMPTS[key].system;
}

/** 키에 해당하는 시스템 메시지(완전한 LlmMessage). */
export function systemMessage(key: PromptKey): LlmMessage {
  return { role: "system", content: PROMPTS[key].system };
}

/**
 * 키에 해당하는 런 장부(AgentCallMeta) 메타. agent=null인 항목은 호출 시점
 * 에이전트 키 오버라이드가 필수다.
 *
 * purpose는 카탈로그(프롬프트 SSOT) purpose를 기본값으로 유지한다 — /api/flows/runs의
 * catalogMatched·단계/활동 귀속(purpose → PM_CATALOG)이 정확 일치에 의존하므로 호출
 * 지점은 purpose를 동적 자유 문자열로 덮어쓰지 않는다. 세부 구분(단계·라운드·역할·
 * purposeDetail 등)은 `detail` 메타로 넘긴다. 기존 호출자 호환을 위해 purpose 오버라이드
 * 자체는 막지 않지만, 카탈로그 귀속이 필요한 호출은 오버라이드 없이 detail을 쓴다.
 * contextType/contextId/detail과 ADR-0155 프로젝트 메타는 그대로 전달한다.
 */
export function promptAgent(key: PromptKey, overrides: Partial<AgentCallMeta> = {}): AgentCallMeta {
  const entry = PROMPTS[key];
  const agentKey = overrides.key ?? entry.agent;
  if (!agentKey) throw new Error(`prompt '${key}' has no static agent — pass overrides.key`);
  return {
    key: agentKey,
    purpose: overrides.purpose ?? entry.purpose,
    contextType: overrides.contextType,
    contextId: overrides.contextId,
    ...(overrides.projectId !== undefined ? { projectId: overrides.projectId } : {}),
    ...(overrides.functionName !== undefined ? { functionName: overrides.functionName } : {}),
    ...(overrides.promptHash !== undefined ? { promptHash: overrides.promptHash } : {}),
    ...(overrides.detail !== undefined ? { detail: overrides.detail } : {}),
  };
}
