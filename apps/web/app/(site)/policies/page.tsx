import type { Metadata } from 'next';
import { DocIndex } from '@/components/doc-page';

export const metadata: Metadata = { title: 'Site Policies' };

export default function PoliciesPage() {
  return (
    <DocIndex kind="policies" intro="The rules Disclosure Ark runs by, in twelve sections. The approved text from ISILP replaces these placeholders. The section numbers will not change." />
  );
}
