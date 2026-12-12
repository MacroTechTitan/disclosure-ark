import type { HomeStats } from '@/lib/stats';

function formatAnchor(at: string | null): string {
  if (!at) return 'pending';
  const d = new Date(at);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}`;
}

export function Counters({ stats, thisYear }: { stats: HomeStats; thisYear: number }) {
  const span = stats.earliestYear ? thisYear - stats.earliestYear : null;
  const items = [
    { label: 'Records preserved', value: stats.records.toLocaleString('en-US'), mono: false },
    { label: 'Researcher Archives', value: stats.archives.toLocaleString('en-US'), mono: false },
    {
      label: 'Years spanned',
      value: span !== null ? `${span}` : '—',
      sub: stats.earliestYear ? `${stats.earliestYear}–${thisYear}` : undefined,
      mono: false,
    },
  ];
  return (
    <section aria-label="Live counters" className="relative z-10 border-y border-hairline bg-ink-950/70 backdrop-blur-md">
      <div className="mx-auto grid max-w-6xl grid-cols-2 md:grid-cols-4">
        {items.map((it, i) => (
          <div key={it.label} className={`px-6 py-8 md:px-10 ${i % 2 === 1 ? 'border-l border-hairline' : ''} ${i >= 2 ? 'border-t border-hairline md:border-t-0' : ''} md:border-l md:first:border-l-0`}>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ivory-faint">{it.label}</p>
            <p className="mt-3 font-display text-4xl tracking-tight text-ivory md:text-5xl" data-testid={`counter-${i}`}>{it.value}</p>
            {it.sub ? <p className="mt-1 font-mono text-xs text-ivory-dim">{it.sub}</p> : null}
          </div>
        ))}
        <div className="col-span-2 border-t border-hairline px-6 py-8 md:col-span-1 md:border-l md:border-t-0 md:px-10">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-ivory-faint">
            <span className="ark-pulse inline-block size-1.5 rounded-full bg-signal" aria-hidden="true" />
            Last Bitcoin anchor
          </p>
          <p className="mt-3 font-mono text-lg text-ivory md:text-xl">{formatAnchor(stats.lastAnchorAt)}</p>
          <p className="mt-1 font-mono text-xs text-ivory-dim">
            UTC · block {stats.lastAnchorBlock ? stats.lastAnchorBlock.toLocaleString('en-US') : '—'}
          </p>
        </div>
      </div>
      {stats.mock ? (
        <p className="mx-auto max-w-6xl px-6 pb-4 font-mono text-[10px] uppercase tracking-[0.2em] text-ivory-faint md:px-10" data-testid="preview-figures">
          Preview figures
        </p>
      ) : null}
    </section>
  );
}
