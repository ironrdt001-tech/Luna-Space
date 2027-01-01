begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'radar1@example.com');

insert into public.profiles (id, display_name) values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'Radar User')
on conflict (id) do nothing;

insert into public.workspaces (id, name, created_by) values
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'Radar WS', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1')
on conflict (id) do nothing;

insert into public.hackathons (id, source, organizer, title, url, end_date)
values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'devpost', 'DeepMind', 'Agentic Hack', 'https://devpost.com/agentic', current_date + 5)
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', true);
select set_config('role', 'authenticated', true);

-- 1. Insert radar notification with hackathon_id & deep_link
insert into public.notifications (
  workspace_id, recipient_id, hackathon_id, type, title, body, deep_link, link_path, dedupe_key
) values (
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
  'hackathon.radar',
  'Your AI Agents stack fits DeepMind',
  'Agentic Hack closes in 5 days with $50k up for grabs.',
  'https://devpost.com/agentic',
  '/hackathons',
  'radar:test:1'
);

select is(
  (select is_read from public.notifications where dedupe_key = 'radar:test:1'),
  false,
  'new radar notification defaults is_read to false'
);

update public.notifications set read_at = now() where dedupe_key = 'radar:test:1';

select is(
  (select is_read from public.notifications where dedupe_key = 'radar:test:1'),
  true,
  'updating read_at automatically updates generated is_read to true'
);

-- 2. Save web push subscription via save_radar_push_subscription
select lives_ok(
  $$select public.save_radar_push_subscription('{"endpoint":"https://updates.push.services.mozilla.com/wpush/v2/test","keys":{"p256dh":"BPublicKeyValueForTesting1234567890","auth":"AuthSecret12345"}}'::jsonb, 'web')$$,
  'save_radar_push_subscription succeeds for web platform'
);

select is(
  (select platform from public.push_subscriptions where user_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1' limit 1),
  'web',
  'push_subscriptions stores platform = web'
);

select * from finish();
rollback;
