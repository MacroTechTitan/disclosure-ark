/** Only same-site paths are allowed as post-sign-in destinations (no open redirects). */
export function safeNext(next: string | undefined | null, fallback = '/explore'): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : fallback;
}
