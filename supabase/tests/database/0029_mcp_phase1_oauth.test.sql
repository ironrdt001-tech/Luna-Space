-- MCP Phase 1 (Read-Only): OAuth 2.1 client_id restriction, strict workspace isolation,
-- private-item isolation, write/RPC/table blocking, and rate limiting.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- Seed 3 users (Ana + Ben in ws1, Cara in ws2).
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'mcp-ana@test.local'),
  ('10000000-0000-4000-8000-000000000002', 'mcp-ben@test.local'),
  ('10000000-0000-4000-8000-000000000003', 'mcp-cara@test.local');

insert into public.workspaces (id, name, created_by) values
  ('20000000-0000-4000-8000-000000000001', 'MCP WS One', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', 'MCP WS Two', '10000000-0000-4000-8000-000000000003');

insert into public.workspace_members (workspace_id, user_id, seat, role) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 1, 'owner'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 2, 'member'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 1, 'owner');

update public.profiles set active_workspace_id = '20000000-0000-4000-8000-000000000001'
 where id in ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');
update public.profiles set active_workspace_id = '20000000-0000-4000-8000-000000000002'
 where id = '10000000-0000-4000-8000-000000000003';

-- Projects (shared + Ana private in ws1, shared in ws2)
insert into public.projects (id, workspace_id, owner_id, visibility, name, end_date) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'shared',  'WS1 Shared Project', '2027-03-01'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'private', 'WS1 Ana Private Project', '2027-03-02'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'shared',  'WS2 Cara Project', '2027-03-03');

-- Tasks (shared + Ana private standalone in ws1, Cara task in ws2)
insert into public.tasks (id, workspace_id, owner_id, visibility, project_id, title, due_date) values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'shared',  '30000000-0000-4000-8000-000000000001', 'Shared Task', '2027-02-15'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'private', null, 'Ana Private Task', '2027-02-16'),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'shared',  '30000000-0000-4000-8000-000000000003', 'Cara Task', '2027-02-17');

-- Opportunities + dates (shared + Ana private in ws1)
insert into public.opportunities (id, workspace_id, owner_id, visibility, type, title) values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'shared',  'hackathon', 'Shared Hack'),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'private', 'hackathon', 'Ana Private Hack');

insert into public.opportunity_dates (id, opportunity_id, workspace_id, kind, all_day, on_date) values
  ('51000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'submission_deadline', true, '2027-02-20'),
  ('51000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'submission_deadline', true, '2027-02-21');

-- Calendar events (shared + Ana private)
insert into public.calendar_events (id, workspace_id, owner_id, visibility, title, all_day, start_date) values
  ('60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'shared',  'Shared Event', true, '2027-02-22'),
  ('60000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'private', 'Ana Private Event', true, '2027-02-23');

-- Non-Phase-1 rows (messages, notes, files)
insert into public.messages (id, workspace_id, sender_id, body) values
  ('70000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'secret chat');
insert into public.notes (id, workspace_id, owner_id, visibility, title, body_md) values
  ('71000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'shared', 'Shared Note', 'hello');
insert into public.hackathons (id, source, title, organizer, url, end_date, mode) values
  ('80000000-0000-4000-8000-000000000001', 'devpost', 'MCP Test Hack', 'Org', 'https://example.com/h', '2027-03-01', 'online');

-- Helper test role: authenticated
set local role authenticated;

-- 1. Non-OAuth session (Ana)
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.headers', '{}', true);
select is(private.is_oauth_client(), false, 'web session is not detected as OAuth client');
select is((select count(*)::int from public.tasks), 2, 'web session still reads tasks with active workspace fallback');
select throws_ok(
  $$select public.mcp_consume_rate_limit()$$,
  '42501',
  null,
  'non-OAuth session cannot invoke mcp_consume_rate_limit'
);

-- 2. OAuth session (Ana) WITHOUT x-workspace-id — NO fallback allowed
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"mcp-test-client"}', true);
select set_config('request.headers', '{}', true);
select is(private.is_oauth_client(), true, 'OAuth JWT with client_id is detected');
select is(private.current_workspace_id(), null::uuid, 'OAuth JWT has no workspace fallback when header missing');
select is((select count(*)::int from public.my_workspaces()), 1, 'my_workspaces returns only Ana workspace');
select is((select count(*)::int from public.tasks), 0, 'OAuth tasks returns 0 without x-workspace-id');
select is((select count(*)::int from public.projects), 0, 'OAuth projects returns 0 without x-workspace-id');
select is((select count(*)::int from public.opportunities), 0, 'OAuth opportunities returns 0 without x-workspace-id');
select is((select count(*)::int from public.calendar_events), 0, 'OAuth calendar_events returns 0 without x-workspace-id');

-- 3. OAuth session (Ana) WITH ws2 header (forged non-member workspace)
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000002"}', true);
select is(private.current_workspace_id(), null::uuid, 'OAuth JWT cannot switch to foreign workspace');
select is((select count(*)::int from public.tasks), 0, 'OAuth tasks returns 0 for foreign workspace');

-- 4. OAuth session (Ana) WITH ws1 header
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000001"}', true);
select is((select count(*)::int from public.tasks), 2, 'Ana OAuth sees shared + own private task');
select is((select count(*)::int from public.projects), 2, 'Ana OAuth sees shared + own private project');
select is((select count(*)::int from public.opportunities), 2, 'Ana OAuth sees shared + own private opportunity');
select is((select count(*)::int from public.opportunity_dates), 2, 'Ana OAuth sees shared + own private opportunity_dates');
select is((select count(*)::int from public.calendar_events), 2, 'Ana OAuth sees shared + own private event');

-- 5. Blocked non-Phase-1 tables return 0 rows for OAuth JWT
select is((select count(*)::int from public.messages), 0, 'OAuth cannot read messages');
select is((select count(*)::int from public.notes), 0, 'OAuth cannot read notes');
select is((select count(*)::int from public.hackathons), 0, 'OAuth cannot read hackathons');

-- 6. All writes on Phase 1 read-only tables blocked for OAuth JWT
select throws_ok(
  $$insert into public.tasks (workspace_id, owner_id, visibility, title) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'shared', 'Blocked')$$,
  '42501', null, 'OAuth cannot insert into tasks'
);
select is(
  (select count(*) from (select 1) x where exists (
    select 1 from public.tasks where id = '40000000-0000-4000-8000-000000000001'
  )), 1::bigint, 'task still exists before blocked update test'
);
with u as (update public.tasks set title = 'Hacked' where id = '40000000-0000-4000-8000-000000000001' returning 1)
select is((select count(*)::int from u), 0, 'OAuth update on tasks affects 0 rows');

select throws_ok(
  $$insert into public.projects (workspace_id, owner_id, visibility, name) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'shared', 'Blocked')$$,
  '42501', null, 'OAuth cannot insert into projects'
);
select throws_ok(
  $$insert into public.messages (workspace_id, sender_id, body) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Blocked')$$,
  '42501', null, 'OAuth cannot insert into messages'
);
with u as (update public.profiles set display_name = 'Hacked' where id = '10000000-0000-4000-8000-000000000001' returning 1)
select is((select count(*)::int from u), 0, 'OAuth update on profiles affects 0 rows');

-- 7. Guarded RPCs throw 42501 for OAuth JWT
select throws_ok($$select public.create_workspace('Evil WS')$$, '42501', null, 'OAuth cannot call create_workspace');
select throws_ok($$select public.update_workspace('Evil', null, null)$$, '42501', null, 'OAuth cannot call update_workspace');
select throws_ok($$select public.set_active_workspace('20000000-0000-4000-8000-000000000001')$$, '42501', null, 'OAuth cannot call set_active_workspace');
select throws_ok($$select public.create_workspace_invitation()$$, '42501', null, 'OAuth cannot call create_workspace_invitation');
select throws_ok($$select public.create_calendar_feed_token()$$, '42501', null, 'OAuth cannot call create_calendar_feed_token');
select throws_ok($$select public.save_note(null, 'X', 'Y', null)$$, '42501', null, 'OAuth cannot call save_note');
select throws_ok($$select public.save_opportunity(null, '{}'::jsonb, '[]'::jsonb, null)$$, '42501', null, 'OAuth cannot call save_opportunity');
select throws_ok($$select public.mark_chat_read('70000000-0000-4000-8000-000000000001')$$, '42501', null, 'OAuth cannot call mark_chat_read');
select throws_ok($$select public.search_workspace('test', null, 10)$$, '42501', null, 'OAuth cannot call search_workspace');
select throws_ok($$select public.workspace_usage()$$, '42501', null, 'OAuth cannot call workspace_usage');

-- 8. Rate limit enforcement (30 allowed, 31st blocked)
do $$
begin
  for i in 1..30 loop
    perform public.mcp_consume_rate_limit();
  end loop;
end $$;
select throws_ok(
  $$select public.mcp_consume_rate_limit()$$,
  'P0001',
  'Rate limit reached',
  'mcp_consume_rate_limit blocks 31st call inside 1 minute'
);

-- 9. Private item isolation (Ben in ws1 cannot see Ana private items)
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","client_id":"mcp-test-client"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000001"}', true);
select is((select count(*)::int from public.tasks), 1, 'Ben OAuth sees only shared task, not Ana private task');
select is((select count(*)::int from public.opportunities), 1, 'Ben OAuth sees only shared opportunity, not Ana private opportunity');

-- 10. Cross-user isolation (Cara in ws2 cannot see ws1 even with forged header)
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","client_id":"mcp-test-client"}', true);
select set_config('request.headers', '{"x-workspace-id":"20000000-0000-4000-8000-000000000001"}', true);
select is((select count(*)::int from public.tasks), 0, 'Cara OAuth sees 0 tasks in ws1');

select * from finish();
rollback;
