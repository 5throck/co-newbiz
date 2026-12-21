// @version 1.1.0
/**
 * Access-control engine — FR-SEC-04/06/07 enforcement wrapper (Wave 5.5,
 * docs/security/security-model.md §5-6, ADR-0038/0040/0012).
 *
 * The repository layer (db/repositories/project.repository.ts) owns the
 * deny-by-default READ path; this engine owns the WRITE path around
 * membership and identity-sensitive events:
 *   - membership grant/revoke with a mandatory need-to-know basis,
 *   - insider_list auto-maintenance for mnpi_flag projects (FR-SEC-06),
 *   - the append-only audit writer every security event funnels through.
 *
 * v1.1.0 (PR-5b) adds the write-path guards the 0013 classification tables
 * need (FR-SEC-08 membership gate, live insider-list check) plus setMnpiFlag
 * — the flag-flip path with retroactive member enrollment, so no raw UPDATE
 * against project_classification.mnpi_flag needs to exist anywhere.
 *
 * Agents have no accounts of their own (FR-SEC-08): every actor string here
 * is a human user_id, inherited from whoever invoked the operation.
 */

import type { Database } from "bun:sqlite";
import { isIP } from "node:net";
import { applySeedAuditContext } from "./seed-audit.ts";
import { ulid } from "./ulid.ts";

/** Fixed sentinel actor for pre-authentication / unauthenticated audit rows. */
export const ANONYMOUS_ACTOR = "(anonymous)";

export interface AuditEntry {
  actor: string;
  action: string;
  target: string;
  now: string;
  ip?: string | null;
  userAgent?: string | null;
  route?: string | null;
  detail?: string | null;
  attemptedUserId?: string | null;
}

/**
 * Sanitize a free-text audit field: replace C0 controls, DEL and the Unicode
 * line/paragraph separators with a single space, trim, slice to `maxLen`.
 * Returns null for absent/empty values so the column stays NULL.
 */
export function sanitizeAuditText(value: string | null | undefined, maxLen: number): string | null {
  if (value === null || value === undefined) return null;
  const cleaned = String(value)
    // biome-ignore lint/suspicious/noControlCharactersInRegex: deliberate control-character strip
    .replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

// Feature-detect the origin columns once per Database connection: old backups,
// CLI runs against a pre-0234 DB and unit-test stub tables keep the legacy
// five-column INSERT.
const originColumnSupport = new WeakMap<Database, boolean>();

function hasAuditOriginColumns(db: Database): boolean {
  const cached = originColumnSupport.get(db);
  if (cached !== undefined) return cached;
  const cols = db.query("PRAGMA table_info(audit_log)").all() as Array<{ name: string }>;
  const supported = cols.some((c) => c.name === "ip");
  originColumnSupport.set(db, supported);
  return supported;
}

/**
 * Append one audit_log row. There is deliberately no update or delete
 * counterpart — migration 0008's triggers abort any attempt at the DB level
 * (FR-SEC-07), so this function is the only write shape that can exist.
 */
export function appendAudit(db: Database, entry: AuditEntry): string {
  const id = ulid();
  const attributed = applySeedAuditContext(entry);
  if (!hasAuditOriginColumns(db)) {
    db.run("INSERT INTO audit_log (id, actor_user_id, action, target, created_at) VALUES (?,?,?,?,?)", [
      id,
      attributed.actor,
      attributed.action,
      attributed.target,
      entry.now,
    ]);
    return id;
  }
  const ip = typeof attributed.ip === "string" && isIP(attributed.ip) ? attributed.ip : null;
  db.run(
    `INSERT INTO audit_log
       (id, actor_user_id, action, target, created_at, ip, user_agent, route, detail, attempted_user_id)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      attributed.actor,
      attributed.action,
      attributed.target,
      entry.now,
      ip,
      sanitizeAuditText(attributed.userAgent, 256),
      sanitizeAuditText(attributed.route, 256),
      sanitizeAuditText(attributed.detail, 128),
      sanitizeAuditText(attributed.attemptedUserId, 128),
    ],
  );
  return id;
}

export interface DataAccessLogEntry {
  userId: string;
  tableKey: string;
  recordRef: string;
  projectId?: string | null;
  action: "read" | "write";
  at: string;
  ip?: string | null;
}

/**
 * Log a sensitive-table access — reads included, not just writes
 * (FR-SEC-06 / migration 0002's data_access_log).
 */
export function logDataAccess(db: Database, entry: DataAccessLogEntry): void {
  db.run(
    `INSERT INTO data_access_log (id, user_id, table_key, record_ref, project_id, action, at, ip)
     VALUES (?,?,?,?,?,?,?,?)`,
    [
      ulid(),
      entry.userId,
      entry.tableKey,
      entry.recordRef,
      entry.projectId ?? null,
      entry.action,
      entry.at,
      entry.ip ?? null,
    ],
  );
}

// Two values by design (migration 0110, user decision 2026-09-17): 'lead'
// carries the management powers (project delete/close via isLead), 'member'
// is the need-to-know grant itself. The retired contributor/reviewer/observer
// tiers never had a permission branch anywhere — a role axis without enforced
// differences is noise, not access control.
export type ProjectRole = "lead" | "member";

export interface GrantMembershipOptions {
  projectId: string;
  userId: string;
  projectRole: ProjectRole;
  grantedBy: string;
  needToKnowBasis: string;
  now: string;
  /** Trusted normalized client IP (resolveClientIdentity) when the caller has a Request. */
  ip?: string | null;
}

/**
 * Grant project membership. Two hard rules beyond the plain INSERT:
 *   1. needToKnowBasis is mandatory — a grant with no recorded basis is
 *      refused (design §4-9-1(a): membership IS the access decision, so the
 *      justification cannot be optional).
 *   2. The grantee must be an existing app_user. Agents have no accounts
 *      (FR-SEC-08) and phantom users must not accumulate memberships.
 * For an mnpi_flag project the grantee lands on the insider list in the same
 * transaction — there is no state where a member of an MNPI project is absent
 * from its insider roster (FR-SEC-06).
 */
export function grantProjectMembership(db: Database, opts: GrantMembershipOptions): void {
  if (!opts.needToKnowBasis?.trim()) {
    throw new Error("need_to_know_basis is mandatory for every membership grant (design §4-9-1(a)).");
  }
  const grantee = db.query("SELECT user_id FROM app_user WHERE user_id = ?").get(opts.userId) as {
    user_id: string;
  } | null;
  if (!grantee) {
    throw new Error(`Grantee '${opts.userId}' has no app_user account (FR-SEC-08: no phantom or agent accounts).`);
  }

  const classification = db
    .query("SELECT mnpi_flag FROM project_classification WHERE project_id = ?")
    .get(opts.projectId) as { mnpi_flag: number } | null;

  db.transaction(() => {
    db.run(
      `INSERT INTO project_member (project_id, user_id, project_role, granted_by, granted_at, need_to_know_basis)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT (project_id, user_id) DO UPDATE SET
         project_role = excluded.project_role,
         granted_by = excluded.granted_by,
         granted_at = excluded.granted_at,
         revoked_at = NULL,
         need_to_know_basis = excluded.need_to_know_basis`,
      [opts.projectId, opts.userId, opts.projectRole, opts.grantedBy, opts.now, opts.needToKnowBasis],
    );
    if (classification?.mnpi_flag === 1) {
      db.run(
        `INSERT INTO insider_list (project_id, user_id, added_at, reason)
         VALUES (?,?,?,?)
         ON CONFLICT (project_id, user_id) DO UPDATE SET
           removed_at = NULL, added_at = excluded.added_at, reason = excluded.reason`,
        [opts.projectId, opts.userId, opts.now, `membership granted by ${opts.grantedBy}: ${opts.needToKnowBasis}`],
      );
    }
    appendAudit(db, {
      actor: opts.grantedBy,
      action: "membership_grant",
      target: `${opts.projectId}:${opts.userId}`,
      now: opts.now,
    });
    logDataAccess(db, {
      userId: opts.grantedBy,
      tableKey: "project_member",
      recordRef: `${opts.projectId}:${opts.userId}`,
      projectId: opts.projectId,
      action: "write",
      at: opts.now,
      ip: opts.ip ?? null,
    });
  })();
}

export interface RevokeMembershipOptions {
  projectId: string;
  userId: string;
  revokedBy: string;
  now: string;
}

/**
 * Revoke membership — and where the project is MNPI-flagged, close the
 * insider_list entry in the same transaction, so the roster never shows a
 * revoked member as a current insider.
 */
export function revokeProjectMembership(db: Database, opts: RevokeMembershipOptions): void {
  db.transaction(() => {
    db.run("UPDATE project_member SET revoked_at = ? WHERE project_id = ? AND user_id = ? AND revoked_at IS NULL", [
      opts.now,
      opts.projectId,
      opts.userId,
    ]);
    db.run("UPDATE insider_list SET removed_at = ? WHERE project_id = ? AND user_id = ? AND removed_at IS NULL", [
      opts.now,
      opts.projectId,
      opts.userId,
    ]);
    appendAudit(db, {
      actor: opts.revokedBy,
      action: "membership_revoke",
      target: `${opts.projectId}:${opts.userId}`,
      now: opts.now,
    });
  })();
}

export interface AcknowledgeInsiderOptions {
  projectId: string;
  userId: string;
  now: string;
}

/**
 * Record the user's acknowledgement of MNPI handling obligations for a
 * project they are on the insider list of (security-model §6: the access
 * banner is not decoration — acknowledging it is an auditable event).
 */
export function acknowledgeInsider(db: Database, opts: AcknowledgeInsiderOptions): void {
  const row = db
    .query("SELECT user_id FROM insider_list WHERE project_id = ? AND user_id = ? AND removed_at IS NULL")
    .get(opts.projectId, opts.userId) as { user_id: string } | null;
  if (!row) {
    throw new Error(`'${opts.userId}' is not on the active insider list for this project.`);
  }
  db.run("UPDATE insider_list SET acknowledged_at = ? WHERE project_id = ? AND user_id = ?", [
    opts.now,
    opts.projectId,
    opts.userId,
  ]);
  appendAudit(db, { actor: opts.userId, action: "insider_acknowledge", target: opts.projectId, now: opts.now });
}

// ---------------------------------------------------------------------------
// PR-5b write-path guards (FR-SEC-08 membership + FR-SEC-06 insider list)
// ---------------------------------------------------------------------------

/**
 * FR-SEC-08, write-path form: the acting user behind every classification /
 * dimension-input / hypothesis write must hold an ACTIVE project_member row
 * for the project. Throws a named error — membership IS the access decision,
 * so a non-member writer is a defect, never a silent no-op.
 */
export function requireActiveMember(db: Database, projectId: string, userId: string): void {
  const row = db
    .query("SELECT user_id FROM project_member WHERE project_id = ? AND user_id = ? AND revoked_at IS NULL")
    .get(projectId, userId) as { user_id: string } | null;
  if (!row) {
    throw new Error(
      `'${userId}' is not an active project_member of '${projectId}' — every write on this project's classification tables requires an active membership row (FR-SEC-08).`,
    );
  }
}

/**
 * FR-SEC-06, write-path form: on an mnpi_flag=1 project the acting user must
 * be on the ACTIVE insider_list. The check reads the live list at WRITE time
 * — a membership granted before an mnpi upgrade only counts once
 * setMnpiFlag() (or a post-flag grant) has actually enrolled the user; grant
 * time is never proof of insider status.
 */
export function requireInsiderIfMnpi(db: Database, projectId: string, userId: string): void {
  const classification = db
    .query("SELECT mnpi_flag FROM project_classification WHERE project_id = ?")
    .get(projectId) as { mnpi_flag: number } | null;
  if (classification?.mnpi_flag !== 1) return;
  const insider = db
    .query("SELECT user_id FROM insider_list WHERE project_id = ? AND user_id = ? AND removed_at IS NULL")
    .get(projectId, userId) as { user_id: string } | null;
  if (!insider) {
    throw new Error(
      `'${projectId}' is an MNPI project and '${userId}' is not on its active insider list — MNPI-project writes require current insider status, checked at write time (FR-SEC-06).`,
    );
  }
}

export interface SetMnpiFlagOptions {
  projectId: string;
  /** 0 or 1 — SQLite stores the flag as INTEGER; the type narrows the API. */
  mnpiFlag: 0 | 1;
  /** Acting user; must hold an active membership (a project-scope governance write). */
  setBy: string;
  /** Audit reason — a sensitivity-flag flip without a recorded reason is unauditable. */
  reason: string;
  now: string;
  /** Trusted normalized client IP (resolveClientIdentity) when the caller has a Request. */
  ip?: string | null;
}

/**
 * The ONLY write path for project_classification.mnpi_flag (PR-4's surveyed
 * gap: no raw UPDATEs against the flag exist anywhere else).
 *
 * RETROACTIVE ENROLLMENT (the surveyed gap this closes): flipping 0→1
 * enrolls every then-active project_member onto insider_list in the SAME
 * transaction — members granted BEFORE the upgrade are never left off the
 * roster. Enrollment date = the flag-flip date for NEW entries; an
 * already-active insider entry is left untouched (ON CONFLICT only clears
 * removed_at, never rewrites added_at), so a later flip never launders the
 * original enrollment date.
 *
 * 1→0 downgrades the flag but deliberately does NOT strip the insider list:
 * the roster is the record of who HELD MNPI access, and erasing it on
 * downgrade would delete exactly the trail an incident review needs. Rows
 * stay; requireInsiderIfMnpi stops enforcing because the flag is 0.
 */
export function setMnpiFlag(db: Database, opts: SetMnpiFlagOptions): void {
  if (!opts.reason?.trim()) {
    throw new Error(
      "setMnpiFlag requires a non-empty reason — a sensitivity-flag flip without a recorded reason is unauditable.",
    );
  }
  const classification = db
    .query("SELECT mnpi_flag FROM project_classification WHERE project_id = ?")
    .get(opts.projectId) as { mnpi_flag: number } | null;
  if (!classification) {
    throw new Error(
      `No project_classification row for '${opts.projectId}' — classify the project's sensitivity/wall-group first (migration 0002 shape); mnpi_flag has no standalone life.`,
    );
  }
  requireActiveMember(db, opts.projectId, opts.setBy);

  db.transaction(() => {
    db.run("UPDATE project_classification SET mnpi_flag = ? WHERE project_id = ?", [opts.mnpiFlag, opts.projectId]);
    if (opts.mnpiFlag === 1) {
      db.run(
        `INSERT INTO insider_list (project_id, user_id, added_at, reason)
         SELECT ?, user_id, ?, ? FROM project_member WHERE project_id = ? AND revoked_at IS NULL
         ON CONFLICT (project_id, user_id) DO UPDATE SET removed_at = NULL`,
        [
          opts.projectId,
          opts.now,
          `retroactive enrollment — mnpi_flag 0→1 by ${opts.setBy}: ${opts.reason}`,
          opts.projectId,
        ],
      );
    }
    appendAudit(db, {
      actor: opts.setBy,
      action: "mnpi_flag_set",
      target: `${opts.projectId}:${opts.mnpiFlag}`,
      now: opts.now,
    });
    logDataAccess(db, {
      userId: opts.setBy,
      tableKey: "project_classification",
      recordRef: `${opts.projectId}:mnpi_flag=${opts.mnpiFlag}`,
      projectId: opts.projectId,
      action: "write",
      at: opts.now,
      ip: opts.ip ?? null,
    });
  })();
}
