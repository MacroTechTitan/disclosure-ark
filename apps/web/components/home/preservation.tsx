import { Bitcoin, BookOpen, Fingerprint, LifeBuoy, LockKeyhole, Upload, Vault } from 'lucide-react';
import { SectionHeading } from './section-heading';

const PIPELINE = [
  { n: '01', icon: Upload, title: 'Upload', detail: 'Folder tree kept byte-for-byte', body: 'Researchers drag in a folder. Every file is hashed in the browser before it leaves.' },
  { n: '02', icon: Fingerprint, title: 'Fingerprint', detail: 'SHA-256 · pHash · SimHash', body: 'Exact and near-duplicate fingerprints, so the same document is recognised across archives.' },
  { n: '03', icon: LockKeyhole, title: 'Encrypt', detail: 'AES-256-GCM · per-file key', body: 'Each original is sealed with its own key. The master key never touches the database.' },
];

const DESTINATIONS = [
  { icon: BookOpen, title: 'Reading room', detail: 'Signed 5-minute previews', body: 'Watermarked viewing copies for verified members. Every view is logged to a hash chain.' },
  { icon: Vault, title: 'Locked vault', detail: 'Object Lock · compliance · 365 days', body: 'An independent copy that no one can delete, including us, our vendors or a stolen root key.' },
  { icon: LifeBuoy, title: 'Lifeboat', detail: 'Monthly · post-quantum age', body: 'A complete, self-contained copy encrypted to every keyholder, ready to restore on a clean machine.' },
  { icon: Bitcoin, title: 'Bitcoin anchor', detail: 'OpenTimestamps · daily', body: 'A daily Merkle root of new records and log heads, timestamped on Bitcoin so anyone can verify it.' },
];

function Connector({ vertical = false }: { vertical?: boolean }) {
  return vertical ? (
    <svg aria-hidden="true" className="mx-auto h-10 w-2 md:hidden" viewBox="0 0 2 40" preserveAspectRatio="none">
      <line x1="1" y1="0" x2="1" y2="40" stroke="#D9A441" strokeOpacity="0.7" strokeWidth="1.5" className="ark-flow" vectorEffect="non-scaling-stroke" />
    </svg>
  ) : (
    <svg aria-hidden="true" className="hidden h-2 w-full self-center md:block" viewBox="0 0 100 2" preserveAspectRatio="none">
      <line x1="0" y1="1" x2="100" y2="1" stroke="#D9A441" strokeOpacity="0.7" strokeWidth="1.5" className="ark-flow" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Preservation() {
  return (
    <section aria-labelledby="preservation-title" className="relative z-10 border-t border-hairline bg-ink-950 px-6 py-28 md:px-10 md:py-36">
      <div className="mx-auto max-w-6xl">
        <SectionHeading index="02" kicker="How preservation works" id="preservation-title" title={<>Even we can&rsquo;t delete it.</>}>
          Every file takes the same path, from upload to four independent destinations. There is no delete button at any step:
          a takedown hides the viewing copy, and the original stays sealed.
        </SectionHeading>

        <figure className="mt-16" aria-label="Preservation pipeline diagram">
          <ol className="grid items-stretch gap-0 md:grid-cols-[1fr_56px_1fr_56px_1fr]">
            {PIPELINE.map((s, i) => (
              <li key={s.n} className="contents">
                {i > 0 ? (
                  <div className="flex items-center justify-center">
                    <Connector />
                    <Connector vertical />
                  </div>
                ) : null}
                <div className="relative rounded-md border border-hairline-strong bg-ink-900 p-6">
                  <div className="flex items-center justify-between">
                    <s.icon className="size-5 text-amber" aria-hidden="true" />
                    <span className="font-mono text-xs text-ivory-faint">{s.n}</span>
                  </div>
                  <h3 className="mt-5 font-display text-2xl text-ivory">{s.title}</h3>
                  <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-amber">{s.detail}</p>
                  <p className="mt-3 text-sm leading-relaxed text-ivory-dim">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          {/* Fan-out from Encrypt to the four destinations. */}
          <svg aria-hidden="true" className="hidden h-20 w-full md:block" viewBox="0 0 1000 80" preserveAspectRatio="none">
            {[125, 375, 625, 875].map((x) => (
              <path
                key={x}
                d={`M 833 0 C 833 40, ${x} 40, ${x} 80`}
                fill="none"
                stroke="#D9A441"
                strokeOpacity="0.55"
                strokeWidth="1.5"
                className="ark-flow"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <Connector vertical />

          <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            {DESTINATIONS.map((d, i) => (
              <li key={d.title} className="relative rounded-md border border-hairline bg-ink-900/60 p-6">
                <span
                  aria-hidden="true"
                  className="ark-pulse absolute right-5 top-6 size-1.5 rounded-full bg-signal"
                  style={{ animationDelay: `${i * 0.6}s` }}
                />
                <d.icon className="size-5 text-ivory" aria-hidden="true" />
                <h3 className="mt-5 text-lg font-medium text-ivory">{d.title}</h3>
                <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-signal">{d.detail}</p>
                <p className="mt-3 text-sm leading-relaxed text-ivory-dim">{d.body}</p>
              </li>
            ))}
          </ul>
          <figcaption className="sr-only">
            Upload, then fingerprint, then encrypt. The encrypted original then goes to four places: the reading room, the locked
            vault, the monthly Lifeboat and a daily Bitcoin anchor.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
