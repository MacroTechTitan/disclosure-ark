# Disclosure Ark — Build Spec v1

**Product:** Disclosure Ark — a private, open-source research archive for exopolitics journalists, contactees, researchers and historical collections.
**Domain:** disclosureark.org
**Owner/operator:** ISILP — Institute for Scientific Integrity and Legal Policy (isilp.org), a North Carolina private foundation.
**Builder:** Macro Tech Titan, Inc. (macrotechtitan.com). The build is donated to ISILP; MTT bills ISILP nothing.
**Engine:** Maximus (maximus.macrotechtitan.com), Organic Systems Intelligence (OSI).
**Security:** TitanShield (shield.macrotechtitan.com).
**Policies (source of truth):** "Disclosure Ark — Site Policies" doc. Export to `content/policies/*.md` once ISILP approves it. Until then, build the pages with placeholder text and the same section numbering.
**Status:** spec approved for build, 2026-12-12. v1.1 (2026-12-13): adds the Video Vault (section 4a) and the Swiss vault drive sets (section 11). v1.2 (2026-12-14): MTT accounts only; open source, run-your-own-Ark (section 14).

---

## 0. Ground rules

- ISILP opens no vendor accounts. Everything runs on Macro Tech Titan's existing accounts: Vercel (MacroTechTitan team), Cloudflare, Supabase, Backblaze, AWS (Video Vault only), Didit, Resend and the MacroTechTitan GitHub org. ISILP holds the domain, the policies and the donations.
- MTT is a donor: it donates its engineering as volunteer services and donates the hosting. Joseph handles the MTT/ISILP arrangements; the build does not model billing between them.
- The whole system is published free and open source so other researchers can run their own Ark (section 14).
- Inside MTT's accounts, Disclosure Ark is fully separated: its own Supabase project, its own buckets, its own scoped keys. No other MTT product shares its databases, buckets or keys.
- Nothing ever hard-deletes a record, a file or a log row. "Remove" means hide, restrict or redact, and the action is logged with a reason.
- The app's storage credentials have no delete permission on any bucket.
- The repo is public under the AGPL-3.0 licence. Secrets, keys and archive data are never in the repo. Add gitleaks to CI.
- Footer on every page, verbatim:
  `Disclosure Ark is a research archive of ISILP, a private foundation · Built by Macro Tech Titan · Powered by Maximus Organic Systems Intelligence (OSI)`
  Each name links to isilp.org, macrotechtitan.com and maximus.macrotechtitan.com respectively.

## 1. Stack (same pattern as FilmStack)

| Layer | Choice |
|---|---|
| App | Next.js (App Router, TypeScript, Tailwind, shadcn/ui), monorepo `apps/web`, `apps/worker`, `packages/core` |
| Hosting | Vercel (MacroTechTitan team), project `disclosure-ark` |
| DB / auth | Supabase (new ISILP project): Postgres, Auth with passkeys + TOTP, RLS, pg_trgm, ltree, pgvector |
| Reading storage | Cloudflare R2, buckets `da-originals` (encrypted originals, except Video Vault masters) and `da-derivatives` (previews, HLS streaming copies, OCR text) |
| Video Vault | AWS S3 bucket `da-video-masters` (MTT AWS account, dedicated bucket and IAM role), storage class `DEEP_ARCHIVE`, Object Lock **compliance** mode, rolling 365-day retention extended daily. Holds encrypted video masters only |
| Preservation | Backblaze B2 (MTT account, dedicated bucket and keys): bucket `da-vault`, Object Lock **compliance** mode, rolling 365-day retention, extended daily |
| KYC | Didit, hosted flow plus webhook |
| Email | Resend from `archive@disclosureark.org` |
| Ingest worker | `apps/worker` (Node + Python). Runs on Joseph's Mac mini by default, with a Render background worker as fallback. Tools: ffmpeg, ocrmypdf/Tesseract, Apache Tika, Whisper (local), ClamAV, exiftool, libvips |
| Edge | Cloudflare DNS, WAF, Turnstile, and Cloudflare Access in front of `/console` |
| Proof | OpenTimestamps daily anchoring |

## 2. Roles and permissions

| Role | Key permissions |
|---|---|
| visitor | public pages only |
| member | KYC passed; view/search/cite; request downloads |
| researcher | member + upload to own archive, set own download rule, see own access log |
| curator | build collections, edit classifications, review download requests |
| admin | approve members/researchers, takedowns, settings |
| keyholder | admin + invite researchers, set storage quotas, appoint curators/admins, Lifeboat access, freeze uploads |

- Enforce roles in RLS. The UI only hides what RLS already blocks.
- Researcher and above must sign in with a passkey or TOTP on every session.
- Write every role change to `audit_log`.

## 3. Data model (Supabase migrations)

Core tables. All rows are append-only or soft-state: no `DELETE` grants for any app role.

- `profiles` (user_id, display_name, role, kyc_status, kyc_ref, kyc_country, kyc_verified_at, status)
- `researcher_applications` (id, user_id, public_name, field, material_description, est_size_gb, file_types, rights_statement, references jsonb, status, reviewer_id, decision_note, created_at)
- `researcher_invites` (id, email, invited_by, token_hash, expires_at, accepted_at)
- `researcher_archives` (id, researcher_id, code [e.g. `JDOE`, unique, immutable], name ["Jane Doe Archive"], slug, bio, download_rule [`auto`|`ask`|`never`], quota_gb, used_gb)
- `uploads` (id, archive_id, started_by, root_name, file_count, byte_count, status, manifest jsonb)
- `folders` (id, archive_id, path ltree, display_path text, parent_id): the uploaded tree, kept exactly as uploaded
- `records` (id, ark_id [unique, immutable], archive_id, folder_id, original_filename, original_relpath, sha256, size_bytes, mime_detected, ext, kind, title, description, record_date, record_date_precision [`day`|`month`|`year`|`decade`|`unknown`], record_date_source, record_date_confidence, language, page_count, duration_s, width, height, visibility [`members`|`restricted`|`hidden`], hidden_reason, storage_tier [`standard`|`video_vault`], master_location [`r2`|`deep_archive`], created_at)
- `record_text` (record_id, source [`text`|`ocr`|`transcript`], body, tsv tsvector, embedding vector)
- `record_metadata` (record_id, raw jsonb): EXIF, XMP, ID3 and PDF info
- `blobs` (sha256 PK, r2_key, b2_key, wrapped_dek, size, first_seen): content-addressed, one blob per unique file
- `derivatives` (record_id, kind [`thumb`|`preview_pdf`|`proxy_mp4`|`hls_stream`|`waveform`|`ocr_pdf`], r2_key)
- `restore_requests` (id, record_id, requested_by, reason [`download`|`keyholder`|`verification`], tier [`standard`|`bulk`], status [`queued`|`restoring`|`ready`|`delivered`|`expired`], s3_restore_expires_at, delivered_link_expires_at, created_at): tracks Deep Archive restores
- `taxonomy_terms` (id, facet, slug, label, parent_id, scope_note)
- `record_terms` (record_id, term_id, confidence, assigned_by [`osi`|`user:<id>`], status [`suggested`|`confirmed`|`rejected`])
- `entities` (id, type [`person`|`org`|`place`|`event`|`program`|`craft`|`document_series`], name, aliases[], geo, wikidata_qid)
- `record_entities` (record_id, entity_id, role, confidence, status)
- `duplicate_clusters` (cluster_id, record_id, method [`sha256`|`phash`|`simhash`], distance)
- `collections` (id, slug, title, curator_id, description, is_historical, published)
- `collection_items` (collection_id, record_id, position, note)
- `download_requests` (id, member_id, record_ids[], purpose, status, decided_by, decided_at, link_expires_at)
- `takedown_requests` (id, type [`dmca`|`privacy`|`researcher`|`policy`], record_ids[], requester, body, status, decided_by, resolution)
- `access_log` (id bigserial, at, user_id, record_id, action [`view`|`preview`|`search`|`cite`|`download`|`export`|`lifeboat`|`admin`], ip, ua, meta jsonb, prev_hash, row_hash): a hash chain where `row_hash = sha256(prev_hash || canonical_json(row))`. Insert only, via a `SECURITY DEFINER` function.
- `anchors` (id, day, merkle_root, scope [`records`|`access_log`], ots_proof bytea, bitcoin_block, confirmed_at)
- `keyholders` (user_id, age_recipient_pubkey, b2_readonly_key_id, appointed_at, retired_at)
- `audit_log`: same hash-chain pattern as `access_log`, for every admin and keyholder action

**Ark ID:** `DA-{ARCHIVECODE}-{6-digit per-archive sequence}`, e.g. `DA-JDOE-000142`.
- Assigned in the same transaction that commits the record.
- Never reused and never changed, even when the record is renamed, moved or hidden.
- `/r/{ark_id}` always resolves.

## 4. Upload and ingest pipeline

**Who can upload:** researchers only.

**Browser upload**
- Drag a folder in (`webkitdirectory` + DataTransfer folder traversal).
- The client computes SHA-256 per file, builds a manifest of relative paths and sizes, then requests presigned multipart URLs.
- Uses resumable multipart uploads straight to an R2 quarantine prefix.
- Skips any file whose hash already exists in `blobs`, but still creates the record and folder entry.

**Desktop uploader for dumps over 20 GB**
- A small CLI (`da-upload`, Node, published in the repo) does the same thing with resume, parallelism and a progress bar.
- Also ship a Windows `.bat` wrapper.

**Worker stages (each idempotent, status per record):**
1. **Quarantine scan:** ClamAV. A failure moves the file to `quarantine/` and notifies admins.
2. **Identify:** magic-byte MIME detection (ignore the extension), size, page count/duration/dimensions, plus full metadata via exiftool and Tika into `record_metadata`.
3. **Fingerprint:**
   - SHA-256 (exact).
   - pHash for images and video keyframes (1 per 10 s).
   - SimHash over extracted text.
   - Near-duplicates within a threshold go into `duplicate_clusters`, across all archives.
4. **Extract:** a text layer (Tika), OCR (ocrmypdf) for scans and images, Whisper transcripts for audio and video, and language detection.
5. **Derive:** thumbnails, a 1080p H.264 proxy (`-preset veryfast`), a waveform, and a searchable OCR PDF.
6. **Classify:** Maximus OSI (section 5).
7. **Encrypt and commit:**
   - Generate a random 256-bit DEK and encrypt the original with AES-256-GCM (streaming, chunked).
   - Wrap the DEK with the KEK and store it in `blobs.wrapped_dek`.
   - Move the original to `da-originals/objects/{sha256}`.
   - Write the record, assign the Ark ID, and append to `access_log`/`audit_log`.
8. **Index:** tsvector plus pgvector embeddings.

**KEK:** never stored in the DB.
- Lives in a dedicated secret (Vercel/Render env plus a sealed copy with Keyholders) and is rotatable.
- Rotation only re-wraps DEKs.

**Folder structure:** `folders.path` mirrors the uploaded tree byte-for-byte, including original names. The Researcher Archive view is always this tree.

## 4a. Video Vault (separate storage tier for video)

**Why:** video is most of any archive's bytes. Keeping camera masters live on R2 with two more online copies costs about $32/TB/month. Splitting the master from the viewing copy cuts video to about $8.50/TB/month (about $2,500/TB preserved forever instead of $10,000) without giving up a single original byte.

**Routing rule (worker, after stage 2 Identify):**
- `kind = video` AND `size_bytes >= 500 MB` → `storage_tier = video_vault`.
- Everything else, including short clips under 500 MB → `standard` (unchanged pipeline).
- A Curator or Keyholder can set any video record to `standard` (instant original), e.g. a key piece of evidence that is downloaded often. The switch is logged in `audit_log`.

**Pipeline for `video_vault` records:**
1. Stages 1–4 as normal (scan, identify, fingerprint, transcribe). The **SHA-256 of the original** stays the record's identity, its citation fingerprint and its Bitcoin anchor.
2. Streaming copy: ffmpeg → H.264/AAC HLS ladder 360p / 720p / 1080p (no upscaling; `-preset veryfast`), CRF tuned so 1080p ≈ 1 GB/hour. Stored in `da-derivatives/hls/{ark_id}/`. Not encrypted at rest beyond R2's own encryption, because it is a lossy viewing copy, but only ever served through signed 5-minute URLs with the per-member watermark.
3. Master: encrypt (per-file DEK, as stage 7), upload to `da-video-masters/objects/{sha256}` with `StorageClass=DEEP_ARCHIVE` and Object Lock retention. Verify the uploaded object's checksum before marking `master_location = deep_archive`.
4. The master is written to the next Swiss vault drive set run (section 11). It is NOT copied to R2 `da-originals` or to the B2 daily backup, and it is NOT inside the monthly Lifeboat (a monthly rebuild would force a Deep Archive retrieval of every video). Copies of each master: Deep Archive (locked) + vault Set A + vault Set B.
5. The B2 daily backup and the Lifeboat DO include: the HLS streaming copies' manifest, every master's SHA-256, its Deep Archive key and its wrapped DEK, so any Keyholder can locate and decrypt every master from either Deep Archive or the vault drives.

**Getting an original (restore flow):**
- Member download request approved (section 7) → create `restore_requests` row → worker calls S3 `RestoreObject` (Standard tier, typically within 12 hours; Bulk tier within 48 hours for large Keyholder exports) → when `ready`, worker copies the restored object to a temporary R2 key, issues the 72-hour watermarked link, then deletes only the temporary copy (the master in Deep Archive is untouched and locked).
- The reading room shows "Original available in 12–48 hours" on video_vault records, with a Request button for eligible members.
- Keyholder full export: a console button queues Bulk restores of all masters, or the Keyholder restores from the vault drives directly.

**Costs (for the dashboard in the console):** Deep Archive ≈ $1/TB-month (180-day minimum per object, retrieval billed per GB); streaming copies ≈ a third of master size on R2 at $15/TB-month with free egress; vault drives ≈ $18/TB of masters per year.

## 5. Classification, identification and sorting (Maximus OSI)

**Goal:** every record can be found by what it is, when it's from, who and what it mentions, and where it sits in its researcher's tree. Every result can be explained.

**5.1 Date inference** (store value, precision, source and confidence). Priority order:
1. A date in the filename: ISO, `YYYYMMDD`, `DD-MM-YYYY`, `Mar 14 1977` and similar patterns, plus year-only names.
2. Document content dates (first-page NER, letterhead and stamp dates from OCR).
3. Embedded metadata (EXIF DateTimeOriginal, PDF CreationDate). Treat as low confidence for scans, because it is usually the scan date.
4. Years in the folder path.
5. Upload date. Mark this one as `unknown`, never shown as the record date.

**5.2 Controlled taxonomy** (seed in `taxonomy_terms`; curators can extend it)
- **Record type:** document · correspondence · government/FOIA release · case file · field notes · testimony (written) · interview (audio/video) · transcript · photograph · film/video · audio recording · drawing/sketch · map/chart · technical/patent · publication/periodical · press/media coverage · presentation · dataset · other.
- **Subject:** sighting report · close encounter/contact account · government programs & disclosure · whistleblower testimony · military & aerospace · scientific analysis · physical evidence · historical & ancient · legislation & policy · media & public reception · researcher correspondence · organizations & conferences.
- **Provenance:** original · copy of original · transcription · compilation · derivative/edited.
- **Sensitivity flags:** contains personal data · contains minors · medical · restricted by researcher. Flags never come only from AI: they route to a curator.

**5.3 Classifier**
- **Rules first:** deterministic rules (MIME, folder names like `/FOIA/`, filename tokens, known document series).
- **Then the Maximus OSI model pass**, which gets the text excerpt, metadata, folder path and filename. It returns JSON: `{kind, subjects[], entities[], title, summary(≤60 words), date_hint, flags[], confidence per field}`.
- **Model routing: local-first.** Default to a local model on the Mac mini (Ollama), so archive content never leaves ISILP-controlled machines. A cloud model is used only if an admin enables it per archive, and only with a zero-retention API setting.
- **Thresholds:**
  - At or above 0.85 → assigned as `suggested`, shown to readers with an "auto-classified" badge.
  - Below 0.85, or any sensitivity flag → curator review queue.
- **Learning loop:** curator confirm/reject is stored in `record_terms.assigned_by`. Rejections feed a rules file (`packages/core/osi/rules.yaml`) that runs before the model next time.
- **Entities:**
  - Resolve against `entities` by name and aliases.
  - New entities stay `suggested` until a curator confirms them.
  - Geocode places (Nominatim) to power the map view.

**5.4 Sorting and search**
- **Search:** hybrid Postgres full-text (tsvector, weighted title > filename > summary > body) plus pg_trgm fuzzy matching on filenames plus pgvector semantic search. Rank with reciprocal rank fusion.
- **Facets:** archive, record type, subject, entity, place, date range, language, has transcript/OCR, collection.
- **Sorts:** relevance · record date (inferred, respecting precision) · date added · filename · archive tree order.
- **Views:** list, grid (thumbnails), timeline (by record date), map (by place entities), tree (researcher's original structure).
- **Duplicates:** shown on the record page as "Also appears in" with links, so readers see the same document across archives.

## 6. Citation

Generated deterministically from DB fields, never by AI. "Cite this record" button on every record page plus one-click copy.

**Short citation** (the required minimum):
```
disclosureark.org / {archive.name} / {original_filename}
```

**Full citation:**
```
{researcher.public_name} ({year of record_date or "n.d."}). "{title || original_filename}." {archive.name}, {folder.display_path}. Disclosure Ark, ISILP. Ark ID {ark_id}. https://disclosureark.org/r/{ark_id}. Accessed {today}.
```

- **Exports:** BibTeX, RIS, Chicago, APA, plain text.
- **Record page shows:** SHA-256, the anchor date and a downloadable `.ots` proof, so readers can verify integrity independently.
- **Collection citation:** `disclosureark.org / Collections / {collection.title}` plus a permanent URL.

## 7. Reader CMS (the reading room)

| Route | What it is |
|---|---|
| `/` | homepage (section 10) |
| `/explore` | search, facets, sorts, all views |
| `/archives` | directory of Researcher Archives |
| `/a/{archive-slug}` | archive home: bio, stats, tree browser |
| `/a/{archive-slug}/tree/{path}` | the original folder structure |
| `/r/{ark_id}` | record page |
| `/collections`, `/c/{slug}` | curated and historical collections |
| `/guide/*` | reader guide (section 9) |
| `/policies/*` | the 12 policy sections |
| `/apply` | researcher application |
| `/support` | donate (links to ISILP) |

**Record page contents:**
- Viewer: PDF.js for documents, an HLS/MP4 player with the transcript in sync for video, an image deep-zoom viewer, an audio player with waveform and transcript.
- Metadata panel and classification chips (badged auto vs confirmed).
- Entities, the date with its precision, and a breadcrumb of the original path.
- Cite and Request download buttons.
- "Also appears in" and the integrity proof.

**Protecting previews:**
- Derivatives are served through short-lived signed URLs (5 min) from a Next.js route that logs to `access_log`.
- Previews carry an invisible per-member watermark (frequency-domain for images and video frames, text-layer fingerprint for PDFs) plus a light visible footer: `disclosureark.org · {member handle} · {date}`.
- Rate limits: views per minute per member, with anomaly alerts for scraping patterns.

## 8. Console (admins, curators, keyholders)

`/console`, behind Cloudflare Access plus app role checks. It holds:

- **Applications:** queue, approve/decline/request info, set quota, create the archive code.
- **Invites:** keyholder invites a researcher by email, with a one-time token that skips the application but not KYC.
- **Members:** KYC status, suspend/reinstate, view a member's access history.
- **Classification review:** low-confidence and flagged records, bulk confirm/reject, entity merge.
- **Collections:** builder with drag order, notes, and a historical flag.
- **Download requests:** approve/decline, which issues a 72-hour watermarked link.
- **Takedowns:** DMCA, privacy and researcher requests. The only actions available are hide, restrict and redact the viewing copy, each with a reason.
- **Logs:** an `access_log` and `audit_log` explorer with chain verification ("verify chain" button) and anchor status.
- **Preservation:** last backup, last Lifeboat, Object Lock retention status, a restore-test checklist.
- **Keyholder only:**
  - appoint/retire curators, admins and keyholders (ISILP confirmation);
  - freeze uploads (incident mode);
  - Lifeboat download instructions and the read-only B2 key issue/rotation request;
  - quota changes.
- **Settings:** taxonomy editor, OSI rules, model routing per archive, Didit and Resend status.

## 9. Reader guide (`/guide`)

1. Registering and verifying your identity (what Didit checks, what we keep).
2. Finding records: search tips, facets, timeline and map views.
3. Reading a record page: dates and their precision, auto vs confirmed tags, original folder path.
4. Researcher Archives vs Collections.
5. **How to cite:** short and full formats, worked examples, BibTeX/RIS.
6. Ark IDs and permanent links.
7. Verifying a file: SHA-256 plus OpenTimestamps, step by step.
8. Requesting a download, and what you may do with it.
9. Your privacy: what is logged and why, and how to request your data.
10. For researchers: applying, uploading a folder, the desktop uploader, setting your download rule.

## 10. Homepage: high-impact, cinematic

**Direction:** an observatory crossed with a sealed vault. Deep space black-navy (`#05070D`), ivory text (`#EDE6D6`), archival amber accent (`#D9A441`) and a cold signal cyan (`#5CC8E8`) used sparingly. Display serif (Fraunces or Cormorant), IBM Plex Sans for UI, IBM Plex Mono for Ark IDs and hashes.

**Hero**
- A full-viewport WebGL constellation (three.js / react-three-fiber). Each star is one preserved record, real count, no content exposed.
- Stars drift slowly and cluster by subject as the visitor scrolls.
- Headline: **"The record, preserved."**
- Sub-line: "A permanent, private archive of exopolitics research, testimony and historical documents. Write-once. Never deleted."
- Calls to action: "Enter the archive" (register free) and "Apply to host your research".

**Live counters strip:** records preserved · Researcher Archives · years spanned (earliest record date to today) · last Bitcoin anchor (timestamp plus block number, mono).

**Scroll sections**
1. **What it is.** Three columns: For readers / For researchers / For history.
2. **How preservation works.** An animated diagram: upload → fingerprint → encrypt → reading room + locked vault + Lifeboat + Bitcoin anchor. Copy: "Even we can't delete it."
3. **Featured historical collections.** Cards with metadata and cover thumbnails only (members-only content stays behind login).
4. **Cite with confidence.** A live example citation that types itself out.
5. **Support the archive.** A donate block linking to ISILP.
6. **Footer** credits (section 0), policies and the guide.

**Performance and accessibility**
- `prefers-reduced-motion` swaps WebGL for a static rendered starfield.
- Lighthouse 90+ on mobile.
- WCAG AA contrast.
- No third-party trackers.

**Process:** build the homepage first as a standalone route so Joseph can review the look before the reading room lands.

## 11. Preservation jobs

- **Daily (02:00 UTC):** restic backup of `da-originals` (already encrypted; Video Vault masters are not in this bucket), the derivatives manifest and a full DB dump (pg_dump, age-encrypted) to `da-vault/restic/`.
  - Object Lock compliance, 365 days. A daily job extends retention on current snapshots.
- **Swiss vault drive sets (quarterly or yearly vault run):** write new data to new 10 TB drives for Set A and Set B: the Lifeboat volumes since the last run PLUS every new Video Vault master (encrypted, as stored), plus manifest, fingerprints, OpenTimestamps proofs and restore tools. Verify each drive by full read-back before sealing. Health check every 2 years per drive, replace at 5 years.
- **Monthly (1st, 03:00 UTC):** build the Lifeboat (excludes Video Vault masters; includes their streaming copies' manifest, fingerprints, Deep Archive keys and wrapped DEKs).
  - Contents: the decrypted originals plus their folder trees plus DB export plus citations CSV plus a README.
  - Packed as tar, split into 10–20 volumes of equal size.
  - Each volume age-encrypted to **all active keyholder recipients** (hybrid ML-KEM-768 + X25519, age ≥ 1.3) plus the recovery master recipient.
  - Written to `da-vault/lifeboat/{YYYY-MM}/` with compliance lock.
  - Publishes a signed manifest (volume hashes).
- **Daily anchor:** Merkle root of new record hashes plus the `access_log` and `audit_log` chain heads → OpenTimestamps. Upgrade proofs once Bitcoin confirms, and store them in `anchors`.
- **Keyholder kit** (`tools/keyholder/` in the repo):
  - generate a PQ age identity onto a USB drive;
  - verify a Lifeboat manifest;
  - download with a read-only B2 key (rclone config template);
  - decrypt and extract.
- **Recovery master:** a 3-of-5 Shamir split, generated once on an air-gapped machine. Shares go to keyholders on paper and USB.
- **Restore test:** a quarterly automated restore of one random archive from B2 into a scratch bucket, verifying hashes.

## 12. Security checklist (TitanShield)

- Run the TitanShield kit on the repo, plus scheduled scans from tester.macrotechtitan.com.
- Cloudflare WAF managed rules, Turnstile on register/apply, rate limits.
- Supabase RLS on every table, no service key in the browser, and a hardened `SECURITY DEFINER` function for log inserts.
- Bucket credentials scoped per job. The app's R2 token is read plus put-to-quarantine only; no key anywhere has delete.
- CSP, HSTS preload, no inline scripts.
- Dependency audit and gitleaks in CI.
- Admin, curator and keyholder accounts: passkeys required.

## 13. Build order and acceptance

| Phase | Ships | Done when |
|---|---|---|
| 1 | Public repo with README and run-your-own-Ark guide, MTT accounts wired (Disclosure Ark projects, buckets and scoped keys), schema + RLS, auth + passkeys, Didit KYC, footer, policy and guide shells | A test member can register, pass KYC and see an empty reading room. RLS tests pass. |
| 2 | Homepage (section 10) | Joseph approves the look on a preview URL. |
| 3 | Applications, invites, researcher archives, browser folder upload, worker stages 1–5, 7–8 | A 2 GB nested folder uploads, keeps its exact tree, every record gets an Ark ID, and duplicates are detected. |
| 4 | OSI classification, taxonomy, review queue, search/facets/views, citation, record page with watermarking, access log | Search finds by text, entity and date. Citation matches section 6 exactly. Every view is logged and the chain verifies. |
| 5 | Download requests, takedowns, collections, console | The full request/approve/72-hour-link cycle works. A takedown hides without deleting. |
| 6 | B2 vault, daily backup, Lifeboat, anchors, keyholder kit, restore test, Video Vault (routing, HLS copies, Deep Archive masters, restore flow) | A keyholder decrypts last month's Lifeboat on a clean machine. A delete attempt with root B2 credentials fails. A 2 GB test video lands in Deep Archive, streams in the reading room within minutes, and its original is restored and downloaded within 48 hours with a matching SHA-256. |
| 7 | TitanShield pass, desktop uploader, first researchers onboarded | No high findings. The first real archive is live. |

Run each phase as an automated loop: implement, run tests, record a Playwright pass, fix, and repeat. Write a handoff to `C:\Dev\chat\disclosure-ark.txt` at the end of each session.


## 14. Open source: run your own Ark

The repo `MacroTechTitan/disclosure-ark` is public from the first commit. Anyone may run their own Ark from it under AGPL-3.0.

**Make it reusable from day one**
- No name, domain, logo, colour, operator or sponsor is hard-coded. Everything comes from `ark.config.ts` plus environment variables: `ARK_NAME`, `ARK_DOMAIN`, `ARK_OPERATOR`, `ARK_OPERATOR_URL`, `ARK_CITATION_PREFIX`, brand colours and logo paths, donation link. Disclosure Ark's own values live in `config/disclosureark.ts`; an `config/example.ts` ships alongside.
- Every vendor is behind a small adapter: storage (S3-compatible: R2, B2, AWS, MinIO), KYC (Didit, or "off" for private invite-only Arks), email (Resend or SMTP), archive tier (Deep Archive or "none"). A self-hoster can run on a single server with Postgres + MinIO.
- `.env.example` lists every variable with a comment. No real keys ever in the repo; gitleaks in CI.
- Database setup is plain Supabase migrations that also run on any Postgres 16 with the listed extensions.
- The Lifeboat, restore and verify tools (`tools/lifeboat`, `tools/verify`) run standalone from the command line, so anyone holding a Lifeboat can rebuild and verify an Ark without the web app.

**Docs in the repo**
- `README.md`: what an Ark is, features, quick start, links to the guides. (Draft: `C:\Dev\DisclosureArkMain\github\README.md`.)
- `docs/run-your-own-ark.md`: full setup, from accounts to first upload, for a non-developer researcher with a technical friend.
- `docs/preservation.md`: backups, Lifeboat, offline drive sets, Bitcoin anchoring, restore drills.
- `docs/security.md`, `docs/architecture.md` (the diagram from the framework doc), `CONTRIBUTING.md`, `SECURITY.md` (private disclosure address), `LICENSE` (AGPL-3.0), and `docs/LICENSE-docs` (CC BY-SA 4.0).

**Acceptance (added to phase 7)**
- A fresh clone, following only `docs/run-your-own-ark.md`, stands up a working Ark called "Test Ark" on a new domain with its own branding, and passes the phase 1, 3 and 6 checks. Nothing in the running site says Disclosure Ark.
