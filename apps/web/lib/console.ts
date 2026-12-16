import 'server-only';
import { redirect } from 'next/navigation';
import { createClient, getViewer, type Viewer } from '@/lib/supabase/server';

/**
 * Console guard. The database is the real gate (every console_* function and review/invite RPC
 * checks app.is_keyholder(): keyholder role + passkey + TOTP step-up). This only routes people.
 */
export async function requireKeyholder(path = '/console'): Promise<{ viewer: Viewer; supabase: Awaited<ReturnType<typeof createClient>> }> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!viewer.access.is_keyholder) redirect('/console/locked');
  return { viewer, supabase: await createClient() };
}

export type ChainStatus = { ok: boolean; rows_checked: number; first_bad_id: number | null; head_hash: string };

export async function chainStatus(supabase: Awaited<ReturnType<typeof createClient>>, which: 'access' | 'audit'): Promise<ChainStatus | null> {
  const { data } = await supabase.rpc(which === 'access' ? 'verify_access_log_chain' : 'verify_audit_log_chain').maybeSingle<ChainStatus>();
  return data ?? null;
}

/** Message and outcome passing between server actions and pages, via the query string. */
export function back(path: string, msg: { ok?: string; error?: string }): never {
  const q = new URLSearchParams();
  if (msg.ok) q.set('ok', msg.ok);
  if (msg.error) q.set('error', msg.error);
  redirect(`${path}${path.includes('?') ? '&' : '?'}${q.toString()}`);
}

/** Rows from a set-returning RPC (the generated DB types are not used in this repo). */
export async function rpcRows<T>(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const { data } = await q;
  return Array.isArray(data) ? (data as T[]) : [];
}
