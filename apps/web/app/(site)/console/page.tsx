import Link from 'next/link';
import { chainStatus, requireKeyholder, rpcRows } from '@/lib/console';
import { ChainBadge, Flash, fmt } from '@/components/console/chain-badge';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { setKycRequired } from './actions';

type Stats = { pending_applications: number; members: number; researchers: number; keyholders: number; suspended: number; open_invites: number };
type Audit = { id: number; at: string; actor_email: string | null; action: string; target_table: string | null; target_id: string | null; reason: string | null };

export default async function ConsoleDashboard({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { supabase, viewer } = await requireKeyholder('/console');
  const { ok, error } = await searchParams;
  const [{ data: stats }, recent, audit, access] = await Promise.all([
    supabase.rpc('console_stats').single<Stats>(),
    rpcRows<Audit>(supabase.rpc('console_audit_log', { p_limit: 15 })),
    chainStatus(supabase, 'audit'),
    chainStatus(supabase, 'access'),
  ]);
  const tiles: [string, number | undefined, string][] = [
    ['Pending applications', stats?.pending_applications, '/console/applications'],
    ['Members', stats?.members, '/console/members'],
    ['Researchers', stats?.researchers, '/console/members?q='],
    ['Keyholders', stats?.keyholders, '/console/members?q='],
    ['Open invites', stats?.open_invites, '/console/invites'],
    ['Suspended', stats?.suspended, '/console/members'],
  ];

  return (
    <>
      <PageIntro eyebrow="Keyholder console" title="Dashboard" />
      <Flash ok={ok} error={error} />
      <div className="mb-6 flex flex-wrap gap-3">
        <ChainBadge label="Audit log" status={audit} />
        <ChainBadge label="Access log" status={access} />
      </div>
      <dl className="mb-12 grid gap-px overflow-hidden rounded-md border border-hairline bg-hairline sm:grid-cols-3" data-testid="console-stats">
        {tiles.map(([label, n, href]) => (
          <div key={label} className="bg-ink-950 p-5">
            <dt className="font-mono text-xs uppercase tracking-[0.18em] text-ivory-faint">{label}</dt>
            <dd className="mt-2 font-display text-3xl text-ivory">
              <Link href={href} data-testid={`stat-${label.toLowerCase().replace(/\s/g, '-')}`}>{n ?? '—'}</Link>
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="recent" className="mb-12">
        <h2 id="recent" className="mb-4 font-display text-2xl text-ivory">Recent audit events</h2>
        <div className="overflow-x-auto">
          <table className="ark-table" data-testid="recent-audit">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap font-mono text-xs">{fmt(r.at)}</td>
                  <td>{r.actor_email ?? 'system'}</td>
                  <td className="font-mono text-xs text-ivory">{r.action}</td>
                  <td className="font-mono text-xs">{r.target_table ? `${r.target_table}:${r.target_id?.slice(0, 8)}` : '—'}</td>
                  <td>{r.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm"><Link className="text-amber underline underline-offset-4" href="/console/audit">Full audit log</Link></p>
      </section>

      <section aria-labelledby="settings" className="max-w-2xl rounded-md border border-hairline p-6">
        <h2 id="settings" className="font-display text-xl text-ivory">Identity checks (KYC)</h2>
        <p className="mt-2 text-sm text-ivory-dim">
          Currently <strong className="text-ivory" data-testid="kyc-flag">{viewer.access.kyc_required ? 'required' : 'off'}</strong>. Turn on
          only after the Didit key is installed; members who have not passed the check then lose reading access until they do.
        </p>
        <form action={setKycRequired} className="mt-4 grid gap-3">
          <input type="hidden" name="required" value={viewer.access.kyc_required ? 'false' : 'true'} />
          <Label htmlFor="kyc-reason">Reason</Label>
          <Input id="kyc-reason" name="reason" required maxLength={2000} />
          <div><Button type="submit" variant="outline">{viewer.access.kyc_required ? 'Switch identity checks off' : 'Require identity checks'}</Button></div>
        </form>
      </section>
    </>
  );
}
