# Disclosure Ark

A private, open-source research archive operated by ISILP. Built by Macro Tech Titan, powered by Maximus OSI.

`docs/SPEC.md` is the source of truth. This README only covers how to run the code.

Licence: AGPL-3.0-only (see `LICENSE`).

## Layout

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js (App Router, TypeScript, Tailwind, shadcn/ui): homepage, auth, KYC, policies and guide |
| `apps/worker` | Ingest worker skeleton (the 8 stages of SPEC §4); built in Phase 3 |
| `packages/core` | Shared code: canonical JSON, hash chain, Ark IDs, citations, Didit webhook verification, roles |
| `supabase/migrations` | Every SPEC §3 table, RLS for the §2 roles, hash-chained logs, taxonomy seed |
| `supabase/tests` | pgTAP: structure, no-delete guarantees, role visibility, log chains |
| `site` | The public site at disclosureark.org: static pages plus one Vercel function (`api/major-gift.js`). Deployed as-is, no build step |
| `docs/handoff` | Session handoff notes (`site-publish.md` is the log of the site's Vercel setup) |

## Run locally

You need Node 22, pnpm 10 and Docker (for the Supabase CLI).

```bash
pnpm install
```

```bash
pnpm db:start
```

```bash
cp apps/web/.env.example apps/web/.env.local
```

Fill `apps/web/.env.local` with the anon and service-role keys from `pnpm exec supabase status -o env`. For `DIDIT_WEBHOOK_SECRET`, use any long random string. `KYC_MODE=stub` gives a local KYC flow that still goes through the signed webhook. Stub mode is refused in production.

```bash
pnpm dev
```

## Tests

```bash
pnpm lint && pnpm typecheck && pnpm test
```

```bash
pnpm test:db
```

```bash
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres pnpm --filter @da/core test
```

```bash
pnpm --filter @da/web build && pnpm test:e2e
```

The e2e suite registers a member with a virtual passkey, runs the KYC stub, enrols TOTP and checks the footer on every page. It also writes homepage screenshots to `docs/screenshots/`.

## Public site (`site/`)

`site/` is a finished static site and is deployed exactly as it is: no build, no framework. Do not edit the pages as part of a deploy.

| Route | File |
| --- | --- |
| `/` | `index.html` |
| `/framework` | `framework.html` |
| `/legal` | `legal.html` |
| `/preservation` | 308 redirect to `/framework` (`vercel.json`; `preservation.html` is a meta-refresh fallback) |
| `/api/major-gift` | `api/major-gift.js`: emails $10,000+ gift enquiries through Resend |

`vercel.json` turns on clean URLs and sets the security headers (HSTS, `X-Frame-Options: DENY`, `nosniff`, referrer policy).

### Deploy to production

Vercel team scope `macrotechtitan`, project `disclosure-ark` (framework preset Other, no build command, output directory `.`). Run everything from `site/`.

1. Check the CLI and the login. If the CLI is missing, `npm i -g vercel`; if not logged in, `vercel login`.

   ```bash
   vercel --version
   vercel whoami
   ```

2. Link the folder (once per machine). This writes `site/.vercel/` and `site/.env.local`, which hold project ids and a Vercel OIDC token. Both are git-ignored: never commit them.

   ```bash
   cd site
   vercel link --yes --scope macrotechtitan --project disclosure-ark
   ```

3. Production environment variables for the major-gift form. Check what is there with `vercel env ls production`.

   | Name | Value |
   | --- | --- |
   | `MAIL_TO` | `info@isilp.org` |
   | `MAIL_FROM` | `Disclosure Ark <donations@disclosureark.org>` |
   | `RESEND_API_KEY` | The Resend key. The owner pastes it at the prompt themselves. Never print, log or store it |

   ```bash
   vercel env add RESEND_API_KEY production
   ```

   `disclosureark.org` must be a verified sending domain in Resend, or the form returns 502.

4. Deploy, and note the deployment URL it prints.

   ```bash
   vercel deploy --prod --yes --scope macrotechtitan
   ```

5. Domains (first deploy only). `vercel domains inspect` prints the DNS records to add at the registrar.

   ```bash
   vercel domains add disclosureark.org disclosure-ark --scope macrotechtitan
   vercel domains add www.disclosureark.org disclosure-ark --scope macrotechtitan
   vercel domains inspect disclosureark.org --scope macrotechtitan
   ```

### Smoke test

Run against the deployment URL from step 4, and again against `https://disclosureark.org` once DNS resolves. On Windows `cmd`, use `-o NUL` instead of `-o /dev/null`.

```bash
BASE=https://<deployment-url>
for p in / /framework /legal; do echo "$p $(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")"; done
```

Expect `200` for each.

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$BASE/preservation"
```

Expect `308` to `/framework`.

```bash
curl -sI "$BASE/" | grep -iE 'strict-transport-security|x-frame-options|x-content-type-options'
```

Expect all three headers.

```bash
curl -s -X POST "$BASE/api/major-gift" -H "Content-Type: application/json" -d '{}'
```

Expect `{"ok":false,"error":"Please try again."}` with status 400. That proves the function is deployed without sending an email. A `GET` returns 405.

## Non-negotiables (SPEC §0, §12)

- Secrets, keys and archive data never go in this repo. Gitleaks runs in CI on every push.
- Nothing hard-deletes anything. No app role has DELETE or TRUNCATE. Triggers refuse deletes even for the table owner.
- `access_log` and `audit_log` are append-only and hash-chained. Rows are written only through SECURITY DEFINER functions.
- The service-role key is server-only. Nothing that reaches the browser imports it.
- No shared infrastructure, keys or databases with any other MTT product. Every vendor account is opened in ISILP's name.
