import type { Metadata } from 'next';
import Link from 'next/link';
import { PageIntro, StatusNote } from '@/components/page-intro';

export const metadata: Metadata = { title: 'Apply to host your research' };

export default function ApplyPage() {
  return (
    <>
      <PageIntro eyebrow="For researchers" title="Apply to host your research">
        Researcher Archives keep your material exactly as you organised it, permanently and privately, with a citation for every file.
      </PageIntro>
      <StatusNote>Applications open in Phase 3</StatusNote>
      <div className="prose-ark">
        <p>To apply you will need a verified member account. <Link href="/register">Register</Link> first, then come back here.</p>
        <p>The application asks for your public name, field, a description of your material, an estimated size, file types, a rights statement and references.</p>
      </div>
    </>
  );
}
