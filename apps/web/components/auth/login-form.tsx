'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [totpFactor, setTotpFactor] = useState<string | null>(null);

  const done = () => {
    router.push(next);
    router.refresh();
  };

  async function afterPassword() {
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
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const { error } = await createClient().auth.signInWithPassword({
      email: String(form.get('email') ?? '').trim(),
      password: String(form.get('password') ?? ''),
    });
    setBusy(false);
    if (error) return setError(error.message);
    await afterPassword();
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
    done();
  }

  if (totpFactor) {
    return (
      <form onSubmit={onTotp} className="grid max-w-md gap-5">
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
          <Input id="email" name="email" type="email" autoComplete="username webauthn" required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" size="lg" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </div>
  );
}
