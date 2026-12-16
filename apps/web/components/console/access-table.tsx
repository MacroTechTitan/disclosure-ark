import { fmt } from '@/components/console/chain-badge';

export type AccessRow = {
  id: number; at: string; user_id: string | null; email: string | null; record_id: string | null; ark_id: string | null;
  action: string; ip: string | null; ua: string | null; meta: Record<string, unknown>; row_hash: string;
};

export function AccessTable({ rows }: { rows: AccessRow[] }) {
  if (!rows.length) return <p className="text-ivory-dim" data-testid="access-empty">No access events match.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="ark-table" data-testid="access-table">
        <thead><tr><th>#</th><th>When</th><th>Member</th><th>Action</th><th>Record</th><th>IP</th><th>Row hash</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="font-mono text-xs">{r.id}</td>
              <td className="whitespace-nowrap font-mono text-xs">{fmt(r.at)}</td>
              <td>{r.email ?? r.user_id ?? '—'}</td>
              <td className="font-mono text-xs text-ivory">{r.action}</td>
              <td className="font-mono text-xs">{r.ark_id ?? r.record_id ?? '—'}</td>
              <td className="font-mono text-xs">{r.ip ?? '—'}</td>
              <td className="font-mono text-xs" title={r.row_hash}>{r.row_hash.slice(0, 12)}…</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
