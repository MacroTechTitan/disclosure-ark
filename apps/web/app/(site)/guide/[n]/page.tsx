import type { Metadata } from 'next';
import { DocPage } from '@/components/doc-page';
import { GUIDE_COUNT, loadDoc } from '@/lib/content';

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  const { n } = await params;
  const doc = await loadDoc('guide', Number(n));
  return { title: doc ? `${doc.title} · Guide` : 'Guide' };
}

export default async function GuideSectionPage({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  return <DocPage kind="guide" n={n} count={GUIDE_COUNT} />;
}
