import Link from 'next/link';
import { requireKeyholder, rpcRows } from '@/lib/console';
import { Flash, fmt } from '@/components/console/chain-badge';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const metadata = { title: 'Members' };

export type Member = {
  user_id: string; email: string; display_name: string; role: string; kyc_status: string; kyc_country: string | null;
  status: string; site_admin: boolean; created_at: string; last_sign_in_at: string | null;
};

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string; error?: string }> }) {
  const { supabase } = await requireKeyholder('/console/members');
  const { q, ok, error } = await searchParams;
  const data = await rpcRows<Member>(supabase.rpc('console_members', { p_query: q ?? null, p_limit: 200 }));
  return (
    <>
      <PageIntro eyebrow="Keyholder console" title="Members" />
      <Flash ok={ok} error={error} />
      <form className="mb-8 flex max-w-xl gap-3" role="search">
        <label htmlFor="q" className="sr-only">Search members</label>
        <Input id="q" name="q" defaultValue={q ?? ''} placeholder="Email, name or user id" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      {data?.length ? (
        <div className="overflow-x-auto">
          <table className="ark-table" data-testid="members-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>KYC</th><th>Status</th><th>Joined</th><th /></tr></thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.user_id}>
                  <td className="text-ivory">{m.display_name || '—'}</td>
                  <td>{m.email}</td>
                  <td>{m.role}{m.site_admin ? ' · site admin' : ''}</td>
                  <td>{m.kyc_status.replace('_', ' ')}</td>
                  <td>{m.status}</td>
                  <td className="whitespace-nowrap font-mono text-xs">{fmt(m.created_at)}</td>
                  <td><Link className="text-amber underline underline-offset-4" href={`/console/members/${m.user_id}`}>View<span className="sr-only"> {m.email}</span></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ivory-dim">No members match.</p>
      )}
    </>
  );
}
