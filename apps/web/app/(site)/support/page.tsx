import type { Metadata } from 'next';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Support the archive' };

export default function SupportPage() {
  return (
    <>
      <PageIntro eyebrow="Support" title="Support the archive">
        Disclosure Ark is operated by ISILP, the Institute for Scientific Integrity and Legal Policy, a North Carolina private foundation.
        Donations go to ISILP and pay for storage, verification and preservation.
      </PageIntro>
      <Button asChild size="lg">
        <a href="https://isilp.org" rel="noopener">Donate through ISILP</a>
      </Button>
    </>
  );
}
