'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { callbackUrl } from '@/components/auth/login-form';

/**
 * Reader sign-up. A new account is a read-only member: it can read, search and cite, never upload.
 * Default: an email sign-in link (no password). A password is optional.
 */
export function RegisterForm({ next = '/account/security?onboarding=1', email: presetEmail = '' }: { next?: string; email?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const displayName = String(form.get('display_name') ?? '').trim();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const supabase = createClient();

    if (submitter?.name === 'magic' || !password) {
      setBusy(true);
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true, data: { display_name: displayName }, emailRedirectTo: callbackUrl(next) },
      });
      setBusy(false);
      if (error) return setError(error.message);
      return setNotice(`Check ${email}: we sent you a link that signs you in and finishes your registration.`);
    }

    if (password.length < 12) return setError('Use at least 12 characters for your password.');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName }, emailRedirectTo: callbackUrl(next) },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.session) {
      router.push(next);
      router.refresh();
    } else {
      setNotice('Check your email to confirm your address, then sign in.');
    }
  }

  if (notice) return <p role="status" className="max-w-md text-ivory" data-testid="register-notice">{notice}</p>;

  return (
    <form onSubmit={onSubmit} className="grid max-w-md gap-5" aria-describedby={error ? 'register-error' : undefined}>
      <div className="grid gap-2">
        <Label htmlFor="display_name">Display name</Label>
        <Input id="display_name" name="display_name" autoComplete="name" required maxLength={120} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={presetEmail} required />
      </div>
      <Button type="submit" name="magic" size="lg" disabled={busy}>
        <Mail aria-hidden="true" /> {busy ? 'Sending…' : 'Email me a sign-in link'}
      </Button>
      <div className="mt-4 grid gap-2 border-t border-hairline pt-6">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={12} />
        <p className="text-xs text-ivory-faint">Optional. At least 12 characters. You can add a passkey after you sign in.</p>
      </div>
      {error ? <p id="register-error" role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" name="password-submit" variant="outline" size="lg" disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  );
}
