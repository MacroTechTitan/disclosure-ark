import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/supabase/server';
import { kycMode } from '@/lib/kyc';
import { PageIntro, StatusNote } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { startVerification } from './actions';

export const metadata: Metadata = { title: 'Verify your identity' };
export const dynamic = 'force-dynamic';

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/verify');
  const { error } = await searchParams;
  const mode = kycMode();

  if (!viewer.access.kyc_required) {
    return (
      <>
        <PageIntro eyebrow="Membership" title="Identity checks">
          Identity checks are not switched on yet. Your account can already read, search and cite.
        </PageIntro>
        {viewer.status === 'suspended' ? (
          <p role="alert" className="text-ivory">This account is suspended. Write to the archive team if you think this is a mistake.</p>
        ) : (
          <Button asChild size="lg">
            <Link href="/explore">Enter the reading room</Link>
          </Button>
        )}
      </>
    );
  }

  return (
    <>
      <PageIntro eyebrow="Membership" title="Verify your identity">
        Members verify their identity once with Didit. We keep the result, Didit&apos;s session reference, the date and the issuing
        country, and never copies of your documents. <Link className="text-amber underline underline-offset-4" href="/guide/1">Read more</Link>.
      </PageIntro>

      <p className="mb-8 text-ivory" data-testid="kyc-status">
        Status: <span className="font-mono text-amber">{viewer.kycStatus.replace('_', ' ')}</span>
      </p>

      {viewer.kycStatus === 'approved' ? (
        <Button asChild size="lg">
          <Link href="/explore">Enter the reading room</Link>
        </Button>
      ) : viewer.kycStatus === 'review' ? (
        <p className="text-ivory-dim">Your verification is being reviewed. We will email you when it is done.</p>
      ) : (
        <form action={startVerification}>
          {mode === 'stub' ? <StatusNote>Local development · Didit is simulated</StatusNote> : null}
          {error ? <p role="alert" className="mb-4 text-sm text-destructive">Verification could not start ({error}).</p> : null}
          <div>
            <Button type="submit" size="lg" disabled={mode === 'unconfigured'}>
              {viewer.kycStatus === 'declined' ? 'Try verification again' : 'Start verification'}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
