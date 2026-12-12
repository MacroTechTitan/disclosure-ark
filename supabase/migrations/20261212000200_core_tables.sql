-- Disclosure Ark — core tables (SPEC §3).
-- Every table is append-only or soft-state. No app role gets DELETE (see 000500_grants_rls.sql).

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id          uuid primary key references auth.users (id),
  display_name     text not null default '' check (char_length(display_name) <= 120),
  role             public.app_role not null default 'member',
  kyc_status       public.kyc_status not null default 'not_started',
  kyc_ref          text,                      -- Didit session id; no documents are kept
  kyc_country      text check (kyc_country is null or kyc_country ~ '^[A-Z]{2,3}$'),
  kyc_verified_at  timestamptz,
  status           public.account_status not null default 'active',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on table public.profiles is 'One row per auth user. role/kyc/status change only through SECURITY DEFINER functions, and every change is written to audit_log.';

create table public.researcher_applications (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references public.profiles (user_id),
  public_name           text not null check (char_length(public_name) between 2 and 160),
  field                 text,
  material_description  text not null,
  est_size_gb           numeric(12, 2) check (est_size_gb is null or est_size_gb >= 0),
  file_types            text[] not null default '{}',
  rights_statement      text not null,
  "references"          jsonb not null default '[]'::jsonb,
  status                public.application_status not null default 'submitted',
  reviewer_id           uuid references public.profiles (user_id),
  decision_note         text,
  created_at            timestamptz not null default now()
);

create table public.researcher_invites (
  id           uuid primary key default gen_random_uuid(),
  email        text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  invited_by   uuid not null default auth.uid() references public.profiles (user_id),
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),  -- sha256 of the one-time token
  expires_at   timestamptz not null default now() + interval '14 days',
  accepted_at  timestamptz,
  created_at   timestamptz not null default now()
);

create table public.researcher_archives (
  id             uuid primary key default gen_random_uuid(),
  researcher_id  uuid not null references public.profiles (user_id),
  code           text not null unique check (code ~ '^[A-Z0-9]{2,12}$'),   -- e.g. JDOE; immutable
  name           text not null,                                           -- e.g. "Jane Doe Archive"
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  bio            text not null default '',
  download_rule  public.download_rule not null default 'ask',
  quota_gb       numeric(12, 2) not null default 50 check (quota_gb >= 0),
  used_gb        numeric(14, 4) not null default 0 check (used_gb >= 0),
  created_at     timestamptz not null default now()
);

-- Per-archive Ark ID counter. Only ever increments, so IDs are never reused.
create table public.ark_sequences (
  archive_id  uuid primary key references public.researcher_archives (id),
  last_seq    integer not null default 0 check (last_seq >= 0)
);

-- ---------------------------------------------------------------------------
-- Ingest
-- ---------------------------------------------------------------------------
create table public.uploads (
  id          uuid primary key default gen_random_uuid(),
  archive_id  uuid not null references public.researcher_archives (id),
  started_by  uuid not null default auth.uid() references public.profiles (user_id),
  root_name   text not null,
  file_count  integer not null default 0 check (file_count >= 0),
  byte_count  bigint not null default 0 check (byte_count >= 0),
  status      public.upload_status not null default 'pending',
  manifest    jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);

-- The uploaded tree, kept exactly as uploaded.
-- `display_path` and `name` hold the original names byte-for-byte; `path` is an ltree of
-- safe labels (ltree cannot hold arbitrary names) used for ancestor/descendant queries.
create table public.folders (
  id            uuid primary key default gen_random_uuid(),
  archive_id    uuid not null references public.researcher_archives (id),
  parent_id     uuid references public.folders (id),
  name          text not null,
  path          extensions.ltree not null,
  display_path  text not null,
  created_at    timestamptz not null default now(),
  unique (archive_id, display_path)
);
create index folders_path_gist on public.folders using gist (path);

-- Content-addressed storage: one blob per unique file. Never readable by app roles.
create table public.blobs (
  sha256       text primary key check (sha256 ~ '^[0-9a-f]{64}$'),
  r2_key       text,
  b2_key       text,
  wrapped_dek  bytea,          -- DEK wrapped with the KEK; the KEK is never in the DB
  size         bigint not null check (size >= 0),
  first_seen   timestamptz not null default now()
);

create table public.records (
  id                      uuid primary key default gen_random_uuid(),
  ark_id                  text not null unique check (ark_id ~ '^DA-[A-Z0-9]{2,12}-[0-9]{6,}$'),
  archive_id              uuid not null references public.researcher_archives (id),
  folder_id               uuid references public.folders (id),
  original_filename       text not null,
  original_relpath        text not null,
  sha256                  text not null references public.blobs (sha256),
  size_bytes              bigint not null check (size_bytes >= 0),
  mime_detected           text,
  ext                     text,
  kind                    text,
  title                   text,
  description             text,
  record_date             date,
  record_date_precision   public.date_precision not null default 'unknown',
  record_date_source      text,
  record_date_confidence  real check (record_date_confidence is null or record_date_confidence between 0 and 1),
  language                text,
  page_count              integer,
  duration_s              numeric(12, 3),
  width                   integer,
  height                  integer,
  visibility              public.record_visibility not null default 'members',
  hidden_reason           text,
  created_at              timestamptz not null default now(),
  constraint records_hidden_needs_reason check (visibility = 'members' or hidden_reason is not null)
);
create index records_archive_idx on public.records (archive_id);
create index records_folder_idx on public.records (folder_id);
create index records_sha_idx on public.records (sha256);
create index records_filename_trgm on public.records using gin (original_filename extensions.gin_trgm_ops);

create table public.record_text (
  record_id  uuid not null references public.records (id),
  source     public.text_source not null,
  body       text not null default '',
  tsv        tsvector generated always as (to_tsvector('simple', body)) stored,
  embedding  extensions.vector(1024),
  primary key (record_id, source)
);
create index record_text_tsv on public.record_text using gin (tsv);

create table public.record_metadata (
  record_id  uuid primary key references public.records (id),
  raw        jsonb not null default '{}'::jsonb    -- EXIF, XMP, ID3, PDF info
);

create table public.derivatives (
  record_id   uuid not null references public.records (id),
  kind        public.derivative_kind not null,
  r2_key      text not null,
  created_at  timestamptz not null default now(),
  primary key (record_id, kind)
);

-- ---------------------------------------------------------------------------
-- Classification (SPEC §5)
-- ---------------------------------------------------------------------------
create table public.taxonomy_terms (
  id          uuid primary key default gen_random_uuid(),
  facet       text not null check (facet in ('record_type', 'subject', 'provenance', 'sensitivity')),
  slug        text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label       text not null,
  parent_id   uuid references public.taxonomy_terms (id),
  scope_note  text,
  unique (facet, slug)
);

create table public.record_terms (
  record_id    uuid not null references public.records (id),
  term_id      uuid not null references public.taxonomy_terms (id),
  confidence   real check (confidence is null or confidence between 0 and 1),
  assigned_by  text not null check (assigned_by = 'osi' or assigned_by ~ '^user:[0-9a-f-]{36}$'),
  status       public.review_status not null default 'suggested',
  primary key (record_id, term_id)
);

create table public.entities (
  id            uuid primary key default gen_random_uuid(),
  type          public.entity_type not null,
  name          text not null,
  aliases       text[] not null default '{}',
  geo           jsonb,               -- {lat, lon, source}
  wikidata_qid  text check (wikidata_qid is null or wikidata_qid ~ '^Q[0-9]+$')
);
create index entities_name_trgm on public.entities using gin (name extensions.gin_trgm_ops);

create table public.record_entities (
  record_id   uuid not null references public.records (id),
  entity_id   uuid not null references public.entities (id),
  role        text not null default 'mentioned',
  confidence  real check (confidence is null or confidence between 0 and 1),
  status      public.review_status not null default 'suggested',
  primary key (record_id, entity_id, role)
);

create table public.duplicate_clusters (
  cluster_id  uuid not null,
  record_id   uuid not null references public.records (id),
  method      public.duplicate_method not null,
  distance    real not null default 0,
  primary key (cluster_id, record_id)
);

-- ---------------------------------------------------------------------------
-- Collections and requests
-- ---------------------------------------------------------------------------
create table public.collections (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title          text not null,
  curator_id     uuid not null default auth.uid() references public.profiles (user_id),
  description    text not null default '',
  is_historical  boolean not null default false,
  published      boolean not null default false,
  created_at     timestamptz not null default now()
);

create table public.collection_items (
  collection_id  uuid not null references public.collections (id),
  record_id      uuid not null references public.records (id),
  position       integer not null default 0,
  note           text,
  removed_at     timestamptz,       -- soft removal; rows are never deleted
  primary key (collection_id, record_id)
);

create table public.download_requests (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null default auth.uid() references public.profiles (user_id),
  record_ids       uuid[] not null check (cardinality(record_ids) between 1 and 500),
  purpose          text not null check (char_length(purpose) between 10 and 4000),
  status           public.request_status not null default 'pending',
  decided_by       uuid references public.profiles (user_id),
  decided_at       timestamptz,
  link_expires_at  timestamptz,
  created_at       timestamptz not null default now()
);

create table public.takedown_requests (
  id          uuid primary key default gen_random_uuid(),
  type        public.takedown_type not null,
  record_ids  uuid[] not null default '{}',
  requester   jsonb not null,           -- {name, email, organisation, ...}
  body        text not null,
  status      public.takedown_status not null default 'received',
  decided_by  uuid references public.profiles (user_id),
  resolution  text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Logs and proofs (hash-chained; insert only through SECURITY DEFINER functions)
-- ---------------------------------------------------------------------------
create table public.access_log (
  id         bigserial primary key,
  at         timestamptz not null,
  user_id    uuid references auth.users (id),
  record_id  uuid references public.records (id),
  action     public.access_action not null,
  ip         inet,
  ua         text,
  meta       jsonb not null default '{}'::jsonb,
  prev_hash  bytea not null check (octet_length(prev_hash) = 32),
  row_hash   bytea not null unique check (octet_length(row_hash) = 32)
);
create index access_log_user_idx on public.access_log (user_id, id);
create index access_log_record_idx on public.access_log (record_id, id);

create table public.audit_log (
  id            bigserial primary key,
  at            timestamptz not null,
  actor_id      uuid references auth.users (id),
  action        text not null,
  target_table  text,
  target_id     text,
  reason        text,
  meta          jsonb not null default '{}'::jsonb,
  prev_hash     bytea not null check (octet_length(prev_hash) = 32),
  row_hash      bytea not null unique check (octet_length(row_hash) = 32)
);

create table public.anchors (
  id             uuid primary key default gen_random_uuid(),
  day            date not null,
  merkle_root    bytea not null check (octet_length(merkle_root) = 32),
  scope          public.anchor_scope not null,
  ots_proof      bytea,
  bitcoin_block  integer,
  confirmed_at   timestamptz,
  created_at     timestamptz not null default now(),
  unique (day, scope)
);

create table public.keyholders (
  user_id               uuid primary key references public.profiles (user_id),
  age_recipient_pubkey  text not null,
  b2_readonly_key_id    text,
  appointed_at          timestamptz not null default now(),
  retired_at            timestamptz
);
