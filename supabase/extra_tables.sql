-- ============================================================
-- LUNA SPACE — EXTRA TABLES, GRANTS, RLS & FEATURE RPCS
-- Idempotent companion to supabase/master_schema.sql
-- Safe to paste once (or re-run) in Supabase SQL Editor.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS private;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- ============================================================
-- 1. CORE TABLE GRANTS, HELPERS & RLS (for master_schema.sql)
-- ============================================================

CREATE OR REPLACE FUNCTION private.is_team_member(p_team uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members tm
    WHERE tm.team_id = p_team AND tm.user_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION private.is_team_owner(p_team uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members tm
    WHERE tm.team_id = p_team AND tm.user_id = (SELECT auth.uid()) AND tm.role = 'owner'
  );
$$;

REVOKE ALL ON FUNCTION private.is_team_member(uuid), private.is_team_owner(uuid) FROM public;
GRANT EXECUTE ON FUNCTION private.is_team_member(uuid), private.is_team_owner(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION seed_submission_checklist()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.checklist_items (team_hackathon_id, title, category) VALUES
    (NEW.id, 'Demo video recorded & uploaded', 'submission'),
    (NEW.id, 'GitHub README & setup steps updated', 'submission'),
    (NEW.id, 'Pitch deck / slides finalized', 'submission'),
    (NEW.id, 'Final submission form submitted', 'submission');
  RETURN NEW;
END;
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.teams,
  public.team_members,
  public.hackathons,
  public.team_hackathons,
  public.checklist_items,
  public.notifications,
  public.push_subscriptions
TO authenticated, service_role;

GRANT SELECT ON TABLE public.hackathons TO anon;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hackathons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_hackathons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select_auth ON public.profiles;
CREATE POLICY profiles_select_auth ON public.profiles
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS profiles_insert_self ON public.profiles;
CREATE POLICY profiles_insert_self ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS teams_select_member ON public.teams;
CREATE POLICY teams_select_member ON public.teams
  FOR SELECT TO authenticated USING (created_by = (SELECT auth.uid()) OR private.is_team_member(id));

DROP POLICY IF EXISTS teams_insert_auth ON public.teams;
CREATE POLICY teams_insert_auth ON public.teams
  FOR INSERT TO authenticated WITH CHECK (created_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS teams_update_member ON public.teams;
CREATE POLICY teams_update_member ON public.teams
  FOR UPDATE TO authenticated USING (private.is_team_member(id)) WITH CHECK (private.is_team_member(id));

DROP POLICY IF EXISTS team_members_select ON public.team_members;
CREATE POLICY team_members_select ON public.team_members
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR private.is_team_member(team_id));

DROP POLICY IF EXISTS team_members_insert ON public.team_members;
CREATE POLICY team_members_insert ON public.team_members
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) OR private.is_team_member(team_id));

DROP POLICY IF EXISTS team_members_delete ON public.team_members;
CREATE POLICY team_members_delete ON public.team_members
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()) OR private.is_team_owner(team_id));

DROP POLICY IF EXISTS hackathons_select_all ON public.hackathons;
CREATE POLICY hackathons_select_all ON public.hackathons
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS hackathons_insert_auth ON public.hackathons;
CREATE POLICY hackathons_insert_auth ON public.hackathons
  FOR INSERT TO authenticated WITH CHECK (submitted_by IS NULL OR submitted_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS hackathons_update_owner ON public.hackathons;
CREATE POLICY hackathons_update_owner ON public.hackathons
  FOR UPDATE TO authenticated USING (submitted_by = (SELECT auth.uid())) WITH CHECK (submitted_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS team_hackathons_all ON public.team_hackathons;
CREATE POLICY team_hackathons_all ON public.team_hackathons
  FOR ALL TO authenticated
  USING (private.is_team_member(team_id))
  WITH CHECK (private.is_team_member(team_id));

DROP POLICY IF EXISTS notifications_all_self ON public.notifications;
CREATE POLICY notifications_all_self ON public.notifications
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS push_subscriptions_all_self ON public.push_subscriptions;
CREATE POLICY push_subscriptions_all_self ON public.push_subscriptions
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================
-- 2. ENUM TYPES (IDEMPOTENT)
-- ============================================================

DO $$ BEGIN CREATE TYPE public.visibility AS ENUM ('shared', 'private'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.availability_status AS ENUM ('available', 'busy', 'focus', 'away'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.opportunity_type AS ENUM (
  'hackathon', 'coding_competition', 'innovation_challenge', 'internship', 'scholarship', 'fellowship',
  'research_programme', 'conference', 'workshop', 'summer_school', 'ambassador_programme',
  'open_source_programme', 'exchange_programme', 'technical_event', 'other'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.opportunity_status AS ENUM (
  'saved', 'interested', 'planning', 'registered', 'in_progress', 'submitted', 'awaiting_result',
  'won', 'not_selected', 'withdrawn', 'missed', 'archived'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.participation_mode AS ENUM ('online', 'offline', 'hybrid', 'unknown'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.date_kind AS ENUM (
  'registration_open', 'registration_deadline', 'submission_deadline', 'event_start', 'event_end', 'result', 'other'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.field_status AS ENUM ('confirmed', 'inferred', 'missing', 'conflicting'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.provenance_source AS ENUM ('manual', 'extraction', 'recheck'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.credibility_level AS ENUM ('official', 'known_platform', 'unverified', 'caution'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.project_stage AS ENUM (
  'idea', 'planning', 'building', 'testing', 'submitting', 'presenting', 'completed', 'archived'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.project_category AS ENUM (
  'hackathon', 'competition', 'academic', 'practice', 'personal', 'research', 'other'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.task_status AS ENUM ('backlog', 'todo', 'in_progress', 'review', 'done'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.task_priority AS ENUM ('low', 'medium', 'high', 'urgent'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.event_kind AS ENUM (
  'meeting', 'deadline', 'milestone', 'assignment', 'exam', 'class', 'lab', 'travel', 'focus', 'personal', 'other'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.guest_role AS ENUM ('viewer', 'collaborator', 'project_admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 3. CORE TABLE COMPATIBILITY COLUMNS & SYNC TRIGGERS
-- ============================================================

-- 3A. Profiles compatibility
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS avatar_path TEXT,
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS availability TEXT NOT NULL DEFAULT 'available',
  ADD COLUMN IF NOT EXISTS status_text TEXT,
  ADD COLUMN IF NOT EXISTS status_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS github_username TEXT,
  ADD COLUMN IF NOT EXISTS linkedin_url TEXT,
  ADD COLUMN IF NOT EXISTS website_url TEXT,
  ADD COLUMN IF NOT EXISTS devpost_username TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT,
  ADD COLUMN IF NOT EXISTS experience_level TEXT,
  ADD COLUMN IF NOT EXISTS active_workspace_id UUID,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.profiles
SET
  display_name = COALESCE(NULLIF(btrim(display_name), ''), full_name),
  avatar_path  = COALESCE(avatar_path, avatar_url)
WHERE display_name IS NULL OR avatar_path IS NULL;

CREATE OR REPLACE FUNCTION private.sync_profile_columns()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.display_name IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.display_name IS DISTINCT FROM OLD.display_name OR NEW.full_name IS NULL) THEN
    NEW.full_name := NEW.display_name;
  ELSIF NEW.full_name IS NOT NULL THEN
    NEW.display_name := NEW.full_name;
  END IF;

  IF NEW.avatar_path IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.avatar_path IS DISTINCT FROM OLD.avatar_path) THEN
    NEW.avatar_url := NEW.avatar_path;
  ELSIF NEW.avatar_url IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.avatar_url IS DISTINCT FROM OLD.avatar_url) THEN
    NEW.avatar_path := NEW.avatar_url;
  ELSIF TG_OP = 'UPDATE' AND NEW.avatar_path IS NULL AND OLD.avatar_path IS NOT NULL THEN
    NEW.avatar_url := NULL;
  ELSIF TG_OP = 'UPDATE' AND NEW.avatar_url IS NULL AND OLD.avatar_url IS NOT NULL THEN
    NEW.avatar_path := NULL;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_columns ON public.profiles;
CREATE TRIGGER trg_sync_profile_columns
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.sync_profile_columns();

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_name TEXT := COALESCE(
    NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
    NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'display_name', '')), ''),
    split_part(COALESCE(NEW.email, 'member'), '@', 1)
  );
BEGIN
  INSERT INTO public.profiles (id, full_name, display_name)
  VALUES (NEW.id, left(v_name, 60), left(v_name, 60))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 3B. Notifications compatibility
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS recipient_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS workspace_id UUID,
  ADD COLUMN IF NOT EXISTS actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'hackathon.deadline_24h',
  ADD COLUMN IF NOT EXISTS deep_link TEXT,
  ADD COLUMN IF NOT EXISTS link_path TEXT,
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

UPDATE public.notifications
SET
  recipient_id = COALESCE(recipient_id, user_id),
  read_at = COALESCE(read_at, CASE WHEN is_read THEN created_at ELSE NULL END)
WHERE recipient_id IS NULL OR (is_read = TRUE AND read_at IS NULL);

CREATE OR REPLACE FUNCTION private.sync_notification_columns()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.user_id IS NULL AND NEW.recipient_id IS NOT NULL THEN
    NEW.user_id := NEW.recipient_id;
  ELSIF NEW.recipient_id IS NULL AND NEW.user_id IS NOT NULL THEN
    NEW.recipient_id := NEW.user_id;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.read_at IS NOT NULL THEN
      NEW.is_read := TRUE;
    ELSIF NEW.is_read = TRUE THEN
      NEW.read_at := COALESCE(NEW.created_at, now());
    END IF;
  ELSE
    IF NEW.read_at IS DISTINCT FROM OLD.read_at THEN
      NEW.is_read := (NEW.read_at IS NOT NULL);
    ELSIF NEW.is_read IS DISTINCT FROM OLD.is_read THEN
      NEW.read_at := CASE WHEN NEW.is_read THEN COALESCE(NEW.read_at, now()) ELSE NULL END;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_notification_columns ON public.notifications;
CREATE TRIGGER trg_sync_notification_columns
BEFORE INSERT OR UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION private.sync_notification_columns();

DROP POLICY IF EXISTS notifications_all_self ON public.notifications;
CREATE POLICY notifications_all_self ON public.notifications
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) OR recipient_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) OR recipient_id = (SELECT auth.uid()));

-- 3C. Push subscriptions compatibility
ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS endpoint TEXT,
  ADD COLUMN IF NOT EXISTS p256dh TEXT,
  ADD COLUMN IF NOT EXISTS auth TEXT,
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ DEFAULT now();

ALTER TABLE public.push_subscriptions
  ALTER COLUMN subscription SET DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_user_endpoint_uidx
  ON public.push_subscriptions (user_id, endpoint) WHERE endpoint IS NOT NULL;

CREATE OR REPLACE FUNCTION public.save_radar_push_subscription(p_subscription JSONB, p_platform TEXT DEFAULT 'web')
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_id  UUID;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.push_subscriptions (user_id, platform, subscription, endpoint)
  VALUES (
    v_uid,
    CASE WHEN p_platform IN ('web', 'android_fcm') THEN p_platform ELSE 'web' END,
    COALESCE(p_subscription, '{}'::jsonb),
    p_subscription->>'endpoint'
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_push_subscription(p_endpoint TEXT, p_p256dh TEXT, p_auth TEXT, p_user_agent TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.push_subscriptions (user_id, platform, endpoint, p256dh, auth, user_agent, subscription)
  VALUES (
    v_uid, 'web', p_endpoint, p_p256dh, p_auth, p_user_agent,
    jsonb_build_object('endpoint', p_endpoint, 'keys', jsonb_build_object('p256dh', p_p256dh, 'auth', p_auth))
  )
  ON CONFLICT (user_id, endpoint) WHERE endpoint IS NOT NULL DO UPDATE
    SET p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent,
        subscription = EXCLUDED.subscription,
        last_seen_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.save_radar_push_subscription(JSONB, TEXT), public.save_push_subscription(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_radar_push_subscription(JSONB, TEXT), public.save_push_subscription(TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

-- ============================================================
-- 4. WORKSPACES & BIDIRECTIONAL SYNC WITH TEAMS / TEAM_MEMBERS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.workspaces (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  emoji       TEXT CHECK (char_length(emoji) <= 8),
  max_members SMALLINT NOT NULL DEFAULT 12 CHECK (max_members BETWEEN 2 AND 50),
  created_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at  TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seat         SMALLINT NOT NULL DEFAULT 1 CHECK (seat BETWEEN 1 AND 50),
  role         TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id),
  UNIQUE (workspace_id, seat)
);

CREATE TABLE IF NOT EXISTS public.workspace_invitations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  token_hash   BYTEA NOT NULL UNIQUE,
  created_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  accepted_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at  TIMESTAMPTZ,
  revoked_at   TIMESTAMPTZ,
  use_count    SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.workspace_member_history (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id       UUID,
  seat          SMALLINT NOT NULL DEFAULT 1,
  display_name  TEXT NOT NULL,
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at       TIMESTAMPTZ
);

-- Backfill teams <-> workspaces
INSERT INTO public.workspaces (id, name, created_by, created_at)
SELECT id, left(name, 60), created_by, COALESCE(created_at, now()) FROM public.teams
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.teams (id, name, created_by, created_at)
SELECT id, name, created_by, created_at FROM public.workspaces
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.workspace_members (workspace_id, user_id, seat, role, joined_at)
SELECT
  tm.team_id,
  tm.user_id,
  ROW_NUMBER() OVER (PARTITION BY tm.team_id ORDER BY tm.joined_at, tm.user_id),
  CASE WHEN tm.role = 'owner' THEN 'owner' ELSE 'member' END,
  COALESCE(tm.joined_at, now())
FROM public.team_members tm
ON CONFLICT (workspace_id, user_id) DO NOTHING;

INSERT INTO public.team_members (team_id, user_id, role, joined_at)
SELECT wm.workspace_id, wm.user_id, wm.role, wm.joined_at
FROM public.workspace_members wm
ON CONFLICT (team_id, user_id) DO NOTHING;

-- Bidirectional sync triggers (guarded by pg_trigger_depth() <= 1)
CREATE OR REPLACE FUNCTION private.sync_team_to_workspace()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.workspaces WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO public.workspaces (id, name, created_by, created_at)
  VALUES (NEW.id, left(NEW.name, 60), NEW.created_by, COALESCE(NEW.created_at, now()))
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.sync_workspace_to_team()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.teams WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO public.teams (id, name, created_by, created_at)
  VALUES (NEW.id, NEW.name, NEW.created_by, COALESCE(NEW.created_at, now()))
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.sync_team_member_to_workspace_member()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_seat SMALLINT;
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.workspace_members WHERE workspace_id = OLD.team_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  SELECT COALESCE(MAX(seat), 0) + 1 INTO v_seat FROM public.workspace_members WHERE workspace_id = NEW.team_id;
  INSERT INTO public.workspace_members (workspace_id, user_id, seat, role, joined_at)
  VALUES (NEW.team_id, NEW.user_id, LEAST(v_seat, 50), CASE WHEN NEW.role = 'owner' THEN 'owner' ELSE 'member' END, COALESCE(NEW.joined_at, now()))
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.sync_workspace_member_to_team_member()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.team_members WHERE team_id = OLD.workspace_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO public.team_members (team_id, user_id, role, joined_at)
  VALUES (NEW.workspace_id, NEW.user_id, NEW.role, NEW.joined_at)
  ON CONFLICT (team_id, user_id) DO UPDATE SET role = EXCLUDED.role;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_team_to_workspace ON public.teams;
CREATE TRIGGER trg_sync_team_to_workspace
AFTER INSERT OR UPDATE OR DELETE ON public.teams
FOR EACH ROW EXECUTE FUNCTION private.sync_team_to_workspace();

DROP TRIGGER IF EXISTS trg_sync_workspace_to_team ON public.workspaces;
CREATE TRIGGER trg_sync_workspace_to_team
AFTER INSERT OR UPDATE OR DELETE ON public.workspaces
FOR EACH ROW EXECUTE FUNCTION private.sync_workspace_to_team();

DROP TRIGGER IF EXISTS trg_sync_team_member_to_workspace_member ON public.team_members;
CREATE TRIGGER trg_sync_team_member_to_workspace_member
AFTER INSERT OR UPDATE OR DELETE ON public.team_members
FOR EACH ROW EXECUTE FUNCTION private.sync_team_member_to_workspace_member();

DROP TRIGGER IF EXISTS trg_sync_workspace_member_to_team_member ON public.workspace_members;
CREATE TRIGGER trg_sync_workspace_member_to_team_member
AFTER INSERT OR UPDATE OR DELETE ON public.workspace_members
FOR EACH ROW EXECUTE FUNCTION private.sync_workspace_member_to_team_member();

CREATE OR REPLACE FUNCTION private.requested_workspace_id()
RETURNS UUID LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN h ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN h::uuid END
  FROM (SELECT NULLIF(current_setting('request.headers', true), '')::json->>'x-workspace-id' AS h) r;
$$;

CREATE OR REPLACE FUNCTION private.current_workspace_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(
    (SELECT m.workspace_id FROM public.workspace_members m
      WHERE m.user_id = (SELECT auth.uid()) AND m.workspace_id = private.requested_workspace_id()),
    (SELECT m.workspace_id FROM public.workspace_members m
      JOIN public.profiles p ON p.id = m.user_id AND p.active_workspace_id = m.workspace_id
      WHERE m.user_id = (SELECT auth.uid())),
    (SELECT m.workspace_id FROM public.workspace_members m
      WHERE m.user_id = (SELECT auth.uid()) ORDER BY m.joined_at, m.workspace_id LIMIT 1)
  );
$$;

CREATE OR REPLACE FUNCTION private.is_member(ws UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members m
    WHERE m.workspace_id = ws AND m.user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION private.requested_workspace_id(), private.current_workspace_id(), private.is_member(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.requested_workspace_id(), private.current_workspace_id(), private.is_member(UUID) TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.workspaces,
  public.workspace_members,
  public.workspace_invitations,
  public.workspace_member_history
TO authenticated, service_role;

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_member_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspaces_select_member ON public.workspaces;
CREATE POLICY workspaces_select_member ON public.workspaces
  FOR SELECT TO authenticated USING (private.is_member(id));

DROP POLICY IF EXISTS workspace_members_select ON public.workspace_members;
CREATE POLICY workspace_members_select ON public.workspace_members
  FOR SELECT TO authenticated USING (private.is_member(workspace_id));

DROP POLICY IF EXISTS workspace_invitations_select ON public.workspace_invitations;
CREATE POLICY workspace_invitations_select ON public.workspace_invitations
  FOR SELECT TO authenticated USING (private.is_member(workspace_id));

DROP POLICY IF EXISTS workspace_member_history_select ON public.workspace_member_history;
CREATE POLICY workspace_member_history_select ON public.workspace_member_history
  FOR SELECT TO authenticated USING (private.is_member(workspace_id));

-- Workspace RPCs
CREATE OR REPLACE FUNCTION public.my_workspaces()
RETURNS TABLE (
  id UUID, name TEXT, emoji TEXT, role TEXT, member_count INTEGER, max_members SMALLINT,
  joined_at TIMESTAMPTZ, is_active BOOLEAN
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT w.id, w.name, w.emoji, m.role,
         (SELECT count(*)::int FROM public.workspace_members x WHERE x.workspace_id = w.id),
         w.max_members, m.joined_at,
         (w.id = (SELECT p.active_workspace_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())))
  FROM public.workspace_members m
  JOIN public.workspaces w ON w.id = m.workspace_id
  WHERE m.user_id = (SELECT auth.uid()) AND w.deleted_at IS NULL
  ORDER BY m.joined_at;
$$;

CREATE OR REPLACE FUNCTION public.set_active_workspace(p_workspace UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT private.is_member(p_workspace) THEN
    RAISE EXCEPTION 'Not a member of that workspace' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET active_workspace_id = p_workspace WHERE id = (SELECT auth.uid());
END;
$$;

CREATE OR REPLACE FUNCTION public.create_workspace(p_name TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid UUID := (SELECT auth.uid());
  ws  UUID;
  nm  TEXT := btrim(COALESCE(p_name, ''));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501'; END IF;
  IF char_length(nm) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Workspace name must be 1-60 characters' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.workspaces (name, created_by) VALUES (nm, uid) RETURNING id INTO ws;
  INSERT INTO public.workspace_members (workspace_id, user_id, seat, role) VALUES (ws, uid, 1, 'owner');
  UPDATE public.profiles SET active_workspace_id = ws WHERE id = uid;
  RETURN ws;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_workspace(p_name TEXT DEFAULT NULL, p_emoji TEXT DEFAULT NULL, p_max_members INTEGER DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws UUID := private.current_workspace_id();
BEGIN
  IF NOT private.is_member(ws) THEN RAISE EXCEPTION 'Not a member' USING ERRCODE = '42501'; END IF;
  UPDATE public.workspaces
  SET name = COALESCE(NULLIF(btrim(p_name), ''), name),
      emoji = COALESCE(p_emoji, emoji),
      max_members = COALESCE(p_max_members::smallint, max_members),
      updated_at = now()
  WHERE id = ws;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_workspace(p_workspace UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid UUID := (SELECT auth.uid());
BEGIN
  DELETE FROM public.workspace_members WHERE workspace_id = p_workspace AND user_id = uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_workspace_member(p_user UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws UUID := private.current_workspace_id();
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_members WHERE workspace_id = ws AND user_id = (SELECT auth.uid()) AND role = 'owner'
  ) THEN RAISE EXCEPTION 'Only owners can remove members' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.workspace_members WHERE workspace_id = ws AND user_id = p_user;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_workspace_invitation()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws    UUID := private.current_workspace_id();
  uid   UUID := (SELECT auth.uid());
  tok   TEXT := encode(extensions.gen_random_bytes(18), 'hex');
  exp   TIMESTAMPTZ := now() + interval '7 days';
BEGIN
  IF NOT private.is_member(ws) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  END IF;
  UPDATE public.workspace_invitations SET revoked_at = now()
  WHERE workspace_id = ws AND accepted_at IS NULL AND revoked_at IS NULL;
  INSERT INTO public.workspace_invitations (workspace_id, token_hash, created_by, expires_at)
  VALUES (ws, extensions.digest(tok, 'sha256'), uid, exp);
  RETURN jsonb_build_object('ok', true, 'token', tok, 'expires_at', exp);
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_workspace_invitation()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws UUID := private.current_workspace_id();
BEGIN
  IF NOT private.is_member(ws) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  END IF;
  UPDATE public.workspace_invitations SET revoked_at = now()
  WHERE workspace_id = ws AND accepted_at IS NULL AND revoked_at IS NULL;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_workspace_invitation(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid  UUID := (SELECT auth.uid());
  inv  RECORD;
  seat SMALLINT;
BEGIN
  IF uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED'); END IF;
  SELECT * INTO inv FROM public.workspace_invitations
  WHERE token_hash = extensions.digest(p_token, 'sha256')
    AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()
  LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'INVALID_INVITATION'); END IF;
  SELECT COALESCE(MAX(m.seat), 0) + 1 INTO seat FROM public.workspace_members m WHERE m.workspace_id = inv.workspace_id;
  INSERT INTO public.workspace_members (workspace_id, user_id, seat, role)
  VALUES (inv.workspace_id, uid, LEAST(seat, 50), 'member')
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
  UPDATE public.workspace_invitations SET accepted_by = uid, accepted_at = now(), use_count = use_count + 1 WHERE id = inv.id;
  UPDATE public.profiles SET active_workspace_id = inv.workspace_id WHERE id = uid;
  RETURN jsonb_build_object('ok', true, 'workspace_id', inv.workspace_id);
END;
$$;

REVOKE ALL ON FUNCTION
  public.my_workspaces(), public.set_active_workspace(UUID), public.create_workspace(TEXT),
  public.update_workspace(TEXT, TEXT, INTEGER), public.leave_workspace(UUID),
  public.remove_workspace_member(UUID), public.create_workspace_invitation(),
  public.revoke_workspace_invitation(), public.accept_workspace_invitation(TEXT)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
  public.my_workspaces(), public.set_active_workspace(UUID), public.create_workspace(TEXT),
  public.update_workspace(TEXT, TEXT, INTEGER), public.leave_workspace(UUID),
  public.remove_workspace_member(UUID), public.create_workspace_invitation(),
  public.revoke_workspace_invitation(), public.accept_workspace_invitation(TEXT)
TO authenticated, service_role;

-- ============================================================
-- 5. HACKATHON RADAR ACTIONS & PERSONALIZED QUERY
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_hackathon_actions (
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hackathon_id UUID NOT NULL REFERENCES public.hackathons(id) ON DELETE CASCADE,
  action       TEXT NOT NULL CHECK (action IN ('clicked', 'saved', 'dismissed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, hackathon_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_hackathon_actions TO authenticated, service_role;
ALTER TABLE public.user_hackathon_actions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_hackathon_actions_self ON public.user_hackathon_actions;
CREATE POLICY user_hackathon_actions_self ON public.user_hackathon_actions
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.get_personalized_hackathons(p_user_id UUID)
RETURNS TABLE (
  id UUID, source TEXT, organizer TEXT, title TEXT, url TEXT,
  start_date TIMESTAMPTZ, end_date TIMESTAMPTZ, prize_label TEXT,
  tags TEXT[], mode TEXT, city TEXT, college TEXT, submitted_by UUID,
  match_score INTEGER, match_reason TEXT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH me AS (
    SELECT COALESCE(p.skills, '{}') AS skills, lower(COALESCE(p.city, '')) AS city, lower(COALESCE(p.college, '')) AS college
    FROM public.profiles p WHERE p.id = p_user_id
  )
  SELECT
    h.id, h.source, h.organizer, h.title, h.url, h.start_date, h.end_date,
    h.prize_label, h.tags, h.mode, h.city, h.college, h.submitted_by,
    LEAST(99, 55
      + CASE WHEN EXISTS (SELECT 1 FROM unnest(h.tags) t WHERE lower(t) = ANY(SELECT lower(s) FROM unnest((SELECT skills FROM me)) s)) THEN 25 ELSE 0 END
      + CASE WHEN (SELECT city FROM me) <> '' AND lower(COALESCE(h.city, '')) = (SELECT city FROM me) THEN 14 ELSE 0 END
      + CASE WHEN (SELECT college FROM me) <> '' AND lower(COALESCE(h.college, '')) = (SELECT college FROM me) THEN 20 ELSE 0 END
    )::int AS match_score,
    CASE
      WHEN (SELECT college FROM me) <> '' AND lower(COALESCE(h.college, '')) = (SELECT college FROM me) THEN 'Your Campus'
      WHEN (SELECT city FROM me) <> '' AND lower(COALESCE(h.city, '')) = (SELECT city FROM me) THEN 'In ' || h.city
      WHEN array_length(h.tags, 1) > 0 THEN 'Matches ' || h.tags[1]
      ELSE 'Upcoming'
    END AS match_reason
  FROM public.hackathons h
  WHERE h.end_date >= now() - interval '1 day'
    AND NOT EXISTS (
      SELECT 1 FROM public.user_hackathon_actions a
      WHERE a.user_id = p_user_id AND a.hackathon_id = h.id AND a.action = 'dismissed'
    )
  ORDER BY match_score DESC, h.end_date ASC
  LIMIT 6;
$$;

GRANT EXECUTE ON FUNCTION public.get_personalized_hackathons(UUID) TO authenticated, service_role;

-- ============================================================
-- 6. OPPORTUNITIES, PROJECTS, TASKS, CHECKLISTS & GUESTS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.opportunities (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id         UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visibility           TEXT NOT NULL DEFAULT 'shared',
  type                 TEXT NOT NULL DEFAULT 'hackathon',
  title                TEXT NOT NULL,
  organizer            TEXT,
  description          TEXT,
  official_url         TEXT,
  registration_url     TEXT,
  rules_url            TEXT,
  rules_text           TEXT,
  mode                 TEXT NOT NULL DEFAULT 'unknown',
  location             TEXT,
  eligibility_text     TEXT,
  eligibility_criteria JSONB,
  team_min             SMALLINT,
  team_max             SMALLINT,
  is_free              BOOLEAN DEFAULT TRUE,
  fee_amount           NUMERIC,
  fee_currency         TEXT DEFAULT 'INR',
  prizes               TEXT,
  benefits             TEXT,
  required_documents   TEXT[] DEFAULT '{}',
  tracks               TEXT[] DEFAULT '{}',
  tags                 TEXT[] DEFAULT '{}',
  status               TEXT NOT NULL DEFAULT 'saved',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at           TIMESTAMPTZ,
  deleted_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.opportunity_dates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id  UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  workspace_id    UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL DEFAULT 'submission_deadline',
  all_day         BOOLEAN NOT NULL DEFAULT TRUE,
  on_date         DATE,
  at_time         TIME,
  source_timezone TEXT DEFAULT 'Asia/Kolkata',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.opportunity_sources (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  url            TEXT NOT NULL,
  normalized_url TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.opportunity_field_provenance (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  field_key      TEXT NOT NULL,
  source         TEXT NOT NULL DEFAULT 'manual',
  status         TEXT NOT NULL DEFAULT 'confirmed',
  source_url     TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.opportunity_field_history (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  field_key      TEXT NOT NULL,
  old_value      JSONB,
  new_value      JSONB,
  changed_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.extraction_runs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_url   TEXT NOT NULL,
  final_url    TEXT,
  status       TEXT NOT NULL DEFAULT 'pending',
  thin         BOOLEAN NOT NULL DEFAULT FALSE,
  error_code   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.extraction_fields (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id       UUID NOT NULL REFERENCES public.extraction_runs(id) ON DELETE CASCADE,
  field_key    TEXT NOT NULL,
  candidate_no INTEGER NOT NULL DEFAULT 1,
  value_json   JSONB,
  confidence   NUMERIC,
  status       TEXT NOT NULL DEFAULT 'inferred'
);

CREATE TABLE IF NOT EXISTS public.team_posts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('seeking_team', 'seeking_members')),
  skills         TEXT[] NOT NULL DEFAULT '{}',
  note           TEXT,
  spots          SMALLINT,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.projects (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visibility     TEXT NOT NULL DEFAULT 'shared',
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE SET NULL,
  name           TEXT NOT NULL,
  category       TEXT NOT NULL DEFAULT 'hackathon',
  summary        TEXT,
  stage          TEXT NOT NULL DEFAULT 'idea',
  start_date     DATE,
  end_date       DATE,
  repo_urls      TEXT[] DEFAULT '{}',
  links          JSONB DEFAULT '[]'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at     TIMESTAMPTZ,
  deleted_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.project_members (
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'member',
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.tasks (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visibility     TEXT NOT NULL DEFAULT 'shared',
  project_id     UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  parent_task_id UUID REFERENCES public.tasks(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  description    TEXT,
  status         TEXT NOT NULL DEFAULT 'todo',
  priority       TEXT NOT NULL DEFAULT 'medium',
  assignee_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  due_date       DATE,
  due_at         TIMESTAMPTZ,
  due_timezone   TEXT,
  position       DOUBLE PRECISION NOT NULL DEFAULT 0,
  tags           TEXT[] DEFAULT '{}',
  client_id      UUID,
  completed_at   TIMESTAMPTZ,
  guest_visible  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at     TIMESTAMPTZ,
  deleted_by     UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.task_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  author_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.checklists (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  project_id   UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ
);

-- Extend checklist_items for both Team Hackathon checklists and Project checklists
ALTER TABLE public.checklist_items
  ADD COLUMN IF NOT EXISTS checklist_id UUID REFERENCES public.checklists(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS label TEXT,
  ADD COLUMN IF NOT EXISTS done BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS required BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS done_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS done_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.checklist_items
SET label = COALESCE(label, title), done = COALESCE(done, is_done)
WHERE label IS NULL;

CREATE OR REPLACE FUNCTION private.sync_checklist_item_columns()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.title IS NULL AND NEW.label IS NOT NULL THEN
    NEW.title := NEW.label;
  ELSIF NEW.label IS NULL AND NEW.title IS NOT NULL THEN
    NEW.label := NEW.title;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.done = TRUE THEN NEW.is_done := TRUE;
    ELSIF NEW.is_done = TRUE THEN NEW.done := TRUE;
    END IF;
  ELSE
    IF NEW.done IS DISTINCT FROM OLD.done THEN NEW.is_done := NEW.done;
    ELSIF NEW.is_done IS DISTINCT FROM OLD.is_done THEN NEW.done := NEW.is_done;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_checklist_item_columns ON public.checklist_items;
CREATE TRIGGER trg_sync_checklist_item_columns
BEFORE INSERT OR UPDATE ON public.checklist_items
FOR EACH ROW EXECUTE FUNCTION private.sync_checklist_item_columns();

DROP POLICY IF EXISTS checklist_items_all ON public.checklist_items;
CREATE POLICY checklist_items_all ON public.checklist_items
  FOR ALL TO authenticated
  USING (
    (team_hackathon_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.team_hackathons th
      WHERE th.id = checklist_items.team_hackathon_id AND private.is_team_member(th.team_id)
    ))
    OR (workspace_id IS NOT NULL AND private.is_member(workspace_id))
    OR (checklist_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.checklists c WHERE c.id = checklist_items.checklist_id AND private.is_member(c.workspace_id)
    ))
  )
  WITH CHECK (
    (team_hackathon_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.team_hackathons th
      WHERE th.id = checklist_items.team_hackathon_id AND private.is_team_member(th.team_id)
    ))
    OR (workspace_id IS NOT NULL AND private.is_member(workspace_id))
    OR (checklist_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.checklists c WHERE c.id = checklist_items.checklist_id AND private.is_member(c.workspace_id)
    ))
  );

CREATE TABLE IF NOT EXISTS public.templates (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL DEFAULT 'submission_checklist',
  title        TEXT NOT NULL,
  items_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_builtin   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.activity_log (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  actor_id      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  project_id    UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  category      TEXT NOT NULL DEFAULT 'general',
  action        TEXT NOT NULL,
  summary       TEXT NOT NULL,
  entity_type   TEXT,
  entity_id     UUID,
  visibility    TEXT NOT NULL DEFAULT 'shared',
  guest_visible BOOLEAN NOT NULL DEFAULT FALSE,
  metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.project_guest_settings (
  project_id                  UUID PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  workspace_id                UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  max_guests                  SMALLINT NOT NULL DEFAULT 10,
  collaborators_can_create_tasks BOOLEAN NOT NULL DEFAULT TRUE,
  collaborators_can_schedule  BOOLEAN NOT NULL DEFAULT FALSE,
  collaborators_can_upload_files BOOLEAN NOT NULL DEFAULT TRUE,
  guests_see_activity         BOOLEAN NOT NULL DEFAULT TRUE,
  viewers_can_comment         BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.project_guest_invitations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  project_id   UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  role         TEXT NOT NULL DEFAULT 'collaborator',
  label        TEXT,
  token_hash   BYTEA NOT NULL UNIQUE,
  created_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  max_uses     INTEGER,
  use_count    INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  revoked_at   TIMESTAMPTZ,
  revoked_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.project_guest_memberships (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'collaborator',
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_at TIMESTAMPTZ
);

-- ============================================================
-- 7. CALENDAR, NOTES, CHAT, VAULT, FILES & PREFERENCES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.calendar_events (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visibility       TEXT NOT NULL DEFAULT 'shared',
  project_id       UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  kind             TEXT NOT NULL DEFAULT 'meeting',
  all_day          BOOLEAN NOT NULL DEFAULT FALSE,
  start_date       DATE,
  end_date         DATE,
  starts_at        TIMESTAMPTZ,
  ends_at          TIMESTAMPTZ,
  source_timezone  TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  location         TEXT,
  notes            TEXT,
  recurrence_rule  TEXT,
  recurrence_until TIMESTAMPTZ,
  guest_visible    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at       TIMESTAMPTZ,
  deleted_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE OR REPLACE VIEW public.calendar_feed AS
SELECT
  id,
  workspace_id,
  owner_id,
  visibility,
  project_id,
  title,
  kind,
  all_day,
  start_date,
  end_date,
  starts_at,
  ends_at,
  source_timezone,
  location,
  notes,
  recurrence_rule,
  recurrence_until,
  guest_visible,
  created_at
FROM public.calendar_events
WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.calendar_feed_tokens (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  token_hash   BYTEA NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.vault_folders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id    UUID REFERENCES public.vault_folders(id) ON DELETE CASCADE,
  visibility   TEXT NOT NULL DEFAULT 'shared',
  name         TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  deleted_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.notes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visibility   TEXT NOT NULL DEFAULT 'shared',
  project_id   UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  folder_id    UUID REFERENCES public.vault_folders(id) ON DELETE SET NULL,
  title        TEXT NOT NULL DEFAULT 'Untitled note',
  body         TEXT NOT NULL DEFAULT '',
  pinned       BOOLEAN NOT NULL DEFAULT FALSE,
  version      INTEGER NOT NULL DEFAULT 1,
  client_id    UUID,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  deleted_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.bookmarks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visibility   TEXT NOT NULL DEFAULT 'shared',
  folder_id    UUID REFERENCES public.vault_folders(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  url          TEXT NOT NULL,
  description  TEXT,
  tags         TEXT[] DEFAULT '{}',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  deleted_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  sender_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id  UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  reply_to_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL DEFAULT 'text',
  body        TEXT,
  metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
  client_id   UUID,
  edited_at   TIMESTAMPTZ,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.message_reactions (
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id, emoji)
);

CREATE TABLE IF NOT EXISTS public.poll_votes (
  message_id   UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  option_index SMALLINT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.chat_read_state (
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.files (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  owner_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visibility    TEXT NOT NULL DEFAULT 'shared',
  project_id    UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  task_id       UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  message_id    UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  folder_id     UUID REFERENCES public.vault_folders(id) ON DELETE SET NULL,
  file_name     TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  size_bytes    BIGINT NOT NULL DEFAULT 0,
  storage_path  TEXT NOT NULL,
  upload_state  TEXT NOT NULL DEFAULT 'pending',
  guest_visible BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ,
  deleted_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id                UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  deadline_reminder_days INTEGER[] NOT NULL DEFAULT '{7,1,0}',
  timed_reminder_minutes INTEGER[] NOT NULL DEFAULT '{1440,60}',
  quiet_start            TIME NOT NULL DEFAULT '23:00:00',
  quiet_end              TIME NOT NULL DEFAULT '07:00:00',
  lockscreen_details     BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Storage bucket for workspace attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('workspace-files', 'workspace-files', false)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 8. GRANTS & WORKSPACE-SCOPED RLS ON ALL EXTRA TABLES
-- ============================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.opportunities, public.opportunity_dates, public.opportunity_sources,
  public.opportunity_field_provenance, public.opportunity_field_history,
  public.extraction_runs, public.extraction_fields, public.team_posts,
  public.projects, public.project_members, public.tasks, public.task_comments,
  public.checklists, public.templates, public.activity_log,
  public.project_guest_settings, public.project_guest_invitations, public.project_guest_memberships,
  public.calendar_events, public.calendar_feed_tokens,
  public.vault_folders, public.notes, public.bookmarks,
  public.messages, public.message_reactions, public.poll_votes, public.chat_read_state,
  public.files, public.notification_preferences
TO authenticated, service_role;

GRANT SELECT ON public.calendar_feed TO authenticated, service_role;

DO $$
DECLARE
  t TEXT;
  ws_tables TEXT[] := ARRAY[
    'opportunities', 'extraction_runs', 'team_posts', 'projects', 'tasks',
    'checklists', 'activity_log', 'project_guest_settings', 'project_guest_invitations',
    'calendar_events', 'vault_folders', 'notes', 'bookmarks', 'messages',
    'chat_read_state', 'files'
  ];
BEGIN
  FOREACH t IN ARRAY ws_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS ws_member_all ON public.%I;', t);
    EXECUTE format(
      'CREATE POLICY ws_member_all ON public.%I FOR ALL TO authenticated USING (private.is_member(workspace_id)) WITH CHECK (private.is_member(workspace_id));',
      t
    );
  END LOOP;
END $$;

ALTER TABLE public.opportunity_dates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opp_dates_all ON public.opportunity_dates;
CREATE POLICY opp_dates_all ON public.opportunity_dates FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)));

ALTER TABLE public.opportunity_sources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opp_sources_all ON public.opportunity_sources;
CREATE POLICY opp_sources_all ON public.opportunity_sources FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)));

ALTER TABLE public.opportunity_field_provenance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opp_prov_all ON public.opportunity_field_provenance;
CREATE POLICY opp_prov_all ON public.opportunity_field_provenance FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)));

ALTER TABLE public.opportunity_field_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opp_hist_all ON public.opportunity_field_history;
CREATE POLICY opp_hist_all ON public.opportunity_field_history FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.opportunities o WHERE o.id = opportunity_id AND private.is_member(o.workspace_id)));

ALTER TABLE public.extraction_fields ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ext_fields_all ON public.extraction_fields;
CREATE POLICY ext_fields_all ON public.extraction_fields FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.extraction_runs r WHERE r.id = run_id AND private.is_member(r.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.extraction_runs r WHERE r.id = run_id AND private.is_member(r.workspace_id)));

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS proj_members_all ON public.project_members;
CREATE POLICY proj_members_all ON public.project_members FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND private.is_member(p.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND private.is_member(p.workspace_id)));

ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS task_comments_all ON public.task_comments;
CREATE POLICY task_comments_all ON public.task_comments FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id AND private.is_member(t.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id AND private.is_member(t.workspace_id)));

ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS templates_all ON public.templates;
CREATE POLICY templates_all ON public.templates FOR ALL TO authenticated
  USING (is_builtin = TRUE OR (workspace_id IS NOT NULL AND private.is_member(workspace_id)))
  WITH CHECK (workspace_id IS NOT NULL AND private.is_member(workspace_id));

ALTER TABLE public.project_guest_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS guest_memberships_select ON public.project_guest_memberships;
CREATE POLICY guest_memberships_select ON public.project_guest_memberships FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND private.is_member(p.workspace_id)));

ALTER TABLE public.calendar_feed_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cal_tokens_self ON public.calendar_feed_tokens;
CREATE POLICY cal_tokens_self ON public.calendar_feed_tokens FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS msg_reactions_all ON public.message_reactions;
CREATE POLICY msg_reactions_all ON public.message_reactions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND private.is_member(m.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND private.is_member(m.workspace_id)));

ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS poll_votes_all ON public.poll_votes;
CREATE POLICY poll_votes_all ON public.poll_votes FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND private.is_member(m.workspace_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND private.is_member(m.workspace_id)));

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notif_prefs_self ON public.notification_preferences;
CREATE POLICY notif_prefs_self ON public.notification_preferences FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================
-- 9. FEATURE RPCS MATCHING FRONTEND CALLERS
-- ============================================================

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.notifications
  SET is_read = TRUE, read_at = COALESCE(read_at, now())
  WHERE (user_id = (SELECT auth.uid()) OR recipient_id = (SELECT auth.uid()))
    AND is_read = FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.send_test_notification()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid UUID := (SELECT auth.uid());
BEGIN
  IF uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED'); END IF;
  INSERT INTO public.notifications (user_id, recipient_id, type, title, body)
  VALUES (uid, uid, 'system.test', 'Test notification', 'Notifications are working cleanly on this device.');
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_chat_read(p_message UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws  UUID := private.current_workspace_id();
  uid UUID := (SELECT auth.uid());
  ts  TIMESTAMPTZ;
BEGIN
  SELECT created_at INTO ts FROM public.messages WHERE id = p_message AND workspace_id = ws;
  IF ts IS NULL THEN RETURN; END IF;
  INSERT INTO public.chat_read_state (workspace_id, user_id, last_read_at, last_message_id)
  VALUES (ws, uid, ts, p_message)
  ON CONFLICT (workspace_id, user_id) DO UPDATE
    SET last_read_at = GREATEST(public.chat_read_state.last_read_at, EXCLUDED.last_read_at),
        last_message_id = EXCLUDED.last_message_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_note(p_id UUID, p_title TEXT, p_body TEXT, p_version INTEGER)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cur INTEGER;
BEGIN
  SELECT version INTO cur FROM public.notes WHERE id = p_id AND private.is_member(workspace_id);
  IF cur IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); END IF;
  IF cur <> p_version THEN RETURN jsonb_build_object('ok', false, 'code', 'CONFLICT', 'version', cur); END IF;
  UPDATE public.notes
  SET title = COALESCE(NULLIF(btrim(p_title), ''), 'Untitled note'),
      body = COALESCE(p_body, ''),
      version = cur + 1,
      updated_at = now()
  WHERE id = p_id;
  RETURN jsonb_build_object('ok', true, 'version', cur + 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_upload(p_file UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.files SET upload_state = 'ready', updated_at = now()
  WHERE id = p_file AND private.is_member(workspace_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.save_opportunity(p_id UUID, p_fields JSONB, p_dates JSONB, p_source_url TEXT DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws   UUID := private.current_workspace_id();
  uid  UUID := (SELECT auth.uid());
  oid  UUID := p_id;
  d    JSONB;
BEGIN
  IF oid IS NULL THEN
    INSERT INTO public.opportunities (
      workspace_id, owner_id, title, organizer, type, mode, status, visibility,
      official_url, registration_url, location, prizes, eligibility_text, is_free
    ) VALUES (
      ws, uid,
      COALESCE(p_fields->>'title', 'Untitled Opportunity'),
      p_fields->>'organizer',
      COALESCE(p_fields->>'type', 'hackathon'),
      COALESCE(p_fields->>'mode', 'online'),
      COALESCE(p_fields->>'status', 'saved'),
      COALESCE(p_fields->>'visibility', 'shared'),
      p_fields->>'official_url',
      p_fields->>'registration_url',
      p_fields->>'location',
      p_fields->>'prizes',
      p_fields->>'eligibility_text',
      COALESCE((p_fields->>'is_free')::boolean, TRUE)
    )
    RETURNING id INTO oid;
  ELSE
    UPDATE public.opportunities
    SET title = COALESCE(p_fields->>'title', title),
        organizer = COALESCE(p_fields->>'organizer', organizer),
        type = COALESCE(p_fields->>'type', type),
        mode = COALESCE(p_fields->>'mode', mode),
        status = COALESCE(p_fields->>'status', status),
        official_url = COALESCE(p_fields->>'official_url', official_url),
        registration_url = COALESCE(p_fields->>'registration_url', registration_url),
        location = COALESCE(p_fields->>'location', location),
        prizes = COALESCE(p_fields->>'prizes', prizes),
        updated_at = now()
    WHERE id = oid AND private.is_member(workspace_id);
  END IF;

  IF p_dates IS NOT NULL AND jsonb_typeof(p_dates) = 'array' THEN
    DELETE FROM public.opportunity_dates WHERE opportunity_id = oid;
    FOR d IN SELECT * FROM jsonb_array_elements(p_dates) LOOP
      INSERT INTO public.opportunity_dates (opportunity_id, workspace_id, kind, all_day, on_date, at_time, source_timezone)
      VALUES (
        oid, ws, COALESCE(d->>'kind', 'submission_deadline'),
        COALESCE((d->>'all_day')::boolean, TRUE),
        NULLIF(d->>'on_date', '')::date,
        NULLIF(d->>'at_time', '')::time,
        COALESCE(d->>'source_timezone', 'Asia/Kolkata')
      );
    END LOOP;
  END IF;

  IF p_source_url IS NOT NULL AND p_source_url <> '' THEN
    INSERT INTO public.opportunity_sources (opportunity_id, url, normalized_url)
    VALUES (oid, p_source_url, lower(regexp_replace(p_source_url, '^https?://(www\.)?', '')));
  END IF;

  RETURN oid;
END;
$$;

CREATE OR REPLACE FUNCTION public.convert_opportunity_to_project(p_opportunity UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws  UUID := private.current_workspace_id();
  uid UUID := (SELECT auth.uid());
  opp RECORD;
  pid UUID;
BEGIN
  SELECT * INTO opp FROM public.opportunities WHERE id = p_opportunity AND private.is_member(workspace_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Opportunity not found' USING ERRCODE = 'P0001'; END IF;
  SELECT id INTO pid FROM public.projects WHERE opportunity_id = p_opportunity AND deleted_at IS NULL LIMIT 1;
  IF pid IS NOT NULL THEN RETURN pid; END IF;
  INSERT INTO public.projects (workspace_id, owner_id, opportunity_id, name, category, stage)
  VALUES (ws, uid, opp.id, opp.title, 'hackathon', 'planning')
  RETURNING id INTO pid;
  RETURN pid;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_checklist_from_template(p_project UUID, p_template UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws  UUID := private.current_workspace_id();
  tpl RECORD;
  cid UUID;
  it  JSONB;
  idx INTEGER := 0;
BEGIN
  SELECT * INTO tpl FROM public.templates WHERE id = p_template;
  INSERT INTO public.checklists (workspace_id, project_id, title)
  VALUES (ws, p_project, COALESCE(tpl.title, 'Submission Checklist'))
  RETURNING id INTO cid;
  IF tpl.items_json IS NOT NULL AND jsonb_typeof(tpl.items_json) = 'array' THEN
    FOR it IN SELECT * FROM jsonb_array_elements(tpl.items_json) LOOP
      idx := idx + 1;
      INSERT INTO public.checklist_items (checklist_id, workspace_id, title, label, category, position)
      VALUES (cid, ws, COALESCE(it->>'label', it->>'title', 'Item'), COALESCE(it->>'label', it->>'title', 'Item'), 'submission', idx);
    END LOOP;
  END IF;
  RETURN cid;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_checklist_as_template(p_checklist UUID, p_title TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws  UUID := private.current_workspace_id();
  tid UUID;
  arr JSONB;
BEGIN
  SELECT COALESCE(jsonb_agg(jsonb_build_object('label', COALESCE(label, title)) ORDER BY position), '[]'::jsonb)
  INTO arr FROM public.checklist_items WHERE checklist_id = p_checklist;
  INSERT INTO public.templates (workspace_id, kind, title, items_json, is_builtin)
  VALUES (ws, 'submission_checklist', p_title, arr, FALSE)
  RETURNING id INTO tid;
  RETURN tid;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_calendar_feed_token()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid UUID := (SELECT auth.uid());
  tok TEXT := encode(extensions.gen_random_bytes(24), 'hex');
BEGIN
  IF uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED'); END IF;
  INSERT INTO public.calendar_feed_tokens (user_id, token_hash)
  VALUES (uid, extensions.digest(tok, 'sha256'))
  ON CONFLICT (user_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, created_at = now();
  RETURN jsonb_build_object('ok', true, 'token', tok);
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_calendar_feed_token()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.calendar_feed_tokens WHERE user_id = (SELECT auth.uid());
END;
$$;

CREATE OR REPLACE FUNCTION public.search_workspace(p_q TEXT, p_kinds TEXT[] DEFAULT NULL, p_limit INTEGER DEFAULT 40)
RETURNS TABLE (kind TEXT, id UUID, title TEXT, snippet TEXT, updated_at TIMESTAMPTZ, path TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH ws AS (SELECT private.current_workspace_id() AS id)
  SELECT 'note'::text, n.id, n.title, left(n.body, 140), n.updated_at, '/notes/' || n.id
  FROM public.notes n WHERE n.workspace_id = (SELECT id FROM ws) AND n.deleted_at IS NULL AND n.title ILIKE '%' || p_q || '%'
  UNION ALL
  SELECT 'opportunity'::text, o.id, o.title, COALESCE(o.organizer, ''), o.updated_at, '/opportunities/' || o.id
  FROM public.opportunities o WHERE o.workspace_id = (SELECT id FROM ws) AND o.deleted_at IS NULL AND o.title ILIKE '%' || p_q || '%'
  UNION ALL
  SELECT 'project'::text, p.id, p.name, COALESCE(p.summary, ''), p.updated_at, '/projects/' || p.id
  FROM public.projects p WHERE p.workspace_id = (SELECT id FROM ws) AND p.deleted_at IS NULL AND p.name ILIKE '%' || p_q || '%'
  LIMIT p_limit;
$$;

CREATE OR REPLACE FUNCTION public.recycle_bin()
RETURNS TABLE (kind TEXT, id UUID, title TEXT, deleted_at TIMESTAMPTZ, deleted_by UUID, project_id UUID, purge_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH ws AS (SELECT private.current_workspace_id() AS id)
  SELECT 'opportunity'::text, o.id, o.title, o.deleted_at, o.deleted_by, NULL::uuid, o.deleted_at + interval '30 days'
  FROM public.opportunities o WHERE o.workspace_id = (SELECT id FROM ws) AND o.deleted_at IS NOT NULL
  UNION ALL
  SELECT 'project'::text, p.id, p.name, p.deleted_at, p.deleted_by, p.id, p.deleted_at + interval '30 days'
  FROM public.projects p WHERE p.workspace_id = (SELECT id FROM ws) AND p.deleted_at IS NOT NULL
  UNION ALL
  SELECT 'note'::text, n.id, n.title, n.deleted_at, n.deleted_by, n.project_id, n.deleted_at + interval '30 days'
  FROM public.notes n WHERE n.workspace_id = (SELECT id FROM ws) AND n.deleted_at IS NOT NULL
  ORDER BY deleted_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.restore_item(p_kind TEXT, p_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  ws UUID := private.current_workspace_id();
BEGIN
  IF p_kind = 'opportunity' THEN UPDATE public.opportunities SET deleted_at = NULL, deleted_by = NULL WHERE id = p_id AND workspace_id = ws;
  ELSIF p_kind = 'project' THEN UPDATE public.projects SET deleted_at = NULL, deleted_by = NULL WHERE id = p_id AND workspace_id = ws;
  ELSIF p_kind = 'note' THEN UPDATE public.notes SET deleted_at = NULL, deleted_by = NULL WHERE id = p_id AND workspace_id = ws;
  ELSIF p_kind = 'task' THEN UPDATE public.tasks SET deleted_at = NULL, deleted_by = NULL WHERE id = p_id AND workspace_id = ws;
  ELSIF p_kind = 'file' THEN UPDATE public.files SET deleted_at = NULL, deleted_by = NULL WHERE id = p_id AND workspace_id = ws;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.workspace_usage()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH ws AS (SELECT private.current_workspace_id() AS id)
  SELECT jsonb_build_object(
    'members', (SELECT count(*) FROM public.workspace_members WHERE workspace_id = (SELECT id FROM ws)),
    'opportunities', (SELECT count(*) FROM public.opportunities WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NULL),
    'projects', (SELECT count(*) FROM public.projects WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NULL),
    'tasks', (SELECT count(*) FROM public.tasks WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NULL),
    'notes', (SELECT count(*) FROM public.notes WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NULL),
    'messages', (SELECT count(*) FROM public.messages WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NULL),
    'files', (SELECT count(*) FROM public.files WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NULL),
    'storage_bytes', COALESCE((SELECT sum(size_bytes) FROM public.files WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NULL), 0),
    'trash_bytes', COALESCE((SELECT sum(size_bytes) FROM public.files WHERE workspace_id = (SELECT id FROM ws) AND deleted_at IS NOT NULL), 0),
    'database_bytes', 0
  );
$$;

CREATE OR REPLACE FUNCTION public.project_directory(p_project UUID)
RETURNS TABLE (user_id UUID, display_name TEXT, kind TEXT, role TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT wm.user_id, COALESCE(p.display_name, p.full_name, 'Member'), 'member'::text, wm.role
  FROM public.projects pr
  JOIN public.workspace_members wm ON wm.workspace_id = pr.workspace_id
  JOIN public.profiles p ON p.id = wm.user_id
  WHERE pr.id = p_project AND private.is_member(pr.workspace_id);
$$;

GRANT EXECUTE ON FUNCTION
  public.mark_all_notifications_read(), public.send_test_notification(),
  public.mark_chat_read(UUID), public.save_note(UUID, TEXT, TEXT, INTEGER),
  public.confirm_upload(UUID), public.save_opportunity(UUID, JSONB, JSONB, TEXT),
  public.convert_opportunity_to_project(UUID),
  public.create_checklist_from_template(UUID, UUID), public.save_checklist_as_template(UUID, TEXT),
  public.create_calendar_feed_token(), public.revoke_calendar_feed_token(),
  public.search_workspace(TEXT, TEXT[], INTEGER), public.recycle_bin(),
  public.restore_item(TEXT, UUID), public.workspace_usage(), public.project_directory(UUID)
TO authenticated, service_role;

-- ============================================================
-- 10. REALTIME PUBLICATION FOR MESSAGES, TASKS & TEAM POSTS
-- ============================================================

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.messages; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.poll_votes; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.team_posts; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 11. SEED 6 REALISTIC UPCOMING INDIAN & GLOBAL HACKATHONS
-- ============================================================

INSERT INTO public.hackathons (source, organizer, title, url, start_date, end_date, prize_label, tags, mode, city, college)
SELECT v.source, v.organizer, v.title, v.url, v.start_date, v.end_date, v.prize_label, v.tags, v.mode, v.city, v.college
FROM (
  VALUES
    (
      'devfolio',
      'ETHIndia & Devfolio',
      'ETHIndia Onchain & AI Agents Sprint',
      'https://ethindia.co',
      now(),
      now() + interval '12 days',
      '$50,000',
      ARRAY['React', 'AI Agents', 'Web3'],
      'hybrid',
      'Bengaluru',
      NULL
    ),
    (
      'community',
      'SRM AP Innovation Lab',
      'SRM AP Amaravati Campus Buildathon',
      'https://unstop.com/hackathons',
      now(),
      now() + interval '18 hours',
      '₹75,000',
      ARRAY['React', 'AI Agents', 'Product design'],
      'in-person',
      'Amaravati',
      'SRM AP'
    ),
    (
      'unstop',
      'IIT Bombay Techfest',
      'IIT Bombay Techfest AI & Robotics Challenge',
      'https://techfest.org',
      now() + interval '1 day',
      now() + interval '9 days',
      '₹3,00,000',
      ARRAY['AI & ML', 'Robotics', 'Prototyping'],
      'hybrid',
      'Mumbai',
      'IIT Bombay'
    ),
    (
      'devpost',
      'Devpost & Vercel',
      'Global Agentic Web Hackathon 2027',
      'https://devpost.com/hackathons',
      now(),
      now() + interval '16 days',
      '$25,000',
      ARRAY['AI Agents', 'TypeScript', 'Full Stack'],
      'online',
      NULL,
      NULL
    ),
    (
      'dorahacks',
      'DoraHacks Global',
      'DoraHacks Open Source & ZK BUIDL',
      'https://dorahacks.io/hackathon',
      now() + interval '2 days',
      now() + interval '21 days',
      '$40,000',
      ARRAY['Open Source', 'TypeScript', 'Web3'],
      'online',
      NULL,
      NULL
    ),
    (
      'hackerearth',
      'HackerEarth India',
      'FinTech India UPI & Quant Innovation Hack',
      'https://www.hackerearth.com/challenges/hackathon/',
      now() + interval '1 day',
      now() + interval '25 days',
      '₹5,00,000',
      ARRAY['FinTech', 'Full Stack', 'AI & ML'],
      'online',
      NULL,
      NULL
    )
) AS v(source, organizer, title, url, start_date, end_date, prize_label, tags, mode, city, college)
WHERE NOT EXISTS (SELECT 1 FROM public.hackathons LIMIT 1);
