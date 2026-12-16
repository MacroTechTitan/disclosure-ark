import Link from 'next/link';
import { arkConfig } from '@da/config';

/**
 * SPEC §0: on every page, verbatim (for Disclosure Ark's config):
 * "Disclosure Ark is a research archive of ISILP, a private foundation · Built by Macro Tech Titan ·
 *  Powered by Maximus Organic Systems Intelligence (OSI)"
 * Each name links to its site. The words come from config/disclosureark.ts (SPEC §14);
 * e2e/footer-and-shells.spec.ts compares the rendered text character for character.
 */
export function footerCredit(c = arkConfig): string {
  return [
    `${c.name} is a research archive of ${c.operator.name}, ${c.operator.description}`,
    c.builtBy ? `Built by ${c.builtBy.name}` : null,
    c.poweredBy ? `Powered by ${c.poweredBy.name}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
export const FOOTER_CREDIT = footerCredit();

const linkClass = 'text-ivory underline decoration-hairline-strong underline-offset-4 transition-colors hover:decoration-amber';

export function SiteFooter() {
  const c = arkConfig;
  return (
    <footer className="relative z-10 border-t border-hairline bg-ink-950 px-6 md:px-10" data-testid="site-footer">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 py-12">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-ivory-dim">
          <Link className="hover:text-ivory" href="/guide">Reader guide</Link>
          <Link className="hover:text-ivory" href="/guide/5">How to cite</Link>
          <Link className="hover:text-ivory" href="/policies">Policies</Link>
          <Link className="hover:text-ivory" href="/guide/9">Your privacy</Link>
          <Link className="hover:text-ivory" href="/apply">Deposit your archive</Link>
          <Link className="hover:text-ivory" href="/apply/keyholder">Become a Keyholder</Link>
          <Link className="hover:text-ivory" href="/support">Support the archive</Link>
        </nav>
        <p className="max-w-4xl text-sm leading-relaxed text-ivory-dim" data-testid="footer-credit">
          {c.name} is a research archive of{' '}
          <a className={linkClass} href={c.operator.url} rel="noopener">{c.operator.name}</a>
          , {c.operator.description}
          {c.builtBy ? (
            <>
              {' '}· Built by{' '}
              <a className={linkClass} href={c.builtBy.url} rel="noopener">{c.builtBy.name}</a>
            </>
          ) : null}
          {c.poweredBy ? (
            <>
              {' '}· Powered by{' '}
              <a className={linkClass} href={c.poweredBy.url} rel="noopener">{c.poweredBy.name}</a>
            </>
          ) : null}
        </p>
        <p className="font-mono text-xs text-ivory-faint">
          <a className="hover:text-ivory" href={c.sourceUrl} rel="noopener">Source code</a>: AGPL-3.0 · No third-party trackers
        </p>
      </div>
    </footer>
  );
}
