import { SectionHeading } from './section-heading';

const COLUMNS = [
  {
    title: 'For readers',
    body: 'Search, read and cite research that would otherwise sit in garages and on failing hard drives. Every record has a permanent Ark ID, an inferred date with its precision, and a citation generated from the catalogue, never by AI.',
    detail: 'Search · Timeline · Map · Cite',
  },
  {
    title: 'For researchers',
    body: 'Upload your life’s work exactly as you organised it, folder for folder. Decide who may download, see who has read what, and stop worrying about it disappearing when a drive or a service fails.',
    detail: 'Your tree · Your rules · Your log',
  },
  {
    title: 'For history',
    body: 'Testimony, correspondence, government releases and field notes, preserved write-once with independent backups, keyholder-held Lifeboat copies and daily Bitcoin timestamps. Nothing is ever deleted.',
    detail: 'Write-once · Verifiable · Permanent',
  },
];

export function WhatItIs() {
  return (
    <section id="what-it-is" aria-labelledby="what-it-is-title" className="relative z-10 px-6 py-28 md:px-10 md:py-36">
      <div className="mx-auto max-w-6xl">
        <SectionHeading index="01" kicker="What it is" id="what-it-is-title" title={<>A reading room in front of a sealed vault.</>} />
        <div className="mt-16 grid gap-px overflow-hidden rounded-md border border-hairline bg-hairline md:grid-cols-3">
          {COLUMNS.map((c) => (
            <article key={c.title} className="flex flex-col bg-ink-950/80 p-8 backdrop-blur-md">
              <h3 className="font-display text-2xl text-ivory">{c.title}</h3>
              <p className="mt-4 flex-1 leading-relaxed text-ivory-dim">{c.body}</p>
              <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.18em] text-amber">{c.detail}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
