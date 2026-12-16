-- Role behaviour under RLS (SPEC §2), hash-chained logs (SPEC §3), Ark IDs (SPEC §3).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(71);

-- ---------------------------------------------------------------------------
-- Helpers: impersonate a Supabase session. `methods` become the JWT amr claim.
-- ---------------------------------------------------------------------------
create function pg_temp.as_user(uid uuid, methods text[] default array['password']) returns void
language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'role', 'authenticated',
    'aal', case when methods && array['totp', 'webauthn'] then 'aal2' else 'aal1' end,
    'amr', (select coalesce(json_agg(json_build_object('method', m, 'timestamp', 1765500000)), '[]'::json) from unnest(methods) m)
  )::text, true);
  set local role authenticated;
end $$;

create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
end $$;

create function pg_temp.as_service() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
end $$;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- This file tests the KYC-required configuration (SPEC §2). 03_* covers KYC off.
update public.ark_settings set kyc_required = true;

-- ---------------------------------------------------------------------------
-- Fixtures (as the migration owner, i.e. a direct server session)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'pending@test.local',    '{"display_name":"Pending"}'),
  ('00000000-0000-0000-0000-00000000000b', 'member@test.local',     '{"display_name":"Member"}'),
  ('00000000-0000-0000-0000-00000000000c', 'researcher@test.local', '{"display_name":"Jane Doe"}'),
  ('00000000-0000-0000-0000-00000000000d', 'curator@test.local',    '{}'),
  ('00000000-0000-0000-0000-00000000000e', 'admin@test.local',      '{}'),
  ('00000000-0000-0000-0000-00000000000f', 'keyholder@test.local',  '{}'),
  ('00000000-0000-0000-0000-000000000010', 'suspended@test.local',  '{}'),
  ('00000000-0000-0000-0000-000000000011', 'member2@test.local',    '{}');

select is((select count(*)::int from public.profiles where user_id::text like '00000000-0000-0000-0000-0000000000%'), 8,
  'a profile is created for every new auth user');
select is((select display_name from public.profiles where user_id = '00000000-0000-0000-0000-00000000000c'), 'Jane Doe',
  'display name comes from sign-up metadata');
select is((select role::text || '/' || kyc_status::text from public.profiles where user_id = '00000000-0000-0000-0000-00000000000a'),
  'member/not_started', 'new users start as unverified members');

update public.profiles set kyc_status = 'approved', kyc_verified_at = now()
 where user_id in ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c',
                   '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000e',
                   '00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-000000000010',
                   '00000000-0000-0000-0000-000000000011');
update public.profiles set role = 'researcher' where user_id = '00000000-0000-0000-0000-00000000000c';
update public.profiles set role = 'curator'    where user_id = '00000000-0000-0000-0000-00000000000d';
update public.profiles set role = 'admin'      where user_id = '00000000-0000-0000-0000-00000000000e';
update public.profiles set role = 'keyholder'  where user_id = '00000000-0000-0000-0000-00000000000f';
update public.profiles set status = 'suspended' where user_id = '00000000-0000-0000-0000-000000000010';

insert into public.researcher_archives (id, researcher_id, code, name, slug)
values ('aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'JDOE', 'Jane Doe Archive', 'jane-doe'),
       ('aaaaaaaa-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000c', 'ABC', 'ABC Archive', 'abc');
insert into public.folders (id, archive_id, name, path, display_path)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'FOIA 1977', 'n0', 'FOIA 1977');
insert into public.blobs (sha256, size) values
  (repeat('a', 64), 10), (repeat('b', 64), 20), (repeat('c', 64), 30), (repeat('d', 64), 40);
insert into public.records (id, ark_id, archive_id, folder_id, original_filename, original_relpath, sha256, size_bytes, visibility, hidden_reason)
values
  ('cccccccc-0000-0000-0000-000000000001', 'ignored', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
   'memo 1977-03-14.pdf', 'FOIA 1977/memo 1977-03-14.pdf', repeat('a', 64), 10, 'members', null),
  ('cccccccc-0000-0000-0000-000000000002', 'ignored', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
   'letter.pdf', 'FOIA 1977/letter.pdf', repeat('b', 64), 20, 'restricted', 'restricted by researcher'),
  ('cccccccc-0000-0000-0000-000000000003', 'ignored', 'aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
   'photo.jpg', 'FOIA 1977/photo.jpg', repeat('c', 64), 30, 'hidden', 'privacy takedown TD-1');
insert into public.records (id, ark_id, archive_id, original_filename, original_relpath, sha256, size_bytes)
values ('cccccccc-0000-0000-0000-000000000004', 'ignored', 'aaaaaaaa-0000-0000-0000-000000000002', 'x.txt', 'x.txt', repeat('d', 64), 40);
insert into public.collections (slug, title, curator_id, published, is_historical) values
  ('roswell-1947', 'Roswell 1947', '00000000-0000-0000-0000-00000000000d', true, true),
  ('draft', 'Draft collection', '00000000-0000-0000-0000-00000000000d', false, false);

-- ---------------------------------------------------------------------------
-- Ark IDs
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select ark_id from public.records order by ark_id $$,
  $$ values ('DA-ABC-000001'), ('DA-JDOE-000001'), ('DA-JDOE-000002'), ('DA-JDOE-000003') $$,
  'Ark IDs are assigned per archive in commit order, ignoring any client-supplied value');
select throws_ok($$ update public.records set ark_id = 'DA-JDOE-000099' where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  '42501', null, 'an Ark ID can never change');
select throws_ok($$ update public.records set original_filename = 'renamed.pdf' where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  '42501', null, 'original filename (provenance) is immutable');
select lives_ok($$ update public.records set title = 'Renamed title' where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  'renaming the title keeps the Ark ID');
select is((select ark_id from public.records where id = 'cccccccc-0000-0000-0000-000000000001'), 'DA-JDOE-000001',
  'Ark ID survives a rename');
select throws_ok($$ update public.researcher_archives set code = 'JD' where code = 'JDOE' $$, '42501', null,
  'archive code is immutable');
select is((select count(*)::int from public.audit_log where action = 'record.commit'), 4,
  'every committed record is written to audit_log');

-- ---------------------------------------------------------------------------
-- Visitors (anon)
-- ---------------------------------------------------------------------------
select pg_temp.as_anon();
select throws_ok($$ select * from public.records $$, '42501', null, 'visitors cannot read records');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'visitors cannot read profiles');
select results_eq($$ select slug from public.collections order by slug $$, $$ values ('roswell-1947') $$,
  'visitors see published collection metadata only');
select is((select records_preserved from public.public_stats()), 3::bigint, 'public counters exclude hidden records');
select lives_ok($$ insert into public.takedown_requests (type, record_ids, requester, body)
                   values ('dmca', '{}', '{"name":"Rights Holder"}', 'notice') $$, 'anyone can file a takedown request');
select throws_ok($$ select * from public.takedown_requests $$, '42501', null, 'visitors cannot read takedown requests');

-- ---------------------------------------------------------------------------
-- Unverified user (KYC not passed)
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.records), 0, 'unverified users see no records');
select is((select count(*)::int from public.researcher_archives), 0, 'unverified users see no archives');
select is((select count(*)::int from public.profiles), 1, 'unverified users see only their own profile');
select throws_ok($$ insert into public.applications (public_name, material_description, rights_statement)
                    values ('Pending Person', 'boxes', 'mine') $$, '42501', null, 'unverified users cannot apply as researchers');
select throws_ok($$ select public.log_access('view', 'cccccccc-0000-0000-0000-000000000001') $$, '42501', null,
  'unverified users cannot log reads');

-- ---------------------------------------------------------------------------
-- Member
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select results_eq($$ select ark_id from public.records order by ark_id $$, $$ values ('DA-ABC-000001'), ('DA-JDOE-000001') $$,
  'members see members-visible records only (not restricted or hidden)');
select is((select count(*)::int from public.profiles), 1, 'members see only their own profile');
select throws_ok($$ select * from public.blobs $$, '42501', null, 'members cannot read blobs');
select is((select count(*)::int from public.derivatives), 0, 'members see no derivative storage keys');
select throws_ok($$ update public.profiles set role = 'keyholder' where user_id = auth.uid() $$, '42501', null,
  'members cannot raise their own role');
select throws_ok($$ update public.profiles set kyc_status = 'approved' where user_id = auth.uid() $$, '42501', null,
  'members cannot edit their own KYC status');
select lives_ok($$ update public.profiles set display_name = 'Renamed Member' where user_id = auth.uid() $$,
  'members can change their display name');
select throws_ok($$ insert into public.records (archive_id, original_filename, original_relpath, sha256, size_bytes, ark_id)
                    values ('aaaaaaaa-0000-0000-0000-000000000001', 'x', 'x', repeat('a', 64), 1, 'x') $$, '42501', null,
  'members cannot create records');
select throws_ok($$ insert into public.uploads (archive_id, root_name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'dump') $$,
  '42501', null, 'members cannot upload');
select lives_ok($$ insert into public.applications (public_name, material_description, rights_statement)
                   values ('Member Person', '40 boxes of field notes', 'I hold the rights') $$, 'members can apply to host research');
select lives_ok($$ insert into public.download_requests (record_ids, purpose)
                   values ('{cccccccc-0000-0000-0000-000000000001}', 'Doctoral thesis chapter on 1970s FOIA releases') $$,
  'members can request downloads');
with u as (update public.download_requests set status = 'approved' returning 1)
select is((select count(*)::int from u), 0, 'members cannot approve download requests (RLS filters the update)');

-- access_log via log_access()
select ok(public.log_access('view', 'cccccccc-0000-0000-0000-000000000001') > 0, 'members log a record view');
select ok(public.log_access('search', null, '{"q":"roswell"}') > 0, 'members log a search');
select throws_ok($$ select public.log_access('view', null, '{}', '00000000-0000-0000-0000-000000000011') $$, '42501', null,
  'members cannot log on behalf of someone else');
select throws_ok($$ select public.log_access('download', 'cccccccc-0000-0000-0000-000000000001') $$, '42501', null,
  'download events are logged by the server only');
select throws_ok($$ insert into public.access_log (at, action, prev_hash, row_hash)
                    values (now(), 'view', decode(repeat('00', 32), 'hex'), decode(repeat('11', 32), 'hex')) $$, '42501', null,
  'direct inserts into access_log are refused');
select throws_ok($$ update public.access_log set meta = '{}' $$, '42501', null, 'members cannot edit access_log');
select is((select count(*)::int from public.access_log where user_id = auth.uid()), 2, 'members see their own access history');
select throws_ok($$ select * from public.verify_access_log_chain() $$, '42501', null, 'members cannot run chain verification');
select throws_ok($$ select public.set_user_role('00000000-0000-0000-0000-000000000011', 'researcher', 'try') $$, '42501', null,
  'members cannot change roles');

select pg_temp.as_user('00000000-0000-0000-0000-000000000011');
select is((select count(*)::int from public.access_log), 0, 'members cannot see other members'' access history');

-- ---------------------------------------------------------------------------
-- Suspended member
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-000000000010');
select is((select count(*)::int from public.records), 0, 'suspended accounts see nothing');

-- ---------------------------------------------------------------------------
-- Researcher: strong auth required (passkey or TOTP on every session)
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', array['password']);
select throws_ok($$ insert into public.uploads (archive_id, root_name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'dump') $$,
  '42501', null, 'researchers without passkey/TOTP in this session cannot upload');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', array['password', 'totp']);
select lives_ok($$ insert into public.uploads (archive_id, root_name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'dump') $$,
  'researchers with TOTP can upload to their own archive');
select lives_ok($$ update public.researcher_archives set download_rule = 'never', bio = 'Field notes 1965-1990' where code = 'JDOE' $$,
  'researchers set their own download rule');
select throws_ok($$ update public.researcher_archives set quota_gb = 9999 where code = 'JDOE' $$, '42501', null,
  'researchers cannot raise their own quota');
select is((select count(*)::int from public.records where archive_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 3,
  'researchers see all their own records, including restricted and hidden');
select is((select count(*)::int from public.access_log where record_id = 'cccccccc-0000-0000-0000-000000000001'), 1,
  'researchers see access to their own archive');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', array['passkey']);
select lives_ok($$ insert into public.uploads (archive_id, root_name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'dump 2') $$,
  'researchers signed in with a passkey can upload');

-- ---------------------------------------------------------------------------
-- Curator / admin / keyholder: passkey required
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', array['password', 'totp']);
select is((select count(*)::int from public.records), 2, 'a curator signed in without a passkey is only a member');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', array['passkey']);
select is((select count(*)::int from public.records), 4, 'curators with a passkey see all records');
select lives_ok($$ update public.records set description = 'Memo regarding sighting' where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  'curators edit classifications');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000e', array['password']);
select throws_ok($$ select public.set_user_role('00000000-0000-0000-0000-000000000011', 'researcher', 'approved application') $$,
  '42501', null, 'an admin signed in without a passkey cannot approve researchers');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000e', array['passkey']);
select throws_ok($$ select public.set_user_role('00000000-0000-0000-0000-000000000011', 'researcher', 'approved application') $$,
  '42501', null, 'an admin with a passkey but no TOTP step-up cannot approve researchers (Task C)');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000e', array['passkey', 'totp']);
select lives_ok($$ select public.set_user_role('00000000-0000-0000-0000-000000000011', 'researcher', 'approved application RA-1') $$,
  'admins approve researchers');
select throws_ok($$ select public.set_user_role('00000000-0000-0000-0000-00000000000b', 'curator', 'promote') $$, '42501', null,
  'admins cannot appoint curators');
select throws_ok($$ select public.set_user_role('00000000-0000-0000-0000-00000000000b', 'researcher', '  ') $$, '22023', null,
  'role changes need a reason');
select is((select count(*)::int from public.profiles), 8, 'admins see all profiles');
select ok((select ok from public.verify_access_log_chain()), 'access_log chain verifies');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000f', array['webauthn', 'totp']);
select lives_ok($$ select public.set_user_role('00000000-0000-0000-0000-00000000000b', 'curator', 'appointed by ISILP board') $$,
  'keyholders appoint curators');
select throws_ok($$ select public.set_user_role('00000000-0000-0000-0000-00000000000f', 'member', 'stepping down') $$, '42501', null,
  'nobody changes their own role');

-- Every role change is in the audit log, with actor and reason.
select pg_temp.as_owner();
select results_eq(
  $$ select actor_id, reason, meta ->> 'to' from public.audit_log where action = 'role.change' and actor_id is not null order by id $$,
  $$ values ('00000000-0000-0000-0000-00000000000e'::uuid, 'approved application RA-1', 'researcher'),
            ('00000000-0000-0000-0000-00000000000f'::uuid, 'appointed by ISILP board', 'curator') $$,
  'role changes are audited with actor and reason');

-- KYC results arrive from the server only.
select pg_temp.as_service();
select lives_ok($$ select public.kyc_apply_result('00000000-0000-0000-0000-00000000000a', 'approved', 'didit-session-1', 'gb') $$,
  'the server applies a KYC decision');
select pg_temp.as_owner();
select is((select kyc_status::text || '/' || kyc_country from public.profiles where user_id = '00000000-0000-0000-0000-00000000000a'),
  'approved/GB', 'KYC decision and country stored');
select is((select count(*)::int from public.audit_log where action = 'kyc.status' and target_id = '00000000-0000-0000-0000-00000000000a'),
  1, 'KYC decisions are audited');

-- Visibility changes are audited.
update public.records set visibility = 'hidden', hidden_reason = 'DMCA TD-2' where id = 'cccccccc-0000-0000-0000-000000000004';
select is((select reason from public.audit_log where action = 'record.visibility' order by id desc limit 1), 'DMCA TD-2',
  'hiding a record is audited with its reason');

-- ---------------------------------------------------------------------------
-- Tamper evidence
-- ---------------------------------------------------------------------------
select throws_ok($$ update public.access_log set meta = '{"x":1}' $$, '42501', null, 'even the owner cannot edit access_log');
select ok((select ok from public.verify_audit_log_chain()), 'audit_log chain verifies');

alter table public.access_log disable trigger access_log_append_only;
update public.access_log set meta = '{"q":"edited"}' where action = 'search';
alter table public.access_log enable trigger access_log_append_only;
select results_eq(
  $$ select ok, first_bad_id from public.verify_access_log_chain() $$,
  $$ select false, (select id from public.access_log where action = 'search') $$,
  'chain verification pinpoints a tampered row');

select * from finish();
rollback;
