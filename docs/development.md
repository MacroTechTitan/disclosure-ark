# Development notes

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

## Non-negotiables (SPEC §0, §12)

- Secrets, keys and archive data never go in this repo. Gitleaks runs in CI on every push.
- Nothing hard-deletes anything. No app role has DELETE or TRUNCATE. Triggers refuse deletes even for the table owner.
- `access_log` and `audit_log` are append-only and hash-chained. Rows are written only through SECURITY DEFINER functions.
- The service-role key is server-only. Nothing that reaches the browser imports it.
- Disclosure Ark runs on Macro Tech Titan's accounts but is fully separated: its own Supabase project, buckets and scoped keys. No other MTT product shares its databases, buckets or keys (SPEC §0, v1.2).
