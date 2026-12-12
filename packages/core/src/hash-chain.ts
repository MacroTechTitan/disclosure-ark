import { createHash } from 'node:crypto';
import { canonicalJson, type Json } from './canonical-json';

/**
 * Hash chain used by access_log and audit_log (SPEC §3):
 *   row_hash = sha256(prev_hash || canonical_json(payload))
 * The payload field lists mirror app.access_log_payload / app.audit_log_payload.
 */
export const GENESIS_HASH = '0'.repeat(64);

export interface AccessLogRow {
  id: number | string;
  at: string;
  user_id: string | null;
  record_id: string | null;
  action: string;
  ip: string | null;
  ua: string | null;
  meta: Json;
  prev_hash: string;
  row_hash: string;
}

export interface AuditLogRow {
  id: number | string;
  at: string;
  actor_id: string | null;
  action: string;
  target_table: string | null;
  target_id: string | null;
  reason: string | null;
  meta: Json;
  prev_hash: string;
  row_hash: string;
}

/** Accepts Postgres bytea output ("\\x..."), plain hex, or a Buffer. */
export function toHex(v: string | Uint8Array): string {
  if (typeof v !== 'string') return Buffer.from(v).toString('hex');
  return (v.startsWith('\\x') ? v.slice(2) : v).toLowerCase();
}

/** Timestamps are stored truncated to milliseconds and hashed as toISOString(). */
export function isoMs(at: string | Date): string {
  return (at instanceof Date ? at : new Date(at)).toISOString();
}

/** Postgres host(inet) drops the /32 (/128) suffix. */
function host(ip: string | null): string | null {
  if (ip === null) return null;
  return ip.replace(/\/(32|128)$/, '');
}

export function accessLogPayload(r: AccessLogRow): Json {
  return {
    id: Number(r.id),
    at: isoMs(r.at),
    user_id: r.user_id,
    record_id: r.record_id,
    action: r.action,
    ip: host(r.ip),
    ua: r.ua,
    meta: r.meta ?? {},
  };
}

export function auditLogPayload(r: AuditLogRow): Json {
  return {
    id: Number(r.id),
    at: isoMs(r.at),
    actor_id: r.actor_id,
    action: r.action,
    target_table: r.target_table,
    target_id: r.target_id,
    reason: r.reason,
    meta: r.meta ?? {},
  };
}

export function chainHash(prevHex: string, payload: Json): string {
  return createHash('sha256')
    .update(Buffer.from(toHex(prevHex), 'hex'))
    .update(canonicalJson(payload), 'utf8')
    .digest('hex');
}

export interface ChainResult {
  ok: boolean;
  rowsChecked: number;
  firstBadId: number | null;
  headHash: string;
}

/** Verifies rows in id order, starting from `startHash` (genesis by default). */
export function verifyChain<R extends { id: number | string; prev_hash: string; row_hash: string }>(
  rows: R[],
  payload: (r: R) => Json,
  startHash: string = GENESIS_HASH,
): ChainResult {
  let prev = startHash;
  let n = 0;
  for (const r of rows) {
    n++;
    const prevHash = toHex(r.prev_hash);
    if (prevHash !== prev || toHex(r.row_hash) !== chainHash(prevHash, payload(r))) {
      return { ok: false, rowsChecked: n, firstBadId: Number(r.id), headHash: prev };
    }
    prev = toHex(r.row_hash);
  }
  return { ok: true, rowsChecked: n, firstBadId: null, headHash: prev };
}
