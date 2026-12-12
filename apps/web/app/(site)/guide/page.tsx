import type { Metadata } from 'next';
import { DocIndex } from '@/components/doc-page';

export const metadata: Metadata = { title: 'Reader guide' };

export default function GuidePage() {
  return <DocIndex kind="guide" intro="How to find, read, cite and verify records, and how to bring your own research to the archive." />;
}
