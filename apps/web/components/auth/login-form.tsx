'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Absolute callback URL for email links; `next` must be a same-site path. */
export function callbackUrl(next: string): string {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export function LoginForm({ next, email: presetEmail = '' }: { next: string; email?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [totpFactor, setTotpFactor] = useState<string | null>(null);

  const done = () => {
    router.push(next);
    router.refresh();
  };

  /** After any first factor: if the account has an authenticator app, ask for its code (aal2). */
  async function afterFirstFactor() {
    const supabase = createClient();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const totp = factors?.totp?.find((f) => f.status === 'verified');
      if (totp) return setTotpFactor(totp.id);
    }
    done();
  }

  async function onPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    setBusy(true);
    const supabase = createClient();

    if (submitter?.name === 'magic' || !password) {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: callbackUrl(next) },
      });
      setBusy(false);
      if (error) return setError(error.message);
      return setNotice(`We sent a sign-in link to ${email}. Open it on this device to continue.`);
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    await afterFirstFactor();
  }

  async function onTotp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!totpFactor) return;
    setError(null);
    setBusy(true);
    const code = String(new FormData(e.currentTarget).get('code') ?? '').replace(/\s/g, '');
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: totpFactor, code });
    setBusy(false);
    if (error) return setError(error.message);
    done();
  }

  async function onPasskey() {
    setError(null);
    setBusy(true);
    const { error } = await createClient().auth.signInWithPasskey();
    setBusy(false);
    if (error) return setError(error.message);
    await afterFirstFactor();
  }

  if (notice) return <p role="status" className="max-w-md text-ivory" data-testid="login-notice">{notice}</p>;

  if (totpFactor) {
    return (
      <form onSubmit={onTotp} className="grid max-w-md gap-5">
        <p className="text-ivory-dim">Enter the code from your authenticator app.</p>
        <div className="grid gap-2">
          <Label htmlFor="code">Authenticator code</Label>
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" size="lg" disabled={busy}>Verify</Button>
      </form>
    );
  }

  return (
    <div className="grid max-w-md gap-8">
      <Button type="button" variant="outline" size="lg" onClick={onPasskey} disabled={busy}>
        <KeyRound aria-hidden="true" /> Sign in with a passkey
      </Button>
      <div className="flex items-center gap-4 text-xs uppercase tracking-[0.2em] text-ivory-faint">
        <span className="h-px flex-1 bg-hairline" /> or <span className="h-px flex-1 bg-hairline" />
      </div>
      <form onSubmit={onPassword} className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="username webauthn" defaultValue={presetEmail} required />
        </div>
        <Button type="submit" name="magic" variant="outline" size="lg" disabled={busy}>
          <Mail aria-hidden="true" /> Email me a sign-in link
        </Button>
        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" />
          <p className="text-xs text-ivory-faint">Only if you set one. Otherwise use the sign-in link.</p>
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" name="password-submit" size="lg" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </div>
  );
}
