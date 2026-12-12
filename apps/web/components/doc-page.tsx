import Link from 'next/link';
import { notFound } from 'next/navigation';
import { loadAll, loadDoc } from '@/lib/content';
import { PageIntro, StatusNote } from '@/components/page-intro';

const LABEL = { policies: 'Site Policies', guide: 'Reader guide' } as const;

export async function DocIndex({ kind, intro }: { kind: 'policies' | 'guide'; intro: React.ReactNode }) {
  const docs = await loadAll(kind);
  return (
    <>
      <PageIntro eyebrow={LABEL[kind]} title={kind === 'policies' ? 'Site Policies' : 'Reader guide'}>
        {intro}
      </PageIntro>
      <ol className="grid gap-px overflow-hidden rounded-md border border-hairline bg-hairline sm:grid-cols-2">
        {docs.map((d) => (
          <li key={d.n} className="bg-ink-950">
            <Link href={`/${kind}/${d.n}`} className="group flex h-full gap-4 p-5 transition-colors hover:bg-ink-900">
              <span className="font-mono text-sm text-amber">{String(d.n).padStart(2, '0')}</span>
              <span>
                <span className="block text-ivory group-hover:text-amber">{d.title}</span>
                {d.summary ? <span className="mt-1 block text-sm text-ivory-dim">{d.summary}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}

export async function DocPage({ kind, n, count }: { kind: 'policies' | 'guide'; n: string; count: number }) {
  const num = Number(n);
  if (!Number.isInteger(num) || num < 1 || num > count || String(num) !== n) notFound();
  const doc = await loadDoc(kind, num);
  if (!doc) notFound();
  return (
    <article>
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ivory-dim">
        <Link href={`/${kind}`} className="hover:text-ivory">{LABEL[kind]}</Link>
        <span aria-hidden="true"> / </span>
        <span>Section {num}</span>
      </nav>
      <PageIntro eyebrow={`${LABEL[kind]} · Section ${num}`} title={doc.title}>
        {doc.summary}
      </PageIntro>
      {doc.status === 'placeholder' ? <StatusNote>Placeholder · awaiting ISILP approval</StatusNote> : null}
      {doc.status === 'draft' ? <StatusNote>Draft</StatusNote> : null}
      <div className="prose-ark" dangerouslySetInnerHTML={{ __html: doc.html }} />
      <nav aria-label="Sections" className="mt-14 flex justify-between border-t border-hairline pt-6 text-sm">
        {num > 1 ? <Link className="text-ivory-dim hover:text-amber" href={`/${kind}/${num - 1}`}>← Section {num - 1}</Link> : <span />}
        {num < count ? <Link className="text-ivory-dim hover:text-amber" href={`/${kind}/${num + 1}`}>Section {num + 1} →</Link> : <span />}
      </nav>
    </article>
  );
}
