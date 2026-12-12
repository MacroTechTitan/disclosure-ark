/** The Disclosure Ark mark: a sealed vault ring with a single star at its centre. */
export function ArkMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="8.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="2 2.5" />
      <path d="M16 11.5 17.2 14.8 20.5 16 17.2 17.2 16 20.5 14.8 17.2 11.5 16 14.8 14.8Z" fill="currentColor" />
    </svg>
  );
}
