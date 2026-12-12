import 'server-only';

/**
 * KYC through Didit's hosted flow (SPEC §1). Phase 1 ships a stub:
 *   - KYC_MODE=stub (and no DIDIT_API_KEY): /verify/stub simulates the hosted flow and then
 *     delivers a Didit-shaped, HMAC-signed webhook to our real webhook route.
 *   - With DIDIT_API_KEY set, a real Didit session is created and the user is redirected.
 * Stub mode is refused on Vercel production.
 */
export function kycMode(): 'didit' | 'stub' | 'unconfigured' {
  if (process.env.DIDIT_API_KEY && process.env.DIDIT_WORKFLOW_ID) return 'didit';
  if (process.env.KYC_MODE === 'stub' && process.env.VERCEL_ENV !== 'production') return 'stub';
  return 'unconfigured';
}

/** Creates a Didit verification session. Endpoint and fields per Didit API v2; confirm against ISILP's account. */
export async function createDiditSession(userId: string, callbackUrl: string): Promise<{ sessionId: string; url: string }> {
  const res = await fetch('https://verification.didit.me/v2/session/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.DIDIT_API_KEY ?? '' },
    body: JSON.stringify({ workflow_id: process.env.DIDIT_WORKFLOW_ID, vendor_data: userId, callback: callbackUrl }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Didit session creation failed (${res.status})`);
  const body = (await res.json()) as { session_id: string; url: string };
  return { sessionId: body.session_id, url: body.url };
}
