import { mulberry32 } from '@/lib/prng';

/**
 * Rendered starfield (SPEC §10): the prefers-reduced-motion version of the hero, the fallback
 * without WebGL, and the first paint before WebGL loads. Server-rendered SVG, no JavaScript.
 */
export function StaticStarfield({ className }: { className?: string }) {
  const rand = mulberry32(1947);
  const stars: { x: number; y: number; r: number; o: number; c: string }[] = [];
  for (let i = 0; i < 520; i++) {
    // Denser band across the middle, like a galactic plane.
    const band = rand() < 0.55;
    const y = band ? 50 + (rand() + rand() + rand() - 1.5) * 26 : rand() * 100;
    const k = rand();
    stars.push({
      x: +(rand() * 100).toFixed(2),
      y: +Math.min(99.5, Math.max(0.5, y)).toFixed(2),
      r: +(0.35 + Math.pow(rand(), 3) * 1.6).toFixed(2),
      o: +(0.25 + rand() * 0.7).toFixed(2),
      c: k < 0.03 ? '#5CC8E8' : k < 0.15 ? '#D9A441' : '#EDE6D6',
    });
  }
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      data-testid="static-starfield"
    >
      <defs>
        <radialGradient id="ark-nebula" cx="50%" cy="48%" r="60%">
          <stop offset="0%" stopColor="#1a2440" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#0a0e18" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#05070D" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill="url(#ark-nebula)" />
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r / 10} fill={s.c} fillOpacity={s.o} />
      ))}
    </svg>
  );
}
