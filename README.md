# Disclosure Ark

**An open-source information Ark that can survive the ages.**

Disclosure Ark is a private research archive for journalists, contactees, academics and scientists. Researchers deposit whole folders of their work; the Ark keeps every file exactly as it arrived, fingerprints it, classifies it, makes it citable, and seals copies in places no single person, company or government can erase.

This repository is the complete system. It is free under the GNU AGPL-3.0, and you are invited to run your own Ark with it.

- Live Ark: https://disclosureark.org
- How it is built: https://disclosureark.org/framework
- Licences and policies: https://disclosureark.org/legal

> One archive can be targeted. A thousand cannot.

---

## What an Ark does

| | |
|---|---|
| **Folder uploads, kept exactly** | Drop in a whole folder tree. Names, nesting and dates are preserved as uploaded. |
| **Fingerprint and prove** | Every file gets a SHA-256 fingerprint and a permanent Ark ID. Fingerprints are anchored to Bitcoin daily (OpenTimestamps), so anyone can prove a record has not changed. |
| **Classify, sort, cite** | OCR, transcription and the Maximus OSI classifier sort records by topic, people, places and dates. Every record has a one-line citation: `yourark.org / Researcher Archive / filename`. |
| **Write once, read many** | Nothing is ever deleted. "Remove" means hide or restrict, and is logged. Storage keys have no delete permission. |
| **Verified readers, logged access** | Free registration with identity checks. Every view, search and download is logged in a tamper-evident chain and watermarked. |
| **Keyholders** | Trusted people who can each unlock and download the full archive alone, but cannot delete anything. |
| **Lossless compression** | zstd, JPEG XL lossless, FLAC, FFV1. Each compressed copy is restored and checked against the original fingerprint before it is kept. |
| **Strong encryption** | Encrypted at rest; the monthly Lifeboat uses hybrid post-quantum keys (ML-KEM-768 + X25519). |
| **Survives the ages** | Live copy, write-once daily backup, monthly encrypted Lifeboat, a Video Vault for large video, and offline drive sets you store anywhere you trust. |

---

## Quick start

You need: Node.js 22+, pnpm, a Postgres 16 database (Supabase works out of the box), S3-compatible storage, and a domain.

```bash
git clone https://github.com/MacroTechTitan/disclosure-ark.git my-ark
cd my-ark
pnpm install
cp .env.example .env.local        # fill in every value; each one is explained inline
cp config/example.ts config/my-ark.ts   # your name, domain, colours, logo, citation prefix
pnpm db:migrate
pnpm dev
```

Open http://localhost:3000, create the first Keyholder account, and upload a test folder.

Full guide, from accounts to first upload: [`docs/run-your-own-ark.md`](docs/run-your-own-ark.md)

---

## Make it yours

Nothing about Disclosure Ark is hard-coded. Your Ark's identity lives in one config file:

```ts
// config/my-ark.ts
export default {
  name: "Valley Historical Ark",
  domain: "valleyark.org",
  operator: { name: "Valley History Society", url: "https://valleyhistory.org" },
  citationPrefix: "valleyark.org",
  brand: { logo: "/brand/logo.svg", accent: "#B8862B" },
  donateUrl: "https://valleyhistory.org/give",
  kyc: "didit",          // or "off" for a private, invite-only Ark
  videoVault: true,      // large video masters go to cold storage
};
```

Every outside service sits behind a small adapter, so you can choose your own:

| Need | Works with |
|---|---|
| Database | Supabase, or any Postgres 16 with `pg_trgm`, `ltree`, `pgvector` |
| File storage | Cloudflare R2, Backblaze B2, AWS S3, MinIO (self-hosted) |
| Cold video storage | AWS S3 Glacier Deep Archive, or off |
| Identity checks | Didit, or off |
| Email | Resend, or any SMTP server |
| Hosting | Vercel, or any Node host / your own server |

A small Ark can run on one server with Postgres and MinIO.

---

## Preservation: how your Ark outlives you

1. **Live copy** for readers.
2. **Daily backup** to a write-once bucket (Object Lock, compliance mode). Not even the account owner can delete it before the lock expires.
3. **Monthly Lifeboat**: the whole Ark as encrypted volumes, downloadable by any Keyholder.
4. **Offline drive sets**: copy the Lifeboat to hard drives and store two sets in two separate places (Disclosure Ark uses two Swiss vaults).
5. **Bitcoin anchors**: daily proof that every fingerprint existed and is unchanged.

The Lifeboat tools run on their own, without the web app:

```bash
pnpm lifeboat:verify  /path/to/lifeboat     # checks every file against its fingerprint
pnpm lifeboat:restore /path/to/lifeboat     # rebuilds an Ark from a Lifeboat
```

Details: [`docs/preservation.md`](docs/preservation.md)

---

## Documentation

- [`docs/run-your-own-ark.md`](docs/run-your-own-ark.md): step-by-step setup
- [`docs/architecture.md`](docs/architecture.md): how the pieces fit
- [`docs/preservation.md`](docs/preservation.md): backups, Lifeboat, drives, restore drills
- [`docs/security.md`](docs/security.md): encryption, keys, access logging
- [`docs/SPEC.md`](docs/SPEC.md): the full build specification
- [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`SECURITY.md`](SECURITY.md)

---

## Licence

- **Code:** GNU Affero General Public License v3.0 ([`LICENSE`](LICENSE)). If you run a modified Ark for others, you share your changes, so every Ark gets stronger.
- **Documentation:** Creative Commons Attribution-ShareAlike 4.0.
- **Deposits:** every file in an Ark stays the copyright of the researcher who deposited it.
- The names "Disclosure Ark", "Macro Tech Titan" and "Maximus" and their logos are not licensed. Give your Ark its own name.

---

## Credits

Disclosure Ark is owned and operated by **ISILP**, the Institute for Scientific Integrity and Legal Policy ([isilp.org](https://isilp.org)).
Engineering, design and hosting donated by **Macro Tech Titan** ([macrotechtitan.com](https://macrotechtitan.com)).
Classification powered by **Maximus Organic Systems Intelligence** ([maximus.macrotechtitan.com](https://maximus.macrotechtitan.com)).
