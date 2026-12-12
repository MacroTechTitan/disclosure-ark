import { NextResponse, type NextRequest } from 'next/server';
import { parseDiditWebhook, verifyDiditSignature } from '@da/core/didit';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Didit KYC webhook (stub-compatible). Verifies the HMAC signature over the raw body, then applies
 * the decision with the server-only kyc_apply_result() function, which writes audit_log.
 * Returns 5xx on storage errors so Didit retries; deliveries are idempotent.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const check = verifyDiditSignature({
    rawBody,
    signature: request.headers.get('x-signature'),
    timestamp: request.headers.get('x-timestamp'),
    secret: process.env.DIDIT_WEBHOOK_SECRET ?? '',
  });
  if (!check.ok) return NextResponse.json({ error: check.reason }, { status: 401 });

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const decision = parseDiditWebhook(parsed);
  if (!decision) return NextResponse.json({ error: 'unrecognised payload' }, { status: 422 });

  const { error } = await createAdminClient().rpc('kyc_apply_result', {
    p_user_id: decision.userId,
    p_status: decision.status,
    p_ref: decision.sessionId,
    p_country: decision.country,
  });
  if (error) {
    if (error.code === 'P0002') return NextResponse.json({ error: 'unknown user' }, { status: 422 });
    return NextResponse.json({ error: 'could not apply decision' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, status: decision.status });
}
