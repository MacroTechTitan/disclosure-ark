'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, ShieldCheck } from 'lucide-react';
import type { PasskeyListItem } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Totp = { id: string; status: string; friendly_name?: string };

async function loadFactors() {
  const supabase = createClient();
  const [pk, f] = await Promise.all([supabase.auth.passkey.list(), supabase.auth.mfa.listFactors()]);
  return { passkeys: pk.data ?? [], totps: (f.data?.totp ?? []) as Totp[] };
}

export function SecurityPanel() {
  const router = useRouter();
  const [passkeys, setPasskeys] = useState<PasskeyListItem[]>([]);
  const [totps, setTotps] = useState<Totp[]>([]);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const { passkeys, totps } = await loadFactors();
    setPasskeys(passkeys);
    setTotps(totps);
  }, []);

  useEffect(() => {
    let live = true;
    loadFactors().then(({ passkeys, totps }) => {
      if (!live) return;
      setPasskeys(passkeys);
      setTotps(totps);
    });
    return () => {
      live = false;
    };
  }, []);

  async function addPasskey() {
    setError(null);
    setMessage(null);
    setBusy(true);
    const { error } = await createClient().auth.registerPasskey();
    setBusy(false);
    if (error) return setError(error.message);
    setMessage('Passkey added. Use it next time you sign in.');
    await refresh();
    router.refresh();
  }

  async function startTotp() {
    setError(null);
    setMessage(null);
    const supabase = createClient();
    // Clear any half-finished enrolment first.
    for (const f of totps.filter((t) => t.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
    if (error) return setError(error.message);
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verifyTotp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!enrolling) return;
    setError(null);
    const code = String(new FormData(e.currentTarget).get('code') ?? '').replace(/\s/g, '');
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: enrolling.id, code });
    if (error) return setError(error.message);
    setEnrolling(null);
    setMessage('Authenticator app added.');
    await refresh();
    router.refresh();
  }

  const verifiedTotp = totps.filter((t) => t.status === 'verified');

  return (
    <div className="grid gap-10">
      <section aria-labelledby="passkeys-h" className="grid gap-4">
        <h2 id="passkeys-h" className="flex items-center gap-2 font-display text-2xl text-ivory">
          <KeyRound className="size-5 text-amber" aria-hidden="true" /> Passkeys
        </h2>
        <p className="max-w-2xl text-sm text-ivory-dim">
          A passkey signs you in with your device&apos;s screen lock. It is phishing-resistant and required for curators, admins and keyholders.
        </p>
        <ul className="grid gap-2" data-testid="passkey-list">
          {passkeys.length === 0 ? <li className="text-sm text-ivory-faint">No passkeys yet.</li> : null}
          {passkeys.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-sm border border-hairline px-4 py-3 text-sm">
              <span className="text-ivory">{p.friendly_name || 'Passkey'}</span>
              <span className="font-mono text-xs text-ivory-faint">added {p.created_at.slice(0, 10)}</span>
            </li>
          ))}
        </ul>
        <div>
          <Button type="button" onClick={addPasskey} disabled={busy}>Add a passkey</Button>
        </div>
      </section>

      <section aria-labelledby="totp-h" className="grid gap-4">
        <h2 id="totp-h" className="flex items-center gap-2 font-display text-2xl text-ivory">
          <ShieldCheck className="size-5 text-amber" aria-hidden="true" /> Authenticator app (TOTP)
        </h2>
        <p className="max-w-2xl text-sm text-ivory-dim">Researchers can use a time-based code from an authenticator app instead of a passkey.</p>
        {verifiedTotp.length > 0 ? (
          <p className="text-sm text-ivory" data-testid="totp-status">Authenticator app enrolled.</p>
        ) : enrolling ? (
          <form onSubmit={verifyTotp} className="grid max-w-sm gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- QR is a data: URL generated by Supabase Auth */}
            <img src={enrolling.qr} alt="QR code for your authenticator app" width={180} height={180} className="rounded bg-ivory p-2" />
            <p className="text-xs text-ivory-dim">
              Or enter this key: <code className="font-mono text-signal" data-testid="totp-secret">{enrolling.secret}</code>
            </p>
            <div className="grid gap-2">
              <Label htmlFor="code">6-digit code</Label>
              <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
            </div>
            <Button type="submit">Confirm</Button>
          </form>
        ) : (
          <div>
            <Button type="button" variant="outline" onClick={startTotp}>Set up an authenticator app</Button>
          </div>
        )}
      </section>

      {message ? <p role="status" className="text-sm text-signal">{message}</p> : null}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
