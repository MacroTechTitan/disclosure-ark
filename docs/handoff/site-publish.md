# Handoff: Task 1, publish disclosureark.org
Session: 2026-12-13
Status: IN PROGRESS. Paused at PUBLISH.md step 5 (RESEND_API_KEY). Nothing is deployed yet. Task 2 not started.

Vercel project: macrotechtitan/disclosure-ark (created this session, prj_zz1xvchh2hHwrpKUQzkedwuAuhU1)
Production URL: none yet
DNS records: none yet

## Commands and output
(CLI "Update available" banner omitted; "exit N" lines are added by the logging.)

### Step 1
```
$ vercel --version
Vercel CLI 55.0.0
55.0.0
```

### Step 2
```
$ vercel whoami
Vercel CLI 55.0.0 (Node.js 24.15.0)
macrotechtitan

$ vercel teams ls
Vercel CLI 55.0.0 (Node.js 24.15.0)
Fetching teams
Fetching user information

  id                 Team name
√ macrotechtitan     MacroTechTitan
```

### Extra read-only checks before linking (not in PUBLISH.md)
```
$ vercel project inspect disclosure-ark --scope macrotechtitan
Error: There is no project for "disclosure-ark"
exit 1

$ vercel domains ls --scope macrotechtitan
Fetching Domains under macrotechtitan
> 7 Domains found under macrotechtitan [143ms]

  Domain                     Registrar           Nameservers         Expiration Date             Creator             Age
  astral.watch               Vercel              Vercel              Nov 24 2027 [in 346d]       macrotechtitan      19d
  filmstack.ai               Third Party         Third Party         -                           macrotechtitan      19d
  stack.film                 Vercel              Vercel              Nov 22 2027 [in 344d]       macrotechtitan      21d
  lifehackprotocol.com       Third Party         Third Party         -                           macrotechtitan      155d
  macrotechtitan.com         Third Party         Third Party         -                           macrotechtitan      205d
  optimaquant.com            Third Party         Third Party         -                           macrotechtitan      238d
  vccross.com                Third Party         Third Party         -                           macrotechtitan      239d
exit 0
```
`vercel env add --help` was also run; its output is standard help text and is not copied here.

### Steps 3-4 (run in C:\Dev\DisclosureArkMain\site)
```
$ vercel link --yes --scope macrotechtitan --project disclosure-ark
Vercel CLI 55.0.0 (Node.js 24.15.0)

  Directory       C:\Dev\DisclosureArkMain\site

Searching for existing projects…

  No framework detected. Default Project Settings:
  Build Command: `npm run vercel-build` or `npm run build`
  Development Command: None
  Install Command: `yarn install`, `pnpm install`, `npm install`, or `bun install`
  Output Directory: `public` if it exists, or `.`

✓ Created         macrotechtitan/disclosure-ark

Retrieving project…
> Downloading a fresh `VERCEL_OIDC_TOKEN` for macrotechtitan/disclosure-ark
Downloading

✓ Created         .env.local file and added it to .gitignore
exit 0
```
Side effect: link created site\.vercel\, site\.env.local (holds a Vercel OIDC token; do not share or commit) and site\.gitignore (.vercel, .env*).
No site page was edited.

### Step 5
```
$ vercel env add MAIL_TO production      (value piped in: info@isilp.org)
Retrieving project…
Saving…
✓ Added           MAIL_TO
  Project         macrotechtitan/disclosure-ark
  Environments    Production
  Type            Sensitive
exit 0

$ vercel env add MAIL_FROM production    (value piped in: Disclosure Ark <donations@disclosureark.org>)
Retrieving project…
Saving…
✓ Added           MAIL_FROM
  Project         macrotechtitan/disclosure-ark
  Environments    Production
  Type            Sensitive
exit 0

$ vercel env ls production
> Environment Variables found for macrotechtitan/disclosure-ark [135ms]

 name               value               environments        created
 MAIL_FROM          Encrypted           Production          17s ago
 MAIL_TO            Encrypted           Production          18s ago
exit 0

$ vercel project inspect disclosure-ark --scope macrotechtitan
> Found Project macrotechtitan/disclosure-ark [150ms]

  General
    ID                  prj_zz1xvchh2hHwrpKUQzkedwuAuhU1
    Name                disclosure-ark
    Owner               MacroTechTitan
    Created At          13 December 2026 19:37:01 [34s ago]
    Root Directory      .
    Node.js Version     26.x

  Framework Settings
    Framework Preset    Other
    Build Command       `npm run vercel-build` or `npm run build`
    Output Directory    `public` if it exists, or `.`
    Install Command     `yarn install`, `pnpm install`, `npm install`, or `bun install`
exit 0
```

RESEND_API_KEY: NOT SET. Waiting for Joseph to paste it himself.

## Next
1. Joseph, in his own terminal: cd C:\Dev\DisclosureArkMain\site ; vercel env add RESEND_API_KEY production
2. Claude Code: steps 6-9 (deploy, domains, smoke test, finish this file).
3. To confirm: disclosureark.org is verified as a sending domain in Resend (not checked yet).

## Previous sessions
(none)
