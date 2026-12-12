-- Disclosure Ark — grants and row-level security (SPEC §2, §3, §12).
-- RLS is the enforcement layer; the UI only hides what RLS already blocks.

-- ---------------------------------------------------------------------------
-- 1. Start from nothing. No app role keeps DELETE or TRUNCATE on any table.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from public, anon, authenticated, service_role;
revoke all on all sequences in schema public from public, anon, authenticated, service_role;
revoke all on all functions in schema public from public, anon, authenticated, service_role;
revoke all on all functions in schema app from public, anon, authenticated, service_role;

-- Future tables/functions made by the migration role start closed too.
alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated, service_role;

-- The server (service key) and the ingest worker: read, insert, update. Never delete.
grant select, insert, update on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- RLS helper functions are called from policies, so the calling roles need EXECUTE.
grant execute on function
  app.amr_methods(), app.has_strong_auth(), app.has_passkey_auth(), app.my_profile(),
  app.is_member(), app.is_researcher(), app.is_curator(), app.is_admin(), app.is_keyholder(),
  app.is_service(), app.canonical_json(jsonb), app.chain_genesis(), app.iso_ms(timestamptz),
  app.request_ip(), app.request_ua()
to anon, authenticated, service_role;

-- Trigger functions run as the table's triggering role; they need EXECUTE too.
grant execute on function
  app.forbid_delete(), app.forbid_update(), app.profiles_guard(), app.researcher_archives_guard(),
  app.researcher_applications_guard(), app.records_guard(), app.blobs_guard(), app.anchors_guard(),
  app.decision_stamp(), app.review_stamp()
to anon, authenticated, service_role;

-- Public RPCs.
grant execute on function public.public_stats() to anon, authenticated, service_role;
grant execute on function public.log_access(public.access_action, uuid, jsonb, uuid) to authenticated, service_role;
grant execute on function public.verify_access_log_chain() to authenticated, service_role;
grant execute on function public.verify_audit_log_chain() to authenticated, service_role;
grant execute on function public.set_user_role(uuid, public.app_role, text) to authenticated, service_role;
grant execute on function public.set_account_status(uuid, public.account_status, text) to authenticated, service_role;
grant execute on function public.kyc_mark_pending(text) to authenticated, service_role;
grant execute on function public.kyc_apply_result(uuid, public.kyc_status, text, text) to service_role;
grant execute on function public.log_audit(text, text, text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 2. No hard deletes, enforced below the grants as well (fires for owners too).
--    Append-only logs also refuse UPDATE.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create trigger %I before delete on public.%I for each row execute function app.forbid_delete()',
                   'no_delete_' || t, t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function app.forbid_delete()',
                   'no_truncate_' || t, t);
  end loop;
end;
$$;

create trigger access_log_append_only before update on public.access_log
  for each row execute function app.forbid_update();
create trigger audit_log_append_only before update on public.audit_log
  for each row execute function app.forbid_update();

-- FORCE RLS applies to the owner too; SECURITY DEFINER functions owned by postgres need to
-- see rows, so give the owner (and the service role) explicit pass-through policies.
do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create policy owner_all on public.%I as permissive for all to postgres using (true) with check (true)', t);
    execute format('create policy service_all on public.%I as permissive for all to service_role using (true) with check (true)', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Per-table grants and policies for anon (visitor) and authenticated users.
-- ---------------------------------------------------------------------------

-- profiles: own row; admins see all. Users may only change their display name.
grant select, update (display_name) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- researcher_applications: members apply; admins review.
grant select on public.researcher_applications to authenticated;
grant insert (public_name, field, material_description, est_size_gb, file_types, rights_statement, "references")
  on public.researcher_applications to authenticated;
grant update (status, decision_note) on public.researcher_applications to authenticated;
create policy applications_select on public.researcher_applications for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_admin()));
create policy applications_insert on public.researcher_applications for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'submitted' and (select app.is_member()));
create policy applications_review on public.researcher_applications for update to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));

-- researcher_invites: keyholders only.
grant select, insert (email, token_hash, expires_at) on public.researcher_invites to authenticated;
create policy invites_select on public.researcher_invites for select to authenticated
  using ((select app.is_keyholder()));
create policy invites_insert on public.researcher_invites for insert to authenticated
  with check (invited_by = (select auth.uid()) and (select app.is_keyholder()));

-- researcher_archives: members browse; owner edits bio/download rule; admins create.
grant select on public.researcher_archives to authenticated;
grant insert (researcher_id, code, name, slug, bio, download_rule, quota_gb) on public.researcher_archives to authenticated;
grant update (name, slug, bio, download_rule, quota_gb) on public.researcher_archives to authenticated;
create policy archives_select on public.researcher_archives for select to authenticated
  using ((select app.is_member()));
create policy archives_insert on public.researcher_archives for insert to authenticated
  with check ((select app.is_admin()));
create policy archives_update on public.researcher_archives for update to authenticated
  using ((researcher_id = (select auth.uid()) and (select app.is_researcher())) or (select app.is_admin()))
  with check ((researcher_id = (select auth.uid()) and (select app.is_researcher())) or (select app.is_admin()));

-- ark_sequences, blobs: no app-role access at all (service role only).

-- uploads: researchers upload to their own archive.
grant select on public.uploads to authenticated;
grant insert (archive_id, root_name, file_count, byte_count, manifest) on public.uploads to authenticated;
create policy uploads_select on public.uploads for select to authenticated
  using (started_by = (select auth.uid()) or (select app.is_admin()));
create policy uploads_insert on public.uploads for insert to authenticated
  with check (
    started_by = (select auth.uid())
    and (select app.is_researcher())
    and exists (select 1 from public.researcher_archives a
                where a.id = archive_id and a.researcher_id = (select auth.uid()))
  );

-- folders: members browse the original trees.
grant select on public.folders to authenticated;
create policy folders_select on public.folders for select to authenticated
  using ((select app.is_member()));

-- records: members see 'members' records; owners see their own; curators see everything.
grant select on public.records to authenticated;
grant update (title, description, record_date, record_date_precision, record_date_source,
              record_date_confidence, language, kind, folder_id)
  on public.records to authenticated;
create policy records_select on public.records for select to authenticated
  using (
    (visibility = 'members' and (select app.is_member()))
    or (select app.is_curator())
    or ((select app.is_member()) and exists (
          select 1 from public.researcher_archives a
          where a.id = archive_id and a.researcher_id = (select auth.uid())))
  );
create policy records_curate on public.records for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));

-- Record children inherit the record's visibility (the subquery runs under records' RLS).
grant select on public.record_text, public.record_metadata, public.duplicate_clusters,
               public.record_terms, public.record_entities to authenticated;
create policy record_text_select on public.record_text for select to authenticated
  using (exists (select 1 from public.records r where r.id = record_id));
create policy record_metadata_select on public.record_metadata for select to authenticated
  using (exists (select 1 from public.records r where r.id = record_id));
create policy duplicate_clusters_select on public.duplicate_clusters for select to authenticated
  using (exists (select 1 from public.records r where r.id = record_id));
create policy record_terms_select on public.record_terms for select to authenticated
  using (exists (select 1 from public.records r where r.id = record_id));
create policy record_entities_select on public.record_entities for select to authenticated
  using (exists (select 1 from public.records r where r.id = record_id));

grant update (status) on public.record_terms, public.record_entities to authenticated;
create policy record_terms_review on public.record_terms for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));
create policy record_entities_review on public.record_entities for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));

-- derivatives: storage keys stay server-side; previews go through signed-URL routes.
grant select on public.derivatives to authenticated;
create policy derivatives_select on public.derivatives for select to authenticated
  using ((select app.is_curator()));

-- taxonomy and entities: members read; curators extend.
grant select on public.taxonomy_terms, public.entities to authenticated;
grant insert (facet, slug, label, parent_id, scope_note), update (label, parent_id, scope_note)
  on public.taxonomy_terms to authenticated;
grant insert (type, name, aliases, geo, wikidata_qid), update (name, aliases, geo, wikidata_qid)
  on public.entities to authenticated;
create policy taxonomy_select on public.taxonomy_terms for select to authenticated using ((select app.is_member()));
create policy taxonomy_insert on public.taxonomy_terms for insert to authenticated with check ((select app.is_curator()));
create policy taxonomy_update on public.taxonomy_terms for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));
create policy entities_select on public.entities for select to authenticated using ((select app.is_member()));
create policy entities_insert on public.entities for insert to authenticated with check ((select app.is_curator()));
create policy entities_update on public.entities for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));

-- collections: published collection metadata is public (homepage cards); curators build.
grant select on public.collections to anon, authenticated;
grant insert (slug, title, description, is_historical, published),
      update (title, description, is_historical, published) on public.collections to authenticated;
create policy collections_public on public.collections for select to anon, authenticated
  using (published or (select app.is_curator()));
create policy collections_insert on public.collections for insert to authenticated
  with check (curator_id = (select auth.uid()) and (select app.is_curator()));
create policy collections_update on public.collections for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));

grant select on public.collection_items to authenticated;
grant insert (collection_id, record_id, position, note), update (position, note, removed_at)
  on public.collection_items to authenticated;
create policy collection_items_select on public.collection_items for select to authenticated
  using (
    (select app.is_member())
    and exists (select 1 from public.collections c where c.id = collection_id)
    and exists (select 1 from public.records r where r.id = record_id)
  );
create policy collection_items_insert on public.collection_items for insert to authenticated
  with check ((select app.is_curator()));
create policy collection_items_update on public.collection_items for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));

-- download_requests: members request; curators decide.
grant select on public.download_requests to authenticated;
grant insert (record_ids, purpose) on public.download_requests to authenticated;
grant update (status, link_expires_at) on public.download_requests to authenticated;
create policy downloads_select on public.download_requests for select to authenticated
  using (member_id = (select auth.uid()) or (select app.is_curator()));
create policy downloads_insert on public.download_requests for insert to authenticated
  with check (member_id = (select auth.uid()) and status = 'pending' and (select app.is_member()));
create policy downloads_decide on public.download_requests for update to authenticated
  using ((select app.is_curator())) with check ((select app.is_curator()));

-- takedown_requests: anyone may file (DMCA notices come from outside); admins act.
grant insert (type, record_ids, requester, body) on public.takedown_requests to anon, authenticated;
grant select, update (status, resolution) on public.takedown_requests to authenticated;
create policy takedowns_file on public.takedown_requests for insert to anon, authenticated
  with check (status = 'received' and decided_by is null and resolution is null);
create policy takedowns_select on public.takedown_requests for select to authenticated
  using ((select app.is_admin()));
create policy takedowns_decide on public.takedown_requests for update to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));

-- access_log: your own history; a researcher sees access to their archive; admins see all.
-- Inserts only through public.log_access().
grant select on public.access_log to authenticated;
create policy access_log_select on public.access_log for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select app.is_admin())
    or ((select app.is_researcher()) and exists (
          select 1 from public.records r join public.researcher_archives a on a.id = r.archive_id
          where r.id = record_id and a.researcher_id = (select auth.uid())))
  );

-- audit_log: admins read. Inserts only through app.write_audit().
grant select on public.audit_log to authenticated;
create policy audit_log_select on public.audit_log for select to authenticated
  using ((select app.is_admin()));

-- anchors: public proofs.
grant select on public.anchors to anon, authenticated;
create policy anchors_public on public.anchors for select to anon, authenticated using (true);

-- keyholders: keyholders only.
grant select on public.keyholders to authenticated;
create policy keyholders_select on public.keyholders for select to authenticated
  using ((select app.is_keyholder()));
