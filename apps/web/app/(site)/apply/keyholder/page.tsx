import type { Metadata } from 'next';
import Link from 'next/link';
import { arkConfig } from '@da/config';
import { getViewer } from '@/lib/supabase/server';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { ApplyGate, FormNotice } from '@/components/apply/gate';
import { TextArea, TextField } from '@/components/apply/field';
import { MyApplications } from '@/components/apply/my-applications';
import { submitKeyholder } from '../actions';

export const metadata: Metadata = { title: 'Request to become a Keyholder' };
export const dynamic = 'force-dynamic';

export default async function KeyholderApplyPage({ searchParams }: { searchParams: Promise<{ submitted?: string; error?: string }> }) {
  const viewer = await getViewer();
  const { submitted, error } = await searchParams;
  const gate = ApplyGate({ viewer, path: '/apply/keyholder' });

  return (
    <>
      <PageIntro eyebrow="For Keyholders" title="Request to become a Keyholder">
        Keyholders are trusted guardians of the archive. Each one can unlock and download the entire archive alone, so the record
        survives even if the site, its sponsors or any one person is stopped. They can never delete anything. Tell{' '}
        {arkConfig.operator.name} who you are, your history with the field, and why you want to help guard the record. Requests are
        checked with references and a conversation with existing Keyholders; approval needs two Keyholders.{' '}
        <Link className="text-amber underline underline-offset-4" href="/apply">Depositing research instead?</Link>
      </PageIntro>
      <FormNotice submitted={submitted} error={error} />
      {gate ?? (
        <>
          <MyApplications type="keyholder" back="/apply/keyholder" />
          <form action={submitKeyholder} className="grid max-w-2xl gap-6" data-testid="keyholder-form">
            <TextField id="public_name" label="Your full name" required maxLength={160} />
            <TextField id="field" label="Your role in the field" hint="For example: researcher, journalist, archivist, lawyer." maxLength={200} />
            <TextField id="location" label="Where you are based" hint="Country is enough." maxLength={200} />
            <TextArea id="who" label="Who you are" maxLength={4000} rows={4} />
            <TextArea id="history" label="Your history with the field" required maxLength={6000} rows={5} />
            <TextArea id="motivation" label="Why you want to help guard the record" required maxLength={4000} rows={4} />
            <TextArea id="references" label="References" hint="One per line: a name and how to reach them. Existing Keyholders are best." maxLength={4000} rows={3} />
            <div><Button type="submit" size="lg">Send request</Button></div>
          </form>
        </>
      )}
    </>
  );
}
