#!/usr/bin/env node
// One-time bootstrap: makes an existing account the first site admin + keyholder.
//
//   SUPABASE_URL=https://<project>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     node tools/bootstrap/first-keyholder.mjs you@example.org
//
// - The account must already exist: register in the app first (email link or password).
// - Runs once. The database refuses if any keyholder or site admin already exists, and writes
//   the change to the hash-chained audit log.
// - There is deliberately no web route for this. The service-role key is read from the
//   environment and is never printed.
// - After it runs: sign in, add a passkey and an authenticator app on /account/security,
//   sign out, sign in with the passkey, enter the authenticator code, and open /console.

const email = (process.argv[2] ?? '').trim();
const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

function fail(msg) {
  console.error(`bootstrap: ${msg}`);
  process.exit(1);
}

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('usage: node tools/bootstrap/first-keyholder.mjs <email>');
if (!/^https?:\/\//.test(url)) fail('set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) in the environment');
if (!key) fail('set SUPABASE_SERVICE_ROLE_KEY in the environment (it is not printed)');

const res = await fetch(`${url}/rest/v1/rpc/bootstrap_first_keyholder`, {
  method: 'POST',
  headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  body: JSON.stringify({ p_email: email }),
});
const body = await res.text();
if (!res.ok) {
  let message = body;
  try {
    message = JSON.parse(body).message ?? body;
  } catch {}
  fail(`refused (${res.status}): ${message}`);
}
console.log(`bootstrap: ${email} is now site admin and keyholder (user id ${JSON.parse(body)}).`);
console.log('bootstrap: next, add a passkey and an authenticator app on /account/security, then sign in again and open /console.');
