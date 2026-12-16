import type { ChainStatus } from '@/lib/console';

/** "Verify chain" result (SPEC §8 Logs). Recomputed from every row on each page load. */
export function ChainBadge({ label, status }: { label: string; status: ChainStatus | null }) {
  if (!status) return <span className="font-mono text-xs text-ivory-faint">{label}: unavailable</span>;
  return status.ok ? (
    <span className="inline-flex items-center gap-2 rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-300" data-testid={`chain-${label.toLowerCase().replace(/\s/g, '-')}`}>
      {label}: chain verified · {status.rows_checked} rows
    </span>
  ) : (
    <span role="alert" className="inline-flex items-center gap-2 rounded-sm border border-destructive/60 bg-destructive/10 px-2.5 py-1 font-mono text-xs text-ivory" data-testid={`chain-${label.toLowerCase().replace(/\s/g, '-')}`}>
      {label}: CHAIN BROKEN at row {status.first_bad_id}
    </span>
  );
}

export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (error) return <p role="alert" className="mb-6 rounded-sm border border-destructive/50 p-3 text-sm text-ivory">{error}</p>;
  if (ok) return <p role="status" className="mb-6 rounded-sm border border-amber/40 bg-amber/5 p-3 text-sm text-ivory" data-testid="console-ok">{ok}</p>;
  return null;
}

export const fmt = (iso: string | null | undefined) => (iso ? new Date(iso).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : '—');
