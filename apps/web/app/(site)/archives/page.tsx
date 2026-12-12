import type { Metadata } from 'next';
import { PageIntro, StatusNote } from '@/components/page-intro';

export const metadata: Metadata = { title: 'Researcher Archives' };

export default function ArchivesPage() {
  return (
    <>
      <PageIntro eyebrow="Directory" title="Researcher Archives">
        Each archive is one researcher&apos;s material, kept in its original folder structure.
      </PageIntro>
      <StatusNote>The directory opens with the first archive (Phase 3)</StatusNote>
    </>
  );
}
