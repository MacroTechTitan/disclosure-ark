export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-10 border-b border-hairline pb-8">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber">{eyebrow}</p>
      <h1 className="mt-3 font-display text-4xl leading-tight text-ivory md:text-5xl">{title}</h1>
      {children ? <div className="mt-4 max-w-2xl text-ivory-dim">{children}</div> : null}
    </div>
  );
}

export function StatusNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-8 inline-flex items-center gap-2 rounded-sm border border-amber/30 bg-amber/5 px-3 py-1.5 font-mono text-xs text-amber">
      {children}
    </p>
  );
}
