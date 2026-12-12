import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ArkMark } from '@/components/ark-mark';

export function Support() {
  return (
    <section aria-labelledby="support-title" className="relative z-10 border-t border-hairline bg-ink-950 px-6 py-28 md:px-10 md:py-32">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-10 rounded-md border border-amber/25 bg-[radial-gradient(ellipse_at_top_left,rgb(217_164_65/0.12),transparent_60%)] p-8 md:flex-row md:items-center md:justify-between md:p-14">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-amber">
            <span className="text-ivory-faint">05</span> · Support the archive
          </p>
          <h2 id="support-title" className="mt-4 font-display text-4xl leading-tight text-ivory md:text-5xl">
            Keep the record for the next generation.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-ivory-dim">
            Disclosure Ark is free for members and researchers. Storage, verification and preservation are funded by donations
            to ISILP, the private foundation that operates the archive.
          </p>
        </div>
        <div className="flex flex-col items-start gap-4">
          <ArkMark className="hidden size-14 text-amber md:block" />
          <Button asChild size="lg" className="px-7">
            <a href="https://isilp.org" rel="noopener">Donate through ISILP</a>
          </Button>
          <Link href="/support" className="text-sm text-ivory-dim underline underline-offset-4 hover:text-ivory">Other ways to help</Link>
        </div>
      </div>
    </section>
  );
}
