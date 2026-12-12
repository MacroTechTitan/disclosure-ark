import type { Metadata } from 'next';
import Link from 'next/link';
import { PageIntro } from '@/components/page-intro';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = { title: 'Sign in' };

function safeNext(next: string | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/explore';
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <>
      <PageIntro eyebrow="Members" title="Sign in">
        Researchers, curators, admins and keyholders: sign in with a passkey (or your authenticator app, if you are a researcher) on every session.
      </PageIntro>
      <LoginForm next={safeNext(next)} />
      <p className="mt-8 text-sm text-ivory-dim">
        New here? <Link className="text-amber underline underline-offset-4" href="/register">Register</Link>
      </p>
    </>
  );
}
