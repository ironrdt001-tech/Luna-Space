-- MCP Phase 2 (To-Dos): add_todo and update_todo ONLY (no deleting).
-- Direct INSERT/UPDATE/DELETE on public.tasks remain BLOCKED for OAuth tokens
-- (Phase 1 restrictive policies stay intact). OAuth tokens can mutate tasks ONLY
-- through the two strictly validated SECURITY DEFINER RPCs below:
--   - public.mcp_add_todo(...)
--   - public.mcp_update_todo(...)

------------------------------------------------------------------------------------------
-- 1. Idempotency key for safe retries on add_todo
------------------------------------------------------------------------------------------
alter table public.tasks
  add column if not exists client_request_id text
  check (client_request_id is null or char_length(btrim(client_request_id)) between 1 and 128);

create unique index if not exists tasks_mcp_client_request_uidx
  on public.tasks (workspace_id, owner_id, client_request_id)
  where client_request_id is not null;

------------------------------------------------------------------------------------------
-- 2. public.mcp_add_todo — strictly scoped OAuth-only task creation with idempotency
------------------------------------------------------------------------------------------
create or replace function public.mcp_add_todo(
  p_workspace_id uuid,
  p_title text,
  p_client_request_id text,
  p_description text default null,
  p_project_id uuid default null,
  p_visibility public.visibility default 'shared',
  p_status public.task_status default 'todo',
  p_priority public.task_priority default 'medium',
  p_assignee_id uuid default null,
  p_due_date date default null,
  p_tags text[] default '{}'::text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid        uuid := (select auth.uid());
  v_req_id   text := btrim(coalesce(p_client_request_id, ''));
  v_title    text := btrim(coalesce(p_title, ''));
  v_tags     text[] := '{}'::text[];
  v_tag      text;
  v_existing public.tasks%rowtype;
  v_row      public.tasks%rowtype;
  v_proj_nm  text;
begin
  -- 1. OAuth client only (blocks normal web sessions and anon callers).
  if uid is null or not private.is_oauth_client() then
    raise exception 'OAuth client token required' using errcode = '42501';
  end if;

  -- 2. Explicit workspace_id MUST match explicit x-workspace-id + membership (zero fallback).
  if p_workspace_id is null or p_workspace_id is distinct from private.current_workspace_id() then
    raise exception 'Workspace mismatch or access denied' using errcode = '42501';
  end if;

  -- 3. Per-user write rate limit (10 writes / minute / user).
  if not private.consume_rate_limit('mcp_write', 10, interval '1 minute') then
    raise exception 'Rate limit reached' using errcode = 'P0001', hint = 'RATE_LIMITED';
  end if;

  -- 4. Validate inputs.
  if char_length(v_req_id) not between 1 and 128 then
    raise exception 'client_request_id must be 1–128 characters' using errcode = '22023';
  end if;
  if char_length(v_title) not between 1 and 300 then
    raise exception 'Title must be 1–300 characters' using errcode = '22023';
  end if;
  if p_description is not null and char_length(p_description) > 20000 then
    raise exception 'Description must be at most 20000 characters' using errcode = '22023';
  end if;
  if p_visibility is null or p_status is null or p_priority is null then
    raise exception 'visibility, status, and priority cannot be null' using errcode = '22023';
  end if;

  if p_tags is not null then
    if cardinality(p_tags) > 20 then
      raise exception 'At most 20 tags are allowed' using errcode = '22023';
    end if;
    foreach v_tag in array p_tags loop
      v_tag := btrim(coalesce(v_tag, ''));
      if char_length(v_tag) not between 1 and 50 then
        raise exception 'Each tag must be 1–50 characters' using errcode = '22023';
      end if;
      v_tags := array_append(v_tags, v_tag);
    end loop;
  end if;

  -- 5. Idempotency check (retry-safe without duplicate tasks).
  select * into v_existing
    from public.tasks
   where workspace_id = p_workspace_id
     and owner_id = uid
     and client_request_id = v_req_id;
  if found then
    if v_existing.deleted_at is not null then
      raise exception 'This request ID belongs to a deleted task' using errcode = 'P0001';
    end if;
    select name into v_proj_nm from public.projects where id = v_existing.project_id;
    return jsonb_build_object(
      'created', false,
      'task', jsonb_build_object(
        'id', v_existing.id,
        'title', v_existing.title,
        'description', v_existing.description,
        'status', v_existing.status,
        'priority', v_existing.priority,
        'visibility', v_existing.visibility,
        'project_id', v_existing.project_id,
        'project_name', v_proj_nm,
        'assignee_id', v_existing.assignee_id,
        'owner_id', v_existing.owner_id,
        'due_date', v_existing.due_date,
        'due_at', v_existing.due_at,
        'due_timezone', v_existing.due_timezone,
        'tags', v_existing.tags,
        'completed_at', v_existing.completed_at,
        'updated_at', v_existing.updated_at,
        'client_request_id', v_existing.client_request_id
      )
    );
  end if;

  -- 6. Validate optional project reference.
  if p_project_id is not null then
    if p_visibility <> 'shared' then
      raise exception 'Project tasks must have shared visibility' using errcode = '22023';
    end if;
    select name into v_proj_nm
      from public.projects p
     where p.id = p_project_id
       and p.workspace_id = p_workspace_id
       and p.deleted_at is null
       and (p.visibility = 'shared' or p.owner_id = uid);
    if not found then
      raise exception 'Project not found' using errcode = 'P0002';
    end if;
  end if;

  -- 7. Validate optional assignee belongs to this workspace.
  if p_assignee_id is not null and not exists (
    select 1 from public.workspace_members m
     where m.workspace_id = p_workspace_id and m.user_id = p_assignee_id
  ) then
    raise exception 'Assignee is not a member of this workspace' using errcode = '22023';
  end if;

  -- 8. Insert task (never guest_visible, never deleted, pure date-only due_date).
  begin
    insert into public.tasks (
      workspace_id,
      owner_id,
      visibility,
      project_id,
      parent_task_id,
      title,
      description,
      status,
      priority,
      assignee_id,
      due_date,
      due_at,
      due_timezone,
      tags,
      guest_visible,
      client_request_id,
      deleted_at,
      deleted_by
    )
    values (
      p_workspace_id,
      uid,
      p_visibility,
      p_project_id,
      null,
      v_title,
      p_description,
      p_status,
      p_priority,
      p_assignee_id,
      p_due_date,
      null,
      null,
      v_tags,
      false,
      v_req_id,
      null,
      null
    )
    returning * into v_row;
  exception when unique_violation then
    select * into v_existing
      from public.tasks
     where workspace_id = p_workspace_id
       and owner_id = uid
       and client_request_id = v_req_id;
    if not found or v_existing.deleted_at is not null then
      raise exception 'Could not create task due to duplicate request ID' using errcode = 'P0001';
    end if;
    select name into v_proj_nm from public.projects where id = v_existing.project_id;
    return jsonb_build_object(
      'created', false,
      'task', jsonb_build_object(
        'id', v_existing.id,
        'title', v_existing.title,
        'description', v_existing.description,
        'status', v_existing.status,
        'priority', v_existing.priority,
        'visibility', v_existing.visibility,
        'project_id', v_existing.project_id,
        'project_name', v_proj_nm,
        'assignee_id', v_existing.assignee_id,
        'owner_id', v_existing.owner_id,
        'due_date', v_existing.due_date,
        'due_at', v_existing.due_at,
        'due_timezone', v_existing.due_timezone,
        'tags', v_existing.tags,
        'completed_at', v_existing.completed_at,
        'updated_at', v_existing.updated_at,
        'client_request_id', v_existing.client_request_id
      )
    );
  end;

  return jsonb_build_object(
    'created', true,
    'task', jsonb_build_object(
      'id', v_row.id,
      'title', v_row.title,
      'description', v_row.description,
      'status', v_row.status,
      'priority', v_row.priority,
      'visibility', v_row.visibility,
      'project_id', v_row.project_id,
      'project_name', v_proj_nm,
      'assignee_id', v_row.assignee_id,
      'owner_id', v_row.owner_id,
      'due_date', v_row.due_date,
      'due_at', v_row.due_at,
      'due_timezone', v_row.due_timezone,
      'tags', v_row.tags,
      'completed_at', v_row.completed_at,
      'updated_at', v_row.updated_at,
      'client_request_id', v_row.client_request_id
    )
  );
end;
$$;

revoke all on function public.mcp_add_todo(
  uuid, text, text, text, uuid, public.visibility, public.task_status, public.task_priority, uuid, date, text[]
) from public, anon, authenticated;
grant execute on function public.mcp_add_todo(
  uuid, text, text, text, uuid, public.visibility, public.task_status, public.task_priority, uuid, date, text[]
) to authenticated;

------------------------------------------------------------------------------------------
-- 3. public.mcp_update_todo — strictly allowlisted non-deleting OAuth-only task update
------------------------------------------------------------------------------------------
create or replace function public.mcp_update_todo(
  p_workspace_id uuid,
  p_task_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid           uuid := (select auth.uid());
  v_key         text;
  v_allowed     constant text[] := array['title','description','status','priority','due_date','assignee_id','tags'];
  v_task        public.tasks%rowtype;
  v_title       text;
  v_description text;
  v_status      public.task_status;
  v_priority    public.task_priority;
  v_due_date    date;
  v_due_at      timestamptz;
  v_due_tz      text;
  v_assignee_id uuid;
  v_tags        text[];
  v_tag         text;
  v_raw_tag     text;
  v_proj_nm     text;
begin
  -- 1. OAuth client only.
  if uid is null or not private.is_oauth_client() then
    raise exception 'OAuth client token required' using errcode = '42501';
  end if;

  -- 2. Explicit workspace_id MUST match explicit x-workspace-id + membership (zero fallback).
  if p_workspace_id is null or p_workspace_id is distinct from private.current_workspace_id() then
    raise exception 'Workspace mismatch or access denied' using errcode = '42501';
  end if;

  -- 3. Per-user write rate limit (10 writes / minute / user).
  if not private.consume_rate_limit('mcp_write', 10, interval '1 minute') then
    raise exception 'Rate limit reached' using errcode = 'P0001', hint = 'RATE_LIMITED';
  end if;

  -- 4. Validate task ID & patch shape.
  if p_task_id is null then
    raise exception 'task_id is required' using errcode = '22023';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'patch must be a JSON object' using errcode = '22023';
  end if;
  if not exists (select 1 from jsonb_object_keys(p_patch)) then
    raise exception 'At least one field must be provided' using errcode = '22023';
  end if;

  -- 5. Strict field allowlist (blocks deleted_at, deleted_by, owner_id, workspace_id, project_id, visibility, etc.).
  for v_key in select jsonb_object_keys(p_patch) loop
    if v_key <> all(v_allowed) then
      raise exception 'Field % cannot be modified via MCP', v_key using errcode = '42501';
    end if;
  end loop;

  -- 6. Load task inside workspace, ensure not deleted and visible to caller.
  select * into v_task
    from public.tasks
   where id = p_task_id
     and workspace_id = p_workspace_id
     and deleted_at is null
   for update;
  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  if v_task.project_id is not null then
    select name into v_proj_nm
      from public.projects p
     where p.id = v_task.project_id
       and p.workspace_id = p_workspace_id
       and p.deleted_at is null
       and (p.visibility = 'shared' or p.owner_id = uid);
    if not found then
      raise exception 'Task not found' using errcode = 'P0002';
    end if;
  elsif v_task.visibility <> 'shared' and v_task.owner_id is distinct from uid then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  -- Start with existing values.
  v_title       := v_task.title;
  v_description := v_task.description;
  v_status      := v_task.status;
  v_priority    := v_task.priority;
  v_due_date    := v_task.due_date;
  v_due_at      := v_task.due_at;
  v_due_tz      := v_task.due_timezone;
  v_assignee_id := v_task.assignee_id;
  v_tags        := v_task.tags;

  -- 7. Validate & apply each present allowlisted field.
  if p_patch ? 'title' then
    if jsonb_typeof(p_patch -> 'title') <> 'string' then
      raise exception 'title must be a string' using errcode = '22023';
    end if;
    v_title := btrim(p_patch ->> 'title');
    if char_length(v_title) not between 1 and 300 then
      raise exception 'Title must be 1–300 characters' using errcode = '22023';
    end if;
  end if;

  if p_patch ? 'description' then
    if jsonb_typeof(p_patch -> 'description') = 'null' then
      v_description := null;
    elsif jsonb_typeof(p_patch -> 'description') = 'string' then
      v_description := p_patch ->> 'description';
      if char_length(v_description) > 20000 then
        raise exception 'Description must be at most 20000 characters' using errcode = '22023';
      end if;
    else
      raise exception 'description must be a string or null' using errcode = '22023';
    end if;
  end if;

  if p_patch ? 'status' then
    if jsonb_typeof(p_patch -> 'status') <> 'string' then
      raise exception 'status must be a string' using errcode = '22023';
    end if;
    v_status := (p_patch ->> 'status')::public.task_status;
  end if;

  if p_patch ? 'priority' then
    if jsonb_typeof(p_patch -> 'priority') <> 'string' then
      raise exception 'priority must be a string' using errcode = '22023';
    end if;
    v_priority := (p_patch ->> 'priority')::public.task_priority;
  end if;

  if p_patch ? 'due_date' then
    if jsonb_typeof(p_patch -> 'due_date') = 'null' then
      v_due_date := null;
    elsif jsonb_typeof(p_patch -> 'due_date') = 'string' then
      if (p_patch ->> 'due_date') !~ '^\d{4}-\d{2}-\d{2}$' then
        raise exception 'due_date must be YYYY-MM-DD' using errcode = '22023';
      end if;
      v_due_date := (p_patch ->> 'due_date')::date;
      -- Setting a date-only due_date clears any timed due_at/due_timezone (table check constraint).
      v_due_at := null;
      v_due_tz := null;
    else
      raise exception 'due_date must be YYYY-MM-DD or null' using errcode = '22023';
    end if;
  end if;

  if p_patch ? 'assignee_id' then
    if jsonb_typeof(p_patch -> 'assignee_id') = 'null' then
      v_assignee_id := null;
    elsif jsonb_typeof(p_patch -> 'assignee_id') = 'string' then
      v_assignee_id := (p_patch ->> 'assignee_id')::uuid;
      if not exists (
        select 1 from public.workspace_members m
         where m.workspace_id = p_workspace_id and m.user_id = v_assignee_id
      ) then
        raise exception 'Assignee is not a member of this workspace' using errcode = '22023';
      end if;
    else
      raise exception 'assignee_id must be a UUID string or null' using errcode = '22023';
    end if;
  end if;

  if p_patch ? 'tags' then
    if jsonb_typeof(p_patch -> 'tags') <> 'array' then
      raise exception 'tags must be an array of strings' using errcode = '22023';
    end if;
    if jsonb_array_length(p_patch -> 'tags') > 20 then
      raise exception 'At most 20 tags are allowed' using errcode = '22023';
    end if;
    v_tags := '{}'::text[];
    for v_raw_tag in select jsonb_array_elements_text(p_patch -> 'tags') loop
      v_tag := btrim(v_raw_tag);
      if char_length(v_tag) not between 1 and 50 then
        raise exception 'Each tag must be 1–50 characters' using errcode = '22023';
      end if;
      v_tags := array_append(v_tags, v_tag);
    end loop;
  end if;

  -- 8. Update ONLY allowlisted columns (never deleted_at, deleted_by, owner_id, workspace_id, project_id, visibility).
  update public.tasks
     set title       = v_title,
         description = v_description,
         status      = v_status,
         priority    = v_priority,
         due_date    = v_due_date,
         due_at      = v_due_at,
         due_timezone = v_due_tz,
         assignee_id = v_assignee_id,
         tags        = v_tags
   where id = p_task_id
     and workspace_id = p_workspace_id
     and deleted_at is null
  returning * into v_task;

  return jsonb_build_object(
    'task', jsonb_build_object(
      'id', v_task.id,
      'title', v_task.title,
      'description', v_task.description,
      'status', v_task.status,
      'priority', v_task.priority,
      'visibility', v_task.visibility,
      'project_id', v_task.project_id,
      'project_name', v_proj_nm,
      'assignee_id', v_task.assignee_id,
      'owner_id', v_task.owner_id,
      'due_date', v_task.due_date,
      'due_at', v_task.due_at,
      'due_timezone', v_task.due_timezone,
      'tags', v_task.tags,
      'completed_at', v_task.completed_at,
      'updated_at', v_task.updated_at,
      'client_request_id', v_task.client_request_id
    )
  );
end;
$$;

revoke all on function public.mcp_update_todo(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.mcp_update_todo(uuid, uuid, jsonb) to authenticated;
