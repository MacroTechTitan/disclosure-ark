'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

/**
 * Types the example citation out once it scrolls into view (SPEC §10, section 4).
 * Screen readers get the full text immediately; reduced motion shows it all at once.
 */
export function CiteTyping({ full, short }: { full: string; short: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const [copied, setCopied] = useState<'full' | 'short' | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Reduced motion: CSS shows the full text (see below), so there is nothing to animate.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io.disconnect();
        let i = 0;
        const tick = () => {
          i = Math.min(full.length, i + (full[i] === ' ' ? 2 : 1));
          setShown(i);
          if (i < full.length) timer = window.setTimeout(tick, 16 + Math.random() * 22);
        };
        tick();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [full]);

  async function copy(kind: 'full' | 'short') {
    try {
      await navigator.clipboard.writeText(kind === 'full' ? full : short);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      /* clipboard unavailable */
    }
  }

  const done = shown >= full.length;

  return (
    <div ref={ref}>
      <p className="sr-only">{full}</p>
      <p aria-hidden="true" className="min-h-[9.5rem] font-display text-xl leading-relaxed text-ivory md:min-h-[8rem] md:text-[1.35rem]">
        <span className="hidden motion-reduce:inline" data-testid="cite-full">{full}</span>
        <span className="motion-reduce:hidden" data-testid="cite-typed">
          {full.slice(0, shown)}
          <span className={`ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] bg-amber ${done ? 'ark-caret' : ''}`} />
        </span>
      </p>
      <div className="mt-8 grid gap-3 border-t border-hairline pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-xs text-ivory-dim">
            <span className="text-ivory-faint">Short · </span>
            {short}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => copy('short')} className="inline-flex items-center gap-1.5 rounded-sm border border-hairline-strong px-2.5 py-1 font-mono text-[11px] text-ivory-dim hover:border-amber/60 hover:text-amber">
              {copied === 'short' ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />} Copy short
            </button>
            <button type="button" onClick={() => copy('full')} className="inline-flex items-center gap-1.5 rounded-sm border border-amber/60 bg-amber/10 px-2.5 py-1 font-mono text-[11px] text-amber hover:bg-amber hover:text-ink-950">
              {copied === 'full' ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />} Copy full
            </button>
          </div>
        </div>
        <p role="status" className="sr-only">{copied ? 'Citation copied' : ''}</p>
      </div>
    </div>
  );
}
