import { Lock } from 'lucide-react';
import { mulberry32 } from '@/lib/prng';
import { SectionHeading } from './section-heading';

/** Phase 2 preview data. Phase 5 reads published historical collections (metadata only). */
const FEATURED = [
  { slug: 'air-force-case-files', title: 'Air Force case files, 1952–1969', span: '1952–1969', records: 1204, archives: 6, curator: 'ISILP Curatorial', motif: 'files' as const },
  { slug: 'contactee-correspondence', title: 'Contactee correspondence of the 1950s', span: '1951–1962', records: 386, archives: 4, curator: 'ISILP Curatorial', motif: 'letters' as const },
  { slug: 'congressional-hearings', title: 'Congressional hearings and testimony', span: '2017–2025', records: 212, archives: 9, curator: 'ISILP Curatorial', motif: 'radar' as const },
];

/** Generated cover art: no record content is exposed on the public homepage. */
function Cover({ motif, seed }: { motif: 'files' | 'letters' | 'radar'; seed: number }) {
  const rand = mulberry32(seed);
  return (
    <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
      <rect width="320" height="180" fill="#0A0E18" />
      {motif === 'files' &&
        Array.from({ length: 6 }, (_, i) => (
          <g key={i} transform={`translate(${40 + i * 34} ${30 + i * 9}) rotate(${(rand() - 0.5) * 6})`}>
            <rect width="150" height="104" rx="2" fill="#121929" stroke="#EDE6D6" strokeOpacity="0.18" />
            <rect x="12" y="12" width="44" height="8" fill="#D9A441" fillOpacity={i === 5 ? 0.9 : 0.25} />
            {Array.from({ length: 6 }, (_, j) => (
              <rect key={j} x="12" y={30 + j * 11} width={60 + rand() * 70} height="3" fill="#EDE6D6" fillOpacity="0.22" />
            ))}
          </g>
        ))}
      {motif === 'letters' &&
        Array.from({ length: 5 }, (_, i) => (
          <g key={i} transform={`translate(${30 + i * 52} ${40 + (i % 2) * 18}) rotate(${(rand() - 0.5) * 14} 60 50)`}>
            <rect width="120" height="84" fill="#EDE6D6" fillOpacity="0.07" stroke="#EDE6D6" strokeOpacity="0.2" />
            <path d="M0 0 L60 46 L120 0" fill="none" stroke="#EDE6D6" strokeOpacity="0.25" />
            <circle cx="100" cy="18" r="9" fill="none" stroke="#D9A441" strokeOpacity="0.7" />
          </g>
        ))}
      {motif === 'radar' && (
        <g transform="translate(160 90)">
          {[20, 40, 60, 80].map((r) => (
            <circle key={r} r={r} fill="none" stroke="#5CC8E8" strokeOpacity="0.25" />
          ))}
          <line x1="-90" y1="0" x2="90" y2="0" stroke="#5CC8E8" strokeOpacity="0.2" />
          <line x1="0" y1="-90" x2="0" y2="90" stroke="#5CC8E8" strokeOpacity="0.2" />
          <path d="M0 0 L80 -10 A 80 80 0 0 0 62 -50 Z" fill="#5CC8E8" fillOpacity="0.18" />
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx={(rand() - 0.5) * 150} cy={(rand() - 0.5) * 150} r={1.5 + rand() * 1.5} fill={i === 3 ? '#D9A441' : '#EDE6D6'} fillOpacity="0.8" />
          ))}
        </g>
      )}
      <rect width="320" height="180" fill="url(#cover-fade)" />
      <defs>
        <linearGradient id="cover-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.5" stopColor="#0A0E18" stopOpacity="0" />
          <stop offset="1" stopColor="#0A0E18" stopOpacity="0.9" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function FeaturedCollections({ mock }: { mock: boolean }) {
  return (
    <section aria-labelledby="collections-title" className="relative z-10 border-t border-hairline bg-ink-950 px-6 py-28 md:px-10 md:py-36">
      <div className="mx-auto max-w-6xl">
        <SectionHeading index="03" kicker="Featured historical collections" id="collections-title" title="Curated across every archive.">
          Collections gather records from many researchers around one period or subject. Here you see the catalogue
          details only. The records themselves are for verified members.
        </SectionHeading>
        <ul className="mt-16 grid gap-6 md:grid-cols-3">
          {FEATURED.map((c, i) => (
            <li key={c.slug}>
              <article className="group flex h-full flex-col overflow-hidden rounded-md border border-hairline bg-ink-900 transition-colors hover:border-amber/40">
                <div className="aspect-[16/9] overflow-hidden">
                  <Cover motif={c.motif} seed={101 + i} />
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-amber">Historical · {c.span}</p>
                  <h3 className="mt-3 font-display text-2xl leading-snug text-ivory">{c.title}</h3>
                  <dl className="mt-6 grid grid-cols-2 gap-y-2 font-mono text-xs text-ivory-dim">
                    <dt className="text-ivory-faint">Records</dt>
                    <dd className="text-right">{c.records.toLocaleString('en-US')}</dd>
                    <dt className="text-ivory-faint">Archives</dt>
                    <dd className="text-right">{c.archives}</dd>
                    <dt className="text-ivory-faint">Curator</dt>
                    <dd className="text-right">{c.curator}</dd>
                  </dl>
                  <p className="mt-6 flex items-center gap-2 border-t border-hairline pt-4 text-xs text-ivory-faint">
                    <Lock className="size-3.5" aria-hidden="true" /> Members only
                  </p>
                </div>
              </article>
            </li>
          ))}
        </ul>
        {mock ? <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.2em] text-ivory-faint">Preview data</p> : null}
      </div>
    </section>
  );
}
