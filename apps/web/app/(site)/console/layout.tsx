import type { Metadata } from 'next';
import Link from 'next/link';
import { getViewer } from '@/lib/supabase/server';

export const metadata: Metadata = { title: { default: 'Keyholder console', template: '%s · Keyholder console' }, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const NAV = [
  ['/console', 'Dashboard'],
  ['/console/applications', 'Applications'],
  ['/console/invites', 'Invites'],
  ['/console/members', 'Members'],
  ['/console/logs', 'Access log'],
  ['/console/audit', 'Audit log'],
] as const;

/** Keyholder console (SPEC §8, Task C). Every page and action re-checks the session in the database. */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  const open = Boolean(viewer?.access.is_keyholder);
  return (
    <div className="grid gap-8">
      {open ? (
        <nav aria-label="Console" className="flex flex-wrap gap-x-6 gap-y-2 border-b border-hairline pb-4 text-sm" data-testid="console-nav">
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className="text-ivory-dim hover:text-ivory">{label}</Link>
          ))}
          <span className="ml-auto font-mono text-xs text-ivory-faint">
            {viewer?.email} · Keyholder{viewer?.access.is_site_admin ? ' · site admin' : ''}
          </span>
        </nav>
      ) : null}
      <div>{children}</div>
    </div>
  );
}
