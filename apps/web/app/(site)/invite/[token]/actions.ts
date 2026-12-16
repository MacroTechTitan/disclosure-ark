'use server';

import { redirect } from 'next/navigation';
import { createClient, getViewer } from '@/lib/supabase/server';
import { friendlyDbError } from '@/lib/db-errors';

export async function acceptInvite(form: FormData) {
  const token = String(form.get('token') ?? '');
  if (!/^[0-9a-f]{64}$/.test(token)) redirect('/');
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('accept_invite', { p_token: token });
  if (error) redirect(`/invite/${token}?error=${encodeURIComponent(friendlyDbError(error))}`);
  redirect(data === 'researcher' ? '/account/security?welcome=researcher' : '/explore');
}
