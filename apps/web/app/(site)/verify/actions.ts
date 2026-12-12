'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { signDiditBody } from '@da/core/didit';
import { createClient, getViewer } from '@/lib/supabase/server';
import { createDiditSession, kycMode } from '@/lib/kyc';

async function origin(): Promise<string> {
  const h = await headers();
  const proto = h.get('x-forwarded-proto') ?? 'http';
  return `${proto}://${h.get('host')}`;
}

export async function startVerification() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/verify');
  if (viewer.kycStatus === 'approved') redirect('/explore');
  const mode = kycMode();
  const supabase = await createClient();

  if (mode === 'didit') {
    const { sessionId, url } = await createDiditSession(viewer.userId, `${await origin()}/verify`);
    await supabase.rpc('kyc_mark_pending', { p_ref: sessionId });
    redirect(url);
  }
  if (mode === 'stub') {
    const ref = `stub-${crypto.randomUUID()}`;
    await supabase.rpc('kyc_mark_pending', { p_ref: ref });
    redirect(`/verify/stub?session=${encodeURIComponent(ref)}`);
  }
  redirect('/verify?error=unconfigured');
}

/** Stub only: plays Didit's part and delivers a signed webhook to our own endpoint. */
export async function completeStubVerification(formData: FormData) {
  if (kycMode() !== 'stub') redirect('/verify');
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/verify');
  const decision = formData.get('decision') === 'decline' ? 'Declined' : 'Approved';
  const session = String(formData.get('session') ?? '');
  const body = JSON.stringify({
    session_id: session,
    status: decision,
    vendor_data: viewer.userId,
    webhook_type: 'status.updated',
    decision: { id_verification: { status: decision, issuing_state: 'GBR' } },
  });
  const secret = process.env.DIDIT_WEBHOOK_SECRET ?? '';
  const res = await fetch(`${await origin()}/api/kyc/didit/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-signature': signDiditBody(body, secret),
      'x-timestamp': String(Math.floor(Date.now() / 1000)),
    },
    body,
    cache: 'no-store',
  });
  redirect(res.ok ? '/verify' : `/verify?error=webhook-${res.status}`);
}
