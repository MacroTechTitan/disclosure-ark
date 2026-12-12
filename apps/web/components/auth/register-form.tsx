'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function RegisterForm() {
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
    if (password.length < 12) return setError('Use at least 12 characters for your password.');
    setBusy(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName }, emailRedirectTo: `${window.location.origin}/auth/callback?next=/account/security?onboarding=1` },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.session) {
      router.push('/account/security?onboarding=1');
      router.refresh();
    } else {
      setNotice('Check your email to confirm your address, then sign in.');
    }
  }

  if (notice) return <p role="status" className="text-ivory">{notice}</p>;

  return (
    <form onSubmit={onSubmit} className="grid max-w-md gap-5" aria-describedby={error ? 'register-error' : undefined}>
      <div className="grid gap-2">
        <Label htmlFor="display_name">Display name</Label>
        <Input id="display_name" name="display_name" autoComplete="name" required maxLength={120} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required />
        <p className="text-xs text-ivory-faint">At least 12 characters. You can add a passkey next.</p>
      </div>
      {error ? <p id="register-error" role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" size="lg" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</Button>
    </form>
  );
}
