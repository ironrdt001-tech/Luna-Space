-- Migration 0026 — Live personalized Hackathon Radar (tables, profile location/level, RPC).

------------------------------------------------------------------------------------------
-- 1. Global upcoming hackathons catalog (synced by scripts/sync-hackathons.ts)
------------------------------------------------------------------------------------------
create table public.hackathons (
  id uuid primary key default gen_random_uuid(),
  source text not null check (char_length(source) between 1 and 40),
  organizer text not null,
  title text not null,
  url text not null unique check (url ~ '^https?://[^\s/$.?#][^\s]*$'),
  start_date date,
  end_date date not null,
  prize_label text not null default '',
  tags text[] not null default '{}',
  mode text not null default 'online' check (mode in ('online', 'in-person', 'hybrid')),
  city text,
  country text,
  is_beginner_friendly boolean not null default false,
  updated_at timestamptz not null default now()
);

create index hackathons_end_date_idx on public.hackathons (end_date);
create index hackathons_tags_gin_idx on public.hackathons using gin (tags);

alter table public.hackathons enable row level security;

revoke all on table public.hackathons from anon, authenticated;
grant select on table public.hackathons to authenticated;

create policy hackathons_select on public.hackathons
  for select to authenticated
  using (true);

------------------------------------------------------------------------------------------
-- 2. Profiles: skills, city, country, and experience_level for hackathon matching
------------------------------------------------------------------------------------------
alter table public.profiles
  add column if not exists skills text[] not null default '{}',
  add column if not exists city text check (city is null or char_length(city) <= 100),
  add column if not exists country text check (country is null or char_length(country) <= 100),
  add column if not exists experience_level text check (
    experience_level is null or experience_level in ('beginner', 'intermediate', 'advanced')
  );

grant update (city, country, experience_level) on public.profiles to authenticated;

------------------------------------------------------------------------------------------
-- 3. User hackathon actions: clicked / saved / dismissed
------------------------------------------------------------------------------------------
create table public.user_hackathon_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  hackathon_id uuid not null references public.hackathons(id) on delete cascade,
  action text not null check (action in ('clicked', 'saved', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (user_id, hackathon_id, action)
);

create index user_hackathon_actions_user_idx on public.user_hackathon_actions (user_id, action);

alter table public.user_hackathon_actions enable row level security;

revoke all on table public.user_hackathon_actions from anon, authenticated;
grant select, insert, delete on table public.user_hackathon_actions to authenticated;

create policy user_hackathon_actions_select on public.user_hackathon_actions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy user_hackathon_actions_insert on public.user_hackathon_actions
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy user_hackathon_actions_delete on public.user_hackathon_actions
  for delete to authenticated
  using (user_id = (select auth.uid()));

------------------------------------------------------------------------------------------
-- 4. Personalized RPC: get_personalized_hackathons(p_user_id)
------------------------------------------------------------------------------------------
create or replace function public.get_personalized_hackathons(p_user_id uuid default auth.uid())
returns table (
  id uuid,
  source text,
  organizer text,
  title text,
  url text,
  start_date date,
  end_date date,
  prize_label text,
  tags text[],
  mode text,
  city text,
  country text,
  is_beginner_friendly boolean,
  updated_at timestamptz,
  match_score integer,
  match_reason text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := coalesce(p_user_id, (select auth.uid()));
  v_user_skills text[];
  v_team_skills text[];
  v_city text;
  v_country text;
  v_level text;
  v_ws uuid;
begin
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
$$;

revoke all on function public.get_personalized_hackathons(uuid) from public;
grant execute on function public.get_personalized_hackathons(uuid) to authenticated;
