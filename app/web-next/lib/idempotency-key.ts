// Client side of the optional `Idempotency-Key` header (ADR-0209, design
// 2026-12-09-server-side-idempotency-design D7). One key per form state: the same
// values reuse the key (a retry after a lost response is replayed by the server),
// any changed value gets a fresh key. No automatic retry lives here.

export const IDEMPOTENCY_HEADER = "Idempotency-Key";

export interface IdempotencySlot {
  /** Stored key when the payload equals the stored fingerprint, else a new key (which is then stored). */
  keyFor(payload: unknown): string;
  /** Forget the key (the next keyFor generates a new one). */
  settle(): void;
}

/** JSON with sorted object keys, so key order in the payload never changes the fingerprint. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** crypto.randomUUID() is 36 chars of [0-9a-f-], inside the server's ^[A-Za-z0-9_-]{16,128}$. */
export function createIdempotencySlot(generate: () => string = () => crypto.randomUUID()): IdempotencySlot {
  let stored: { fingerprint: string; key: string } | null = null;
  return {
    keyFor(payload) {
      const fingerprint = canonicalJson(payload);
      if (stored && stored.fingerprint === fingerprint) return stored.key;
      stored = { fingerprint, key: generate() };
      return stored.key;
    },
    settle() {
      stored = null;
    },
  };
}

export interface FailureLike {
  status?: unknown;
  code?: unknown;
}

/**
 * Whether the key is spent after a failed request (design D7): 409 (duplicate_link,
 * idempotency_resource_gone) and 422 clear it; network errors, invalid_response, 5xx
 * and 400 keep it because the request may have committed or was never stored.
 */
export function shouldSettleAfterFailure(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const status = (err as FailureLike).status;
  return status === 409 || status === 422;
}

export type SubmitOutcome = "created" | "replayed";

/** 200 with `meta.idempotent_replay: true` is a replay; any other success is a first create. */
export function outcomeOfSuccess(meta: Record<string, unknown> | undefined): SubmitOutcome {
  return meta?.idempotent_replay === true ? "replayed" : "created";
}

export type FailureFeedbackKind = "info" | "error";

/** duplicate_link is informational (the record exists, the person's intent is met); everything else is an error. */
export function feedbackKindOfFailure(err: unknown): FailureFeedbackKind {
  if (typeof err === "object" && err !== null && (err as FailureLike).code === "duplicate_link") return "info";
  return "error";
}
