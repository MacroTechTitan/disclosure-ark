import Link from 'next/link';

/**
 * SPEC §0: on every page, verbatim:
 * "Disclosure Ark is a research archive of ISILP, a private foundation · Built by Macro Tech Titan ·
 *  Powered by Maximus Organic Systems Intelligence (OSI)"
 * Each name links to isilp.org, macrotechtitan.com and maximus.macrotechtitan.com.
 * Keep the text exactly as is: e2e/footer.spec.ts compares it character for character.
 */
export const FOOTER_CREDIT =
  'Disclosure Ark is a research archive of ISILP, a private foundation · Built by Macro Tech Titan · Powered by Maximus Organic Systems Intelligence (OSI)';

const linkClass = 'text-ivory underline decoration-hairline-strong underline-offset-4 transition-colors hover:decoration-amber';

export function SiteFooter() {
  return (
    <footer className="relative z-10 border-t border-hairline bg-ink-950 px-6 md:px-10" data-testid="site-footer">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 py-12">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-ivory-dim">
          <Link className="hover:text-ivory" href="/guide">Reader guide</Link>
          <Link className="hover:text-ivory" href="/guide/5">How to cite</Link>
          <Link className="hover:text-ivory" href="/policies">Policies</Link>
          <Link className="hover:text-ivory" href="/guide/9">Your privacy</Link>
          <Link className="hover:text-ivory" href="/apply">Apply as a researcher</Link>
          <Link className="hover:text-ivory" href="/support">Support the archive</Link>
        </nav>
        <p className="max-w-4xl text-sm leading-relaxed text-ivory-dim" data-testid="footer-credit">
          Disclosure Ark is a research archive of{' '}
          <a className={linkClass} href="https://isilp.org" rel="noopener">ISILP</a>
          , a private foundation · Built by{' '}
          <a className={linkClass} href="https://macrotechtitan.com" rel="noopener">Macro Tech Titan</a>
          {' '}· Powered by{' '}
          <a className={linkClass} href="https://maximus.macrotechtitan.com" rel="noopener">Maximus Organic Systems Intelligence (OSI)</a>
        </p>
        <p className="font-mono text-xs text-ivory-faint">
          Source code: AGPL-3.0 · No third-party trackers
        </p>
      </div>
    </footer>
  );
}
