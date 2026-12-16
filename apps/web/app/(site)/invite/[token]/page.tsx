import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { arkConfig } from '@da/config';
import { createClient, getViewer } from '@/lib/supabase/server';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';
import { acceptInvite } from './actions';

export const metadata: Metadata = { title: 'Your invitation', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type Preview = { email: string; role: 'member' | 'researcher'; archive_name: string | null; expires_at: string; state: string };

export default async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { error } = await searchParams;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const supabase = await createClient();
  const { data: invite } = await supabase.rpc('invite_preview', { p_token: token }).maybeSingle<Preview>();
  if (!invite) notFound();
  const viewer = await getViewer();
  const here = `/invite/${token}`;
  const what = invite.role === 'researcher' ? `deposit your research as the ${invite.archive_name}` : 'read the archive';

  return (
    <>
      <PageIntro eyebrow="Invitation" title={`You are invited to ${arkConfig.name}`}>
        A Keyholder has invited <strong className="text-ivory">{invite.email}</strong> to {what}.
      </PageIntro>
      {error ? <p role="alert" className="mb-8 rounded-sm border border-destructive/50 p-4 text-sm text-ivory">{error}</p> : null}
      {invite.state !== 'open' ? (
        <p className="text-ivory" data-testid="invite-state">
          This invitation is {invite.state}. {invite.state === 'expired' ? 'Invitation links last 7 days. Ask a Keyholder for a new one.' : null}
        </p>
      ) : !viewer ? (
        <div className="grid max-w-xl gap-4">
          <p className="text-ivory-dim">First, sign in or register with {invite.email}. We will bring you back here.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild><Link href={`/register?next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`}>Register with this email</Link></Button>
            <Button asChild variant="outline"><Link href={`/login?next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`}>Sign in</Link></Button>
          </div>
        </div>
      ) : viewer.email?.toLowerCase() !== invite.email.toLowerCase() ? (
        <p className="text-ivory">
          You are signed in as {viewer.email}. This invitation is for {invite.email}: sign out, then open the link again.
        </p>
      ) : (
        <form action={acceptInvite} className="grid max-w-xl gap-4">
          <input type="hidden" name="token" value={token} />
          <p className="text-ivory-dim">Expires {new Date(invite.expires_at).toUTCString()}.</p>
          <div><Button type="submit" size="lg">Accept invitation</Button></div>
        </form>
      )}
    </>
  );
}
