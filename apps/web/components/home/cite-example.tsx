import Link from 'next/link';
import { fullCitation, shortCitation, type CitableRecord } from '@da/core/citation';
import { SectionHeading } from './section-heading';
import { CiteTyping } from './cite-typing';

/** Example record (SPEC §3 uses Jane Doe / JDOE as its example archive). */
const EXAMPLE: CitableRecord = {
  arkId: 'DA-JDOE-000142',
  originalFilename: 'memo_1977-03-14_radar-returns.pdf',
  title: 'Memorandum on unidentified radar returns',
  recordDate: '1977-03-14',
  recordDatePrecision: 'day',
  archiveName: 'Jane Doe Archive',
  folderDisplayPath: 'FOIA/1977/Air Force',
  researcherPublicName: 'Jane Doe',
};

export function CiteExample({ today }: { today: Date }) {
  const full = fullCitation(EXAMPLE, today);
  const short = shortCitation(EXAMPLE);
  return (
    <section aria-labelledby="cite-title" className="relative z-10 border-t border-hairline bg-ink-950 px-6 py-28 md:px-10 md:py-36">
      <div className="mx-auto grid max-w-6xl gap-14 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-start">
        <SectionHeading index="04" kicker="Cite with confidence" id="cite-title" title="One record. One citation. Forever.">
          <p>
            Citations are built from catalogue fields, never by AI. Every record carries a permanent Ark ID, a SHA-256
            fingerprint and a Bitcoin timestamp, so anyone can check that what you cite is what was preserved.
          </p>
          <p className="mt-6">
            <Link href="/guide/5" className="text-amber underline decoration-amber/40 underline-offset-4 hover:decoration-amber">How to cite</Link>
            <span className="text-ivory-faint"> · </span>
            <Link href="/guide/7" className="text-amber underline decoration-amber/40 underline-offset-4 hover:decoration-amber">Verifying a file</Link>
          </p>
        </SectionHeading>
        <div className="rounded-md border border-hairline-strong bg-ink-900 p-7 shadow-[0_0_80px_-30px_rgb(217_164_65/0.35)] md:p-9">
          <div className="mb-6 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.18em]">
            <span className="text-amber">Cite this record</span>
            <span className="text-ivory-faint">{EXAMPLE.arkId}</span>
          </div>
          <CiteTyping full={full} short={short} />
          <dl className="mt-6 grid gap-2 font-mono text-[11px] text-ivory-faint">
            <div className="flex gap-3">
              <dt className="w-20 shrink-0 uppercase tracking-[0.14em]">SHA-256</dt>
              <dd className="truncate text-ivory-dim">9f2c41d7a0b85e3c6f1d92ab47e08c5d13a6f9e2b7c4d80e51a3f6c9d2b7e014</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-20 shrink-0 uppercase tracking-[0.14em]">Anchored</dt>
              <dd className="text-ivory-dim">2026-12-12 · Bitcoin · .ots proof</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
