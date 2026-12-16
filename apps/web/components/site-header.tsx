import Link from 'next/link';
import { getViewer } from '@/lib/supabase/server';
import { arkConfig } from '@da/config';
import { ArkMark } from '@/components/ark-mark';

export async function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const viewer = await getViewer().catch(() => null);
  return (
    <header
      className={
        overlay
          ? 'absolute inset-x-0 top-0 z-20 px-6 md:px-10'
          : 'sticky top-0 z-20 px-6 md:px-10 border-b border-hairline bg-ink-950/90 backdrop-blur supports-[backdrop-filter]:bg-ink-950/70'
      }
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6">
        <Link href="/" className="flex items-center gap-2.5 text-ivory" aria-label={`${arkConfig.name} home`}>
          <ArkMark className="size-6 text-amber" />
          <span className="font-display text-lg tracking-tight">{arkConfig.name}</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-5 text-sm text-ivory-dim">
          <Link className="hidden hover:text-ivory sm:inline" href="/explore">Explore</Link>
          <Link className="hidden hover:text-ivory sm:inline" href="/guide">Guide</Link>
          {viewer ? (
            <Link className="hover:text-ivory" href="/account/security">{viewer.displayName || 'Account'}</Link>
          ) : (
            <>
              <Link className="hover:text-ivory" href="/login">Sign in</Link>
              <Link
                className="rounded-sm border border-amber/60 px-3 py-1.5 text-amber transition-colors hover:bg-amber hover:text-ink-950"
                href="/register"
              >
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
