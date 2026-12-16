import Link from 'next/link';
import { requireKeyholder, rpcRows } from '@/lib/console';
import { Flash, fmt } from '@/components/console/chain-badge';
import { STATUS_LABEL, TYPE_LABEL, type ConsoleApplication } from '@/components/console/types';
import { PageIntro } from '@/components/page-intro';

export const metadata = { title: 'Applications' };

const FILTERS = [['', 'All'], ['submitted', 'Pending'], ['info_requested', 'Info requested'], ['approved', 'Approved'], ['declined', 'Declined']] as const;

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string; ok?: string; error?: string }> }) {
  const { supabase } = await requireKeyholder('/console/applications');
  const { status, ok, error } = await searchParams;
  const valid = FILTERS.some(([v]) => v && v === status) ? status : undefined;
  const data = await rpcRows<ConsoleApplication>(supabase.rpc('console_applications', valid ? { p_status: valid } : {}));

  return (
    <>
      <PageIntro eyebrow="Keyholder console" title="Applications" />
      <Flash ok={ok} error={error} />
      <nav aria-label="Filter" className="mb-6 flex flex-wrap gap-4 text-sm">
        {FILTERS.map(([v, label]) => (
          <Link key={label} href={v ? `/console/applications?status=${v}` : '/console/applications'} className={(valid ?? '') === v ? 'text-amber' : 'text-ivory-dim hover:text-ivory'}>
            {label}
          </Link>
        ))}
      </nav>
      {data?.length ? (
        <div className="overflow-x-auto">
          <table className="ark-table" data-testid="applications-table">
            <thead><tr><th>Received</th><th>Type</th><th>Name</th><th>Email</th><th>Status</th><th>Approvals</th><th /></tr></thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap font-mono text-xs">{fmt(a.created_at)}</td>
                  <td>{TYPE_LABEL[a.type]}</td>
                  <td className="text-ivory">{a.public_name}</td>
                  <td>{a.email}</td>
                  <td>{STATUS_LABEL[a.status]}</td>
                  <td>{a.type === 'keyholder' ? `${a.approvals} / 2` : '—'}</td>
                  <td><Link className="text-amber underline underline-offset-4" href={`/console/applications/${a.id}`}>Open<span className="sr-only"> {a.public_name}</span></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ivory-dim">No applications{valid ? ' with this status' : ''}.</p>
      )}
    </>
  );
}
