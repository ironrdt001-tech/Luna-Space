-- Migration 0027 — Dynamic Hackathon Radar Notifications & Multi-Platform Push Subscriptions.

------------------------------------------------------------------------------------------
-- 1. Extend public.notifications with hackathon_id, deep_link, and is_read
------------------------------------------------------------------------------------------
alter table public.notifications
  add column if not exists hackathon_id uuid references public.hackathons(id) on delete set null,
  add column if not exists deep_link text check (deep_link is null or deep_link ~ '^(https?://|/)'),
  add column if not exists is_read boolean generated always as (read_at is not null) stored;

create index if not exists notifications_hackathon_idx
  on public.notifications (recipient_id, hackathon_id)
  where hackathon_id is not null;

grant insert on public.notifications to authenticated;

create policy notifications_own_insert on public.notifications
  for insert to authenticated
  with check (recipient_id = (select auth.uid()));

------------------------------------------------------------------------------------------
-- 2. Extend public.push_subscriptions with subscription jsonb + platform ('web' | 'android_fcm')
------------------------------------------------------------------------------------------
alter table public.push_subscriptions
  add column if not exists subscription jsonb,
  add column if not exists platform text not null default 'web'
    check (platform in ('web', 'android_fcm'));

create or replace function public.save_radar_push_subscription(
  p_subscription jsonb,
  p_platform text default 'web'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_endpoint text;
  v_p256dh text;
  v_auth text;
begin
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
$$;

revoke all on function public.save_radar_push_subscription(jsonb, text) from public;
grant execute on function public.save_radar_push_subscription(jsonb, text) to authenticated;
