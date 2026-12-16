-- Structural guarantees (SPEC §0, §3, §12). Run with `supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(27);

-- Every SPEC §3 table exists.
select is(
  (select count(*)::int from unnest(array[
    'profiles', 'applications', 'invites', 'researcher_archives', 'uploads',
    'folders', 'records', 'record_text', 'record_metadata', 'blobs', 'derivatives',
    'taxonomy_terms', 'record_terms', 'entities', 'record_entities', 'duplicate_clusters',
    'collections', 'collection_items', 'download_requests', 'takedown_requests',
    'access_log', 'anchors', 'keyholders', 'audit_log'
  ]) as t where to_regclass('public.' || t) is null),
  0, 'all 24 SPEC §3 tables exist (researcher_applications/invites renamed to applications/invites)');

select is(
  (select array_agg(extname::text order by extname) from pg_extension where extname in ('pg_trgm', 'ltree', 'vector')),
  array['ltree', 'pg_trgm', 'vector'], 'pg_trgm, ltree and pgvector are installed');

-- RLS on every table, forced (applies to the table owner too).
select is(
  (select coalesce(array_agg(c.relname::text), '{}') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)),
  '{}'::text[], 'every public table has RLS enabled and forced');

-- No DELETE or TRUNCATE grant for any app role, on any table.
select is(
  (select coalesce(array_agg(format('%s:%s:%s', r, c.relname, p)), '{}')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join unnest(array['anon', 'authenticated', 'service_role']) as r
   cross join unnest(array['DELETE', 'TRUNCATE']) as p
   where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege(r, c.oid, p)),
  '{}'::text[], 'no app role holds DELETE or TRUNCATE on any public table');

-- Belt and braces: a no-delete and a no-truncate trigger on every table.
select is(
  (select coalesce(array_agg(c.relname::text), '{}') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
     and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'no_delete_' || c.relname)),
  '{}'::text[], 'every public table has a no-delete trigger');
select is(
  (select coalesce(array_agg(c.relname::text), '{}') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
     and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'no_truncate_' || c.relname)),
  '{}'::text[], 'every public table has a no-truncate trigger');

-- Even the table owner cannot hard-delete.
select throws_ok($$ delete from public.taxonomy_terms where slug = 'other' $$, '42501', null,
  'DELETE fails for the table owner');
select throws_ok($$ truncate public.taxonomy_terms cascade $$, '42501', null,
  'TRUNCATE fails for the table owner');

set local role service_role;
select throws_ok($$ delete from public.taxonomy_terms where slug = 'other' $$, '42501', null,
  'DELETE fails for the service role');
reset role;

set local role authenticated;
select throws_ok($$ delete from public.profiles $$, '42501', null,
  'DELETE fails for authenticated users');
reset role;

-- Append-only logs refuse UPDATE even for the owner.
select has_trigger('public', 'access_log', 'access_log_append_only', 'access_log is append-only');
select has_trigger('public', 'audit_log', 'audit_log_append_only', 'audit_log is append-only');

-- Log writers are SECURITY DEFINER and pin search_path.
select ok((select prosecdef from pg_proc where oid = 'public.log_access(public.access_action, uuid, jsonb, uuid)'::regprocedure),
  'log_access is SECURITY DEFINER');
select ok((select prosecdef from pg_proc where oid = 'app.write_audit(text, text, text, text, jsonb)'::regprocedure),
  'write_audit is SECURITY DEFINER');
select is(
  (select coalesce(array_agg(p.oid::regprocedure::text), '{}') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'app') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  '{}'::text[], 'every SECURITY DEFINER function pins search_path');

-- No app role can write the logs directly.
select is(
  (select coalesce(array_agg(format('%s:%s:%s', r, t, p)), '{}')
   from unnest(array['anon', 'authenticated']) as r
   cross join unnest(array['access_log', 'audit_log']) as t
   cross join unnest(array['INSERT', 'UPDATE']) as p
   where has_table_privilege(r, 'public.' || t, p)),
  '{}'::text[], 'anon/authenticated cannot INSERT or UPDATE the logs directly');

-- anon can only run the public counters, the public settings and the invite preview.
select is(
  (select coalesce(array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text collate "C"), '{}') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  array['invite_preview(text)', 'public_settings()', 'public_stats()'],
  'anon can execute only public_stats(), public_settings() and invite_preview()');

-- Task C tables and rules.
select ok(to_regclass('public.ark_settings') is not null and to_regclass('public.application_approvals') is not null,
  'ark_settings and application_approvals exist');
select is((select kyc_required from public.ark_settings), false, 'KYC is off until Didit is configured');
select has_trigger('public', 'application_approvals', 'application_approvals_append_only', 'application approvals are append-only');
select ok(not has_function_privilege('authenticated', 'public.bootstrap_first_keyholder(text)', 'EXECUTE'),
  'bootstrap is not callable by signed-in users');
select ok(not has_table_privilege('authenticated', 'public.applications', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.invites', 'INSERT'),
  'applications and invites change only through audited functions');
select is(
  (select coalesce(array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text collate "C"), '{}') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname like 'console\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  '{}'::text[], 'anon cannot call any console function');

-- KYC results and audit writes are server-only.
select ok(not has_function_privilege('authenticated', 'public.kyc_apply_result(uuid, public.kyc_status, text, text)', 'EXECUTE'),
  'authenticated cannot apply KYC results');
select ok(not has_function_privilege('authenticated', 'public.log_audit(text, text, text, text, jsonb)', 'EXECUTE'),
  'authenticated cannot write audit entries');

-- Blobs (storage keys, wrapped DEKs) are invisible to app users.
select ok(not has_table_privilege('authenticated', 'public.blobs', 'SELECT'), 'authenticated cannot read blobs');

-- Taxonomy seeded per SPEC §5.2.
select results_eq(
  $$ select facet, count(*)::int from public.taxonomy_terms group by facet order by facet $$,
  $$ values ('provenance', 5), ('record_type', 19), ('sensitivity', 4), ('subject', 12) $$,
  'taxonomy seeded with the SPEC §5.2 terms');

select * from finish();
rollback;
