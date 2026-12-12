import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Didit KYC webhook (SPEC §1, §2). Didit signs the raw request body with HMAC-SHA256
 * using the webhook secret, sends the hex digest in `X-Signature` and the send time
 * (unix seconds) in `X-Timestamp`. We reject stale or mis-signed deliveries.
 *
 * STUB NOTE: field names follow Didit's v2 session webhook. Re-check them against
 * ISILP's Didit dashboard when the real account exists.
 */
export type KycStatus = 'not_started' | 'pending' | 'review' | 'approved' | 'declined';

export const MAX_SKEW_SECONDS = 300;

export function signDiditBody(rawBody: string, secret: string): string {
  return createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function verifyDiditSignature(opts: {
  rawBody: string;
  signature: string | null;
  timestamp: string | null;
  secret: string;
  nowSeconds?: number;
}): { ok: true } | { ok: false; reason: string } {
  const { rawBody, signature, timestamp, secret } = opts;
  if (!secret) return { ok: false, reason: 'webhook secret not configured' };
  if (!signature || !timestamp) return { ok: false, reason: 'missing signature headers' };
  const ts = Number(timestamp);
  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > MAX_SKEW_SECONDS) return { ok: false, reason: 'stale timestamp' };
  const expected = Buffer.from(signDiditBody(rawBody, secret), 'hex');
  const given = Buffer.from(signature.trim().toLowerCase(), 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: 'bad signature' };
  }
  return { ok: true };
}

export function mapDiditStatus(status: string): KycStatus {
  switch (status.trim().toLowerCase()) {
    case 'approved':
      return 'approved';
    case 'declined':
      return 'declined';
    case 'in review':
    case 'in_review':
      return 'review';
    case 'not started':
    case 'abandoned':
    case 'expired':
      return 'not_started';
    default:
      return 'pending';
  }
}

export interface DiditDecision {
  sessionId: string;
  userId: string;
  status: KycStatus;
  country: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Parses the webhook body. `vendor_data` carries our auth user id (set when the session is created). */
export function parseDiditWebhook(body: unknown): DiditDecision | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const sessionId = typeof b.session_id === 'string' ? b.session_id : null;
  const userId = typeof b.vendor_data === 'string' ? b.vendor_data : null;
  const status = typeof b.status === 'string' ? b.status : null;
  if (!sessionId || !userId || !UUID_RE.test(userId) || !status) return null;
  const decision = (b.decision ?? {}) as Record<string, unknown>;
  const idv = (decision.id_verification ?? {}) as Record<string, unknown>;
  const rawCountry = idv.issuing_state ?? idv.nationality ?? null;
  const country = typeof rawCountry === 'string' && /^[A-Za-z]{2,3}$/.test(rawCountry) ? rawCountry.toUpperCase() : null;
  return { sessionId, userId, status: mapDiditStatus(status), country };
}
