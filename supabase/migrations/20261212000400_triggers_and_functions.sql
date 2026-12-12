-- Disclosure Ark — triggers and privileged functions.

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create function app.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(new.email, ''), '@', 1)), 120)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();

create function app.profiles_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id <> old.user_id then
    raise exception 'profiles.user_id is immutable' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function app.profiles_guard();

-- Every role, KYC and status change goes to audit_log (SPEC §2), whatever path made it.
create function app.profiles_audit() returns trigger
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
  return null;
end;
$$;

create trigger profiles_audit after update on public.profiles
  for each row execute function app.profiles_audit();

-- Role changes (SPEC §2, §8):
--   admin     : member <-> researcher
--   keyholder : appoint/retire curators, admins and keyholders
create function public.set_user_role(p_user_id uuid, p_role public.app_role, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.app_role;
begin
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  select role into v_current from public.profiles where user_id = p_user_id for update;
  if not found then
    raise exception 'no such user' using errcode = 'P0002';
  end if;
  if not app.is_service() then
    if p_user_id = auth.uid() then
      raise exception 'you cannot change your own role' using errcode = '42501';
    end if;
    if p_role in ('curator', 'admin', 'keyholder') or v_current in ('curator', 'admin', 'keyholder') then
      if not app.is_keyholder() then
        raise exception 'only a keyholder can appoint or retire curators, admins and keyholders' using errcode = '42501';
      end if;
    elsif not app.is_admin() then
      raise exception 'only an admin can approve researchers' using errcode = '42501';
    end if;
  end if;
  perform set_config('app.change_reason', p_reason, true);
  update public.profiles set role = p_role where user_id = p_user_id;
end;
$$;

create function public.set_account_status(p_user_id uuid, p_status public.account_status, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  if not (app.is_service() or app.is_admin()) then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'you cannot change your own status' using errcode = '42501';
  end if;
  perform set_config('app.change_reason', p_reason, true);
  update public.profiles set status = p_status where user_id = p_user_id;
  if not found then
    raise exception 'no such user' using errcode = 'P0002';
  end if;
end;
$$;

-- Called by the Didit webhook handler (server, service key) after the signature is verified.
-- We keep the decision, the Didit session reference and the issuing country. No documents.
create function public.kyc_apply_result(
  p_user_id uuid,
  p_status public.kyc_status,
  p_ref text,
  p_country text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.is_service() then
    raise exception 'kyc_apply_result is server-only' using errcode = '42501';
  end if;
  perform set_config('app.change_reason', 'didit webhook', true);
  update public.profiles
     set kyc_status = p_status,
         kyc_ref = p_ref,
         kyc_country = coalesce(upper(p_country), kyc_country),
         kyc_verified_at = case when p_status = 'approved' then now() else kyc_verified_at end
   where user_id = p_user_id;
  if not found then
    raise exception 'no such user' using errcode = 'P0002';
  end if;
end;
$$;

-- Marks the caller's KYC as started (before redirecting to the Didit hosted flow).
create function public.kyc_mark_pending(p_ref text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.profiles
     set kyc_status = 'pending', kyc_ref = p_ref
   where user_id = auth.uid() and kyc_status in ('not_started', 'declined');
end;
$$;

-- ---------------------------------------------------------------------------
-- Researcher archives: code immutable; quota is keyholder-only; used_gb is worker-only.
-- ---------------------------------------------------------------------------
create function app.researcher_archives_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.code <> old.code then
    raise exception 'archive code is immutable' using errcode = '42501';
  end if;
  if new.researcher_id <> old.researcher_id and not app.is_service() then
    raise exception 'archive owner cannot be changed here' using errcode = '42501';
  end if;
  if new.quota_gb <> old.quota_gb and not (app.is_service() or app.is_keyholder()) then
    raise exception 'quota changes are keyholder-only' using errcode = '42501';
  end if;
  if new.used_gb <> old.used_gb and not app.is_service() then
    raise exception 'used_gb is maintained by the ingest worker' using errcode = '42501';
  end if;
  if not (app.is_service() or app.is_admin())
     and (new.name <> old.name or new.slug <> old.slug) then
    raise exception 'archive name and slug are set by admins' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger researcher_archives_guard before update on public.researcher_archives
  for each row execute function app.researcher_archives_guard();

create function app.researcher_applications_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not app.is_service() then
    new.reviewer_id := auth.uid();
  end if;
  return new;
end;
$$;

create trigger researcher_applications_guard before update on public.researcher_applications
  for each row execute function app.researcher_applications_guard();

-- ---------------------------------------------------------------------------
-- Ark IDs (SPEC §3): DA-{ARCHIVECODE}-{6-digit per-archive sequence}.
-- Assigned in the same transaction that commits the record; never reused, never changed.
-- ---------------------------------------------------------------------------
create function app.assign_ark_id() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq integer;
  v_code text;
begin
  select code into v_code from public.researcher_archives where id = new.archive_id;
  if v_code is null then
    raise exception 'unknown archive %', new.archive_id;
  end if;
  insert into public.ark_sequences as s (archive_id, last_seq) values (new.archive_id, 1)
  on conflict (archive_id) do update set last_seq = s.last_seq + 1
  returning last_seq into v_seq;
  new.ark_id := 'DA-' || v_code || '-' || case when v_seq < 1000000 then lpad(v_seq::text, 6, '0') else v_seq::text end;
  return new;
end;
$$;

create trigger records_assign_ark_id before insert on public.records
  for each row execute function app.assign_ark_id();

create function app.records_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.ark_id <> old.ark_id
     or new.archive_id <> old.archive_id
     or new.sha256 <> old.sha256
     or new.size_bytes <> old.size_bytes
     or new.original_filename <> old.original_filename
     or new.original_relpath <> old.original_relpath
     or new.created_at <> old.created_at then
    raise exception 'record identity and provenance fields are immutable (ark_id %)', old.ark_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger records_guard before update on public.records
  for each row execute function app.records_guard();

create function app.records_audit() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform app.write_audit('record.commit', 'records', new.id::text, null,
      jsonb_build_object('ark_id', new.ark_id, 'sha256', new.sha256));
  elsif new.visibility is distinct from old.visibility then
    perform app.write_audit('record.visibility', 'records', new.id::text, new.hidden_reason,
      jsonb_build_object('ark_id', new.ark_id, 'from', old.visibility, 'to', new.visibility));
  end if;
  return null;
end;
$$;

create trigger records_audit after insert or update on public.records
  for each row execute function app.records_audit();

-- ---------------------------------------------------------------------------
-- Other immutability rules
-- ---------------------------------------------------------------------------
create function app.blobs_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sha256 <> old.sha256 or new.size <> old.size or new.first_seen <> old.first_seen then
    raise exception 'blob identity is immutable' using errcode = '42501';
  end if;
  return new;   -- r2_key/b2_key fill in during ingest; wrapped_dek changes on KEK rotation
end;
$$;

create trigger blobs_guard before update on public.blobs
  for each row execute function app.blobs_guard();

create function app.anchors_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.day <> old.day or new.merkle_root <> old.merkle_root or new.scope <> old.scope then
    raise exception 'anchor roots are immutable; only proof upgrades are allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger anchors_guard before update on public.anchors
  for each row execute function app.anchors_guard();

create function app.decision_stamp() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not app.is_service() then
    new.decided_by := auth.uid();
    if tg_table_name = 'download_requests' then
      new.decided_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger download_requests_stamp before update on public.download_requests
  for each row execute function app.decision_stamp();
create trigger takedown_requests_stamp before update on public.takedown_requests
  for each row execute function app.decision_stamp();

create function app.review_stamp() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not app.is_service() then
    new.assigned_by := 'user:' || auth.uid()::text;
  end if;
  return new;
end;
$$;

create trigger record_terms_stamp before update on public.record_terms
  for each row execute function app.review_stamp();

-- ---------------------------------------------------------------------------
-- Public, content-free counters for the homepage (SPEC §10).
-- ---------------------------------------------------------------------------
create function public.public_stats()
returns table (
  records_preserved bigint,
  researcher_archives bigint,
  earliest_record_year integer,
  last_anchor_at timestamptz,
  last_anchor_block integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.records where visibility <> 'hidden'),
    (select count(*) from public.researcher_archives),
    (select extract(year from min(record_date))::integer from public.records
      where record_date_precision <> 'unknown' and visibility <> 'hidden'),
    (select max(confirmed_at) from public.anchors where confirmed_at is not null),
    (select bitcoin_block from public.anchors where confirmed_at is not null order by confirmed_at desc limit 1)
$$;
