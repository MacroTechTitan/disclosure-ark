import Link from 'next/link';
import { ArrowDown } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Hero({ count }: { count: number }) {
  return (
    <section aria-labelledby="hero-title" className="relative z-10 flex min-h-svh flex-col justify-center px-6 pb-28 pt-28 md:px-10">
      <div className="mx-auto w-full max-w-6xl">
        <p className="ark-rise font-mono text-xs uppercase tracking-[0.28em] text-amber">
          A research archive of ISILP · Write-once
        </p>
        <h1
          id="hero-title"
          className="ark-rise mt-6 max-w-5xl font-display text-[clamp(3.4rem,10.5vw,9rem)] font-normal leading-[0.92] tracking-[-0.035em] text-ivory [font-variation-settings:'opsz'_144]"
        >
          The record, <em className="font-light italic">preserved</em>
          <span className="text-amber">.</span>
        </h1>
        <p className="ark-rise mt-8 max-w-xl text-lg leading-relaxed text-ivory-dim [animation-delay:120ms] md:text-xl">
          A permanent, private archive of exopolitics research, testimony and historical documents. Write-once. Never deleted.
        </p>
        <div className="ark-rise mt-10 flex flex-wrap gap-4 [animation-delay:220ms]">
          <Button asChild size="lg" className="px-7">
            <Link href="/register">Enter the archive</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="px-7 backdrop-blur-sm">
            <Link href="/apply">Apply to host your research</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-ivory-faint">Membership is free and requires an identity check.</p>
      </div>
      <div className="absolute inset-x-6 bottom-8 mx-auto flex max-w-6xl items-end justify-between font-mono md:inset-x-10 text-[11px] uppercase tracking-[0.2em] text-ivory-faint">
        <span>
          Each star is one preserved record · <span className="text-ivory-dim">{count.toLocaleString('en-US')}</span>
        </span>
        <a href="#what-it-is" className="hidden items-center gap-2 hover:text-ivory sm:flex">
          Scroll <ArrowDown className="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
