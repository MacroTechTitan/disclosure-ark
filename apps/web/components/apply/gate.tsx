import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { Viewer } from '@/lib/supabase/server';

/** Shown instead of an application form when the visitor cannot apply yet. Returns null when they can. */
export function ApplyGate({ viewer, path }: { viewer: Viewer | null; path: string }) {
  if (!viewer) {
    return (
      <div className="grid max-w-xl gap-4 rounded-md border border-hairline p-6" data-testid="apply-signin">
        <p className="text-ivory">Requests come from a free reader account, so we can reply to you and keep your request private.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href={`/register?next=${encodeURIComponent(path)}`}>Register (free)</Link></Button>
          <Button asChild variant="outline"><Link href={`/login?next=${encodeURIComponent(path)}`}>Sign in</Link></Button>
        </div>
      </div>
    );
  }
  if (!viewer.access.is_member) {
    return (
      <div className="grid max-w-xl gap-4 rounded-md border border-hairline p-6">
        <p className="text-ivory">
          {viewer.status === 'suspended' ? 'This account is suspended.' : 'Verify your identity first; then you can send this request.'}
        </p>
        {viewer.status === 'suspended' ? null : <div><Button asChild><Link href="/verify">Verify your identity</Link></Button></div>}
      </div>
    );
  }
  return null;
}

export function FormNotice({ submitted, error }: { submitted?: string; error?: string }) {
  if (error) return <p role="alert" className="mb-8 rounded-sm border border-destructive/50 p-4 text-sm text-ivory">{error}</p>;
  if (submitted)
    return (
      <p role="status" className="mb-8 rounded-sm border border-amber/40 bg-amber/5 p-4 text-ivory" data-testid="apply-submitted">
        Thank you. Your request has been received. The Keyholders review every request and will reply by email.
      </p>
    );
  return null;
}
