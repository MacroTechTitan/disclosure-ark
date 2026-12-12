import type { Metadata } from 'next';
import { PageIntro, StatusNote } from '@/components/page-intro';

export const metadata: Metadata = { title: 'Collections' };

export default function CollectionsPage() {
  return (
    <>
      <PageIntro eyebrow="Curated" title="Collections">
        Curated and historical selections drawn from across the Researcher Archives.
      </PageIntro>
      <StatusNote>Collections arrive in Phase 5</StatusNote>
    </>
  );
}
