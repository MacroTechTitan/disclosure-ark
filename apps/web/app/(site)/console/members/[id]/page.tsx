import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireKeyholder, rpcRows } from '@/lib/console';
import { Flash, fmt } from '@/components/console/chain-badge';
import { AccessTable, type AccessRow } from '@/components/console/access-table';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { setMemberStatus } from '../../actions';
import type { Member } from '../page';

export const metadata = { title: 'Member' };

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, viewer } = await requireKeyholder(`/console/members/${id}`);
  const { ok, error } = await searchParams;
  const [members, history] = await Promise.all([
    rpcRows<Member>(supabase.rpc('console_members', { p_query: id, p_limit: 1 })),
    rpcRows<AccessRow>(supabase.rpc('console_access_log', { p_member: id, p_limit: 100 })),
  ]);
  const m = members?.[0];
  if (!m) notFound();
  const self = m.user_id === viewer.userId;
  const facts: [string, string][] = [
    ['Email', m.email],
    ['Role', m.role + (m.site_admin ? ' · site admin' : '')],
    ['Identity check', `${m.kyc_status.replace('_', ' ')}${m.kyc_country ? ` · ${m.kyc_country}` : ''}`],
    ['Account', m.status],
    ['Joined', fmt(m.created_at)],
    ['Last sign-in', fmt(m.last_sign_in_at)],
  ];
  return (
    <>
      <PageIntro eyebrow="Member" title={m.display_name || m.email} />
      <p className="-mt-6 mb-8 text-sm"><Link className="text-amber underline underline-offset-4" href="/console/members">All members</Link></p>
      <Flash ok={ok} error={error} />
      <dl className="mb-10 grid max-w-2xl grid-cols-[160px_1fr] gap-x-6 gap-y-2 text-sm" data-testid="member-facts">
        {facts.map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-ivory-faint">{k}</dt><dd className="text-ivory">{v}</dd></div>
        ))}
      </dl>
      {self ? null : (
        <form action={setMemberStatus} className="mb-12 grid max-w-xl gap-3 rounded-md border border-hairline p-6">
          <input type="hidden" name="id" value={m.user_id} />
          <input type="hidden" name="status" value={m.status === 'active' ? 'suspended' : 'active'} />
          <h2 className="font-display text-xl text-ivory">{m.status === 'active' ? 'Suspend this account' : 'Restore this account'}</h2>
          <p className="text-sm text-ivory-dim">Accounts are never deleted. Suspension removes reading access and is logged.</p>
          <Label htmlFor="status-reason">Reason (recorded in the audit log)</Label>
          <Input id="status-reason" name="reason" required maxLength={2000} />
          <div><Button type="submit" variant={m.status === 'active' ? 'outline' : 'default'}>{m.status === 'active' ? 'Suspend' : 'Restore'}</Button></div>
        </form>
      )}
      <h2 className="mb-4 font-display text-2xl text-ivory">Access history</h2>
      <AccessTable rows={history} />
    </>
  );
}
