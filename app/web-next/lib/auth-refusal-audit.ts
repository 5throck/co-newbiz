// Central auth-gate refusal auditing (design
// 2026-12-21-auth-audit-findings-remediation-design §3.2, finding #6).
//
// Every 401/403 refusal of the central gate writes one bounded `auth_denied.*`
// audit row (deduped per trusted identity bucket + route prefix + code within
// a 60 s window so anonymous route scanning cannot flood the append-only
// audit table). No header, cookie, bearer token, CSRF value or password ever
// reaches this module — only fixed-enum codes/details and the request context
// built by lib/auth.ts.

import type { Database } from "bun:sqlite";
import { getDb } from "../../../db/client.ts";
import { ANONYMOUS_ACTOR, appendAudit, sanitizeAuditText } from "../../../db/lib/access-control.ts";
import type { AuthRequestContext } from "./auth.ts";

export type AuthDenialCode =
  | "unauthorized"
  | "insufficient_scope"
  | "csrf_rejected"
  | "csrf_missing"
  | "csrf_token_mismatch"
  | "must_change_password"
  | "human_only"
  | "admin_required"
  | "role_forbidden"
  | "role_required";

export const AUTH_DENIAL_AUDIT_WINDOW_MS = 60_000;
export const AUTH_DENIAL_AUDIT_MAX_KEYS = 5_000;

export interface RecordAuthDenialInput {
  code: AuthDenialCode;
  actor: string;
  context: AuthRequestContext;
  detail?: string | null;
  nowMs?: number;
}

/** key -> insertion/seen timestamp (ms). Bounded by AUTH_DENIAL_AUDIT_MAX_KEYS. */
const denialWindows = new Map<string, number>();

/** Test-only reset of the in-memory dedupe map. */
export function resetAuthRefusalAuditForTests(): void {
  denialWindows.clear();
}

/** "/" + the first two non-empty pathname segments (e.g. /api/projects). */
export function routePrefix(path: string): string {
  const segments = path.split("/").filter(Boolean).slice(0, 2);
  return segments.length > 0 ? `/${segments.join("/")}` : "/";
}

function dedupeKey(actor: string, context: AuthRequestContext, code: AuthDenialCode): string {
  const prefix = routePrefix(context.path);
  if (actor === ANONYMOUS_ACTOR) return `${context.identityKey}|${prefix}|${code}`;
  return `${context.identityKey}|${actor}|${prefix}|${code}`;
}

/** Sweep expired windows and, past the cap, evict the oldest insertion. */
function boundDedupeMap(now: number): void {
  if (denialWindows.size < AUTH_DENIAL_AUDIT_MAX_KEYS) return;
  for (const [key, seenAt] of denialWindows) {
    if (now - seenAt >= AUTH_DENIAL_AUDIT_WINDOW_MS) denialWindows.delete(key);
  }
  while (denialWindows.size >= AUTH_DENIAL_AUDIT_MAX_KEYS) {
    const oldest = denialWindows.keys().next().value;
    if (oldest === undefined) break;
    denialWindows.delete(oldest);
  }
}

/**
 * Record one gate-refusal audit row. Deduped per identity bucket + route prefix
 * + code inside AUTH_DENIAL_AUDIT_WINDOW_MS. Audit failures are logged as one
 * structured JSON line and never throw — a refusal response must be returned
 * unchanged even when the audit write fails.
 */
export function recordAuthDenial(db: Database | null | undefined, input: RecordAuthDenialInput): void {
  const { code, actor, context, detail } = input;
  const now = input.nowMs ?? Date.now();
  const key = dedupeKey(actor, context, code);
  const seenAt = denialWindows.get(key);
  if (seenAt !== undefined && now - seenAt < AUTH_DENIAL_AUDIT_WINDOW_MS) return;

  boundDedupeMap(now);
  // Mark seen BEFORE the insert attempt: a failing audit write must not cause
  // a retry storm on every subsequent refusal.
  denialWindows.delete(key);
  denialWindows.set(key, now);

  const action = `auth_denied.${code}`;
  const route = `${context.method} ${context.path}`;
  try {
    const target = db ?? getDb();
    if (!target) throw new Error("database unavailable");
    appendAudit(target, {
      actor,
      action,
      target: sanitizeAuditText(context.path, 256) ?? "/",
      now: new Date(now).toISOString(),
      ip: context.ip,
      userAgent: context.userAgent,
      route,
      detail: detail ?? undefined,
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "auth_refusal_audit_failed",
        action,
        code,
        route,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}

/** Convenience actor for the pre-authentication `unauthorized` refusal. */
export const ANONYMOUS_REFUSAL_ACTOR = ANONYMOUS_ACTOR;
