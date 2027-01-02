-- Migration 0028: Radar team tables (teams, team_members, team_hackathons) — strict RLS,
-- mirror triggers from workspaces/workspace_members, soft delete only, and isolation checks.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

create function pg_temp.new_user(p_id uuid, p_email text) returns uuid language sql as $$
  insert into auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data)
  values (p_id, p_email, 'authenticated', 'authenticated', now(),
          jsonb_build_object('display_name', initcap(split_part(p_email, '@', 1))))
  returning id;
$$;
create function pg_temp.login(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  select set_config('request.headers', '{}', true);
  select set_config('role', 'authenticated', true);
$$;
create function pg_temp.use_ws(p_ws uuid) returns void language sql as $$
  select set_config('request.headers', json_build_object('x-workspace-id', p_ws)::text, true);
$$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  select set_config('request.headers', '{}', true);
  select set_config('role', 'anon', true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('request.jwt.claims', '', true);
  select set_config('request.headers', '{}', true);
  select set_config('role', 'postgres', true);
$$;

-- 1–3. RLS enabled on all three tables
select is(
  (select relrowsecurity from pg_class where relname = 'teams' and relnamespace = 'public'::regnamespace),
  true, 'teams has RLS enabled'
);
select is(
  (select relrowsecurity from pg_class where relname = 'team_members' and relnamespace = 'public'::regnamespace),
  true, 'team_members has RLS enabled'
);
select is(
  (select relrowsecurity from pg_class where relname = 'team_hackathons' and relnamespace = 'public'::regnamespace),
  true, 'team_hackathons has RLS enabled'
);

-- 4–6. anon denied on all three tables
select pg_temp.as_anon();
select throws_ok($$select * from public.teams$$, '42501', null, 'anon cannot read teams');
select throws_ok($$select * from public.team_members$$, '42501', null, 'anon cannot read team_members');
select throws_ok($$select * from public.team_hackathons$$, '42501', null, 'anon cannot read team_hackathons');
select pg_temp.logout();

-- Seed users and a hackathon
select pg_temp.new_user('aaaaaaaa-0000-0000-0000-0000000000a1', 'ana@pgtap-rteam.test');
select pg_temp.new_user('bbbbbbbb-0000-0000-0000-0000000000b1', 'ben@pgtap-rteam.test');
select pg_temp.new_user('cccccccc-0000-0000-0000-0000000000c1', 'olu@pgtap-rteam.test');

insert into public.hackathons (id, source, organizer, title, url, end_date)
values ('eeeeeeee-0000-0000-0000-0000000000e1', 'devpost', 'Luna Org', 'Radar Test Hack',
        'https://devpost.com/radar-test-hack', current_date + 10);

create temp table ids (name text primary key, id uuid) on commit drop;
grant all on ids to authenticated;
create function pg_temp.id(p text) returns uuid language sql as $$ select id from ids where name = p $$;

-- 7–8. Ana creates Alpha Team and Gamma Team; Olu creates Beta Team
select pg_temp.login('aaaaaaaa-0000-0000-0000-0000000000a1');
insert into ids select 'alpha', public.create_workspace('Alpha Team');
insert into ids select 'gamma', public.create_workspace('Gamma Team');
select pg_temp.use_ws(pg_temp.id('alpha'));
create temp table alpha_inv on commit drop as select public.create_workspace_invitation() ->> 'token' as t;
grant all on alpha_inv to authenticated;

select is(
  (select name from public.teams where id = pg_temp.id('alpha')),
  'Alpha Team', 'create_workspace mirrors into public.teams'
);
select is(
  (select role from public.team_members where team_id = pg_temp.id('alpha') and user_id = 'aaaaaaaa-0000-0000-0000-0000000000a1'),
  'owner', 'create_workspace mirrors owner into public.team_members'
);

-- Ben joins Alpha Team; Olu creates Beta Team
select pg_temp.login('bbbbbbbb-0000-0000-0000-0000000000b1');
select public.accept_workspace_invitation((select t from alpha_inv));

select pg_temp.login('cccccccc-0000-0000-0000-0000000000c1');
insert into ids select 'beta', public.create_workspace('Beta Team');

-- 9–12. Owner and member access + saving a hackathon using only (team_id, hackathon_id)
select pg_temp.login('aaaaaaaa-0000-0000-0000-0000000000a1');
select pg_temp.use_ws(pg_temp.id('alpha'));
select is((select count(*)::int from public.teams), 1, 'owner Ana reads Alpha team row');

select pg_temp.login('bbbbbbbb-0000-0000-0000-0000000000b1');
select pg_temp.use_ws(pg_temp.id('alpha'));
select is((select count(*)::int from public.team_members), 2, 'member Ben reads both Alpha team_members');
select lives_ok(
  format($$insert into public.team_hackathons (team_id, hackathon_id) values (%L, 'eeeeeeee-0000-0000-0000-0000000000e1')$$,
         pg_temp.id('alpha')),
  'member Ben can save a hackathon passing only team_id and hackathon_id'
);

select pg_temp.login('aaaaaaaa-0000-0000-0000-0000000000a1');
select pg_temp.use_ws(pg_temp.id('alpha'));
insert into ids select 'th', (select id from public.team_hackathons where team_id = pg_temp.id('alpha') limit 1);
select is((select count(*)::int from public.team_hackathons), 1, 'owner Ana sees Ben''s saved team hackathon');

-- 13–14. Direct INSERT/DELETE on team_members rejected
select pg_temp.login('cccccccc-0000-0000-0000-0000000000c1');
select pg_temp.use_ws(pg_temp.id('alpha'));
select throws_ok(
  format($$insert into public.team_members (workspace_id, team_id, user_id, role) values (%L, %L, 'cccccccc-0000-0000-0000-0000000000c1', 'owner')$$,
         pg_temp.id('alpha'), pg_temp.id('alpha')),
  '42501', null, 'outsider cannot self-insert into team_members'
);
select pg_temp.login('aaaaaaaa-0000-0000-0000-0000000000a1');
select pg_temp.use_ws(pg_temp.id('alpha'));
select throws_ok(
  format($$delete from public.team_members where team_id = %L and user_id = 'bbbbbbbb-0000-0000-0000-0000000000b1'$$,
         pg_temp.id('alpha')),
  '42501', null, 'nobody can DELETE directly from team_members'
);

-- 15–20. Outsider Olu isolation (exact IDs + forged x-workspace-id header)
select pg_temp.login('cccccccc-0000-0000-0000-0000000000c1');
select pg_temp.use_ws(pg_temp.id('alpha'));
select is((select count(*)::int from public.teams where id = pg_temp.id('alpha')), 0,
          'outsider Olu sees 0 rows from Alpha teams even with forged header');
select is((select count(*)::int from public.team_members where team_id = pg_temp.id('alpha')), 0,
          'outsider Olu sees 0 rows from Alpha team_members even with forged header');
select is((select count(*)::int from public.team_hackathons where id = pg_temp.id('th')), 0,
          'outsider Olu sees 0 rows from Alpha team_hackathons even by exact ID and forged header');
select throws_ok(
  format($$insert into public.team_hackathons (team_id, hackathon_id) values (%L, 'eeeeeeee-0000-0000-0000-0000000000e1')$$,
         pg_temp.id('alpha')),
  '42501', null, 'outsider Olu cannot insert into Alpha team_hackathons'
);
update public.teams set name = 'Hacked Team' where id = pg_temp.id('alpha');
update public.team_hackathons set notified_24h = true where id = pg_temp.id('th');

select pg_temp.login('aaaaaaaa-0000-0000-0000-0000000000a1');
select pg_temp.use_ws(pg_temp.id('alpha'));
select is((select name from public.teams where id = pg_temp.id('alpha')), 'Alpha Team',
          'outsider Olu cannot update Alpha team name');
select is((select notified_24h from public.team_hackathons where id = pg_temp.id('th')), false,
          'outsider Olu cannot update Alpha team_hackathons');

-- 21–23. No hard DELETE; soft delete sets deleted_at and excludes row from active queries
select throws_ok(
  format($$delete from public.teams where id = %L$$, pg_temp.id('alpha')),
  '42501', null, 'hard DELETE on teams is denied even for owner'
);
select throws_ok(
  format($$delete from public.team_hackathons where id = %L$$, pg_temp.id('th')),
  '42501', null, 'hard DELETE on team_hackathons is denied even for owner'
);
update public.team_hackathons set deleted_at = now() where id = pg_temp.id('th');
select is((select count(*)::int from public.team_hackathons where id = pg_temp.id('th') and deleted_at is null), 0,
          'soft-deleted team_hackathons row is excluded from active queries');

-- 24–25. Multi-workspace scoping with x-workspace-id
select pg_temp.use_ws(pg_temp.id('gamma'));
select is((select array_agg(name) from public.teams), array['Gamma Team'],
          'switching x-workspace-id to Gamma shows only Gamma team');
select is((select count(*)::int from public.team_hackathons), 0,
          'switching x-workspace-id to Gamma hides Alpha team_hackathons');

-- 26. Removing a member mirrors to team_members and revokes access
select pg_temp.use_ws(pg_temp.id('alpha'));
select public.remove_workspace_member('bbbbbbbb-0000-0000-0000-0000000000b1');
select pg_temp.login('bbbbbbbb-0000-0000-0000-0000000000b1');
select pg_temp.use_ws(pg_temp.id('alpha'));
select is((select count(*)::int from public.team_members where team_id = pg_temp.id('alpha')), 0,
          'removed member Ben is mirrored out of team_members and cannot read Alpha rows');

select * from finish();
rollback;
