'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { arkConfig } from '@da/config';
import { back, requireKeyholder } from '@/lib/console';
import { friendlyDbError } from '@/lib/db-errors';
import { sendEmail } from '@/lib/email';

/**
 * Every console action is a database function that checks the keyholder session again and writes
 * audit_log with actor, reason and time (hash-chained). Nothing here can delete anything.
 */
const field = (f: FormData, k: string, max = 5000) => String(f.get(k) ?? '').trim().slice(0, max);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reviewApplication(form: FormData) {
  const id = field(form, 'id', 64);
  const path = UUID.test(id) ? `/console/applications/${id}` : '/console/applications';
  const { supabase } = await requireKeyholder(path);
  const decision = field(form, 'decision', 20);
  if (!['approved', 'declined', 'info_requested'].includes(decision)) back(path, { error: 'Choose a decision.' });
  const reason = field(form, 'reason');
  if (!reason) back(path, { error: 'A reason is required for every decision.' });
  const quota = Number(field(form, 'quota_gb', 12));
  const { data, error } = await supabase.rpc('review_application', {
    p_id: id,
    p_decision: decision,
    p_reason: reason,
    p_archive_code: field(form, 'archive_code', 12).toUpperCase() || null,
    p_archive_name: field(form, 'archive_name', 160) || null,
    p_quota_gb: Number.isFinite(quota) && quota > 0 ? quota : null,
  });
  if (error) back(path, { error: friendlyDbError(error) });
  revalidatePath('/console', 'layout');
  const msg =
    decision === 'approved' && data !== 'approved'
      ? 'Your approval is recorded. A second Keyholder must approve before the role is granted.'
      : decision === 'approved'
        ? 'Approved. The applicant now has their new role.'
        : decision === 'declined'
          ? 'Declined.'
          : 'More information requested. The applicant can answer on their request page.';
  back(path, { ok: msg });
}

export type InviteState = { ok?: string; error?: string; link?: string; emailed?: boolean };

export async function createInvite(_prev: InviteState, form: FormData): Promise<InviteState> {
  const { supabase } = await requireKeyholder('/console/invites');
  const email = field(form, 'email', 254).toLowerCase();
  const role = field(form, 'role', 20) === 'researcher' ? 'researcher' : 'member';
  const reason = field(form, 'reason', 2000);
  if (!email || !reason) return { error: 'Email and reason are required.' };
  const { data, error } = await supabase
    .rpc('create_invite', {
      p_email: email,
      p_role: role,
      p_reason: reason,
      p_archive_code: role === 'researcher' ? field(form, 'archive_code', 12).toUpperCase() : null,
      p_archive_name: role === 'researcher' ? field(form, 'archive_name', 160) : null,
    })
    .single<{ invite_id: string; token: string; expires_at: string }>();
  if (error || !data) return { error: friendlyDbError(error) };

  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
  const link = `${origin}/invite/${data.token}`;
  const what = role === 'researcher' ? 'deposit your research archive' : 'read the archive';
  const mail = await sendEmail(
    email,
    `Your invitation to ${arkConfig.name}`,
    `A Keyholder of ${arkConfig.name} has invited you to ${what}.\n\nOpen this link within 7 days:\n${link}\n\nIf you did not expect this, you can ignore this email.`,
  );
  revalidatePath('/console/invites');
  return {
    ok: mail.sent ? `Invitation sent to ${email}.` : `Invitation created. It was not emailed (${mail.reason}); send this link to ${email} yourself.`,
    link,
    emailed: mail.sent,
  };
}

export async function revokeInvite(form: FormData) {
  const { supabase } = await requireKeyholder('/console/invites');
  const reason = field(form, 'reason', 2000);
  if (!reason) back('/console/invites', { error: 'A reason is required to revoke an invitation.' });
  const { error } = await supabase.rpc('revoke_invite', { p_id: field(form, 'id', 64), p_reason: reason });
  if (error) back('/console/invites', { error: friendlyDbError(error) });
  revalidatePath('/console/invites');
  back('/console/invites', { ok: 'Invitation revoked.' });
}

export async function setMemberStatus(form: FormData) {
  const id = field(form, 'id', 64);
  const path = UUID.test(id) ? `/console/members/${id}` : '/console/members';
  const { supabase } = await requireKeyholder(path);
  const status = field(form, 'status', 20) === 'suspended' ? 'suspended' : 'active';
  const reason = field(form, 'reason', 2000);
  if (!reason) back(path, { error: 'A reason is required.' });
  const { error } = await supabase.rpc('set_account_status', { p_user_id: id, p_status: status, p_reason: reason });
  if (error) back(path, { error: friendlyDbError(error) });
  revalidatePath('/console', 'layout');
  back(path, { ok: status === 'suspended' ? 'Account suspended. Nothing was deleted.' : 'Account restored.' });
}

export async function setKycRequired(form: FormData) {
  const { supabase } = await requireKeyholder('/console');
  const reason = field(form, 'reason', 2000);
  if (!reason) back('/console', { error: 'A reason is required.' });
  const on = field(form, 'required', 5) === 'true';
  const { error } = await supabase.rpc('set_kyc_required', { p_required: on, p_reason: reason });
  if (error) back('/console', { error: friendlyDbError(error) });
  revalidatePath('/', 'layout');
  back('/console', { ok: on ? 'Identity checks are now required for members.' : 'Identity checks are switched off.' });
}
