import type { Metadata } from 'next';
import Link from 'next/link';
import { PageIntro } from '@/components/page-intro';
import { LoginForm } from '@/components/auth/login-form';
import { safeNext } from '@/lib/next-path';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; email?: string }> }) {
  const { next, email } = await searchParams;
  const dest = safeNext(next);
  return (
    <>
      <PageIntro eyebrow="Members" title="Sign in">
        Readers can sign in with an email link. Researchers use a passkey or an authenticator app on every session. Admins and
        Keyholders sign in with a passkey and then confirm with their authenticator app.
      </PageIntro>
      <LoginForm next={dest} email={email ?? ''} />
      <p className="mt-8 text-sm text-ivory-dim">
        New here? <Link className="text-amber underline underline-offset-4" href={`/register?next=${encodeURIComponent(dest)}`}>Register</Link>
      </p>
    </>
  );
}
