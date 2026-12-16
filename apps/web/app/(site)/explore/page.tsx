import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Search } from 'lucide-react';
import { createClient, getViewer } from '@/lib/supabase/server';
import { PageIntro } from '@/components/page-intro';
import { Input } from '@/components/ui/input';

export const metadata: Metadata = { title: 'Reading room' };
export const dynamic = 'force-dynamic';

const FACETS = ['Archive', 'Record type', 'Subject', 'Entity', 'Place', 'Date range', 'Language', 'Transcript / OCR', 'Collection'];

export default async function ExplorePage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/explore');
  // Membership is decided by the database (active account, and KYC approved when KYC is switched on).
  if (!viewer.access.is_member) redirect('/verify');

  // RLS decides what this member can see.
  const supabase = await createClient();
  const { count } = await supabase.from('records').select('id', { count: 'exact', head: true });

  return (
    <>
      <PageIntro eyebrow="Reading room" title="Explore the archive">
        Search across every Researcher Archive by text, entity and date. Every view is logged to the tamper-evident access log.
      </PageIntro>
      <div className="grid gap-10 md:grid-cols-[220px_1fr]">
        <aside aria-label="Facets" className="hidden md:block">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-ivory-faint">Facets</p>
          <ul className="grid gap-2 text-sm text-ivory-faint">
            {FACETS.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </aside>
        <section aria-label="Results">
          <label htmlFor="q" className="sr-only">Search the archive</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ivory-faint" aria-hidden="true" />
            <Input id="q" placeholder="Search titles, filenames, full text, transcripts…" className="h-12 pl-10" disabled />
          </div>
          <div className="mt-10 rounded-md border border-dashed border-hairline-strong p-12 text-center" data-testid="reading-room-empty">
            <p className="font-display text-2xl text-ivory">The reading room is open</p>
            <p className="mt-2 text-ivory-dim">
              {count ? `${count} records` : 'No records have been preserved yet.'} The first Researcher Archives are being prepared.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
