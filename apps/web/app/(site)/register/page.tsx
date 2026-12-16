import type { Metadata } from 'next';
import Link from 'next/link';
import { PageIntro } from '@/components/page-intro';
import { RegisterForm } from '@/components/auth/register-form';
import { getPublicSettings } from '@/lib/supabase/server';
import { safeNext } from '@/lib/next-path';

export const metadata: Metadata = { title: 'Register' };
export const dynamic = 'force-dynamic';

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; email?: string }> }) {
  const { next, email } = await searchParams;
  const { kyc_required } = await getPublicSettings();
  const dest = safeNext(next, '/account/security?onboarding=1');
  return (
    <>
      <PageIntro eyebrow="Enter the archive" title="Register to read">
        Membership is free. A reader account is for reading, searching and citing; it does not allow uploads.{' '}
        {kyc_required ? (
          <>
            After you register you will verify your identity with Didit (see{' '}
            <Link className="text-amber underline underline-offset-4" href="/guide/1">what Didit checks and what we keep</Link>).
          </>
        ) : null}
      </PageIntro>
      <RegisterForm next={dest} email={email ?? ''} />
      <p className="mt-8 text-sm text-ivory-dim">
        Already a member? <Link className="text-amber underline underline-offset-4" href={`/login?next=${encodeURIComponent(dest)}`}>Sign in</Link>
      </p>
    </>
  );
}
