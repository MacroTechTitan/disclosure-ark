import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';

export const FOOTER_CREDIT =
  'Disclosure Ark is a research archive of ISILP, a private foundation · Built by Macro Tech Titan · Powered by Maximus Organic Systems Intelligence (OSI)';

/** Collects console errors and CSP violations for a page. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    // Software-GL readback notices from screenshots are not app errors.
    if (m.type() === 'error' && !/GL Driver Message|GPU stall/.test(m.text())) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

/** Adds a Chromium virtual authenticator so passkey ceremonies complete without a device. */
export async function addVirtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return cdp;
}

function base32Decode(s: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits), as authenticator apps compute it. */
export function totp(secret: string, now = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const h = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  const code = (h.readUInt32BE(o) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

export const uniqueEmail = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;

// ---------------------------------------------------------------------------
// Local Supabase helpers (Task C golden path). Keys come from apps/web/.env.local, which
// playwright.config.ts loads; they are the local stack's throwaway demo keys.
// ---------------------------------------------------------------------------
const SUPABASE_URL = () => process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:56321';
const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:56324';

/** Calls a database function with the service-role key (server-side only; never in a page). */
export async function serviceRpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY missing: write apps/web/.env.local from `supabase status`');
  const res = await fetch(`${SUPABASE_URL()}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${fn} failed (${res.status}): ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Service-role request to the local Supabase API (tests only). */
export async function serviceFetch(pathAndQuery: string, init: { method?: string; body?: string } = {}): Promise<unknown> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY missing');
  const res = await fetch(`${SUPABASE_URL()}${pathAndQuery}`, {
    method: init.method ?? 'GET',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', prefer: 'return=minimal' },
    body: init.body,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${pathAndQuery} failed (${res.status}): ${text}`);
  return text ? JSON.parse(text) : null;
}

/** Waits for the newest email to `to` in Mailpit and returns the first sign-in link in it. */
export async function magicLinkFor(to: string, after = 0): Promise<string> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const list = (await res.json()) as { messages: { ID: string; Created: string }[] };
    const msg = list.messages.find((m) => Date.parse(m.Created) >= after - 1000);
    if (msg) {
      const full = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${msg.ID}`)).json()) as { Text: string; HTML: string };
      const link = (full.HTML.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)?.[1] ?? full.Text.match(/https?:\/\/\S*\/auth\/v1\/verify\S*/)?.[0])
        ?.replace(/&amp;/g, '&');
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no sign-in email for ${to} within 30 s`);
}
