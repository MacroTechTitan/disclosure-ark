import type { Metadata } from 'next';
import { DocPage } from '@/components/doc-page';
import { POLICY_COUNT } from '@/lib/content';

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }): Promise<Metadata> {
  const { n } = await params;
  return { title: `Policies · Section ${n}` };
}

export default async function PolicyPage({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  return <DocPage kind="policies" n={n} count={POLICY_COUNT} />;
}
