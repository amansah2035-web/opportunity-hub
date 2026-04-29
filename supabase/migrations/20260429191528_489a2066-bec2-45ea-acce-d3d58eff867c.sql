
-- Drop FKs to auth.users across all relevant tables
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;
ALTER TABLE public.workspaces DROP CONSTRAINT IF EXISTS workspaces_owner_id_fkey;
ALTER TABLE public.workspace_members DROP CONSTRAINT IF EXISTS workspace_members_user_id_fkey;
ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_fkey;
ALTER TABLE public.workspace_invites DROP CONSTRAINT IF EXISTS workspace_invites_created_by_fkey;
ALTER TABLE public.ideas DROP CONSTRAINT IF EXISTS ideas_created_by_fkey;
ALTER TABLE public.opportunities DROP CONSTRAINT IF EXISTS opportunities_created_by_fkey;
ALTER TABLE public.opportunities DROP CONSTRAINT IF EXISTS opportunities_owner_id_fkey;
ALTER TABLE public.meetings DROP CONSTRAINT IF EXISTS meetings_created_by_fkey;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_created_by_fkey;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_assignee_id_fkey;
ALTER TABLE public.comments DROP CONSTRAINT IF EXISTS comments_author_id_fkey;
ALTER TABLE public.opportunity_notes DROP CONSTRAINT IF EXISTS opportunity_notes_author_id_fkey;
ALTER TABLE public.opportunity_stage_events DROP CONSTRAINT IF EXISTS opportunity_stage_events_changed_by_fkey;
ALTER TABLE public.activity_events DROP CONSTRAINT IF EXISTS activity_events_actor_id_fkey;
ALTER TABLE public.scraped_pages DROP CONSTRAINT IF EXISTS scraped_pages_created_by_fkey;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_user_id_fkey;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_actor_id_fkey;

-- System profile + shared workspace
INSERT INTO public.profiles (id, email, display_name)
VALUES ('00000000-0000-0000-0000-000000000001', 'system@public.local', 'System')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.workspaces (id, name, slug, owner_id, member_cap)
VALUES ('00000000-0000-0000-0000-000000000002', 'Public Workspace', 'public', '00000000-0000-0000-0000-000000000001', 999999)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.workspace_members (workspace_id, user_id, is_current)
VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', true)
ON CONFLICT DO NOTHING;

-- Defaults
ALTER TABLE public.ideas ALTER COLUMN created_by SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.opportunities ALTER COLUMN created_by SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.meetings ALTER COLUMN created_by SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.tasks ALTER COLUMN created_by SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.comments ALTER COLUMN author_id SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.opportunity_notes ALTER COLUMN author_id SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.opportunity_stage_events ALTER COLUMN changed_by SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.activity_events ALTER COLUMN actor_id SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.scraped_pages ALTER COLUMN created_by SET DEFAULT '00000000-0000-0000-0000-000000000001';
ALTER TABLE public.workspace_invites ALTER COLUMN created_by SET DEFAULT '00000000-0000-0000-0000-000000000001';

-- Public RLS on all tables
DO $$
DECLARE
  t text;
  p text;
  tables text[] := ARRAY[
    'ideas','opportunities','meetings','tasks','comments','notifications',
    'scraped_pages','profiles','workspaces','workspace_members','user_roles',
    'workspace_invites','activity_events','opportunity_notes','opportunity_stage_events'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    FOR p IN SELECT polname FROM pg_policy WHERE polrelid = ('public.' || t)::regclass LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p, t);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY "Public full access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)',
      t
    );
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS enforce_member_cap ON public.workspace_members;
