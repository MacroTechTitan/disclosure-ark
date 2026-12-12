export function SectionHeading({ index, kicker, title, id, children }: { index: string; kicker: string; title: React.ReactNode; id: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl">
      <p className="font-mono text-xs uppercase tracking-[0.24em] text-amber">
        <span className="text-ivory-faint">{index}</span> · {kicker}
      </p>
      <h2 id={id} className="mt-4 font-display text-4xl leading-[1.05] tracking-[-0.02em] text-ivory md:text-6xl">
        {title}
      </h2>
      {children ? <div className="mt-5 text-lg leading-relaxed text-ivory-dim">{children}</div> : null}
    </div>
  );
}
