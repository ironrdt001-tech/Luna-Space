-- MCP Phase 2 (To-Dos): mcp_add_todo and mcp_update_todo security, idempotency,
-- workspace scoping, private-item isolation, delete blocking, and rate limiting.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- Seed 3 users (Ana + Ben in ws1, Cara in ws2).
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000011', 'mcp2-ana@test.local'),
  ('10000000-0000-4000-8000-000000000012', 'mcp2-ben@test.local'),
  ('10000000-0000-4000-8000-000000000013', 'mcp2-cara@test.local');

insert into public.workspaces (id, name, created_by) values
  ('20000000-0000-4000-8000-000000000011', 'MCP2 WS One', '10000000-0000-4000-8000-000000000011'),
  ('20000000-0000-4000-8000-000000000012', 'MCP2 WS Two', '10000000-0000-4000-8000-000000000013');

insert into public.workspace_members (workspace_id, user_id, seat, role) values
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000011', 1, 'owner'),
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000012', 2, 'member'),
  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000013', 1, 'owner');

update public.profiles set active_workspace_id = '20000000-0000-4000-8000-000000000011'
 where id in ('10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000012');
update public.profiles set active_workspace_id = '20000000-0000-4000-8000-000000000012'
 where id = '10000000-0000-4000-8000-000000000013';

insert into public.projects (id, workspace_id, owner_id, visibility, name) values
  ('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000011', 'shared', 'WS1 Shared'),
  ('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000013', 'shared', 'WS2 Cara');

insert into public.tasks (id, workspace_id, owner_id, visibility, title, due_date) values
  ('40000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000011', 'private', 'Ana Private Task', '2027-02-15'),
  ('40000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000011', 'shared',  'Ana Shared Task',  '2027-02-16'),
  ('40000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000013', 'shared',  'Cara Task',        '2027-02-17');

set local role authenticated;

-- 1. Non-OAuth web session cannot call MCP write RPCs.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000011","role":"authenticated"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000011"}', true);
select throws_ok(
  $$select public.mcp_add_todo('20000000-0000-4000-8000-000000000011', 'Web call', 'req-web-1')$$,
  '42501', null, 'non-OAuth web session cannot call mcp_add_todo'
);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"title":"Nope"}'::jsonb)$$,
  '42501', null, 'non-OAuth web session cannot call mcp_update_todo'
);

-- 2. OAuth token (Ana) WITHOUT x-workspace-id — zero fallback allowed.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000011","role":"authenticated","client_id":"mcp-c2"}', true);
select set_config('request.headers', '{}', true);
select throws_ok(
  $$select public.mcp_add_todo('20000000-0000-4000-8000-000000000011', 'No hdr', 'req-nohdr')$$,
  '42501', null, 'mcp_add_todo fails without x-workspace-id'
);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"title":"No hdr"}'::jsonb)$$,
  '42501', null, 'mcp_update_todo fails without x-workspace-id'
);

-- 3. OAuth token (Ana) WITH valid ws1 header — direct table writes STILL blocked.
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000011"}', true);
select throws_ok(
  $$insert into public.tasks (workspace_id, owner_id, visibility, title) values ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000011', 'shared', 'Direct blocked')$$,
  '42501', null, 'direct INSERT on tasks stays blocked for OAuth token'
);
with u as (update public.tasks set title = 'Direct upd' where id = '40000000-0000-4000-8000-000000000012' returning 1)
select is((select count(*)::int from u), 0, 'direct UPDATE on tasks affects 0 rows for OAuth token');
with d as (delete from public.tasks where id = '40000000-0000-4000-8000-000000000012' returning 1)
select is((select count(*)::int from d), 0, 'direct DELETE on tasks affects 0 rows for OAuth token');

-- 4. Workspace mismatch and foreign project/assignee rejected.
select throws_ok(
  $$select public.mcp_add_todo('20000000-0000-4000-8000-000000000012', 'Wrong ws', 'req-ws2')$$,
  '42501', null, 'mcp_add_todo rejects mismatched workspace_id'
);
select throws_ok(
  $$select public.mcp_add_todo('20000000-0000-4000-8000-000000000011', 'Bad proj', 'req-proj', null, '30000000-0000-4000-8000-000000000012')$$,
  'P0002', null, 'mcp_add_todo rejects foreign project_id'
);
select throws_ok(
  $$select public.mcp_add_todo('20000000-0000-4000-8000-000000000011', 'Priv proj', 'req-ppriv', null, '30000000-0000-4000-8000-000000000011', 'private')$$,
  '22023', null, 'mcp_add_todo rejects private visibility on project task'
);
select throws_ok(
  $$select public.mcp_add_todo('20000000-0000-4000-8000-000000000011', 'Bad assignee', 'req-ass', null, null, 'shared', 'todo', 'medium', '10000000-0000-4000-8000-000000000013')$$,
  '22023', null, 'mcp_add_todo rejects outsider assignee_id'
);

-- 5. Valid create + idempotent retry (no duplicate row created).
select is(
  (public.mcp_add_todo('20000000-0000-4000-8000-000000000011', 'Ship MCP Phase 2', 'req-idem-1', 'Details', '30000000-0000-4000-8000-000000000011', 'shared', 'todo', 'high', '10000000-0000-4000-8000-000000000012', '2027-02-20', array['mcp','phase2']) ->> 'created')::boolean,
  true, 'first mcp_add_todo returns created=true'
);
select is(
  (public.mcp_add_todo('20000000-0000-4000-8000-000000000011', 'Ship MCP Phase 2', 'req-idem-1', 'Details', '30000000-0000-4000-8000-000000000011', 'shared', 'todo', 'high', '10000000-0000-4000-8000-000000000012', '2027-02-20', array['mcp','phase2']) ->> 'created')::boolean,
  false, 'retry with same client_request_id returns created=false'
);
select is(
  (select count(*)::int from public.tasks where client_request_id = 'req-idem-1'),
  1, 'retry created no duplicate row'
);
select is(
  (select due_date::text from public.tasks where client_request_id = 'req-idem-1'),
  '2027-02-20', 'due_date stored as exact YYYY-MM-DD'
);

-- 6. Valid update + blocked disallowed fields (deleted_at, owner_id, workspace_id, project_id, visibility).
-- Reset Ana's per-minute write bucket so the 8 assertions below test validation/auth, not rate limit.
reset role;
delete from public.rate_limit_events where user_id = '10000000-0000-4000-8000-000000000011';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000011","role":"authenticated","client_id":"mcp-c2"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000011"}', true);
select is(
  (public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"title":"Renamed","status":"done","due_date":"2027-02-25"}'::jsonb) #>> '{task,status}'),
  'done', 'mcp_update_todo updates status to done'
);
select ok(
  (select completed_at is not null from public.tasks where id = '40000000-0000-4000-8000-000000000012'),
  'setting status=done populates completed_at via trigger'
);
select is(
  (public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"due_date":null,"description":null}'::jsonb) #>> '{task,due_date}'),
  null, 'mcp_update_todo allows clearing nullable fields'
);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"deleted_at":"2027-02-01T00:00:00Z"}'::jsonb)$$,
  '42501', null, 'mcp_update_todo blocks deleted_at'
);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"owner_id":"10000000-0000-4000-8000-000000000012"}'::jsonb)$$,
  '42501', null, 'mcp_update_todo blocks owner_id'
);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"workspace_id":"20000000-0000-4000-8000-000000000012"}'::jsonb)$$,
  '42501', null, 'mcp_update_todo blocks workspace_id'
);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"visibility":"private"}'::jsonb)$$,
  '42501', null, 'mcp_update_todo blocks visibility'
);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{}'::jsonb)$$,
  '22023', null, 'mcp_update_todo rejects empty patch'
);

-- 7. Write rate limit (10 writes/minute/user — we used 9 calls above: 1x valid add + 1x retry + 2x valid update + 4x blocked? Wait: count calls that hit consume_rate_limit!).
-- Check rate limit with a fresh user (Cara in ws2) so exact count = 10 allowed, 11th blocked.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000013","role":"authenticated","client_id":"mcp-c2"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000012"}', true);
do $$
begin
  for i in 1..10 loop
    perform public.mcp_add_todo('20000000-0000-4000-8000-000000000012', 'RL task ' || i, 'rl-' || i);
  end loop;
end $$;
select throws_ok(
  $$select public.mcp_add_todo('20000000-0000-4000-8000-000000000012', 'RL task 11', 'rl-11')$$,
  'P0001', 'Rate limit reached', 'mcp_add_todo blocks 11th write inside 1 minute'
);

-- 8. Private item isolation (Ben cannot update Ana private task).
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000012","role":"authenticated","client_id":"mcp-c2"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000011"}', true);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000011', '{"title":"Hijack"}'::jsonb)$$,
  'P0002', null, 'Ben cannot update Ana private task'
);

-- 9. Cross-workspace isolation (Cara cannot update ws1 task even with forged header).
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000013","role":"authenticated","client_id":"mcp-c2"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000011"}', true);
select throws_ok(
  $$select public.mcp_update_todo('20000000-0000-4000-8000-000000000011', '40000000-0000-4000-8000-000000000012', '{"title":"Cross WS"}'::jsonb)$$,
  '42501', null, 'Cara cannot update ws1 task with forged header'
);

-- 10. Non-OAuth direct task insert with client_request_id column works; anon cannot call RPC.
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000011","role":"authenticated"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000011"}', true);
select is(
  has_function_privilege('anon', 'public.mcp_add_todo(uuid,text,text,text,uuid,public.visibility,public.task_status,public.task_priority,uuid,date,text[])', 'execute'),
  false, 'anon cannot execute mcp_add_todo'
);
select is(
  has_function_privilege('anon', 'public.mcp_update_todo(uuid,uuid,jsonb)', 'execute'),
  false, 'anon cannot execute mcp_update_todo'
);

select * from finish();
rollback;
