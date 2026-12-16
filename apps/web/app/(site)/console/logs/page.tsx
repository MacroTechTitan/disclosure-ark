import { chainStatus, requireKeyholder, rpcRows } from '@/lib/console';
import { ChainBadge } from '@/components/console/chain-badge';
import { AccessTable, type AccessRow } from '@/components/console/access-table';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export const metadata = { title: 'Access log' };

export type LogFilters = { member?: string; record?: string; from?: string; to?: string };

export function logArgs(f: LogFilters, limit: number) {
  const date = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const to = date(f.to);
  return {
    p_member: f.member?.trim() || null,
    p_record: f.record?.trim() || null,
    p_from: date(f.from) ? `${date(f.from)}T00:00:00Z` : null,
    // "to" is inclusive of the whole day.
    p_to: to ? new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000).toISOString() : null,
    p_limit: limit,
  };
}

export default async function LogsPage({ searchParams }: { searchParams: Promise<LogFilters> }) {
  const { supabase } = await requireKeyholder('/console/logs');
  const f = await searchParams;
  const [data, status] = await Promise.all([
    rpcRows<AccessRow>(supabase.rpc('console_access_log', logArgs(f, 200))),
    chainStatus(supabase, 'access'),
  ]);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageIntro eyebrow="Keyholder console" title="Access log">
        Every view, search, citation and download, in a hash chain. The badge recomputes the whole chain.
      </PageIntro>
      <div className="mb-6"><ChainBadge label="Access log" status={status} /></div>
      <form className="mb-8 grid max-w-4xl gap-4 sm:grid-cols-5" role="search" data-testid="log-filters">
        <div className="grid gap-2 sm:col-span-2"><Label htmlFor="member">Member (email or id)</Label><Input id="member" name="member" defaultValue={f.member ?? ''} /></div>
        <div className="grid gap-2"><Label htmlFor="record">Record (Ark ID or id)</Label><Input id="record" name="record" defaultValue={f.record ?? ''} /></div>
        <div className="grid gap-2"><Label htmlFor="from">From</Label><Input id="from" name="from" type="date" defaultValue={f.from ?? ''} /></div>
        <div className="grid gap-2"><Label htmlFor="to">To</Label><Input id="to" name="to" type="date" defaultValue={f.to ?? ''} /></div>
        <div className="flex gap-3 sm:col-span-5">
          <Button type="submit" variant="outline">Filter</Button>
          <Button asChild variant="ghost"><a href={`/console/logs/export${qs ? `?${qs}` : ''}`} download>Export CSV</a></Button>
        </div>
      </form>
      <AccessTable rows={data} />
    </>
  );
}
