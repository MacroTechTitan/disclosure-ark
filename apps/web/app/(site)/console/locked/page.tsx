import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/supabase/server';
import { PageIntro } from '@/components/page-intro';
import { Button } from '@/components/ui/button';

export const metadata = { title: 'Console locked' };

export default async function ConsoleLocked() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/console');
  if (viewer.access.is_keyholder) redirect('/console');
  const a = viewer.access;
  const rows: [string, boolean][] = [
    ['Your account holds the Keyholder role', viewer.role === 'keyholder'],
    ['Your account is active', viewer.status === 'active'],
    ['You signed in with a passkey this session', a.has_passkey_session],
    ['You confirmed this session with your authenticator app', a.has_totp_session],
  ];
  return (
    <>
      <PageIntro eyebrow="Keyholder console" title="The console is locked for this session" />
      <ul className="mb-8 grid gap-2" data-testid="console-locked">
        {rows.map(([label, ok]) => (
          <li key={label} className="flex items-center gap-3 text-ivory">
            <span aria-hidden="true" className={ok ? 'text-emerald-300' : 'text-destructive'}>{ok ? '✓' : '✗'}</span>
            <span>{label}</span>
            <span className="sr-only">{ok ? '(yes)' : '(no)'}</span>
          </li>
        ))}
      </ul>
      <p className="mb-6 max-w-2xl text-ivory-dim">
        Keyholders sign in with a passkey and then enter the code from their authenticator app, on every session. Set both up on
        your security page, sign out, and sign in again.
      </p>
      <div className="flex gap-3">
        <Button asChild><Link href="/account/security">Security settings</Link></Button>
      </div>
    </>
  );
}
