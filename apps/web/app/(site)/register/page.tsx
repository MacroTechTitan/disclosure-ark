import type { Metadata } from 'next';
import Link from 'next/link';
import { PageIntro } from '@/components/page-intro';
import { RegisterForm } from '@/components/auth/register-form';

export const metadata: Metadata = { title: 'Register' };

export default function RegisterPage() {
  return (
    <>
      <PageIntro eyebrow="Enter the archive" title="Register">
        Membership is free. After you register you will verify your identity with Didit (see{' '}
        <Link className="text-amber underline underline-offset-4" href="/guide/1">what Didit checks and what we keep</Link>).
      </PageIntro>
      <RegisterForm />
      <p className="mt-8 text-sm text-ivory-dim">
        Already a member? <Link className="text-amber underline underline-offset-4" href="/login">Sign in</Link>
      </p>
    </>
  );
}
