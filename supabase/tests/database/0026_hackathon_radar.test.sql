begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- Verify RLS is enabled on new tables
select is(
  (select relrowsecurity from pg_class where relname = 'hackathons' and relnamespace = 'public'::regnamespace),
  true,
  'hackathons has RLS enabled'
);

select is(
  (select relrowsecurity from pg_class where relname = 'user_hackathon_actions' and relnamespace = 'public'::regnamespace),
  true,
  'user_hackathon_actions has RLS enabled'
);

-- Seed two users and two hackathons
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'alice@example.com'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'bob@example.com');

insert into public.profiles (id, display_name, skills, city, country, experience_level) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Alice', array['React', 'AI Agents'], 'Bengaluru', 'India', 'beginner'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'Bob', array['Rust'], 'Mumbai', 'India', 'advanced')
on conflict (id) do update set
  skills = excluded.skills,
  city = excluded.city,
  country = excluded.country,
  experience_level = excluded.experience_level;

insert into public.hackathons (id, source, organizer, title, url, start_date, end_date, prize_label, tags, mode, city, country, is_beginner_friendly)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'devpost', 'DeepMind', 'AI Agents Hack', 'https://devpost.com/ai-agents', current_date + 2, current_date + 10, '$50,000', array['AI Agents', 'Open Source'], 'online', null, null, true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'dorahacks', 'Rust India', 'Systems Jam', 'https://dorahacks.io/systems-jam', current_date + 3, current_date + 12, '$10,000', array['Rust'], 'in-person', 'Mumbai', 'India', false);

-- Authenticate as Alice
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', true);
select set_config('role', 'authenticated', true);

select is(
  (select id from public.get_personalized_hackathons('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1') limit 1),
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'::uuid,
  'personalized RPC ranks matching AI Agents hackathon first for Alice'
);

-- Alice dismisses the first hackathon
insert into public.user_hackathon_actions (user_id, hackathon_id, action)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'dismissed');

select is(
  (select count(*)::int from public.get_personalized_hackathons('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1') where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'),
  0,
  'dismissed hackathon is excluded from Alice feed'
);

-- Alice cannot read Bob actions
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', true);
insert into public.user_hackathon_actions (user_id, hackathon_id, action)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'saved');

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', true);
select is(
  (select count(*)::int from public.user_hackathon_actions where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'),
  0,
  'Alice cannot view Bob hackathon actions'
);

select throws_ok(
  $$select * from public.get_personalized_hackathons('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2')$$,
  '42501',
  'not allowed',
  'Alice cannot query personalized hackathons for Bob'
);

select * from finish();
rollback;
