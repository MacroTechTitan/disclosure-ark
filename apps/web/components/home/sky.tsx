'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { ConstellationHandle } from './constellation-scene';

function supportsWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Fixed sky behind the top of the homepage. `children` is the server-rendered static starfield,
 * which stays on screen for prefers-reduced-motion, without WebGL, and until the first WebGL frame.
 */
export function Sky({ count, children }: { count: number; children: React.ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduce.matches || !supportsWebGL()) return;

    let handle: ConstellationHandle | null = null;
    let cancelled = false;
    let idleId: number | null = null;

    const onScroll = () => {
      if (!handle) return;
      const vh = window.innerHeight || 1;
      const y = window.scrollY;
      handle.setProgress(y / (vh * 1.1));
      handle.setActive(y < vh * 3.2); // stop drawing once the sky is covered
    };

    const boot = async () => {
      const { createConstellation } = await import('./constellation-scene');
      if (cancelled) return;
      handle = createConstellation(canvas, count, () => setReady(true));
      onScroll();
    };

    const schedule = () => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) idleId = ric(() => void boot(), { timeout: 2500 });
      else idleId = window.setTimeout(() => void boot(), 600);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });

    const onReduce = () => {
      if (reduce.matches) {
        handle?.dispose();
        handle = null;
        setReady(false);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    reduce.addEventListener('change', onReduce);

    return () => {
      cancelled = true;
      window.removeEventListener('load', schedule);
      window.removeEventListener('scroll', onScroll);
      reduce.removeEventListener('change', onReduce);
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idleId !== null) {
        if (cic) cic(idleId);
        else window.clearTimeout(idleId);
      }
      handle?.dispose();
    };
  }, [count]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden" data-sky-ready={ready ? 'webgl' : 'static'}>
      <div className={cn('absolute inset-0 transition-opacity duration-[1600ms]', ready ? 'opacity-0' : 'opacity-100')}>{children}</div>
      <canvas
        ref={canvasRef}
        className={cn('absolute inset-0 size-full transition-opacity duration-[1600ms]', ready ? 'opacity-100' : 'opacity-0')}
        data-testid="constellation-canvas"
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_62%_45%,rgb(40_56_96/0.35),transparent_70%)]" />
      {/* Vignette keeps text legible over bright clusters. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgb(5_7_13/0.75)_100%)]" />
    </div>
  );
}
