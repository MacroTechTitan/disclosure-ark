-- Disclosure Ark — applications, invites, keyholder console (Task C, SPEC §2, §3, §8).
--
-- Additive only: two tables are renamed (no data is lost), columns are added, functions are
-- created or replaced, and privileges are narrowed. Nothing is dropped or deleted.
--
--   researcher_applications -> applications  (type: researcher_deposit | keyholder)
--   researcher_invites      -> invites       (role: researcher | member, 7-day links)
--
-- Roles (SPEC §2): visitor = signed out (anon); member, researcher, curator, admin, keyholder are
-- profiles.role. "Site admin" (profiles.site_admin) marks the Ark operator who may complete a
-- keyholder approval alone; it is set only by the one-time bootstrap script (service role).

-- ---------------------------------------------------------------------------
-- 1. Ark settings: one row. kyc_required is the KYC feature flag (off until Didit is configured).
-- ---------------------------------------------------------------------------
create table public.ark_settings (
  id            boolean primary key default true check (id),
  kyc_required  boolean not null default false,
  updated_at    timestamptz not null default now()
);
insert into public.ark_settings (id) values (true);
comment on table public.ark_settings is 'Single row. kyc_required: members must pass Didit KYC before reading. Changed only through set_kyc_required(), which is audited.';

-- ---------------------------------------------------------------------------
-- 2. Profiles: site_admin flag.
-- ---------------------------------------------------------------------------
alter table public.profiles add column site_admin boolean not null default false;

-- ---------------------------------------------------------------------------
-- 3. Role helpers.
--    Member: active, and KYC approved when KYC is required.
--    Admin and keyholder: passkey (SPEC §12) AND a TOTP step-up in the same session (Task C).
-- ---------------------------------------------------------------------------
create function app.kyc_required() returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select coalesce((select s.kyc_required from public.ark_settings s where s.id), true) $$;

create or replace function app.is_member() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select p.status = 'active' and (p.kyc_status = 'approved' or not app.kyc_required())
    from app.my_profile() p
  ), false)
$$;

create function app.has_totp_auth() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' and app.amr_methods() && array['totp']
$$;

create or replace function app.is_admin() returns boolean
language sql
stable
set search_path = ''
as $$
  select app.is_member() and app.has_passkey_auth() and app.has_totp_auth()
     and (select p.role in ('admin', 'keyholder') from app.my_profile() p)
$$;

create or replace function app.is_keyholder() returns boolean
language sql
stable
set search_path = ''
as $$
  select app.is_member() and app.has_passkey_auth() and app.has_totp_auth()
     and (select p.role = 'keyholder' from app.my_profile() p)
$$;

create function app.is_site_admin() returns boolean
language sql
stable
set search_path = ''
as $$ select app.is_keyholder() and coalesce((select p.site_admin from app.my_profile() p), false) $$;

-- Every change to role, KYC, status or site_admin is audited (replaces the 000400 version).
create or replace function app.profiles_audit() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(current_setting('app.change_reason', true), '');
begin
  if new.role is distinct from old.role then
    perform app.write_audit('role.change', 'profiles', new.user_id::text, v_reason,
      jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  if new.kyc_status is distinct from old.kyc_status then
    perform app.write_audit('kyc.status', 'profiles', new.user_id::text, v_reason,
      jsonb_build_object('from', old.kyc_status, 'to', new.kyc_status, 'kyc_ref', new.kyc_ref));
  end if;
  if new.status is distinct from old.status then
    perform app.write_audit('account.status', 'profiles', new.user_id::text, v_reason,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if new.site_admin is distinct from old.site_admin then
    perform app.write_audit('site_admin.change', 'profiles', new.user_id::text, v_reason,
      jsonb_build_object('from', old.site_admin, 'to', new.site_admin));
  end if;
  return null;
end;
$$;

-- site_admin changes only through the service role (bootstrap).
create or replace function app.profiles_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id <> old.user_id then
    raise exception 'profiles.user_id is immutable' using errcode = '42501';
  end if;
  if new.site_admin is distinct from old.site_admin and not app.is_service() then
    raise exception 'site_admin is set by the bootstrap script only' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Applications (renamed from researcher_applications).
-- ---------------------------------------------------------------------------
create type public.application_type as enum ('researcher_deposit', 'keyholder');

alter table public.researcher_applications rename to applications;
alter trigger researcher_applications_guard on public.applications rename to applications_guard;
alter trigger no_delete_researcher_applications on public.applications rename to no_delete_applications;
alter trigger no_truncate_researcher_applications on public.applications rename to no_truncate_applications;
alter table public.applications
  add column type        public.application_type not null default 'researcher_deposit',
  add column subject     text check (subject is null or char_length(subject) <= 500),
  add column years       text check (years is null or char_length(years) <= 120),
  add column details     jsonb not null default '{}'::jsonb,
  add column updated_at  timestamptz not null default now();
alter table public.applications alter column material_description drop not null;
alter table public.applications alter column rights_statement drop not null;
alter table public.applications add constraint applications_fields_by_type check (
  type = 'keyholder'
  or (material_description is not null and rights_statement is not null)
);
alter table public.applications add constraint applications_text_limits check (
  char_length(coalesce(material_description, '')) <= 10000
  and char_length(coalesce(rights_statement, '')) <= 5000
  and char_length(coalesce(field, '')) <= 200
  and char_length(coalesce(decision_note, '')) <= 5000
  and char_length(details::text) <= 20000
);
create index applications_status_idx on public.applications (status, created_at);

-- One row per keyholder approval of a keyholder application. Append-only.
create table public.application_approvals (
  application_id  uuid not null references public.applications (id),
  approver_id     uuid not null references public.profiles (user_id),
  note            text not null check (char_length(note) between 1 and 5000),
  created_at      timestamptz not null default now(),
  primary key (application_id, approver_id)
);

-- Members submit; nobody updates an application directly any more (review_application does).
revoke update on public.applications from authenticated;
grant insert (type, subject, years, details) on public.applications to authenticated;
-- The 000500 policy applications_review stays; with no UPDATE grant it no longer applies.
-- Applicants may submit one open application of each type at a time.
create unique index applications_one_open_per_type on public.applications (user_id, type)
  where status in ('submitted', 'info_requested');

-- Applicant may answer an info request: back to 'submitted' with updated text.
create function public.resubmit_application(
  p_id uuid,
  p_material_description text default null,
  p_details jsonb default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.applications;
begin
  select * into a from public.applications where id = p_id for update;
  if not found or a.user_id <> auth.uid() then
    raise exception 'no such application' using errcode = 'P0002';
  end if;
  if a.status <> 'info_requested' then
    raise exception 'this application is not waiting for more information' using errcode = '22023';
  end if;
  update public.applications
     set status = 'submitted',
         material_description = coalesce(p_material_description, material_description),
         details = coalesce(details || p_details, details),
         updated_at = now()
   where id = p_id;
  perform app.write_audit('application.resubmitted', 'applications', p_id::text, null,
    jsonb_build_object('type', a.type));
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Researcher archive creation (used by approvals and researcher invites).
-- ---------------------------------------------------------------------------
create function app.create_researcher_archive(
  p_user_id uuid,
  p_code text,
  p_name text,
  p_quota_gb numeric
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_role public.app_role;
begin
  if v_code !~ '^[A-Z0-9]{2,12}$' then
    raise exception 'archive code must be 2-12 letters or digits' using errcode = '22023';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'archive name is required' using errcode = '22023';
  end if;
  select role into v_role from public.profiles where user_id = p_user_id for update;
  if v_role not in ('member', 'researcher') then
    raise exception 'only members can become researchers (current role: %)', v_role using errcode = '22023';
  end if;
  insert into public.researcher_archives (researcher_id, code, name, slug, quota_gb)
  values (p_user_id, v_code, trim(p_name), lower(v_code), coalesce(p_quota_gb, 50))
  returning id into v_id;
  if v_role = 'member' then
    update public.profiles set role = 'researcher' where user_id = p_user_id;
  end if;
  perform app.write_audit('archive.create', 'researcher_archives', v_id::text,
    nullif(current_setting('app.change_reason', true), ''),
    jsonb_build_object('code', v_code, 'researcher_id', p_user_id, 'quota_gb', coalesce(p_quota_gb, 50)));
  return v_id;
end;
$$;
revoke all on function app.create_researcher_archive(uuid, text, text, numeric) from public;

-- ---------------------------------------------------------------------------
-- 6. Review (console). Keyholder only. Every decision is audited with a reason.
--    researcher_deposit + approve: creates the Researcher Archive and grants upload rights.
--    keyholder + approve: records this keyholder's approval; the role is granted after two
--    keyholders approve, or one site admin.
-- ---------------------------------------------------------------------------
create function public.review_application(
  p_id uuid,
  p_decision public.application_status,
  p_reason text,
  p_archive_code text default null,
  p_archive_name text default null,
  p_quota_gb numeric default null
) returns public.application_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.applications;
  v_approvals int;
  v_applicant_role public.app_role;
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  select * into a from public.applications where id = p_id for update;
  if not found then
    raise exception 'no such application' using errcode = 'P0002';
  end if;
  if a.user_id = auth.uid() then
    raise exception 'you cannot review your own application' using errcode = '42501';
  end if;
  if a.status not in ('submitted', 'info_requested') then
    raise exception 'application is already %', a.status using errcode = '22023';
  end if;
  perform set_config('app.change_reason', p_reason, true);

  if p_decision in ('declined', 'info_requested') then
    update public.applications
       set status = p_decision, decision_note = p_reason, reviewer_id = auth.uid(), updated_at = now()
     where id = p_id;
    perform app.write_audit('application.' || p_decision::text, 'applications', p_id::text, p_reason,
      jsonb_build_object('type', a.type, 'applicant', a.user_id));
    return p_decision;
  end if;

  if p_decision <> 'approved' then
    raise exception 'decision must be approved, declined or info_requested' using errcode = '22023';
  end if;

  if a.type = 'researcher_deposit' then
    perform app.create_researcher_archive(a.user_id, p_archive_code,
      coalesce(nullif(trim(p_archive_name), ''), a.public_name || ' Archive'), p_quota_gb);
    update public.applications
       set status = 'approved', decision_note = p_reason, reviewer_id = auth.uid(), updated_at = now()
     where id = p_id;
    perform app.write_audit('application.approved', 'applications', p_id::text, p_reason,
      jsonb_build_object('type', a.type, 'applicant', a.user_id, 'archive_code', upper(trim(p_archive_code))));
    return 'approved';
  end if;

  -- Keyholder application.
  insert into public.application_approvals (application_id, approver_id, note)
  values (p_id, auth.uid(), p_reason)
  on conflict do nothing;
  if not found then
    raise exception 'you have already approved this application' using errcode = '22023';
  end if;
  perform app.write_audit('application.approval_recorded', 'applications', p_id::text, p_reason,
    jsonb_build_object('type', a.type, 'applicant', a.user_id));

  select count(*) into v_approvals
    from public.application_approvals x
    join public.profiles p on p.user_id = x.approver_id
   where x.application_id = p_id and p.role = 'keyholder';

  if v_approvals >= 2 or app.is_site_admin() then
    select role into v_applicant_role from public.profiles where user_id = a.user_id for update;
    update public.profiles set role = 'keyholder' where user_id = a.user_id;
    insert into public.keyholders (user_id, age_recipient_pubkey)
    values (a.user_id, 'pending')
    on conflict (user_id) do update set retired_at = null;
    update public.applications
       set status = 'approved', decision_note = p_reason, reviewer_id = auth.uid(), updated_at = now()
     where id = p_id;
    perform app.write_audit('application.approved', 'applications', p_id::text, p_reason,
      jsonb_build_object('type', a.type, 'applicant', a.user_id, 'approvals', v_approvals,
                         'by_site_admin', app.is_site_admin(), 'previous_role', v_applicant_role));
    return 'approved';
  end if;

  -- Waiting for a second keyholder.
  update public.applications set updated_at = now() where id = p_id;
  return a.status;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Invites (renamed from researcher_invites). Token made in the database; only its
--    SHA-256 is stored. Links expire after 7 days. Keyholder only.
-- ---------------------------------------------------------------------------
alter table public.researcher_invites rename to invites;
alter trigger no_delete_researcher_invites on public.invites rename to no_delete_invites;
alter trigger no_truncate_researcher_invites on public.invites rename to no_truncate_invites;
alter table public.invites
  add column role          public.app_role not null default 'researcher',
  add column archive_code  text check (archive_code is null or archive_code ~ '^[A-Z0-9]{2,12}$'),
  add column archive_name  text check (archive_name is null or char_length(archive_name) <= 160),
  add column note          text check (note is null or char_length(note) <= 2000),
  add column accepted_by   uuid references public.profiles (user_id),
  add column revoked_at    timestamptz,
  add column revoked_by    uuid references public.profiles (user_id);
alter table public.invites alter column expires_at set default now() + interval '7 days';
alter table public.invites add constraint invites_role_check check (role in ('member', 'researcher'));
alter table public.invites add constraint invites_researcher_needs_archive check (
  role <> 'researcher' or (archive_code is not null and archive_name is not null)
);
revoke insert on public.invites from authenticated;   -- create_invite() only
create index invites_email_idx on public.invites (lower(email));

create function public.create_invite(
  p_email text,
  p_role public.app_role,
  p_reason text,
  p_archive_code text default null,
  p_archive_name text default null
) returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_id uuid;
  v_exp timestamptz;
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  if p_role not in ('member', 'researcher') then
    raise exception 'invites are for readers (member) or researchers' using errcode = '22023';
  end if;
  insert into public.invites (email, invited_by, token_hash, role, archive_code, archive_name, note)
  values (lower(trim(p_email)), auth.uid(), encode(extensions.digest(v_token, 'sha256'), 'hex'), p_role,
          case when p_role = 'researcher' then upper(trim(p_archive_code)) end,
          case when p_role = 'researcher' then trim(p_archive_name) end,
          p_reason)
  returning id, invites.expires_at into v_id, v_exp;
  perform app.write_audit('invite.create', 'invites', v_id::text, p_reason,
    jsonb_build_object('email', lower(trim(p_email)), 'role', p_role, 'expires_at', app.iso_ms(v_exp)));
  return query select v_id, v_token, v_exp;
end;
$$;

create function public.revoke_invite(p_id uuid, p_reason text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  update public.invites set revoked_at = now(), revoked_by = auth.uid()
   where id = p_id and revoked_at is null and accepted_at is null;
  if not found then
    raise exception 'invite not found, already used or already revoked' using errcode = 'P0002';
  end if;
  perform app.write_audit('invite.revoke', 'invites', p_id::text, p_reason, '{}'::jsonb);
end;
$$;

-- What the invite page shows before acceptance. Reveals nothing unless the token is valid.
create function public.invite_preview(p_token text)
returns table (email text, role public.app_role, archive_name text, expires_at timestamptz, state text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.email, i.role, i.archive_name, i.expires_at,
         case when i.revoked_at is not null then 'revoked'
              when i.accepted_at is not null then 'accepted'
              when i.expires_at <= now() then 'expired'
              else 'open' end
    from public.invites i
   where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

create function public.accept_invite(p_token text) returns public.app_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.invites;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into i from public.invites
   where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
   for update;
  if not found or i.revoked_at is not null then
    raise exception 'this invite link is not valid' using errcode = 'P0002';
  end if;
  if i.accepted_at is not null then
    raise exception 'this invite has already been used' using errcode = '22023';
  end if;
  if i.expires_at <= now() then
    raise exception 'this invite has expired; ask a keyholder for a new one' using errcode = '22023';
  end if;
  if lower(i.email) <> v_email then
    raise exception 'this invite was sent to a different email address' using errcode = '42501';
  end if;
  -- Invites skip the application, not KYC (SPEC §8).
  if not app.is_member() then
    raise exception 'verify your identity first, then open the invite link again' using errcode = '42501';
  end if;
  perform set_config('app.change_reason', 'invite ' || i.id::text, true);
  if i.role = 'researcher' then
    perform app.create_researcher_archive(auth.uid(), i.archive_code, i.archive_name, null);
  end if;
  update public.invites set accepted_at = now(), accepted_by = auth.uid() where id = i.id;
  perform app.write_audit('invite.accepted', 'invites', i.id::text, null,
    jsonb_build_object('role', i.role, 'archive_code', i.archive_code));
  return i.role;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Console reads. Keyholder only. Joins auth.users for email, which RLS cannot reach.
-- ---------------------------------------------------------------------------
create function public.console_stats()
returns table (pending_applications bigint, members bigint, researchers bigint, keyholders bigint,
               suspended bigint, open_invites bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  return query select
    (select count(*) from public.applications where status in ('submitted', 'info_requested')),
    (select count(*) from public.profiles where role = 'member' and status = 'active'),
    (select count(*) from public.profiles where role = 'researcher' and status = 'active'),
    (select count(*) from public.profiles where role = 'keyholder' and status = 'active'),
    (select count(*) from public.profiles where status = 'suspended'),
    (select count(*) from public.invites where accepted_at is null and revoked_at is null and expires_at > now());
end;
$$;

create function public.console_members(p_query text default null, p_limit int default 100)
returns table (user_id uuid, email text, display_name text, role public.app_role, kyc_status public.kyc_status,
               kyc_country text, status public.account_status, site_admin boolean, created_at timestamptz,
               last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := nullif(trim(coalesce(p_query, '')), '');
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  return query
    select p.user_id, u.email::text, p.display_name, p.role, p.kyc_status, p.kyc_country, p.status,
           p.site_admin, p.created_at, u.last_sign_in_at
      from public.profiles p
      join auth.users u on u.id = p.user_id
     where q is null
        or u.email ilike '%' || q || '%'
        or p.display_name ilike '%' || q || '%'
        or p.user_id::text = q
     order by p.created_at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

create function public.console_applications(p_status public.application_status default null)
returns table (id uuid, type public.application_type, user_id uuid, email text, display_name text,
               public_name text, field text, subject text, years text, material_description text,
               est_size_gb numeric, file_types text[], rights_statement text, "references" jsonb,
               details jsonb, status public.application_status, decision_note text, reviewer_id uuid,
               approvals bigint, approved_by_me boolean, created_at timestamptz, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  return query
    select a.id, a.type, a.user_id, u.email::text, p.display_name, a.public_name, a.field, a.subject, a.years,
           a.material_description, a.est_size_gb, a.file_types, a.rights_statement, a."references", a.details,
           a.status, a.decision_note, a.reviewer_id,
           (select count(*) from public.application_approvals x where x.application_id = a.id),
           exists (select 1 from public.application_approvals x where x.application_id = a.id and x.approver_id = auth.uid()),
           a.created_at, a.updated_at
      from public.applications a
      join public.profiles p on p.user_id = a.user_id
      join auth.users u on u.id = a.user_id
     where p_status is null or a.status = p_status
     order by (a.status in ('submitted', 'info_requested')) desc, a.created_at desc
     limit 500;
end;
$$;

create function public.console_invites()
returns table (id uuid, email text, role public.app_role, archive_code text, archive_name text, note text,
               invited_by_email text, created_at timestamptz, expires_at timestamptz,
               accepted_at timestamptz, revoked_at timestamptz, state text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  return query
    select i.id, i.email, i.role, i.archive_code, i.archive_name, i.note, u.email::text, i.created_at, i.expires_at,
           i.accepted_at, i.revoked_at,
           case when i.revoked_at is not null then 'revoked'
                when i.accepted_at is not null then 'accepted'
                when i.expires_at <= now() then 'expired'
                else 'open' end
      from public.invites i
      left join auth.users u on u.id = i.invited_by
     order by i.created_at desc
     limit 500;
end;
$$;

-- Access log explorer (SPEC §8 Logs). Filters: member (email or id), record (id or Ark ID), dates.
create function public.console_access_log(
  p_member text default null,
  p_record text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit int default 200
) returns table (id bigint, at timestamptz, user_id uuid, email text, record_id uuid, ark_id text,
                 action public.access_action, ip text, ua text, meta jsonb, row_hash text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m text := nullif(trim(coalesce(p_member, '')), '');
  r text := nullif(trim(coalesce(p_record, '')), '');
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  return query
    select l.id, l.at, l.user_id, u.email::text, l.record_id, rec.ark_id, l.action, host(l.ip), l.ua, l.meta,
           encode(l.row_hash, 'hex')
      from public.access_log l
      left join auth.users u on u.id = l.user_id
      left join public.records rec on rec.id = l.record_id
     where (m is null or u.email ilike '%' || m || '%' or l.user_id::text = m)
       and (r is null or rec.ark_id = upper(r) or l.record_id::text = r)
       and (p_from is null or l.at >= p_from)
       and (p_to is null or l.at < p_to)
     order by l.id desc
     limit least(greatest(coalesce(p_limit, 200), 1), 10000);
end;
$$;

create function public.console_audit_log(p_limit int default 50)
returns table (id bigint, at timestamptz, actor_id uuid, actor_email text, action text, target_table text,
               target_id text, reason text, meta jsonb, row_hash text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  return query
    select a.id, a.at, a.actor_id, u.email::text, a.action, a.target_table, a.target_id, a.reason, a.meta,
           encode(a.row_hash, 'hex')
      from public.audit_log a
      left join auth.users u on u.id = a.actor_id
     order by a.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 10000);
end;
$$;

-- Console exports and views are themselves admin access: log them (SPEC §8: every console action).
create function public.console_log_action(p_action text, p_reason text default null, p_meta jsonb default '{}'::jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_keyholder() then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  if p_action !~ '^console\.[a-z_.]{1,60}$' then
    raise exception 'console actions are named console.*' using errcode = '22023';
  end if;
  return app.write_audit(p_action, null, null, p_reason, coalesce(p_meta, '{}'::jsonb));
end;
$$;

-- KYC feature flag. Keyholder only, audited.
create function public.set_kyc_required(p_required boolean, p_reason text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (app.is_service() or app.is_keyholder()) then
    raise exception 'keyholders only' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  update public.ark_settings set kyc_required = p_required, updated_at = now() where id;
  perform app.write_audit('settings.kyc_required', 'ark_settings', 'true', p_reason,
    jsonb_build_object('to', p_required));
end;
$$;

-- Public, non-secret settings the app needs before sign-in.
create function public.public_settings() returns table (kyc_required boolean)
language sql
stable
security definer
set search_path = ''
as $$ select app.kyc_required() $$;

-- Who am I, for the app (role, flags, whether the console is open to this session).
create function public.my_access() returns table (
  is_member boolean, is_researcher boolean, is_admin boolean, is_keyholder boolean, is_site_admin boolean,
  has_passkey_session boolean, has_totp_session boolean, kyc_required boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_member(), app.is_researcher(), app.is_admin(), app.is_keyholder(), app.is_site_admin(),
         app.has_passkey_auth(), app.has_totp_auth(), app.kyc_required()
$$;

-- ---------------------------------------------------------------------------
-- 9. Bootstrap (service role only; run once from the CLI, never a web route).
-- ---------------------------------------------------------------------------
create function public.bootstrap_first_keyholder(p_email text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  if not app.is_service() then
    raise exception 'bootstrap is server-only' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where role = 'keyholder' or site_admin) then
    raise exception 'bootstrap has already run: a keyholder or site admin exists' using errcode = '42501';
  end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then
    raise exception 'no account for that email: register in the app first' using errcode = 'P0002';
  end if;
  perform set_config('app.change_reason', 'bootstrap: first admin and keyholder', true);
  update public.profiles set role = 'keyholder', site_admin = true where user_id = v_uid;
  insert into public.keyholders (user_id, age_recipient_pubkey) values (v_uid, 'pending')
  on conflict (user_id) do update set retired_at = null;
  perform app.write_audit('bootstrap.first_keyholder', 'profiles', v_uid::text,
    'bootstrap: first admin and keyholder', '{}'::jsonb);
  return v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. RLS, grants, no-delete triggers for the new tables.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['ark_settings', 'application_approvals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create trigger %I before delete on public.%I for each row execute function app.forbid_delete()', 'no_delete_' || t, t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function app.forbid_delete()', 'no_truncate_' || t, t);
    execute format('create policy owner_all on public.%I as permissive for all to postgres using (true) with check (true)', t);
    execute format('create policy service_all on public.%I as permissive for all to service_role using (true) with check (true)', t);
  end loop;
end;
$$;
create trigger application_approvals_append_only before update on public.application_approvals
  for each row execute function app.forbid_update();

grant select, insert, update on public.ark_settings, public.application_approvals to service_role;
grant select on public.ark_settings to anon, authenticated;
create policy ark_settings_read on public.ark_settings for select to anon, authenticated using (true);
grant select on public.application_approvals to authenticated;
create policy application_approvals_select on public.application_approvals for select to authenticated
  using ((select app.is_keyholder()));

-- Applications: applicants see their own; keyholders/admins see all (policy from 000500 kept).
-- Invites: keyholders read (policy from 000500 kept).

-- Function privileges. New functions get EXECUTE for PUBLIC by default, so close them first,
-- then grant exactly what each caller needs.
revoke all on function
  app.kyc_required(), app.has_totp_auth(), app.is_site_admin(),
  app.create_researcher_archive(uuid, text, text, numeric),
  public.public_settings(), public.my_access(), public.resubmit_application(uuid, text, jsonb),
  public.review_application(uuid, public.application_status, text, text, text, numeric),
  public.create_invite(text, public.app_role, text, text, text), public.revoke_invite(uuid, text),
  public.invite_preview(text), public.accept_invite(text), public.console_stats(),
  public.console_members(text, int), public.console_applications(public.application_status),
  public.console_invites(), public.console_access_log(text, text, timestamptz, timestamptz, int),
  public.console_audit_log(int), public.console_log_action(text, text, jsonb),
  public.set_kyc_required(boolean, text), public.bootstrap_first_keyholder(text)
from public, anon, authenticated, service_role;

grant execute on function app.kyc_required(), app.has_totp_auth(), app.is_site_admin() to anon, authenticated, service_role;
grant execute on function public.public_settings() to anon, authenticated, service_role;
grant execute on function public.my_access() to authenticated, service_role;
grant execute on function public.resubmit_application(uuid, text, jsonb) to authenticated;
grant execute on function public.review_application(uuid, public.application_status, text, text, text, numeric) to authenticated;
grant execute on function public.create_invite(text, public.app_role, text, text, text) to authenticated;
grant execute on function public.revoke_invite(uuid, text) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.console_stats() to authenticated;
grant execute on function public.console_members(text, int) to authenticated;
grant execute on function public.console_applications(public.application_status) to authenticated;
grant execute on function public.console_invites() to authenticated;
grant execute on function public.console_access_log(text, text, timestamptz, timestamptz, int) to authenticated;
grant execute on function public.console_audit_log(int) to authenticated;
grant execute on function public.console_log_action(text, text, jsonb) to authenticated;
grant execute on function public.set_kyc_required(boolean, text) to authenticated, service_role;
grant execute on function public.bootstrap_first_keyholder(text) to service_role;
