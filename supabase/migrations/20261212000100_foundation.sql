-- Disclosure Ark — foundation: extensions, enums, helper schema.
-- SPEC §0: nothing ever hard-deletes. SPEC §3: append-only or soft-state rows only.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists ltree with schema extensions;
create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Private helper schema. Not exposed through PostgREST (only `public` is).
create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('member', 'researcher', 'curator', 'admin', 'keyholder');
create type public.kyc_status as enum ('not_started', 'pending', 'review', 'approved', 'declined');
create type public.account_status as enum ('active', 'suspended');
create type public.application_status as enum ('submitted', 'info_requested', 'approved', 'declined');
create type public.download_rule as enum ('auto', 'ask', 'never');
create type public.upload_status as enum ('pending', 'uploading', 'ingesting', 'complete', 'failed');
create type public.record_visibility as enum ('members', 'restricted', 'hidden');
create type public.date_precision as enum ('day', 'month', 'year', 'decade', 'unknown');
create type public.text_source as enum ('text', 'ocr', 'transcript');
create type public.derivative_kind as enum ('thumb', 'preview_pdf', 'proxy_mp4', 'waveform', 'ocr_pdf');
create type public.review_status as enum ('suggested', 'confirmed', 'rejected');
create type public.entity_type as enum ('person', 'org', 'place', 'event', 'program', 'craft', 'document_series');
create type public.duplicate_method as enum ('sha256', 'phash', 'simhash');
create type public.request_status as enum ('pending', 'approved', 'declined', 'expired');
create type public.takedown_type as enum ('dmca', 'privacy', 'researcher', 'policy');
create type public.takedown_status as enum ('received', 'reviewing', 'actioned', 'rejected');
create type public.access_action as enum ('view', 'preview', 'search', 'cite', 'download', 'export', 'lifeboat', 'admin');
create type public.anchor_scope as enum ('records', 'access_log');

-- ---------------------------------------------------------------------------
-- No hard deletes, anywhere (SPEC §0). Attached to every table in a later migration.
-- This fires even for the table owner and the service role.
-- ---------------------------------------------------------------------------
create function app.forbid_delete() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Disclosure Ark never hard-deletes (%.%): hide, restrict or redact instead, with a logged reason',
    tg_table_schema, tg_table_name
    using errcode = '42501';
end;
$$;

-- Append-only tables (access_log, audit_log): no UPDATE either.
create function app.forbid_update() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%.% is append-only', tg_table_schema, tg_table_name
    using errcode = '42501';
end;
$$;

-- ---------------------------------------------------------------------------
-- Canonical JSON (used by the hash chains).
-- Objects: keys sorted by byte order (collate "C"), no whitespace.
-- Scalars: Postgres JSON text form. packages/core/src/canonical-json.ts mirrors this exactly.
-- ---------------------------------------------------------------------------
create function app.canonical_json(j jsonb) returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case jsonb_typeof(j)
    when 'object' then
      '{' || coalesce((
        select string_agg(to_jsonb(e.k)::text || ':' || app.canonical_json(e.v), ',' order by e.k collate "C")
        from jsonb_each(j) as e(k, v)
      ), '') || '}'
    when 'array' then
      '[' || coalesce((
        select string_agg(app.canonical_json(a.v), ',' order by a.ord)
        from jsonb_array_elements(j) with ordinality as a(v, ord)
      ), '') || ']'
    else j::text
  end
$$;

-- Genesis value for both hash chains: 32 zero bytes.
create function app.chain_genesis() returns bytea
language sql
immutable
set search_path = ''
as $$ select decode(repeat('00', 32), 'hex') $$;

-- Timestamps in hash payloads: UTC, millisecond precision, ISO 8601 with "Z"
-- (identical to JavaScript's Date.prototype.toISOString()).
create function app.iso_ms(t timestamptz) returns text
language sql
immutable
set search_path = ''
as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

-- Client IP as seen by PostgREST (Cloudflare first, then the left-most X-Forwarded-For).
create function app.request_ip() returns inet
language plpgsql
stable
set search_path = ''
as $$
declare
  h jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  v text;
begin
  v := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1));
  return nullif(trim(v), '')::inet;
exception when others then
  return null;
end;
$$;

create function app.request_ua() returns text
language sql
stable
set search_path = ''
as $$ select left(nullif(current_setting('request.headers', true), '')::jsonb ->> 'user-agent', 512) $$;
