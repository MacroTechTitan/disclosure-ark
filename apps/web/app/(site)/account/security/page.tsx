import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ROLE_LABELS, sessionSatisfiesRole, sessionStrength } from '@da/core/roles';
import { getViewer } from '@/lib/supabase/server';
import { PageIntro } from '@/components/page-intro';
import { SecurityPanel } from '@/components/auth/security-panel';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Account security' };

const STRENGTH_LABEL = { passkey: 'Passkey', totp: 'Authenticator code', basic: 'Password only' } as const;

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ onboarding?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/account/security');
  const { onboarding } = await searchParams;
  const strength = sessionStrength(viewer.amr, viewer.aal);
  const ok = sessionSatisfiesRole(viewer.role, strength, viewer.amr, viewer.aal);
  const needsKyc = viewer.access.kyc_required && viewer.kycStatus !== 'approved';

  return (
    <>
      <PageIntro eyebrow="Account" title="Sign-in and security" />
      {onboarding && needsKyc ? (
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-md border border-amber/40 bg-amber/5 p-5">
          <p className="text-ivory">Account created. Add a passkey now (recommended), then verify your identity to open the reading room.</p>
          <Button asChild>
            <Link href="/verify">Continue to identity verification</Link>
          </Button>
        </div>
      ) : onboarding ? (
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-md border border-amber/40 bg-amber/5 p-5">
          <p className="text-ivory">You are signed in as a reader. Add a passkey now (recommended), or go straight to the reading room.</p>
          <Button asChild>
            <Link href="/explore">Enter the reading room</Link>
          </Button>
        </div>
      ) : null}
      <dl className="mb-12 grid gap-px overflow-hidden rounded-md border border-hairline bg-hairline sm:grid-cols-3">
        {[
          ['Role', ROLE_LABELS[viewer.role]],
          ['Identity check', viewer.access.kyc_required ? viewer.kycStatus.replace('_', ' ') : `${viewer.kycStatus.replace('_', ' ')} (not required yet)`],
          ['This session', STRENGTH_LABEL[strength]],
        ].map(([k, v]) => (
          <div key={k} className="bg-ink-950 p-5">
            <dt className="font-mono text-xs uppercase tracking-[0.18em] text-ivory-faint">{k}</dt>
            <dd className="mt-2 capitalize text-ivory" data-testid={`account-${k?.toLowerCase().replace(/\s/g, '-')}`}>{v}</dd>
          </div>
        ))}
      </dl>
      {!ok ? (
        <p role="alert" className="mb-10 rounded-sm border border-destructive/50 p-4 text-sm text-ivory">
          Your role needs a stronger sign-in. Until you sign in with{' '}
          {viewer.role === 'researcher'
            ? 'a passkey or an authenticator code'
            : viewer.role === 'curator'
              ? 'a passkey'
              : 'a passkey and then your authenticator code'}
          , the archive treats this session as a member session.
        </p>
      ) : null}
      {viewer.access.is_keyholder ? (
        <p className="mb-10">
          <Button asChild variant="outline">
            <Link href="/console">Open the Keyholder console</Link>
          </Button>
        </p>
      ) : null}
      <SecurityPanel />
      <form action="/auth/signout" method="post" className="mt-14 border-t border-hairline pt-6">
        <Button type="submit" variant="ghost">Sign out</Button>
      </form>
    </>
  );
}
