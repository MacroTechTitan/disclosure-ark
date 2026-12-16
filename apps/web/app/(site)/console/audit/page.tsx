import { chainStatus, requireKeyholder, rpcRows } from '@/lib/console';
import { ChainBadge, fmt } from '@/components/console/chain-badge';
import { PageIntro } from '@/components/page-intro';

export const metadata = { title: 'Audit log' };

type Audit = { id: number; at: string; actor_email: string | null; action: string; target_table: string | null; target_id: string | null; reason: string | null; meta: Record<string, unknown>; row_hash: string };

export default async function AuditPage() {
  const { supabase } = await requireKeyholder('/console/audit');
  const [data, status] = await Promise.all([
    rpcRows<Audit>(supabase.rpc('console_audit_log', { p_limit: 500 })),
    chainStatus(supabase, 'audit'),
  ]);
  return (
    <>
      <PageIntro eyebrow="Keyholder console" title="Audit log">
        Every admin and Keyholder action, with actor, reason and time. Append-only and hash-chained.
      </PageIntro>
      <div className="mb-6"><ChainBadge label="Audit log" status={status} /></div>
      <div className="overflow-x-auto">
        <table className="ark-table" data-testid="audit-table">
          <thead><tr><th>#</th><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Reason</th><th>Details</th></tr></thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id}>
                <td className="font-mono text-xs">{r.id}</td>
                <td className="whitespace-nowrap font-mono text-xs">{fmt(r.at)}</td>
                <td>{r.actor_email ?? 'system'}</td>
                <td className="font-mono text-xs text-ivory">{r.action}</td>
                <td className="font-mono text-xs">{r.target_table ? `${r.target_table}:${r.target_id?.slice(0, 8)}` : '—'}</td>
                <td>{r.reason ?? '—'}</td>
                <td className="max-w-xs break-all font-mono text-xs">{Object.keys(r.meta ?? {}).length ? JSON.stringify(r.meta) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
