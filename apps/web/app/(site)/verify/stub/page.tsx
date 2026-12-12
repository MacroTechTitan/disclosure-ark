import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/supabase/server';
import { kycMode } from '@/lib/kyc';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { completeStubVerification } from '../actions';

export const metadata: Metadata = { title: 'Simulated Didit verification', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function StubPage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  if (kycMode() !== 'stub') redirect('/verify');
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/verify');
  const { session = '' } = await searchParams;
  return (
    <>
      <PageIntro eyebrow="Local development only" title="Simulated Didit verification">
        This page stands in for Didit&apos;s hosted flow. Choosing an outcome sends a signed webhook, shaped like Didit&apos;s, to
        <code className="mx-1 font-mono text-signal">/api/kyc/didit/webhook</code>, which applies it to your profile.
      </PageIntro>
      <p className="mb-6 font-mono text-xs text-ivory-faint">session {session}</p>
      <form action={completeStubVerification} className="flex flex-wrap gap-4">
        <input type="hidden" name="session" value={session} />
        <Button type="submit" name="decision" value="approve" size="lg">Approve (simulated)</Button>
        <Button type="submit" name="decision" value="decline" size="lg" variant="outline">Decline (simulated)</Button>
      </form>
    </>
  );
}
