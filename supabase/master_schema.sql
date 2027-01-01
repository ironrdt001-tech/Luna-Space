-- ============================================================
-- LUNA SPACE — MASTER SUPABASE SCHEMA
-- Safe to paste once into Supabase SQL Editor
-- ============================================================

-- 1. PROFILES (extends Supabase Auth + future-proof columns for LinkedIn-style search)
CREATE TABLE IF NOT EXISTS profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT NOT NULL,
  avatar_url  TEXT,
  college     TEXT,
  city        TEXT,
  skills      TEXT[] DEFAULT '{}',
  lat         DOUBLE PRECISION,
  lon         DOUBLE PRECISION,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- Auto-create a profile row whenever a new user signs up
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- 2. TEAMS & MEMBERS
CREATE TABLE IF NOT EXISTS teams (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id     UUID REFERENCES teams(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role        TEXT DEFAULT 'member',
  joined_at   TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (team_id, user_id)
);

-- 3. HACKATHONS (Online, Offline/City, and Campus-Submitted)
CREATE TABLE IF NOT EXISTS hackathons (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source       TEXT DEFAULT 'community',
  organizer    TEXT NOT NULL,
  title        TEXT NOT NULL,
  url          TEXT,
  start_date   TIMESTAMPTZ,
  end_date     TIMESTAMPTZ NOT NULL,
  prize_label  TEXT,
  tags         TEXT[] DEFAULT '{}',
  mode         TEXT CHECK (mode IN ('online', 'in-person', 'hybrid')) DEFAULT 'online',
  city         TEXT,
  college      TEXT,
  submitted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- 4. SAVED HACKATHONS PER TEAM
CREATE TABLE IF NOT EXISTS team_hackathons (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id       UUID REFERENCES teams(id) ON DELETE CASCADE,
  hackathon_id  UUID REFERENCES hackathons(id) ON DELETE CASCADE,
  notified_24h  BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT now(),
  UNIQUE (team_id, hackathon_id)
);

-- 5. SHARED CHECKLIST (4 Auto-Seeded Submission Items + Custom Team Tasks)
CREATE TABLE IF NOT EXISTS checklist_items (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_hackathon_id  UUID REFERENCES team_hackathons(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  category           TEXT CHECK (category IN ('submission', 'task')) DEFAULT 'task',
  is_done            BOOLEAN DEFAULT FALSE,
  assigned_to        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  completed_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ DEFAULT now()
);

-- Auto-seed the 4 essential submission items whenever a team saves a hackathon
CREATE OR REPLACE FUNCTION seed_submission_checklist()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO checklist_items (team_hackathon_id, title, category) VALUES
    (NEW.id, 'Demo video recorded & uploaded', 'submission'),
    (NEW.id, 'GitHub README & setup steps updated', 'submission'),
    (NEW.id, 'Pitch deck / slides finalized', 'submission'),
    (NEW.id, 'Final submission form submitted', 'submission');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_seed_submission_checklist ON team_hackathons;
CREATE TRIGGER trg_seed_submission_checklist
AFTER INSERT ON team_hackathons
FOR EACH ROW EXECUTE FUNCTION seed_submission_checklist();

-- 6. NOTIFICATIONS & PUSH SUBSCRIPTIONS (Web/Firefox now, Android FCM later)
CREATE TABLE IF NOT EXISTS notifications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  hackathon_id  UUID REFERENCES hackathons(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  body          TEXT NOT NULL,
  is_read       BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  platform      TEXT CHECK (platform IN ('web', 'android_fcm')) DEFAULT 'web',
  subscription  JSONB NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- 7. AUTOMATED "CLOSING IN 24H" DEADLINE REMINDER FUNCTION
CREATE OR REPLACE FUNCTION check_24h_hackathon_deadlines()
RETURNS void AS $$
DECLARE
  rec RECORD;
  missing_items TEXT;
  msg_body TEXT;
BEGIN
  FOR rec IN
    SELECT th.id AS th_id, th.team_id, h.id AS hack_id, h.title
    FROM team_hackathons th
    JOIN hackathons h ON h.id = th.hackathon_id
    WHERE th.notified_24h = FALSE
      AND h.end_date > now()
      AND h.end_date <= now() + interval '24 hours'
  LOOP
    SELECT string_agg(title, ', ') INTO missing_items
    FROM checklist_items
    WHERE team_hackathon_id = rec.th_id
      AND category = 'submission'
      AND is_done = FALSE;

    msg_body := CASE
      WHEN missing_items IS NOT NULL THEN 'Closing in 24h — still unchecked: ' || missing_items
      ELSE 'Closing in 24h — all submission items checked! Double-check your links.'
    END;

    INSERT INTO notifications (user_id, hackathon_id, title, body)
    SELECT tm.user_id, rec.hack_id, '⏳ 24h left: ' || rec.title, msg_body
    FROM team_members tm
    WHERE tm.team_id = rec.team_id;

    UPDATE team_hackathons SET notified_24h = TRUE WHERE id = rec.th_id;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. ENABLE SUPABASE REALTIME FOR LIVE CHECKLISTS & NOTIFICATIONS
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE checklist_items;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 9. HOURLY CRON JOB FOR 24H REMINDERS
-- (Enable the `pg_cron` extension once in Supabase Dashboard -> Database -> Extensions before running this line)
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
  'luna-24h-deadline-reminders',
  '0 * * * *',
  $$SELECT check_24h_hackathon_deadlines();$$
);

-- 10. EXPLICIT GRANTS & BASELINE RLS (see supabase/extra_tables.sql for full workspace policies)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  profiles, teams, team_members, hackathons, team_hackathons,
  checklist_items, notifications, push_subscriptions
TO authenticated, service_role;
GRANT SELECT ON TABLE hackathons TO anon;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE hackathons ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_hackathons ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
