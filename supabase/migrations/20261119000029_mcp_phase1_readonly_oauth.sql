-- MCP Phase 1 (Read-Only): OAuth 2.1 client_id restrictions, strict workspace scoping,
-- restrictive RLS across all public tables + storage.objects + realtime.messages,
-- RPC guards across all 36 mutating/non-Phase-1 authenticated functions, and rate limiting.
-- Tools allowed: list_workspaces, get_deadlines, list_tasks (MCP_INVENTORY.md §Phase 1).

------------------------------------------------------------------------------------------
-- 1. OAuth 2.1 client claim helpers (Supabase Auth OAuth tokens carry non-null client_id)
------------------------------------------------------------------------------------------
create or replace function private.oauth_client_id()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(coalesce((select auth.jwt()) ->> 'client_id', ''), '');
$$;

create or replace function private.is_oauth_client()
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.oauth_client_id() is not null;
$$;

revoke all on function private.oauth_client_id() from public, anon, authenticated;
revoke all on function private.is_oauth_client() from public, anon, authenticated;
grant execute on function private.oauth_client_id() to authenticated;
grant execute on function private.is_oauth_client() to authenticated;

------------------------------------------------------------------------------------------
-- 2. Require explicit x-workspace-id for OAuth clients (no fallback to active/oldest WS)
------------------------------------------------------------------------------------------
create or replace function private.current_workspace_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.is_oauth_client() then (
      select m.workspace_id
        from public.workspace_members m
       where m.user_id = (select auth.uid())
         and m.workspace_id = private.requested_workspace_id()
    )
    else coalesce(
      (select m.workspace_id from public.workspace_members m
        where m.user_id = (select auth.uid()) and m.workspace_id = private.requested_workspace_id()),
      (select m.workspace_id from public.workspace_members m
         join public.profiles p on p.id = m.user_id and p.active_workspace_id = m.workspace_id
        where m.user_id = (select auth.uid())),
      (select m.workspace_id from public.workspace_members m
        where m.user_id = (select auth.uid()) order by m.joined_at, m.workspace_id limit 1)
    )
  end;
$$;

------------------------------------------------------------------------------------------
-- 3. Restrictive RLS: Phase 1 read-only tables (block all INSERT/UPDATE/DELETE for OAuth)
------------------------------------------------------------------------------------------
drop policy if exists "workspaces_oauth_no_insert" on public.workspaces;
create policy "workspaces_oauth_no_insert" on public.workspaces
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "workspaces_oauth_no_update" on public.workspaces;
create policy "workspaces_oauth_no_update" on public.workspaces
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "workspaces_oauth_no_delete" on public.workspaces;
create policy "workspaces_oauth_no_delete" on public.workspaces
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

drop policy if exists "workspace_members_oauth_no_insert" on public.workspace_members;
create policy "workspace_members_oauth_no_insert" on public.workspace_members
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "workspace_members_oauth_no_update" on public.workspace_members;
create policy "workspace_members_oauth_no_update" on public.workspace_members
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "workspace_members_oauth_no_delete" on public.workspace_members;
create policy "workspace_members_oauth_no_delete" on public.workspace_members
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

drop policy if exists "profiles_oauth_no_insert" on public.profiles;
create policy "profiles_oauth_no_insert" on public.profiles
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "profiles_oauth_no_update" on public.profiles;
create policy "profiles_oauth_no_update" on public.profiles
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "profiles_oauth_no_delete" on public.profiles;
create policy "profiles_oauth_no_delete" on public.profiles
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

drop policy if exists "projects_oauth_no_insert" on public.projects;
create policy "projects_oauth_no_insert" on public.projects
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "projects_oauth_no_update" on public.projects;
create policy "projects_oauth_no_update" on public.projects
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "projects_oauth_no_delete" on public.projects;
create policy "projects_oauth_no_delete" on public.projects
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

drop policy if exists "tasks_oauth_no_insert" on public.tasks;
create policy "tasks_oauth_no_insert" on public.tasks
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "tasks_oauth_no_update" on public.tasks;
create policy "tasks_oauth_no_update" on public.tasks
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "tasks_oauth_no_delete" on public.tasks;
create policy "tasks_oauth_no_delete" on public.tasks
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

drop policy if exists "opportunities_oauth_no_insert" on public.opportunities;
create policy "opportunities_oauth_no_insert" on public.opportunities
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "opportunities_oauth_no_update" on public.opportunities;
create policy "opportunities_oauth_no_update" on public.opportunities
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "opportunities_oauth_no_delete" on public.opportunities;
create policy "opportunities_oauth_no_delete" on public.opportunities
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

drop policy if exists "opportunity_dates_oauth_no_insert" on public.opportunity_dates;
create policy "opportunity_dates_oauth_no_insert" on public.opportunity_dates
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "opportunity_dates_oauth_no_update" on public.opportunity_dates;
create policy "opportunity_dates_oauth_no_update" on public.opportunity_dates
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "opportunity_dates_oauth_no_delete" on public.opportunity_dates;
create policy "opportunity_dates_oauth_no_delete" on public.opportunity_dates
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

drop policy if exists "calendar_events_oauth_no_insert" on public.calendar_events;
create policy "calendar_events_oauth_no_insert" on public.calendar_events
  as restrictive for insert to authenticated
  with check (not (select private.is_oauth_client()));

drop policy if exists "calendar_events_oauth_no_update" on public.calendar_events;
create policy "calendar_events_oauth_no_update" on public.calendar_events
  as restrictive for update to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "calendar_events_oauth_no_delete" on public.calendar_events;
create policy "calendar_events_oauth_no_delete" on public.calendar_events
  as restrictive for delete to authenticated
  using (not (select private.is_oauth_client()));

-- Guest policies on projects/tasks could otherwise expose other workspaces to OAuth tokens.
drop policy if exists "projects_oauth_ws_scope" on public.projects;
create policy "projects_oauth_ws_scope" on public.projects
  as restrictive for select to authenticated
  using (not (select private.is_oauth_client()) or workspace_id = (select private.current_workspace_id()));

drop policy if exists "tasks_oauth_ws_scope" on public.tasks;
create policy "tasks_oauth_ws_scope" on public.tasks
  as restrictive for select to authenticated
  using (not (select private.is_oauth_client()) or workspace_id = (select private.current_workspace_id()));

------------------------------------------------------------------------------------------
-- 4. Restrictive RLS: Block all 38 non-Phase-1 public tables completely for OAuth tokens
------------------------------------------------------------------------------------------
drop policy if exists "activity_log_oauth_blocked" on public.activity_log;
create policy "activity_log_oauth_blocked" on public.activity_log
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "app_config_oauth_blocked" on public.app_config;
create policy "app_config_oauth_blocked" on public.app_config
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "bookmarks_oauth_blocked" on public.bookmarks;
create policy "bookmarks_oauth_blocked" on public.bookmarks
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "calendar_feed_tokens_oauth_blocked" on public.calendar_feed_tokens;
create policy "calendar_feed_tokens_oauth_blocked" on public.calendar_feed_tokens
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "chat_read_state_oauth_blocked" on public.chat_read_state;
create policy "chat_read_state_oauth_blocked" on public.chat_read_state
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "checklist_items_oauth_blocked" on public.checklist_items;
create policy "checklist_items_oauth_blocked" on public.checklist_items
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "checklists_oauth_blocked" on public.checklists;
create policy "checklists_oauth_blocked" on public.checklists
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "client_errors_oauth_blocked" on public.client_errors;
create policy "client_errors_oauth_blocked" on public.client_errors
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "extraction_fields_oauth_blocked" on public.extraction_fields;
create policy "extraction_fields_oauth_blocked" on public.extraction_fields
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "extraction_runs_oauth_blocked" on public.extraction_runs;
create policy "extraction_runs_oauth_blocked" on public.extraction_runs
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "files_oauth_blocked" on public.files;
create policy "files_oauth_blocked" on public.files
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "hackathons_oauth_blocked" on public.hackathons;
create policy "hackathons_oauth_blocked" on public.hackathons
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "message_reactions_oauth_blocked" on public.message_reactions;
create policy "message_reactions_oauth_blocked" on public.message_reactions
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "messages_oauth_blocked" on public.messages;
create policy "messages_oauth_blocked" on public.messages
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "notes_oauth_blocked" on public.notes;
create policy "notes_oauth_blocked" on public.notes
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "notification_preferences_oauth_blocked" on public.notification_preferences;
create policy "notification_preferences_oauth_blocked" on public.notification_preferences
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "notifications_oauth_blocked" on public.notifications;
create policy "notifications_oauth_blocked" on public.notifications
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "opportunity_field_history_oauth_blocked" on public.opportunity_field_history;
create policy "opportunity_field_history_oauth_blocked" on public.opportunity_field_history
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "opportunity_field_provenance_oauth_blocked" on public.opportunity_field_provenance;
create policy "opportunity_field_provenance_oauth_blocked" on public.opportunity_field_provenance
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "opportunity_sources_oauth_blocked" on public.opportunity_sources;
create policy "opportunity_sources_oauth_blocked" on public.opportunity_sources
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "poll_votes_oauth_blocked" on public.poll_votes;
create policy "poll_votes_oauth_blocked" on public.poll_votes
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "project_guest_invitations_oauth_blocked" on public.project_guest_invitations;
create policy "project_guest_invitations_oauth_blocked" on public.project_guest_invitations
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "project_guest_memberships_oauth_blocked" on public.project_guest_memberships;
create policy "project_guest_memberships_oauth_blocked" on public.project_guest_memberships
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "project_guest_settings_oauth_blocked" on public.project_guest_settings;
create policy "project_guest_settings_oauth_blocked" on public.project_guest_settings
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "project_members_oauth_blocked" on public.project_members;
create policy "project_members_oauth_blocked" on public.project_members
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "push_subscriptions_oauth_blocked" on public.push_subscriptions;
create policy "push_subscriptions_oauth_blocked" on public.push_subscriptions
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "rate_limit_events_oauth_blocked" on public.rate_limit_events;
create policy "rate_limit_events_oauth_blocked" on public.rate_limit_events
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "reminders_oauth_blocked" on public.reminders;
create policy "reminders_oauth_blocked" on public.reminders
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "task_comments_oauth_blocked" on public.task_comments;
create policy "task_comments_oauth_blocked" on public.task_comments
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "team_hackathons_oauth_blocked" on public.team_hackathons;
create policy "team_hackathons_oauth_blocked" on public.team_hackathons
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "team_members_oauth_blocked" on public.team_members;
create policy "team_members_oauth_blocked" on public.team_members
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "team_posts_oauth_blocked" on public.team_posts;
create policy "team_posts_oauth_blocked" on public.team_posts
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "teams_oauth_blocked" on public.teams;
create policy "teams_oauth_blocked" on public.teams
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "templates_oauth_blocked" on public.templates;
create policy "templates_oauth_blocked" on public.templates
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "user_hackathon_actions_oauth_blocked" on public.user_hackathon_actions;
create policy "user_hackathon_actions_oauth_blocked" on public.user_hackathon_actions
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "vault_folders_oauth_blocked" on public.vault_folders;
create policy "vault_folders_oauth_blocked" on public.vault_folders
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "workspace_invitations_oauth_blocked" on public.workspace_invitations;
create policy "workspace_invitations_oauth_blocked" on public.workspace_invitations
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "workspace_member_history_oauth_blocked" on public.workspace_member_history;
create policy "workspace_member_history_oauth_blocked" on public.workspace_member_history
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

------------------------------------------------------------------------------------------
-- 5. Restrictive RLS: Block Storage objects and private Realtime channels for OAuth tokens
------------------------------------------------------------------------------------------
drop policy if exists "storage_objects_oauth_blocked" on storage.objects;
create policy "storage_objects_oauth_blocked" on storage.objects
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

drop policy if exists "realtime_messages_oauth_blocked" on realtime.messages;
create policy "realtime_messages_oauth_blocked" on realtime.messages
  as restrictive for all to authenticated
  using (not (select private.is_oauth_client()))
  with check (not (select private.is_oauth_client()));

------------------------------------------------------------------------------------------
-- 6. Guard all 36 mutating / non-Phase-1 public RPCs executable by authenticated
------------------------------------------------------------------------------------------
-- accept_extraction
CREATE OR REPLACE FUNCTION public.accept_extraction(p_run uuid, p_fields jsonb, p_dates jsonb, p_accepted jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid  uuid := (select auth.uid());
  run  public.extraction_runs%rowtype;
  oid  uuid;
  a    jsonb;
  fld  public.extraction_fields%rowtype;
  k    text;
  keys text[];
  opp  jsonb;
  tracked constant text[] := array['type', 'title', 'organizer', 'description', 'official_url',
    'registration_url', 'rules_url', 'rules_text', 'mode', 'location', 'eligibility_text', 'team_min',
    'team_max', 'is_free', 'fee_amount', 'fee_currency', 'prizes', 'benefits', 'required_documents',
    'tracks', 'status'];
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into run from public.extraction_runs where id = p_run for update;
  if not found or run.requested_by is distinct from uid
     or run.workspace_id is distinct from private.current_workspace_id() then
    raise exception 'Extraction run not found' using errcode = 'P0002';
  end if;
  if run.status <> 'succeeded' or run.opportunity_id is not null then
    raise exception 'This extraction has already been used or did not succeed' using errcode = 'P0001';
  end if;

  perform set_config('app.change_source', 'extraction', true);
  perform set_config('app.extraction_run_id', p_run::text, true);
  oid := public.save_opportunity(null, p_fields, p_dates, coalesce(run.final_url, run.source_url));
  perform set_config('app.change_source', '', true);
  perform set_config('app.extraction_run_id', '', true);

  -- Extraction provenance for fields kept as extracted.
  for a in select * from jsonb_array_elements(coalesce(p_accepted, '[]')) loop
    select * into fld from public.extraction_fields
     where run_id = p_run and field_key = a ->> 'field_key'
       and candidate_no = coalesce((a ->> 'candidate_no')::smallint, 1)
       and status <> 'missing';
    continue when not found;
    keys := case fld.field_key
              when 'fee' then array['is_free', 'fee_amount', 'fee_currency']
              else array[fld.field_key] end;
    foreach k in array keys loop
      insert into public.opportunity_field_provenance
        (opportunity_id, workspace_id, field_key, source, status_at_acceptance, extraction_run_id, evidence,
         verified_by, verified_at)
      values (oid, run.workspace_id, k, 'extraction', fld.status, p_run, fld.evidence, uid, now())
      on conflict (opportunity_id, field_key) do nothing;
    end loop;
  end loop;

  -- Everything else that has a value was entered or edited by the member.
  select to_jsonb(o) into opp from public.opportunities o where o.id = oid;
  foreach k in array tracked loop
    continue when coalesce(opp -> k, 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb, '""'::jsonb);
    continue when k = 'status' or (k = 'fee_currency' and opp -> 'fee_amount' = 'null'::jsonb);
    insert into public.opportunity_field_provenance (opportunity_id, workspace_id, field_key, source, verified_by)
    values (oid, run.workspace_id, k, 'manual', uid)
    on conflict (opportunity_id, field_key) do nothing;
  end loop;
  insert into public.opportunity_field_provenance (opportunity_id, workspace_id, field_key, source, verified_by)
  select oid, run.workspace_id, d.kind::text, 'manual', uid
    from public.opportunity_dates d where d.opportunity_id = oid
  on conflict (opportunity_id, field_key) do nothing;

  update public.opportunity_sources
     set last_checked_at = run.finished_at, last_check_outcome = 'extracted', last_content_hash = run.content_hash
   where opportunity_id = oid and is_primary;
  update public.extraction_runs set opportunity_id = oid, expires_at = null where id = p_run;
  return oid;
end;
$function$;

-- accept_project_invitation
CREATE OR REPLACE FUNCTION public.accept_project_invitation(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid  uuid := (select auth.uid());
  inv  public.project_guest_invitations%rowtype;
  p    public.projects%rowtype;
  disp text;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if uid is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN');
  end if;
  if not private.consume_rate_limit('guest_invite.accept', 10, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  if (select email_confirmed_at from auth.users where id = uid) is null then
    return jsonb_build_object('ok', false, 'code', 'EMAIL_UNCONFIRMED');
  end if;
  if p_token is null or char_length(p_token) not between 20 and 100 then
    return jsonb_build_object('ok', false, 'code', 'INVITE_INVALID');
  end if;

  select * into inv from public.project_guest_invitations
   where token_hash = extensions.digest(p_token, 'sha256') for update;
  select * into p from public.projects where id = inv.project_id;
  if inv.id is null or inv.revoked_at is not null or inv.expires_at <= now()
     or (inv.max_uses is not null and inv.use_count >= inv.max_uses)
     or p.deleted_at is not null or p.stage = 'archived' or p.visibility = 'private' then
    return jsonb_build_object('ok', false, 'code', 'INVITE_INVALID');
  end if;

  if exists (select 1 from public.workspace_members where workspace_id = inv.workspace_id and user_id = uid) then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_MEMBER', 'project_id', inv.project_id);
  end if;
  if exists (select 1 from public.project_guest_memberships
              where project_id = inv.project_id and user_id = uid and removed_at is null) then
    return jsonb_build_object('ok', true, 'project_id', inv.project_id,
      'role', (select role from public.project_guest_memberships
                where project_id = inv.project_id and user_id = uid and removed_at is null));
  end if;

  begin
    insert into public.project_guest_memberships (workspace_id, project_id, user_id, role, invitation_id)
    values (inv.workspace_id, inv.project_id, uid, inv.role, inv.id);
  exception when check_violation then
    return jsonb_build_object('ok', false, 'code', 'ROOM_FULL');
  end;
  update public.project_guest_invitations set use_count = use_count + 1, last_used_at = now() where id = inv.id;
  select display_name into disp from public.profiles where id = uid;
  perform private.log_activity(inv.workspace_id, 'guest.joined',
    coalesce(disp, 'A guest') || ' joined as ' || replace(inv.role::text, '_', ' '),
    'activity', 'project', inv.project_id, jsonb_build_object('invitation', inv.id), 'shared', inv.project_id, true);
  return jsonb_build_object('ok', true, 'project_id', inv.project_id, 'role', inv.role);
end;
$function$;

-- accept_workspace_invitation
CREATE OR REPLACE FUNCTION public.accept_workspace_invitation(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid   uuid := (select auth.uid());
  inv   public.workspace_invitations%rowtype;
  seat_ smallint;
  disp  text;
  cap   smallint;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if uid is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN');
  end if;
  if not private.consume_rate_limit('invite.accept', 10, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  if p_token is null or char_length(p_token) not between 20 and 100 then
    return jsonb_build_object('ok', false, 'code', 'INVITE_INVALID');
  end if;

  select * into inv from public.workspace_invitations
   where token_hash = extensions.digest(p_token, 'sha256')
     and accepted_at is null and revoked_at is null and expires_at > now()
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'INVITE_INVALID');
  end if;
  if exists (select 1 from public.workspace_members where user_id = uid and workspace_id = inv.workspace_id) then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_MEMBER', 'workspace_id', inv.workspace_id);
  end if;
  if (select count(*) from public.workspace_members where user_id = uid) >= 20 then
    return jsonb_build_object('ok', false, 'code', 'TOO_MANY_WORKSPACES');
  end if;

  -- Serialise joins to this workspace so the member cap holds.
  select max_members into cap from public.workspaces where id = inv.workspace_id for update;
  if (select count(*) from public.workspace_members where workspace_id = inv.workspace_id) >= cap then
    return jsonb_build_object('ok', false, 'code', 'WORKSPACE_FULL');
  end if;
  select coalesce(max(seat), 0) + 1 into seat_ from public.workspace_members where workspace_id = inv.workspace_id;
  insert into public.workspace_members (workspace_id, user_id, seat, role) values (inv.workspace_id, uid, seat_, 'member');

  update public.workspace_invitations set use_count = use_count + 1 where id = inv.id;
  update public.profiles set active_workspace_id = inv.workspace_id where id = uid;
  select display_name into disp from public.profiles where id = uid;
  insert into public.workspace_member_history (workspace_id, user_id, seat, display_name, joined_at)
  values (inv.workspace_id, uid, seat_, coalesce(disp, 'Member'), now());
  perform private.log_activity(inv.workspace_id, 'invitation.accepted',
                               coalesce(disp, 'A new member') || ' joined the workspace', 'security',
                               'workspace', inv.workspace_id);
  return jsonb_build_object('ok', true, 'workspace_id', inv.workspace_id);
end;
$function$;

-- confirm_upload
CREATE OR REPLACE FUNCTION public.confirm_upload(p_file uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  f public.files%rowtype;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into f from public.files where id = p_file and owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'File not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = f.bucket and o.name = f.storage_path) then
    raise exception 'The file has not been uploaded' using errcode = 'P0001';
  end if;
  update public.files set upload_state = 'stored' where id = p_file;
end;
$function$;

-- convert_opportunity_to_project
CREATE OR REPLACE FUNCTION public.convert_opportunity_to_project(p_opportunity uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  o        public.opportunities%rowtype;
  existing uuid;
  pid      uuid;
  tz       text;
  start_d  date;
  end_d    date;
  links    jsonb := '[]';
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into o from public.opportunities where id = p_opportunity and deleted_at is null;
  if not found then
    raise exception 'Opportunity not found' using errcode = 'P0002';
  end if;
  select id into existing from public.projects where opportunity_id = o.id and deleted_at is null;
  if existing is not null then
    return existing;
  end if;

  select coalesce(p.timezone, 'Asia/Kolkata') into tz from public.profiles p where p.id = (select auth.uid());
  select coalesce(d.on_date, (d.at_time at time zone coalesce(d.source_timezone, tz))::date) into start_d
    from public.opportunity_dates d where d.opportunity_id = o.id and d.kind = 'event_start';
  select coalesce(d.on_date, (d.at_time at time zone coalesce(d.source_timezone, tz))::date) into end_d
    from public.opportunity_dates d where d.opportunity_id = o.id and d.kind = 'submission_deadline';
  if end_d is null then
    select coalesce(d.on_date, (d.at_time at time zone coalesce(d.source_timezone, tz))::date) into end_d
      from public.opportunity_dates d where d.opportunity_id = o.id and d.kind = 'event_end';
  end if;
  if start_d is not null and end_d is not null and end_d < start_d then
    start_d := null;
  end if;
  if o.official_url is not null then
    links := links || jsonb_build_array(jsonb_build_object('label', 'Official website', 'url', o.official_url));
  end if;
  if o.registration_url is not null then
    links := links || jsonb_build_array(jsonb_build_object('label', 'Registration', 'url', o.registration_url));
  end if;

  insert into public.projects (workspace_id, owner_id, visibility, opportunity_id, name, category, summary,
                               stage, start_date, end_date, links)
  values (o.workspace_id, (select auth.uid()), o.visibility, o.id, left(o.title, 120),
          case o.type
            when 'hackathon' then 'hackathon'
            when 'coding_competition' then 'competition'
            when 'innovation_challenge' then 'competition'
            when 'research_programme' then 'research'
            else 'other' end::public.project_category,
          case when o.team_min is not null or o.team_max is not null
               then 'Team size: ' || coalesce(o.team_min::text, '?') || '–' || coalesce(o.team_max::text, '?') end,
          'planning', start_d, end_d, links)
  returning id into pid;

  if o.status in ('saved', 'interested') then
    update public.opportunities set status = 'planning' where id = o.id;
  end if;
  return pid;
end;
$function$;

-- create_calendar_feed_token
CREATE OR REPLACE FUNCTION public.create_calendar_feed_token()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid   uuid := (select auth.uid());
  token text;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if uid is null or private.current_workspace_id() is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  if not private.consume_rate_limit('calendar_feed.create', 10, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into public.calendar_feed_tokens (user_id, token_hash)
  values (uid, extensions.digest(token, 'sha256'))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return jsonb_build_object('ok', true, 'token', token);
end;
$function$;

-- create_checklist_from_template
CREATE OR REPLACE FUNCTION public.create_checklist_from_template(p_project uuid, p_template uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  t   public.templates%rowtype;
  cid uuid;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into t from public.templates where id = p_template;
  if not found then
    raise exception 'Template not found' using errcode = 'P0002';
  end if;
  insert into public.checklists (workspace_id, project_id, template_id, title, created_by)
  values (private.current_workspace_id(), p_project, t.id, t.title, (select auth.uid()))
  returning id into cid;
  insert into public.checklist_items (workspace_id, checklist_id, label, position)
  select private.current_workspace_id(), cid, left(item ->> 'label', 300), ord * 1024
    from jsonb_array_elements(t.body -> 'items') with ordinality as x(item, ord)
   where coalesce(btrim(item ->> 'label'), '') <> '';
  return cid;
end;
$function$;

-- create_project_invitation
CREATE OR REPLACE FUNCTION public.create_project_invitation(p_project uuid, p_role guest_role, p_expires_hours integer, p_max_uses integer, p_label text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid    uuid := (select auth.uid());
  p      public.projects%rowtype;
  member boolean;
  token  text;
  inv_id uuid;
  exp    timestamptz;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into p from public.projects where id = p_project and deleted_at is null;
  if uid is null or not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;
  member := private.is_room_member(p_project);
  if not member and private.guest_role(p_project) is distinct from 'project_admin' then
    return jsonb_build_object('ok', false, 'code', '42501');
  end if;
  if p_role = 'project_admin' and not member then
    return jsonb_build_object('ok', false, 'code', 'MEMBERS_ONLY_ADMIN');
  end if;
  if p.visibility = 'private' or p.stage = 'archived' then
    return jsonb_build_object('ok', false, 'code', 'ROOM_NOT_SHAREABLE');
  end if;
  if p_expires_hours not in (1, 24, 168, 720) or (p_max_uses is not null and p_max_uses not between 1 and 25)
     or char_length(coalesce(p_label, '')) > 60 then
    return jsonb_build_object('ok', false, 'code', '22023');
  end if;
  if not private.consume_rate_limit('guest_invite.create:' || p_project, 20, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  exp := now() + make_interval(hours => p_expires_hours);
  insert into public.project_guest_invitations (workspace_id, project_id, token_hash, role, label, created_by,
                                                expires_at, max_uses)
  values (p.workspace_id, p.id, extensions.digest(token, 'sha256'), p_role, nullif(btrim(p_label), ''), uid,
          exp, p_max_uses)
  returning id into inv_id;
  perform private.log_activity(p.workspace_id, 'guest_invitation.created',
    'Created a ' || replace(p_role::text, '_', ' ') || ' invitation' || coalesce(' "' || nullif(btrim(p_label), '') || '"', ''),
    'security', 'project', p.id, jsonb_build_object('invitation', inv_id), 'shared', p.id, false);
  return jsonb_build_object('ok', true, 'token', token, 'id', inv_id, 'expires_at', exp);
end;
$function$;

-- create_workspace
CREATE OR REPLACE FUNCTION public.create_workspace(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid  uuid := (select auth.uid());
  ws   uuid;
  nm   text := btrim(coalesce(p_name, ''));
  disp text;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if char_length(nm) not between 1 and 60 then
    raise exception 'Workspace name must be 1–60 characters' using errcode = '22023';
  end if;
  if (select count(*) from public.workspace_members where user_id = uid) >= 20 then
    raise exception 'You can be in at most 20 workspaces' using errcode = 'P0001', hint = 'TOO_MANY_WORKSPACES';
  end if;

  insert into public.workspaces (name, created_by) values (nm, uid) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, seat, role) values (ws, uid, 1, 'owner');
  update public.profiles set active_workspace_id = ws where id = uid;
  select display_name into disp from public.profiles where id = uid;
  insert into public.workspace_member_history (workspace_id, user_id, seat, display_name, joined_at)
  values (ws, uid, 1, coalesce(disp, 'Member'), now());
  perform private.log_activity(ws, 'workspace.created', 'Created the workspace "' || nm || '"',
                               'security', 'workspace', ws);
  return ws;
end;
$function$;

-- create_workspace_invitation
CREATE OR REPLACE FUNCTION public.create_workspace_invitation()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid     uuid := (select auth.uid());
  ws      uuid := private.current_workspace_id();
  token   text;
  expires timestamptz := now() + interval '7 days';
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if uid is null or ws is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  if not private.consume_rate_limit('invite.create', 10, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  if (select count(*) from public.workspace_members where workspace_id = ws)
     >= (select max_members from public.workspaces where id = ws) then
    return jsonb_build_object('ok', false, 'code', 'WORKSPACE_FULL');
  end if;

  update public.workspace_invitations set revoked_at = now()
   where workspace_id = ws and accepted_at is null and revoked_at is null;

  token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into public.workspace_invitations (workspace_id, token_hash, created_by, expires_at)
  values (ws, extensions.digest(token, 'sha256'), uid, expires);

  perform private.log_activity(ws, 'invitation.created', 'Created an invite link', 'security',
                               'workspace', ws);
  return jsonb_build_object('ok', true, 'token', token, 'expires_at', expires);
end;
$function$;

-- get_personalized_hackathons
CREATE OR REPLACE FUNCTION public.get_personalized_hackathons(p_user_id uuid DEFAULT auth.uid())
 RETURNS TABLE(id uuid, source text, organizer text, title text, url text, start_date date, end_date date, prize_label text, tags text[], mode text, city text, country text, is_beginner_friendly boolean, updated_at timestamp with time zone, match_score integer, match_reason text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := coalesce(p_user_id, (select auth.uid()));
  v_user_skills text[];
  v_team_skills text[];
  v_city text;
  v_country text;
  v_level text;
  v_ws uuid;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if v_uid is null or v_uid is distinct from (select auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select
    coalesce(p.skills, '{}'),
    lower(coalesce(p.city, '')),
    lower(coalesce(p.country, '')),
    coalesce(p.experience_level, ''),
    p.active_workspace_id
  into v_user_skills, v_city, v_country, v_level, v_ws
  from public.profiles p
  where p.id = v_uid;

  select coalesce(array_agg(distinct s), '{}')
  into v_team_skills
  from public.workspace_members wm
  join public.profiles mp on mp.id = wm.user_id
  cross join lateral unnest(coalesce(mp.skills, '{}')) as s
  where wm.workspace_id = v_ws
    and wm.user_id is distinct from v_uid;

  return query
  with scored as (
    select
      h.*,
      (
        select array_agg(t)
        from unnest(h.tags) as t
        where exists (
          select 1 from unnest(v_user_skills) as us
          where lower(us) = lower(t)
             or lower(t) like '%' || lower(us) || '%'
             or lower(us) like '%' || lower(t) || '%'
        )
      ) as matched_user_tags,
      (
        select array_agg(t)
        from unnest(h.tags) as t
        where exists (
          select 1 from unnest(v_team_skills) as ts
          where lower(ts) = lower(t)
             or lower(t) like '%' || lower(ts) || '%'
             or lower(ts) like '%' || lower(t) || '%'
        )
      ) as matched_team_tags,
      (h.mode = 'online' or h.mode = 'hybrid') as is_remote_eligible,
      (v_city <> '' and lower(coalesce(h.city, '')) = v_city) as city_match,
      (v_country <> '' and lower(coalesce(h.country, '')) = v_country) as country_match
    from public.hackathons h
    where h.end_date >= current_date
      and (
        h.mode in ('online', 'hybrid')
        or (v_city <> '' and lower(coalesce(h.city, '')) = v_city)
        or (v_country <> '' and lower(coalesce(h.country, '')) = v_country)
        or (v_city = '' and v_country = '')
      )
      and not exists (
        select 1
        from public.user_hackathon_actions uha
        where uha.user_id = v_uid
          and uha.hackathon_id = h.id
          and uha.action = 'dismissed'
      )
  )
  select
    s.id,
    s.source,
    s.organizer,
    s.title,
    s.url,
    s.start_date,
    s.end_date,
    s.prize_label,
    s.tags,
    s.mode,
    s.city,
    s.country,
    s.is_beginner_friendly,
    s.updated_at,
    least(
      99,
      45
      + coalesce(array_length(s.matched_user_tags, 1), 0) * 22
      + coalesce(array_length(s.matched_team_tags, 1), 0) * 10
      + case when s.city_match then 25 when s.country_match then 12 when s.is_remote_eligible then 8 else 0 end
      + case when v_level = 'beginner' and s.is_beginner_friendly then 10 else 0 end
    )::integer as match_score,
    case
      when coalesce(array_length(s.matched_user_tags, 1), 0) > 0
        then 'Matches ' || s.matched_user_tags[1]
      when coalesce(array_length(s.matched_team_tags, 1), 0) > 0
        then 'Team fits ' || s.matched_team_tags[1]
      when s.city_match
        then 'In ' || s.city
      when s.is_beginner_friendly and v_level = 'beginner'
        then 'Beginner friendly'
      else 'Online · Upcoming'
    end as match_reason
  from scored s
  order by match_score desc, s.end_date asc, s.updated_at desc
  limit 4;
end;
$function$;

-- leave_project
CREATE OR REPLACE FUNCTION public.leave_project(p_project uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.project_guest_memberships%rowtype;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into g from public.project_guest_memberships
   where project_id = p_project and user_id = (select auth.uid()) and removed_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;
  update public.project_guest_memberships
     set removed_at = now(), removed_by = g.user_id, removal_reason = 'left'
   where id = g.id;
  perform private.log_activity(g.workspace_id, 'guest.left',
    coalesce((select display_name from public.profiles where id = g.user_id), 'A guest') || ' left the room',
    'activity', 'project', g.project_id, '{}', 'shared', g.project_id, false);
  return jsonb_build_object('ok', true);
end;
$function$;

-- leave_workspace
CREATE OR REPLACE FUNCTION public.leave_workspace(p_workspace uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if not private.is_member(p_workspace) then
    raise exception 'Not a member of that workspace' using errcode = '42501';
  end if;
  perform private.end_membership(p_workspace, (select auth.uid()));
end;
$function$;

-- mark_all_notifications_read
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  n integer;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  with u as (update public.notifications set read_at = now()
              where recipient_id = (select auth.uid()) and read_at is null returning 1)
  select count(*)::integer into n from u;
  return n;
end;
$function$;

-- mark_chat_read
CREATE OR REPLACE FUNCTION public.mark_chat_read(p_message uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ws uuid := private.current_workspace_id();
  at timestamptz;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if ws is null then
    return;
  end if;
  select created_at into at from public.messages where id = p_message and workspace_id = ws;
  if at is null then
    return;
  end if;
  insert into public.chat_read_state (workspace_id, user_id, last_read_message_id, last_read_at)
  values (ws, (select auth.uid()), p_message, at)
  on conflict (workspace_id, user_id) do update
    set last_read_message_id = excluded.last_read_message_id, last_read_at = excluded.last_read_at
    where public.chat_read_state.last_read_at < excluded.last_read_at;
  -- Reading the chat also clears its notifications.
  update public.notifications set read_at = now()
   where recipient_id = (select auth.uid()) and type = 'chat.message' and read_at is null;
end;
$function$;

-- project_directory
CREATE OR REPLACE FUNCTION public.project_directory(p_project uuid)
 RETURNS TABLE(user_id uuid, display_name text, avatar_path text, kind text, role text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  return query
  select m.user_id, p.display_name, p.avatar_path, 'member'::text, null::text
    from public.projects pr
    join public.workspace_members m on m.workspace_id = pr.workspace_id
    join public.profiles p on p.id = m.user_id
   where pr.id = p_project and (private.is_room_member(p_project) or private.guest_role(p_project) is not null)
  union all
  select g.user_id, p.display_name, p.avatar_path, 'guest'::text, g.role::text
    from public.project_guest_memberships g join public.profiles p on p.id = g.user_id
   where g.project_id = p_project and g.removed_at is null
     and (private.is_room_member(p_project) or private.guest_role(p_project) is not null);
end;
$function$;

-- recycle_bin
CREATE OR REPLACE FUNCTION public.recycle_bin()
 RETURNS TABLE(kind text, id uuid, title text, deleted_at timestamp with time zone, deleted_by uuid, project_id uuid, purge_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  return query
  select r.kind, r.id, r.title, r.deleted_at, r.deleted_by, r.project_id, r.deleted_at + interval '30 days'
    from (
      select 'opportunity'::text as kind, o.id, o.title, o.deleted_at, o.deleted_by, null::uuid as project_id
        from public.opportunities o where o.deleted_at is not null
      union all
      select 'project', p.id, p.name, p.deleted_at, p.deleted_by, p.id
        from public.projects p where p.deleted_at is not null
      union all
      select 'task', t.id, t.title, t.deleted_at, t.deleted_by, t.project_id
        from public.tasks t where t.deleted_at is not null
      union all
      select 'note', n.id, n.title, n.deleted_at, n.deleted_by, n.project_id
        from public.notes n where n.deleted_at is not null
      union all
      select 'bookmark', b.id, b.title, b.deleted_at, b.deleted_by, b.project_id
        from public.bookmarks b where b.deleted_at is not null
      union all
      -- Only the folder that was deleted, not the sub-folders that went with it.
      select 'folder', f.id, f.name, f.deleted_at, f.deleted_by, null::uuid
        from public.vault_folders f
       where f.deleted_at is not null
         and not exists (select 1 from public.vault_folders p
                          where p.id = f.parent_id and p.deleted_at = f.deleted_at)
      union all
      -- Chat attachments go with their message and are not restorable on their own.
      select 'file', f.id, f.file_name, f.deleted_at, f.deleted_by, f.project_id
        from public.files f where f.deleted_at is not null and f.message_id is null
      union all
      select 'event', e.id, e.title, e.deleted_at, e.deleted_by, e.project_id
        from public.calendar_events e where e.deleted_at is not null
    ) r
   where private.current_workspace_id() is not null
     and r.deleted_at > now() - interval '30 days'
   order by r.deleted_at desc
   limit 500;
end;
$function$;

-- remove_project_guest
CREATE OR REPLACE FUNCTION public.remove_project_guest(p_membership uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.project_guest_memberships%rowtype;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into g from public.project_guest_memberships where id = p_membership and removed_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;
  if not private.is_room_member(g.project_id)
     and (private.guest_role(g.project_id) is distinct from 'project_admin' or g.role = 'project_admin') then
    return jsonb_build_object('ok', false, 'code', '42501');
  end if;
  update public.project_guest_memberships
     set removed_at = now(), removed_by = (select auth.uid()), removal_reason = 'removed'
   where id = g.id;
  perform private.log_activity(g.workspace_id, 'guest.removed',
    coalesce((select display_name from public.profiles where id = g.user_id), 'A guest') || ' was removed from the room',
    'security', 'project', g.project_id, '{}', 'shared', g.project_id, false);
  return jsonb_build_object('ok', true);
end;
$function$;

-- remove_workspace_member
CREATE OR REPLACE FUNCTION public.remove_workspace_member(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ws uuid := private.current_workspace_id();
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if ws is null or not exists (select 1 from public.workspace_members
                                where workspace_id = ws and user_id = (select auth.uid()) and role = 'owner') then
    raise exception 'Only the owner can remove members' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'Use leave instead' using errcode = '22023';
  end if;
  perform private.end_membership(ws, p_user);
end;
$function$;

-- report_client_error
CREATE OR REPLACE FUNCTION public.report_client_error(p_error_id uuid, p_route text, p_message text, p_app_version text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if not private.consume_rate_limit('client_error', 20, interval '1 hour') then
    return;
  end if;
  insert into public.client_errors (user_id, error_id, route, message, app_version)
  values ((select auth.uid()), p_error_id, left(p_route, 300), left(p_message, 500), left(p_app_version, 40));
end;
$function$;

-- restore_item
CREATE OR REPLACE FUNCTION public.restore_item(p_kind text, p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  cutoff  timestamptz := now() - interval '30 days';
  n       integer;
  removed timestamptz;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if private.current_workspace_id() is null then
    raise exception 'Not a workspace member' using errcode = '42501';
  end if;
  case p_kind
    when 'opportunity' then
      update public.opportunities set deleted_at = null, deleted_by = null where id = p_id and deleted_at > cutoff;
    when 'project' then
      update public.projects set deleted_at = null, deleted_by = null where id = p_id and deleted_at > cutoff;
    when 'task' then
      update public.tasks set deleted_at = null, deleted_by = null where id = p_id and deleted_at > cutoff;
    when 'event' then
      update public.calendar_events set deleted_at = null, deleted_by = null where id = p_id and deleted_at > cutoff;
    when 'note' then
      update public.notes n set deleted_at = null, deleted_by = null,
             folder_id = case when exists (select 1 from public.vault_folders f
                                            where f.id = n.folder_id and f.deleted_at is null)
                              then n.folder_id end
       where n.id = p_id and n.deleted_at > cutoff;
    when 'bookmark' then
      update public.bookmarks b set deleted_at = null, deleted_by = null,
             folder_id = case when exists (select 1 from public.vault_folders f
                                            where f.id = b.folder_id and f.deleted_at is null)
                              then b.folder_id end
       where b.id = p_id and b.deleted_at > cutoff;
    when 'file' then
      update public.files x set deleted_at = null, deleted_by = null,
             folder_id = case when exists (select 1 from public.vault_folders f
                                            where f.id = x.folder_id and f.deleted_at is null)
                              then x.folder_id end
       where x.id = p_id and x.deleted_at > cutoff and x.message_id is null;
    when 'folder' then
      if exists (select 1 from public.vault_folders f join public.vault_folders p on p.id = f.parent_id
                  where f.id = p_id and p.deleted_at is not null) then
        raise exception 'Restore the folder it was in first' using errcode = 'P0001';
      end if;
      select deleted_at into removed from public.vault_folders where id = p_id and deleted_at > cutoff;
      if removed is null then
        raise exception 'This item can no longer be restored' using errcode = 'P0002';
      end if;
      update public.vault_folders set deleted_at = null, deleted_by = null where id = p_id;
      with recursive tree as (
        select f.id from public.vault_folders f where f.parent_id = p_id and f.deleted_at = removed
        union all
        select f.id from public.vault_folders f join tree t on f.parent_id = t.id where f.deleted_at = removed
      )
      update public.vault_folders set deleted_at = null, deleted_by = null where id in (select id from tree);
      return;
    else
      raise exception 'Unknown kind %', p_kind using errcode = '22023';
  end case;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'This item can no longer be restored' using errcode = 'P0002';
  end if;
end;
$function$;

-- revoke_calendar_feed_token
CREATE OR REPLACE FUNCTION public.revoke_calendar_feed_token()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  delete from public.calendar_feed_tokens where user_id = (select auth.uid());
end;
$function$;

-- revoke_project_invitation
CREATE OR REPLACE FUNCTION public.revoke_project_invitation(p_invitation uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  inv public.project_guest_invitations%rowtype;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into inv from public.project_guest_invitations where id = p_invitation for update;
  if not found or not (private.is_room_member(inv.project_id)
                       or private.guest_role(inv.project_id) = 'project_admin') then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;
  if inv.revoked_at is null then
    update public.project_guest_invitations set revoked_at = now(), revoked_by = (select auth.uid())
     where id = inv.id;
    perform private.log_activity(inv.workspace_id, 'guest_invitation.revoked', 'Revoked a guest invitation',
      'security', 'project', inv.project_id, jsonb_build_object('invitation', inv.id), 'shared', inv.project_id, false);
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;

-- revoke_workspace_invitation
CREATE OR REPLACE FUNCTION public.revoke_workspace_invitation()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ws uuid := private.current_workspace_id();
  n  int;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if ws is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  update public.workspace_invitations set revoked_at = now()
   where workspace_id = ws and accepted_at is null and revoked_at is null;
  get diagnostics n = row_count;
  if n > 0 then
    perform private.log_activity(ws, 'invitation.revoked', 'Turned off the invite link', 'security',
                                 'workspace', ws);
  end if;
  return jsonb_build_object('ok', true, 'revoked', n);
end;
$function$;

-- save_checklist_as_template
CREATE OR REPLACE FUNCTION public.save_checklist_as_template(p_checklist uuid, p_title text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  tid uuid;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if not exists (select 1 from public.checklists where id = p_checklist) then
    raise exception 'Checklist not found' using errcode = 'P0002';
  end if;
  insert into public.templates (workspace_id, kind, title, body, created_by)
  values (private.current_workspace_id(), 'submission_checklist', btrim(p_title),
          jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('label', label) order by position)
                                                 from public.checklist_items where checklist_id = p_checklist), '[]'::jsonb)),
          (select auth.uid()))
  returning id into tid;
  return tid;
end;
$function$;

-- save_note
CREATE OR REPLACE FUNCTION public.save_note(p_id uuid, p_title text, p_body text, p_version integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  n public.notes%rowtype;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  update public.notes
     set title = btrim(p_title), body_md = p_body, version = version + 1
   where id = p_id and version = p_version and deleted_at is null
  returning * into n;
  if found then
    return jsonb_build_object('ok', true, 'version', n.version, 'updated_at', n.updated_at);
  end if;
  select * into n from public.notes where id = p_id and deleted_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;
  return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'version', n.version,
                            'title', n.title, 'body_md', n.body_md, 'updated_by', n.updated_by,
                            'updated_at', n.updated_at);
end;
$function$;

-- save_opportunity
CREATE OR REPLACE FUNCTION public.save_opportunity(p_id uuid, p_fields jsonb, p_dates jsonb DEFAULT '[]'::jsonb, p_source_url text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  r     public.opportunities := jsonb_populate_record(null::public.opportunities, p_fields);
  oid   uuid := p_id;
  ws    uuid;
  d     jsonb;
  kinds public.date_kind[] := '{}';
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if p_id is null then
    insert into public.opportunities (workspace_id, owner_id, visibility, type, title, organizer, description,
      official_url, registration_url, rules_url, rules_text, mode, location, eligibility_text, team_min, team_max,
      is_free, fee_amount, fee_currency, prizes, benefits, required_documents, tracks, tags, status)
    values (private.current_workspace_id(), (select auth.uid()), coalesce(r.visibility, 'shared'), r.type,
      btrim(r.title), r.organizer, r.description, r.official_url, r.registration_url, r.rules_url, r.rules_text,
      coalesce(r.mode, 'unknown'), r.location, r.eligibility_text, r.team_min, r.team_max, r.is_free,
      r.fee_amount, coalesce(r.fee_currency, 'INR'), r.prizes, r.benefits,
      coalesce(r.required_documents, '{}'), coalesce(r.tracks, '{}'), coalesce(r.tags, '{}'),
      coalesce(r.status, 'saved'))
    returning id, workspace_id into oid, ws;
  else
    update public.opportunities set
      visibility = coalesce(r.visibility, visibility), type = coalesce(r.type, type), title = btrim(r.title),
      organizer = r.organizer, description = r.description, official_url = r.official_url,
      registration_url = r.registration_url, rules_url = r.rules_url, rules_text = r.rules_text,
      mode = coalesce(r.mode, 'unknown'), location = r.location, eligibility_text = r.eligibility_text,
      team_min = r.team_min, team_max = r.team_max, is_free = r.is_free, fee_amount = r.fee_amount,
      fee_currency = coalesce(r.fee_currency, 'INR'), prizes = r.prizes, benefits = r.benefits,
      required_documents = coalesce(r.required_documents, '{}'), tracks = coalesce(r.tracks, '{}'),
      tags = coalesce(r.tags, '{}'), status = coalesce(r.status, status)
    where id = p_id and deleted_at is null
    returning workspace_id into ws;
    if not found then
      raise exception 'Opportunity not found' using errcode = 'P0002';
    end if;
  end if;

  -- Dates: one row per standard kind; kinds missing from the payload are removed.
  for d in select * from jsonb_array_elements(coalesce(p_dates, '[]')) loop
    if d ->> 'kind' = 'other' then
      raise exception 'Use a standard date kind' using errcode = '22023';
    end if;
    kinds := kinds || (d ->> 'kind')::public.date_kind;
    insert into public.opportunity_dates (workspace_id, opportunity_id, kind, all_day, on_date, at_time, source_timezone)
    values (ws, oid, (d ->> 'kind')::public.date_kind, (d ->> 'all_day')::boolean, (d ->> 'on_date')::date,
            (d ->> 'at_time')::timestamptz, nullif(d ->> 'source_timezone', ''))
    on conflict (opportunity_id, kind) where kind <> 'other' do update
      set all_day = excluded.all_day, on_date = excluded.on_date, at_time = excluded.at_time,
          source_timezone = excluded.source_timezone
      where (public.opportunity_dates.all_day, public.opportunity_dates.on_date, public.opportunity_dates.at_time,
             public.opportunity_dates.source_timezone)
            is distinct from (excluded.all_day, excluded.on_date, excluded.at_time, excluded.source_timezone);
  end loop;
  delete from public.opportunity_dates where opportunity_id = oid and kind <> all (kinds) and kind <> 'other';

  if nullif(btrim(p_source_url), '') is not null then
    insert into public.opportunity_sources (workspace_id, opportunity_id, url, normalized_url, domain, is_primary)
    values (ws, oid, btrim(p_source_url), private.normalize_url(p_source_url),
            lower(substring(btrim(p_source_url) from '^https?://([^/:?#]+)')),
            not exists (select 1 from public.opportunity_sources where opportunity_id = oid and is_primary))
    on conflict (opportunity_id, normalized_url) do nothing;
  end if;

  return oid;
end;
$function$;

-- save_push_subscription
CREATE OR REPLACE FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := (select auth.uid());
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300));
  insert into public.notification_preferences (user_id, push_enabled) values (uid, true)
  on conflict (user_id) do update set push_enabled = true;
end;
$function$;

-- save_radar_push_subscription
CREATE OR REPLACE FUNCTION public.save_radar_push_subscription(p_subscription jsonb, p_platform text DEFAULT 'web'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_endpoint text;
  v_p256dh text;
  v_auth text;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_platform not in ('web', 'android_fcm') then
    raise exception 'Invalid platform' using errcode = '22023';
  end if;

  v_endpoint := coalesce(
    p_subscription ->> 'endpoint',
    'https://fcm.local/' || v_uid::text || '/' || p_platform
  );
  v_p256dh := coalesce(p_subscription -> 'keys' ->> 'p256dh', 'local-web-push-public-key-stub');
  v_auth := coalesce(p_subscription -> 'keys' ->> 'auth', 'local-web-push-auth');

  delete from public.push_subscriptions where endpoint = v_endpoint;

  insert into public.push_subscriptions (
    user_id, endpoint, p256dh, auth, subscription, platform, user_agent
  )
  values (
    v_uid, v_endpoint, v_p256dh, v_auth, p_subscription, p_platform, coalesce(p_subscription ->> 'userAgent', 'web')
  );

  insert into public.notification_preferences (user_id, push_enabled)
  values (v_uid, true)
  on conflict (user_id) do update set push_enabled = true;
end;
$function$;

-- search_workspace
CREATE OR REPLACE FUNCTION public.search_workspace(p_q text, p_kinds text[] DEFAULT NULL::text[], p_limit integer DEFAULT 40)
 RETURNS TABLE(kind text, id uuid, title text, snippet text, project_id uuid, folder_id uuid, rank real, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  q    tsquery := private.prefix_tsquery(p_q);
  lim  integer := least(greatest(coalesce(p_limit, 40), 1), 100);
  hl   text := 'StartSel=⟦, StopSel=⟧, MaxWords=22, MinWords=6, MaxFragments=1';
  hall text := 'StartSel=⟦, StopSel=⟧, HighlightAll=true';
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if q is null or numnode(q) = 0 then
    return;
  end if;
  return query
  select r.* from (
    (select 'note'::text, n.id, ts_headline('english', n.title, q, hall),
            ts_headline('english', n.body_md, q, hl), n.project_id, n.folder_id, ts_rank(n.search, q), n.updated_at
       from public.notes n
      where n.deleted_at is null and n.search @@ q and (p_kinds is null or 'note' = any (p_kinds))
      order by 7 desc limit lim)
    union all
    (select 'bookmark', b.id, ts_headline('english', b.title, q, hall),
            ts_headline('english', coalesce(b.description, b.url), q, hl), b.project_id, b.folder_id,
            ts_rank(b.search, q), b.updated_at
       from public.bookmarks b
      where b.deleted_at is null and b.search @@ q and (p_kinds is null or 'bookmark' = any (p_kinds))
      order by 7 desc limit lim)
    union all
    (select 'file', f.id, ts_headline('english', f.file_name, q, hall), null::text, f.project_id, f.folder_id,
            ts_rank(f.search, q), f.created_at
       from public.files f
      where f.deleted_at is null and f.upload_state = 'stored' and f.search @@ q
        and (p_kinds is null or 'file' = any (p_kinds))
      order by 7 desc limit lim)
    union all
    (select 'message', m.id, null::text, ts_headline('english', m.body, q, hl), m.project_id, null::uuid,
            ts_rank(m.search, q), m.created_at
       from public.messages m
      where m.deleted_at is null and m.search @@ q and (p_kinds is null or 'message' = any (p_kinds))
      order by 7 desc limit lim)
    union all
    (select 'opportunity', o.id, ts_headline('english', o.title, q, hall),
            ts_headline('english', coalesce(o.description, ''), q, hl), null::uuid, null::uuid,
            ts_rank(o.search, q), o.updated_at
       from public.opportunities o
      where o.deleted_at is null and o.search @@ q and (p_kinds is null or 'opportunity' = any (p_kinds))
      order by 7 desc limit lim)
    union all
    (select 'task', t.id, ts_headline('english', t.title, q, hall),
            ts_headline('english', coalesce(t.description, ''), q, hl), t.project_id, null::uuid,
            ts_rank(t.search, q), t.updated_at
       from public.tasks t
      where t.deleted_at is null and t.search @@ q and (p_kinds is null or 'task' = any (p_kinds))
      order by 7 desc limit lim)
    union all
    (select 'project', p.id, ts_headline('english', p.name, q, hall),
            ts_headline('english', coalesce(p.summary, ''), q, hl), p.id, null::uuid,
            ts_rank(p.search, q), p.updated_at
       from public.projects p
      where p.deleted_at is null and p.search @@ q and (p_kinds is null or 'project' = any (p_kinds))
      order by 7 desc limit lim)
  ) r (kind, id, title, snippet, project_id, folder_id, rank, updated_at)
  order by r.rank desc, r.updated_at desc
  limit lim;
end;
$function$;

-- send_test_notification
CREATE OR REPLACE FUNCTION public.send_test_notification()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := (select auth.uid());
  ws  uuid;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if uid is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_SIGNED_IN');
  end if;
  if not private.consume_rate_limit('push.test', 5, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  ws := private.current_workspace_id();
  if ws is null then
    select workspace_id into ws from public.project_guest_memberships
     where user_id = uid and removed_at is null limit 1;
  end if;
  if ws is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  insert into public.notifications (workspace_id, recipient_id, type, title, body, link_path, dedupe_key)
  values (ws, uid, 'push.test', 'Test notification', 'Notifications are working on this device.',
          '/notifications', 'push.test:' || gen_random_uuid());
  return jsonb_build_object('ok', true);
end;
$function$;

-- set_active_workspace
CREATE OR REPLACE FUNCTION public.set_active_workspace(p_workspace uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if not private.is_member(p_workspace) then
    raise exception 'Not a member of that workspace' using errcode = '42501';
  end if;
  update public.profiles set active_workspace_id = p_workspace where id = (select auth.uid());
end;
$function$;

-- set_guest_role
CREATE OR REPLACE FUNCTION public.set_guest_role(p_membership uuid, p_role guest_role)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g      public.project_guest_memberships%rowtype;
  member boolean;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  select * into g from public.project_guest_memberships where id = p_membership and removed_at is null for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;
  member := private.is_room_member(g.project_id);
  if not member and (private.guest_role(g.project_id) is distinct from 'project_admin'
                     or p_role = 'project_admin' or g.role = 'project_admin') then
    return jsonb_build_object('ok', false, 'code', '42501');
  end if;
  if g.role is distinct from p_role then
    update public.project_guest_memberships
       set role = p_role, role_changed_at = now(), role_changed_by = (select auth.uid())
     where id = g.id;
    perform private.log_activity(g.workspace_id, 'guest.role_changed',
      coalesce((select display_name from public.profiles where id = g.user_id), 'A guest') || ' is now a '
        || replace(p_role::text, '_', ' '),
      'security', 'project', g.project_id, '{}', 'shared', g.project_id, false);
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;

-- start_extraction_run
CREATE OR REPLACE FUNCTION public.start_extraction_run(p_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ws  uuid := private.current_workspace_id();
  rid uuid;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if (select auth.uid()) is null or ws is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_MEMBER');
  end if;
  if p_url is null or char_length(p_url) > 2048 or p_url !~* '^https?://[^\s]+$' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_URL');
  end if;
  if not private.consume_rate_limit('extract', 20, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  insert into public.extraction_runs (workspace_id, requested_by, source_url)
  values (ws, (select auth.uid()), p_url)
  returning id into rid;
  return jsonb_build_object('ok', true, 'run_id', rid);
end;
$function$;

-- update_workspace
CREATE OR REPLACE FUNCTION public.update_workspace(p_name text, p_emoji text, p_max_members smallint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ws uuid := private.current_workspace_id();
  n  integer;
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if ws is null then
    raise exception 'Not a member' using errcode = '42501';
  end if;
  if p_max_members is not null then
    if not exists (select 1 from public.workspace_members where workspace_id = ws
                    and user_id = (select auth.uid()) and role = 'owner') then
      raise exception 'Only the owner can change the member limit' using errcode = '42501';
    end if;
    select count(*) into n from public.workspace_members where workspace_id = ws;
    if p_max_members < greatest(n, 2) then
      raise exception 'The limit cannot be below the current number of members' using errcode = '22023';
    end if;
  end if;
  if p_name is not null and char_length(btrim(p_name)) not between 1 and 60 then
    raise exception 'Workspace name must be 1–60 characters' using errcode = '22023';
  end if;
  update public.workspaces
     set name = coalesce(btrim(p_name), name),
         emoji = case when p_emoji is null then emoji else nullif(btrim(p_emoji), '') end,
         max_members = coalesce(p_max_members, max_members)
   where id = ws;
end;
$function$;

-- workspace_usage
CREATE OR REPLACE FUNCTION public.workspace_usage()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ws uuid := private.current_workspace_id();
begin
  if private.is_oauth_client() then
    raise exception 'OAuth clients cannot call this function' using errcode = '42501';
  end if;
  if ws is null then
    raise exception 'Not a workspace member' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'members',        (select count(*) from public.workspace_members where workspace_id = ws),
    'opportunities',  (select count(*) from public.opportunities where workspace_id = ws and deleted_at is null),
    'projects',       (select count(*) from public.projects where workspace_id = ws and deleted_at is null),
    'tasks',          (select count(*) from public.tasks where workspace_id = ws and deleted_at is null),
    'notes',          (select count(*) from public.notes where workspace_id = ws and deleted_at is null),
    'messages',       (select count(*) from public.messages where workspace_id = ws and deleted_at is null),
    'files',          (select count(*) from public.files where workspace_id = ws and deleted_at is null
                                                          and upload_state = 'stored'),
    'storage_bytes',  (select coalesce(sum(size_bytes), 0) from public.files
                        where workspace_id = ws and deleted_at is null and upload_state = 'stored'),
    'trash_bytes',    (select coalesce(sum(size_bytes), 0) from public.files
                        where workspace_id = ws and deleted_at is not null),
    'database_bytes', pg_database_size(current_database())
  );
end;
$function$;

------------------------------------------------------------------------------------------
-- 7. Per-user rate limit RPC for Phase 1 MCP read tools (30 reads / minute / user)
------------------------------------------------------------------------------------------
create or replace function public.mcp_consume_rate_limit()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_oauth_client() then
    raise exception 'OAuth client token required' using errcode = '42501';
  end if;
  if not private.consume_rate_limit('mcp_read', 30, interval '1 minute') then
    raise exception 'Rate limit reached' using errcode = 'P0001', hint = 'RATE_LIMITED';
  end if;
end;
$$;

revoke all on function public.mcp_consume_rate_limit() from public, anon, authenticated;
grant execute on function public.mcp_consume_rate_limit() to authenticated;
