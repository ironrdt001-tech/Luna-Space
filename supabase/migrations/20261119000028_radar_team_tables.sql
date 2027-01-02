-- Migration 0028 — Unify Radar team tables (`teams`, `team_members`, `team_hackathons`)
-- from master_schema.sql into supabase/migrations/ with strict workspace RLS,
-- explicit least-privilege grants, soft delete only, and automatic mirror triggers
-- from `public.workspaces` and `public.workspace_members` (ADR 0018).

------------------------------------------------------------------------------------------
-- 1. public.teams (1-to-1 mirror of public.workspaces)
------------------------------------------------------------------------------------------
create table if not exists public.teams (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 60),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  check (id = workspace_id)
);

-- Backfill existing workspaces.
insert into public.teams (id, workspace_id, name, created_by, created_at, deleted_at)
select w.id, w.id, w.name, w.created_by, w.created_at, w.deleted_at
  from public.workspaces w
on conflict (id) do update
   set name = excluded.name,
       deleted_at = excluded.deleted_at;

-- Keep public.teams mirrored whenever a workspace is created, renamed, or soft-deleted.
create or replace function private.sync_workspace_to_team_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.teams (id, workspace_id, name, created_by, created_at, deleted_at)
  values (new.id, new.id, new.name, new.created_by, new.created_at, new.deleted_at)
  on conflict (id) do update
     set name = excluded.name,
         deleted_at = excluded.deleted_at;
  return new;
end;
$$;

drop trigger if exists workspaces_sync_team_row on public.workspaces;
create trigger workspaces_sync_team_row
  after insert or update of name, deleted_at on public.workspaces
  for each row execute function private.sync_workspace_to_team_row();

alter table public.teams enable row level security;

revoke all on table public.teams from anon, authenticated;
grant select, insert, update on table public.teams to authenticated;

create policy teams_select on public.teams
  for select to authenticated
  using (workspace_id = (select private.current_workspace_id()) and deleted_at is null);

create policy teams_insert on public.teams
  for insert to authenticated
  with check (
    workspace_id = (select private.current_workspace_id())
    and id = workspace_id
    and (created_by is null or created_by = (select auth.uid()))
  );

create policy teams_update on public.teams
  for update to authenticated
  using (workspace_id = (select private.current_workspace_id()) and deleted_at is null)
  with check (
    workspace_id = (select private.current_workspace_id())
    and id = workspace_id
  );

------------------------------------------------------------------------------------------
-- 2. public.team_members (read-only mirror of public.workspace_members)
------------------------------------------------------------------------------------------
create table if not exists public.team_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  team_id      uuid not null references public.teams (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (team_id, user_id),
  check (team_id = workspace_id)
);

create index if not exists team_members_user_id_idx on public.team_members (user_id);
create index if not exists team_members_workspace_id_idx on public.team_members (workspace_id);

-- Backfill existing workspace memberships.
insert into public.team_members (workspace_id, team_id, user_id, role, joined_at)
select wm.workspace_id, wm.workspace_id, wm.user_id, wm.role, wm.joined_at
  from public.workspace_members wm
on conflict (team_id, user_id) do update
   set role = excluded.role;

-- Keep public.team_members mirrored whenever workspace_members changes.
create or replace function private.sync_workspace_member_to_team_member_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.team_members
     where team_id = old.workspace_id
       and user_id = old.user_id;
    return old;
  end if;

  insert into public.team_members (workspace_id, team_id, user_id, role, joined_at)
  values (new.workspace_id, new.workspace_id, new.user_id, new.role, new.joined_at)
  on conflict (team_id, user_id) do update
     set role = excluded.role;
  return new;
end;
$$;

drop trigger if exists workspace_members_sync_team_member_row on public.workspace_members;
create trigger workspace_members_sync_team_member_row
  after insert or update of role or delete on public.workspace_members
  for each row execute function private.sync_workspace_member_to_team_member_row();

alter table public.team_members enable row level security;

-- Read-only via PostgREST: membership changes must go through workspace_members RPCs
-- so nobody can self-join another team or remove teammates directly.
revoke all on table public.team_members from anon, authenticated;
grant select on table public.team_members to authenticated;

create policy team_members_select on public.team_members
  for select to authenticated
  using (workspace_id = (select private.current_workspace_id()));

------------------------------------------------------------------------------------------
-- 3. public.team_hackathons (saved hackathons scoped strictly to active workspace)
------------------------------------------------------------------------------------------
create table if not exists public.team_hackathons (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  team_id      uuid not null references public.teams (id) on delete cascade,
  hackathon_id uuid not null references public.hackathons (id) on delete cascade,
  notified_24h boolean not null default false,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  unique (team_id, hackathon_id),
  check (team_id = workspace_id)
);

create index if not exists team_hackathons_workspace_active_idx
  on public.team_hackathons (workspace_id)
  where deleted_at is null;

-- Populate workspace_id/team_id and created_by before RLS checks so frontend
-- upsert({ team_id, hackathon_id }) works without changing caller payloads.
create or replace function private.prepare_team_hackathon()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.workspace_id := coalesce(new.workspace_id, new.team_id);
  new.team_id := coalesce(new.team_id, new.workspace_id);
  new.created_by := coalesce(new.created_by, (select auth.uid()));
  return new;
end;
$$;

drop trigger if exists team_hackathons_prepare on public.team_hackathons;
create trigger team_hackathons_prepare
  before insert on public.team_hackathons
  for each row execute function private.prepare_team_hackathon();

alter table public.team_hackathons enable row level security;

revoke all on table public.team_hackathons from anon, authenticated;
grant select, insert, update on table public.team_hackathons to authenticated;

create policy team_hackathons_select on public.team_hackathons
  for select to authenticated
  using (workspace_id = (select private.current_workspace_id()) and deleted_at is null);

create policy team_hackathons_insert on public.team_hackathons
  for insert to authenticated
  with check (
    workspace_id = (select private.current_workspace_id())
    and team_id = workspace_id
    and (created_by is null or created_by = (select auth.uid()))
  );

create policy team_hackathons_update on public.team_hackathons
  for update to authenticated
  using (workspace_id = (select private.current_workspace_id()) and deleted_at is null)
  with check (
    workspace_id = (select private.current_workspace_id())
    and team_id = workspace_id
  );
