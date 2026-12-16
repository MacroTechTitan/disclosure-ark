import type { Metadata } from 'next';
import Link from 'next/link';
import { getViewer } from '@/lib/supabase/server';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { ApplyGate, FormNotice } from '@/components/apply/gate';
import { TextArea, TextField } from '@/components/apply/field';
import { MyApplications } from '@/components/apply/my-applications';
import { submitDeposit } from './actions';

export const metadata: Metadata = { title: 'Request to deposit your research archive' };
export const dynamic = 'force-dynamic';

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ submitted?: string; error?: string }> }) {
  const viewer = await getViewer();
  const { submitted, error } = await searchParams;
  const gate = ApplyGate({ viewer, path: '/apply' });

  return (
    <>
      <PageIntro eyebrow="For researchers" title="Request to deposit your research archive">
        Researcher Archives keep your material exactly as you organised it, permanently and privately, with a citation for every
        file. Hosting is by approval. Tell us about your material: subject, years, size and file types. A Keyholder can also invite
        you directly. Want to guard the archive instead?{' '}
        <Link className="text-amber underline underline-offset-4" href="/apply/keyholder">Request to become a Keyholder</Link>.
      </PageIntro>
      <FormNotice submitted={submitted} error={error} />
      {gate ?? (
        <>
          <MyApplications type="researcher_deposit" back="/apply" />
          <form action={submitDeposit} className="grid max-w-2xl gap-6" data-testid="deposit-form">
            <TextField id="public_name" label="Your public name" hint="As it should appear on your archive and every citation." required maxLength={160} />
            <TextField id="field" label="Your field" hint="For example: journalist, contactee, historian, scientist, estate holder." maxLength={200} />
            <TextField id="subject" label="Subject of the material" maxLength={500} />
            <TextField id="years" label="Years covered" hint="For example: 1965-1990." maxLength={120} />
            <TextArea id="material_description" label="Describe the material" hint="What it is, how it is organised, and where it is now." required maxLength={10000} rows={6} />
            <TextField id="est_size_gb" label="Estimated size in GB" type="text" inputMode="decimal" maxLength={20} />
            <TextField id="file_types" label="File types" hint="Comma-separated, for example: pdf, jpg, tiff, mp3, mov." maxLength={500} />
            <TextArea id="rights_statement" label="Rights statement" hint="Who holds the rights to this material, and on what basis you may deposit it." required maxLength={5000} rows={4} />
            <TextArea id="references" label="References" hint="One per line: a name and how to reach them." maxLength={4000} rows={3} />
            <div><Button type="submit" size="lg">Send request</Button></div>
          </form>
        </>
      )}
    </>
  );
}
