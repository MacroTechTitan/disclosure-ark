-- Disclosure Ark — role helpers (SPEC §2) and hash-chained logs (SPEC §3 access_log / audit_log).

-- ---------------------------------------------------------------------------
-- Session strength, read from the Supabase JWT.
--   passkey sign-in       -> amr method "passkey"
--   WebAuthn MFA factor   -> amr method "webauthn", aal2
--   TOTP MFA factor       -> amr method "totp",     aal2
-- ---------------------------------------------------------------------------
create function app.amr_methods() returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(x ->> 'method'), '{}'::text[])
  from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as x
$$;

-- Researcher and above: passkey or TOTP on every session (SPEC §2).
create function app.has_strong_auth() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or app.amr_methods() && array['passkey', 'webauthn', 'totp']
$$;

-- Admin, curator and keyholder: passkeys required (SPEC §12).
create function app.has_passkey_auth() returns boolean
language sql
stable
set search_path = ''
as $$ select app.amr_methods() && array['passkey', 'webauthn'] $$;

-- Reads the caller's own profile without going through RLS (avoids policy recursion).
create function app.my_profile() returns public.profiles
language sql
stable
security definer
set search_path = ''
as $$ select p.* from public.profiles p where p.user_id = auth.uid() $$;

-- Member = KYC passed and not suspended. Every role above member is also a member.
create function app.is_member() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select p.kyc_status = 'approved' and p.status = 'active' from app.my_profile() p), false)
$$;

create function app.is_researcher() returns boolean
language sql
stable
set search_path = ''
as $$
  select app.is_member() and app.has_strong_auth()
     and (select p.role = 'researcher' from app.my_profile() p)
$$;

create function app.is_curator() returns boolean
language sql
stable
set search_path = ''
as $$
  select app.is_member() and app.has_passkey_auth()
     and (select p.role in ('curator', 'admin', 'keyholder') from app.my_profile() p)
$$;

create function app.is_admin() returns boolean
language sql
stable
set search_path = ''
as $$
  select app.is_member() and app.has_passkey_auth()
     and (select p.role in ('admin', 'keyholder') from app.my_profile() p)
$$;

create function app.is_keyholder() returns boolean
language sql
stable
set search_path = ''
as $$
  select app.is_member() and app.has_passkey_auth()
     and (select p.role = 'keyholder' from app.my_profile() p)
$$;

create function app.is_service() returns boolean
language sql
stable
set search_path = ''
as $$
  -- Service key via PostgREST, or a direct DB session (migrations, worker, psql) with no JWT.
  -- Uses session_user, not current_user: inside SECURITY DEFINER functions current_user is the owner.
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or (session_user in ('postgres', 'supabase_admin')
          and coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb = '{}'::jsonb)
$$;

-- ---------------------------------------------------------------------------
-- Hash chains.  row_hash = sha256(prev_hash || canonical_json(payload))
-- The payload builders are the single definition used for both insert and verify,
-- and are mirrored in packages/core/src/hash-chain.ts.
-- ---------------------------------------------------------------------------
create function app.access_log_payload(r public.access_log) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'at', app.iso_ms(r.at),
    'user_id', r.user_id,
    'record_id', r.record_id,
    'action', r.action,
    'ip', host(r.ip),
    'ua', r.ua,
    'meta', r.meta
  )
$$;

create function app.audit_log_payload(r public.audit_log) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id,
    'at', app.iso_ms(r.at),
    'actor_id', r.actor_id,
    'action', r.action,
    'target_table', r.target_table,
    'target_id', r.target_id,
    'reason', r.reason,
    'meta', r.meta
  )
$$;

create function app.chain_hash(prev bytea, payload jsonb) returns bytea
language sql
immutable
set search_path = ''
as $$ select sha256(prev || convert_to(app.canonical_json(payload), 'UTF8')) $$;

-- Internal audit writer. Not executable by any app role directly.
create function app.write_audit(
  p_action text,
  p_target_table text default null,
  p_target_id text default null,
  p_reason text default null,
  p_meta jsonb default '{}'::jsonb
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.audit_log;
begin
  perform pg_advisory_xact_lock(hashtext('public.audit_log'));
  r.id := nextval('public.audit_log_id_seq');
  r.at := date_trunc('milliseconds', clock_timestamp());
  r.actor_id := auth.uid();
  r.action := p_action;
  r.target_table := p_target_table;
  r.target_id := p_target_id;
  r.reason := p_reason;
  r.meta := coalesce(p_meta, '{}'::jsonb);
  select a.row_hash into r.prev_hash from public.audit_log a order by a.id desc limit 1;
  r.prev_hash := coalesce(r.prev_hash, app.chain_genesis());
  r.row_hash := app.chain_hash(r.prev_hash, app.audit_log_payload(r));
  insert into public.audit_log select r.*;
  return r.id;
end;
$$;
revoke all on function app.write_audit(text, text, text, text, jsonb) from public;

-- Server-side audit entry point (Next.js route handlers acting with the service key).
create function public.log_audit(
  p_action text,
  p_target_table text default null,
  p_target_id text default null,
  p_reason text default null,
  p_meta jsonb default '{}'::jsonb
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_service() then
    raise exception 'log_audit is server-only' using errcode = '42501';
  end if;
  return app.write_audit(p_action, p_target_table, p_target_id, p_reason, p_meta);
end;
$$;

-- The only way to write access_log (SPEC §3).
-- Members may log their own reading actions; download/export/lifeboat/admin come from the server.
create function public.log_access(
  p_action public.access_action,
  p_record_id uuid default null,
  p_meta jsonb default '{}'::jsonb,
  p_user_id uuid default null
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.access_log;
begin
  if app.is_service() then
    r.user_id := p_user_id;
  else
    r.user_id := auth.uid();
    if r.user_id is null then
      raise exception 'not signed in' using errcode = '42501';
    end if;
    if p_user_id is not null and p_user_id <> r.user_id then
      raise exception 'cannot log access on behalf of another user' using errcode = '42501';
    end if;
    if p_action not in ('view', 'preview', 'search', 'cite') then
      raise exception 'action % is logged by the server only', p_action using errcode = '42501';
    end if;
    if not app.is_member() then
      raise exception 'members only' using errcode = '42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.access_log'));
  r.id := nextval('public.access_log_id_seq');
  r.at := date_trunc('milliseconds', clock_timestamp());
  r.record_id := p_record_id;
  r.action := p_action;
  r.ip := app.request_ip();
  r.ua := app.request_ua();
  r.meta := coalesce(p_meta, '{}'::jsonb);
  select a.row_hash into r.prev_hash from public.access_log a order by a.id desc limit 1;
  r.prev_hash := coalesce(r.prev_hash, app.chain_genesis());
  r.row_hash := app.chain_hash(r.prev_hash, app.access_log_payload(r));
  insert into public.access_log select r.*;
  return r.id;
end;
$$;

-- "Verify chain" (SPEC §8 Logs). Returns ok=false and the first broken id if anything was altered.
create function public.verify_access_log_chain()
returns table (ok boolean, rows_checked bigint, first_bad_id bigint, head_hash text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.access_log;
  prev bytea := app.chain_genesis();
  n bigint := 0;
begin
  if not (app.is_service() or app.is_admin()) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  for r in select * from public.access_log order by id loop
    n := n + 1;
    if r.prev_hash <> prev or r.row_hash <> app.chain_hash(r.prev_hash, app.access_log_payload(r)) then
      return query select false, n, r.id, encode(prev, 'hex');
      return;
    end if;
    prev := r.row_hash;
  end loop;
  return query select true, n, null::bigint, encode(prev, 'hex');
end;
$$;

create function public.verify_audit_log_chain()
returns table (ok boolean, rows_checked bigint, first_bad_id bigint, head_hash text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.audit_log;
  prev bytea := app.chain_genesis();
  n bigint := 0;
begin
  if not (app.is_service() or app.is_admin()) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  for r in select * from public.audit_log order by id loop
    n := n + 1;
    if r.prev_hash <> prev or r.row_hash <> app.chain_hash(r.prev_hash, app.audit_log_payload(r)) then
      return query select false, n, r.id, encode(prev, 'hex');
      return;
    end if;
    prev := r.row_hash;
  end loop;
  return query select true, n, null::bigint, encode(prev, 'hex');
end;
$$;
