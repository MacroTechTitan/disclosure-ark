-- Task C: KYC flag, applications (researcher_deposit | keyholder), invites, console, bootstrap.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(61);

-- Session helpers. `methods` become the JWT amr claim; email is the JWT email claim.
create function pg_temp.as_user(uid uuid, methods text[] default array['magiclink']) returns void
language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'role', 'authenticated',
    'email', (select email from auth.users where id = uid),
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

-- Keyholder sessions: passkey + TOTP step-up.
create function pg_temp.kh() returns text[] language sql as $$ select array['passkey', 'totp'] $$;
grant execute on function pg_temp.kh() to authenticated, service_role, anon;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'founder@test.local'),
  ('10000000-0000-0000-0000-000000000002', 'kh2@test.local'),
  ('10000000-0000-0000-0000-000000000003', 'kh3@test.local'),
  ('10000000-0000-0000-0000-000000000004', 'reader@test.local'),
  ('10000000-0000-0000-0000-000000000005', 'depositor@test.local'),
  ('10000000-0000-0000-0000-000000000006', 'guardian@test.local'),
  ('10000000-0000-0000-0000-000000000007', 'invitee@test.local'),
  ('10000000-0000-0000-0000-000000000008', 'guardian2@test.local');

-- ---------------------------------------------------------------------------
-- KYC flag off (default): a registered reader is a read-only member.
-- ---------------------------------------------------------------------------
select pg_temp.as_user('10000000-0000-0000-0000-000000000004');
select ok((select is_member from public.my_access()), 'with KYC off, a signed-in reader is a member');
select ok(not (select is_researcher from public.my_access()), 'a reader has no researcher rights');
select is((select count(*)::int from public.records), 0, 'the reading room is empty');
select throws_ok($$ insert into public.uploads (archive_id, root_name) values (gen_random_uuid(), 'x') $$,
  '42501', null, 'readers cannot upload');
select throws_ok($$ select public.console_stats() $$, '42501', null, 'readers cannot open the console');
select throws_ok($$ select public.set_kyc_required(true, 'try') $$, '42501', null, 'readers cannot change the KYC flag');

select pg_temp.as_anon();
select is((select kyc_required from public.public_settings()), false, 'visitors can read the KYC flag');
select throws_ok($$ select * from public.console_members() $$, '42501', null, 'visitors cannot list members');

-- ---------------------------------------------------------------------------
-- Bootstrap: service role only, one time.
-- ---------------------------------------------------------------------------
select pg_temp.as_user('10000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.bootstrap_first_keyholder('founder@test.local') $$, '42501', null,
  'a signed-in user cannot run the bootstrap');
select pg_temp.as_service();
select throws_ok($$ select public.bootstrap_first_keyholder('nobody@test.local') $$, 'P0002', null,
  'bootstrap needs an existing account');
select lives_ok($$ select public.bootstrap_first_keyholder('FOUNDER@test.local') $$, 'the service role bootstraps the founder');
select throws_ok($$ select public.bootstrap_first_keyholder('kh2@test.local') $$, '42501', null,
  'bootstrap refuses to run a second time');
select pg_temp.as_owner();
select is((select role::text || '/' || site_admin::text from public.profiles where user_id = '10000000-0000-0000-0000-000000000001'),
  'keyholder/true', 'the founder is keyholder and site admin');
select ok(exists (select 1 from public.keyholders where user_id = '10000000-0000-0000-0000-000000000001'), 'the founder is in keyholders');
select pg_temp.as_user('10000000-0000-0000-0000-000000000004');
select throws_ok($$ update public.profiles set site_admin = true where user_id = '10000000-0000-0000-0000-000000000004' $$,
  '42501', null, 'users cannot make themselves site admin');
select pg_temp.as_owner();

-- Two more keyholders for the two-approval rule (appointed directly, as a server would).
update public.profiles set role = 'keyholder' where user_id in ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003');

-- ---------------------------------------------------------------------------
-- Console access: keyholder role AND passkey AND TOTP.
-- ---------------------------------------------------------------------------
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', array['passkey']);
select throws_ok($$ select public.console_stats() $$, '42501', null, 'keyholder without TOTP step-up: console closed');
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', array['magiclink', 'totp']);
select throws_ok($$ select public.console_stats() $$, '42501', null, 'keyholder without a passkey: console closed');
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', pg_temp.kh());
select lives_ok($$ select public.console_stats() $$, 'keyholder with passkey + TOTP: console open');
select ok((select is_site_admin from public.my_access()), 'the founder session is site admin');
select throws_ok($$ select public.set_user_role('10000000-0000-0000-0000-000000000001', 'member', 'step down') $$, '42501', null,
  'site admins still cannot change their own role');

-- ---------------------------------------------------------------------------
-- Applications.
-- ---------------------------------------------------------------------------
select pg_temp.as_user('10000000-0000-0000-0000-000000000005');
select lives_ok($$ insert into public.applications (type, public_name, field, subject, years, material_description,
                     est_size_gb, file_types, rights_statement, "references")
                   values ('researcher_deposit', 'Dana Depositor', 'journalism',
                     'Sightings in the 1970s', '1970-1985', 'Field notes, tapes and photos', 12, '{pdf,jpg,mp3}',
                     'I hold the rights to all material', '[{"name":"A Ref","contact":"ref@example.org"}]') $$,
  'a member requests to deposit an archive');
select throws_ok($$ insert into public.applications (type, public_name, material_description, rights_statement)
                    values ('researcher_deposit', 'Dana Again', 'More', 'Mine') $$,
  '23505', null, 'one open application per type');
select throws_ok($$ insert into public.applications (type, public_name) values ('researcher_deposit', 'No Material') $$,
  '23514', null, 'a deposit request needs a description and a rights statement');
select throws_ok($$ update public.applications set status = 'approved' $$, '42501', null, 'applicants cannot approve themselves');
select is((select count(*)::int from public.applications), 1, 'applicants see only their own applications');

select pg_temp.as_user('10000000-0000-0000-0000-000000000006');
select lives_ok($$ insert into public.applications (type, public_name, details)
                   values ('keyholder', 'Gale Guardian',
                     '{"history":"20 years in the field","motivation":"guard the record","references":"two"}') $$,
  'a member requests to become a keyholder');
select pg_temp.as_user('10000000-0000-0000-0000-000000000008');
select lives_ok($$ insert into public.applications (type, public_name, details)
                   values ('keyholder', 'Second Guardian', '{"history":"x"}') $$,
  'a second keyholder request');

-- Researcher deposit review.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', pg_temp.kh());
select is((select count(*)::int from public.console_applications()), 3, 'keyholders see every application');
select throws_ok($$ select public.review_application((select id from public.applications where public_name = 'Dana Depositor'), 'approved', '  ', 'DDEP') $$,
  '22023', null, 'decisions need a reason');
select is(public.review_application((select id from public.applications where public_name = 'Dana Depositor'), 'info_requested', 'Please list the tape formats'),
  'info_requested'::public.application_status, 'a keyholder asks for more information');

select pg_temp.as_user('10000000-0000-0000-0000-000000000005');
select lives_ok($$ select public.resubmit_application((select id from public.applications where public_name = 'Dana Depositor'), 'Field notes, Type I cassettes, photos') $$,
  'the applicant answers the info request');

select pg_temp.as_user('10000000-0000-0000-0000-000000000002', pg_temp.kh());
select throws_ok($$ select public.review_application((select id from public.applications where public_name = 'Dana Depositor'), 'approved', 'ok', 'x') $$,
  '22023', null, 'approval needs a valid archive code');
select is(public.review_application((select id from public.applications where public_name = 'Dana Depositor'), 'approved', 'Strong collection', 'DDEP', null, 120),
  'approved'::public.application_status, 'a keyholder approves the deposit request');
select pg_temp.as_owner();
select is((select role::text from public.profiles where user_id = '10000000-0000-0000-0000-000000000005'), 'researcher',
  'approval grants the researcher role');
select is((select code || '/' || name || '/' || quota_gb::int from public.researcher_archives where researcher_id = '10000000-0000-0000-0000-000000000005'),
  'DDEP/Dana Depositor Archive/120', 'approval creates the Researcher Archive');
select pg_temp.as_user('10000000-0000-0000-0000-000000000005', array['magiclink', 'totp']);
select lives_ok($$ insert into public.uploads (archive_id, root_name)
                   select id, 'Box 1' from public.researcher_archives where code = 'DDEP' $$,
  'the new researcher can upload to their archive');

-- Keyholder application: needs two keyholders, or one site admin.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', pg_temp.kh());
select is(public.review_application((select id from public.applications where public_name = 'Gale Guardian'), 'approved', 'Known to me for years'),
  'submitted'::public.application_status, 'one keyholder approval is not enough');
select throws_ok($$ select public.review_application((select id from public.applications where public_name = 'Gale Guardian'), 'approved', 'again') $$,
  '22023', null, 'the same keyholder cannot approve twice');
select pg_temp.as_owner();
select is((select role::text from public.profiles where user_id = '10000000-0000-0000-0000-000000000006'), 'member',
  'still a member after one approval');
select pg_temp.as_user('10000000-0000-0000-0000-000000000003', pg_temp.kh());
select is(public.review_application((select id from public.applications where public_name = 'Gale Guardian'), 'approved', 'Vouched by two'),
  'approved'::public.application_status, 'a second keyholder completes the approval');
select pg_temp.as_owner();
select is((select role::text from public.profiles where user_id = '10000000-0000-0000-0000-000000000006'), 'keyholder',
  'two approvals grant the keyholder role');

select pg_temp.as_user('10000000-0000-0000-0000-000000000001', pg_temp.kh());
select is(public.review_application((select id from public.applications where public_name = 'Second Guardian'), 'approved', 'Approved by ISILP'),
  'approved'::public.application_status, 'a site admin approves a keyholder alone');

-- ---------------------------------------------------------------------------
-- Invites.
-- ---------------------------------------------------------------------------
select pg_temp.as_user('10000000-0000-0000-0000-000000000004');
select throws_ok($$ select * from public.create_invite('x@test.local', 'member', 'hi') $$, '42501', null,
  'readers cannot invite');

select pg_temp.as_user('10000000-0000-0000-0000-000000000002', pg_temp.kh());
create temp table inv as
  select * from public.create_invite('Invitee@test.local', 'researcher', 'Met at conference', 'INV', 'Invitee Archive');
select ok((select length(token) = 64 and expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 minute' from inv),
  'invite tokens are 32 random bytes and expire in 7 days');
select pg_temp.as_owner();
select is((select token_hash from public.invites where id = (select invite_id from inv)),
  encode(extensions.digest((select token from inv), 'sha256'), 'hex'), 'only the token hash is stored');
grant select on inv to anon, authenticated;

select pg_temp.as_anon();
select is((select state from public.invite_preview((select token from inv))), 'open', 'the invite page can preview a valid token');
select is((select count(*)::int from public.invite_preview('not-a-token')), 0, 'a wrong token reveals nothing');

select pg_temp.as_user('10000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.accept_invite((select token from inv)) $$, '42501', null,
  'an invite cannot be used by a different email address');
select pg_temp.as_user('10000000-0000-0000-0000-000000000007');
select is(public.accept_invite((select token from inv)), 'researcher'::public.app_role, 'the invitee accepts');
select throws_ok($$ select public.accept_invite((select token from inv)) $$, '22023', null, 'invites are single use');
select pg_temp.as_owner();
select is((select role::text || '/' || (select code from public.researcher_archives where researcher_id = p.user_id)
           from public.profiles p where user_id = '10000000-0000-0000-0000-000000000007'),
  'researcher/INV', 'a researcher invite grants the role and creates the archive');

-- Expired invite.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', pg_temp.kh());
create temp table inv2 as select * from public.create_invite('reader@test.local', 'member', 'Reader invite');
grant select on inv2 to anon, authenticated;
select pg_temp.as_owner();
update public.invites set expires_at = now() - interval '1 minute' where id = (select invite_id from inv2);
select pg_temp.as_user('10000000-0000-0000-0000-000000000004');
select is((select state from public.invite_preview((select token from inv2))), 'expired', 'an old link shows as expired');
select throws_ok($$ select public.accept_invite((select token from inv2)) $$, '22023', null, 'expired invites cannot be used');

-- ---------------------------------------------------------------------------
-- Audit: every console action is in the chained audit log, with actor and reason.
-- ---------------------------------------------------------------------------
select pg_temp.as_owner();
select results_eq(
  $$ select action, actor_id::text, reason from public.audit_log
     where action like 'application.%' or action like 'invite.%' or action = 'archive.create'
     order by id $$,
  $$ values
     ('application.info_requested', '10000000-0000-0000-0000-000000000002', 'Please list the tape formats'),
     ('application.resubmitted',    '10000000-0000-0000-0000-000000000005', null),
     ('archive.create',             '10000000-0000-0000-0000-000000000002', 'Strong collection'),
     ('application.approved',       '10000000-0000-0000-0000-000000000002', 'Strong collection'),
     ('application.approval_recorded', '10000000-0000-0000-0000-000000000002', 'Known to me for years'),
     ('application.approval_recorded', '10000000-0000-0000-0000-000000000003', 'Vouched by two'),
     ('application.approved',       '10000000-0000-0000-0000-000000000003', 'Vouched by two'),
     ('application.approval_recorded', '10000000-0000-0000-0000-000000000001', 'Approved by ISILP'),
     ('application.approved',       '10000000-0000-0000-0000-000000000001', 'Approved by ISILP'),
     ('invite.create',              '10000000-0000-0000-0000-000000000002', 'Met at conference'),
     ('archive.create',             '10000000-0000-0000-0000-000000000007', 'invite ' || (select invite_id::text from inv)),
     ('invite.accepted',            '10000000-0000-0000-0000-000000000007', null),
     ('invite.create',              '10000000-0000-0000-0000-000000000002', 'Reader invite') $$,
  'every console decision is audited with actor and reason');
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', pg_temp.kh());
select ok((select ok from public.verify_audit_log_chain()), 'the audit chain verifies');
select ok((select count(*) from public.console_audit_log(500)) >= 12, 'keyholders read the audit log in the console');

-- Suspend / restore, never delete.
select lives_ok($$ select public.set_account_status('10000000-0000-0000-0000-000000000004', 'suspended', 'spam') $$,
  'a keyholder suspends a member');
select pg_temp.as_user('10000000-0000-0000-0000-000000000004');
select ok(not (select is_member from public.my_access()), 'a suspended reader is not a member');

-- KYC flag on: the same reader without KYC is no longer a member.
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', pg_temp.kh());
select lives_ok($$ select public.set_account_status('10000000-0000-0000-0000-000000000004', 'active', 'appeal upheld') $$,
  'a keyholder restores a member');
select lives_ok($$ select public.set_kyc_required(true, 'Didit key installed') $$, 'a keyholder turns KYC on');
select pg_temp.as_user('10000000-0000-0000-0000-000000000004');
select ok(not (select is_member from public.my_access()), 'with KYC on, an unverified reader is not a member');

select * from finish();
rollback;
