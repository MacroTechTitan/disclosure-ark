import { requireKeyholder, rpcRows } from '@/lib/console';
import { Flash, fmt } from '@/components/console/chain-badge';
import { InviteForm } from '@/components/console/invite-form';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { revokeInvite } from '../actions';

export const metadata = { title: 'Invites' };

type Invite = {
  id: string; email: string; role: string; archive_code: string | null; archive_name: string | null; note: string | null;
  invited_by_email: string | null; created_at: string; expires_at: string; accepted_at: string | null; revoked_at: string | null; state: string;
};

export default async function InvitesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { supabase } = await requireKeyholder('/console/invites');
  const { ok, error } = await searchParams;
  const data = await rpcRows<Invite>(supabase.rpc('console_invites'));
  return (
    <>
      <PageIntro eyebrow="Keyholder console" title="Invites">
        Invite a researcher (they skip the application) or a reader by email. Links work once and expire after 7 days.
      </PageIntro>
      <Flash ok={ok} error={error} />
      <InviteForm />
      <h2 className="mb-4 mt-12 font-display text-2xl text-ivory">Sent invitations</h2>
      {data?.length ? (
        <div className="overflow-x-auto">
          <table className="ark-table" data-testid="invites-table">
            <thead><tr><th>Sent</th><th>Email</th><th>As</th><th>Archive</th><th>By</th><th>State</th><th>Expires</th><th /></tr></thead>
            <tbody>
              {data.map((i) => (
                <tr key={i.id}>
                  <td className="whitespace-nowrap font-mono text-xs">{fmt(i.created_at)}</td>
                  <td className="text-ivory">{i.email}</td>
                  <td>{i.role === 'member' ? 'Reader' : 'Researcher'}</td>
                  <td>{i.archive_code ? `${i.archive_code} · ${i.archive_name}` : '—'}</td>
                  <td>{i.invited_by_email ?? '—'}</td>
                  <td data-testid="invite-state">{i.state}</td>
                  <td className="whitespace-nowrap font-mono text-xs">{fmt(i.expires_at)}</td>
                  <td>
                    {i.state === 'open' ? (
                      <form action={revokeInvite} className="flex gap-2">
                        <input type="hidden" name="id" value={i.id} />
                        <Input name="reason" required placeholder="Reason" aria-label={`Reason to revoke the invitation for ${i.email}`} className="h-8 w-36" />
                        <Button type="submit" size="sm" variant="ghost">Revoke</Button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ivory-dim">No invitations yet.</p>
      )}
    </>
  );
}
