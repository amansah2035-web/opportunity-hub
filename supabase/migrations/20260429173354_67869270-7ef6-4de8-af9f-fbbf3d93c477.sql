
-- ============================================
-- ENUMS
-- ============================================
CREATE TYPE public.opportunity_stage AS ENUM ('discover','qualify','proposal','negotiation','won','lost');
CREATE TYPE public.opportunity_health AS ENUM ('on_track','at_risk','blocked');
CREATE TYPE public.task_status AS ENUM ('todo','in_progress','done');
CREATE TYPE public.idea_status AS ENUM ('new','exploring','ready','parked');
CREATE TYPE public.entity_type AS ENUM ('opportunity','idea','meeting');

-- ============================================
-- OPPORTUNITIES
-- ============================================
CREATE TABLE public.opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  title text NOT NULL,
  summary text,
  stage opportunity_stage NOT NULL DEFAULT 'discover',
  health opportunity_health NOT NULL DEFAULT 'on_track',
  value_amount numeric,
  currency text DEFAULT 'USD',
  owner_id uuid,
  tags text[] DEFAULT ARRAY[]::text[],
  due_at timestamptz,
  source text,
  archived_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.opportunities(workspace_id, stage);
CREATE INDEX ON public.opportunities(workspace_id, last_activity_at DESC);
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View opps in own workspace" ON public.opportunities
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members create opps" ON public.opportunities
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND created_by = auth.uid());
CREATE POLICY "Members update opps" ON public.opportunities
  FOR UPDATE TO authenticated USING (is_workspace_member(auth.uid(), workspace_id))
  WITH CHECK (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Admins delete opps" ON public.opportunities
  FOR DELETE TO authenticated USING (has_workspace_role(auth.uid(), workspace_id, 'admin'::app_role));

CREATE TRIGGER opportunities_touch BEFORE UPDATE ON public.opportunities
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================
-- OPPORTUNITY STAGE EVENTS
-- ============================================
CREATE TABLE public.opportunity_stage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  from_stage opportunity_stage,
  to_stage opportunity_stage NOT NULL,
  changed_by uuid NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.opportunity_stage_events(opportunity_id, changed_at);
ALTER TABLE public.opportunity_stage_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View stage events in workspace" ON public.opportunity_stage_events
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members write stage events" ON public.opportunity_stage_events
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND changed_by = auth.uid());

-- ============================================
-- OPPORTUNITY NOTES (Journal)
-- ============================================
CREATE TABLE public.opportunity_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  author_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz
);
CREATE INDEX ON public.opportunity_notes(opportunity_id, created_at DESC);
ALTER TABLE public.opportunity_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View notes in workspace" ON public.opportunity_notes
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members write notes" ON public.opportunity_notes
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND author_id = auth.uid());
CREATE POLICY "Authors edit own notes within window" ON public.opportunity_notes
  FOR UPDATE TO authenticated USING (author_id = auth.uid() AND created_at > now() - interval '15 minutes')
  WITH CHECK (author_id = auth.uid());
CREATE POLICY "Admins delete notes" ON public.opportunity_notes
  FOR DELETE TO authenticated USING (has_workspace_role(auth.uid(), workspace_id, 'admin'::app_role) OR author_id = auth.uid());

-- ============================================
-- IDEAS
-- ============================================
CREATE TABLE public.ideas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  status idea_status NOT NULL DEFAULT 'new',
  tags text[] DEFAULT ARRAY[]::text[],
  created_by uuid NOT NULL,
  promoted_to_opportunity_id uuid REFERENCES public.opportunities(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.ideas(workspace_id, status);
ALTER TABLE public.ideas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View ideas in workspace" ON public.ideas
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members create ideas" ON public.ideas
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND created_by = auth.uid());
CREATE POLICY "Members update ideas" ON public.ideas
  FOR UPDATE TO authenticated USING (is_workspace_member(auth.uid(), workspace_id))
  WITH CHECK (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members or admins delete ideas" ON public.ideas
  FOR DELETE TO authenticated USING (created_by = auth.uid() OR has_workspace_role(auth.uid(), workspace_id, 'admin'::app_role));
CREATE TRIGGER ideas_touch BEFORE UPDATE ON public.ideas
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================
-- MEETINGS
-- ============================================
CREATE TABLE public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  title text NOT NULL,
  agenda text,
  notes text,
  scheduled_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.meetings(workspace_id, scheduled_at DESC);
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View meetings in workspace" ON public.meetings
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members create meetings" ON public.meetings
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND created_by = auth.uid());
CREATE POLICY "Members update meetings" ON public.meetings
  FOR UPDATE TO authenticated USING (is_workspace_member(auth.uid(), workspace_id))
  WITH CHECK (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members or admins delete meetings" ON public.meetings
  FOR DELETE TO authenticated USING (created_by = auth.uid() OR has_workspace_role(auth.uid(), workspace_id, 'admin'::app_role));
CREATE TRIGGER meetings_touch BEFORE UPDATE ON public.meetings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================
-- TASKS
-- ============================================
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  title text NOT NULL,
  status task_status NOT NULL DEFAULT 'todo',
  assignee_id uuid,
  due_at timestamptz,
  parent_type entity_type,
  parent_id uuid,
  created_by uuid NOT NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.tasks(workspace_id, status);
CREATE INDEX ON public.tasks(parent_type, parent_id);
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View tasks in workspace" ON public.tasks
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members create tasks" ON public.tasks
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND created_by = auth.uid());
CREATE POLICY "Members update tasks" ON public.tasks
  FOR UPDATE TO authenticated USING (is_workspace_member(auth.uid(), workspace_id))
  WITH CHECK (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Creators or admins delete tasks" ON public.tasks
  FOR DELETE TO authenticated USING (created_by = auth.uid() OR has_workspace_role(auth.uid(), workspace_id, 'admin'::app_role));
CREATE TRIGGER tasks_touch BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================
-- COMMENTS
-- ============================================
CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  parent_type entity_type NOT NULL,
  parent_id uuid NOT NULL,
  author_id uuid NOT NULL,
  body text NOT NULL,
  mentions uuid[] DEFAULT ARRAY[]::uuid[],
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.comments(parent_type, parent_id, created_at);
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View comments in workspace" ON public.comments
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members write comments" ON public.comments
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND author_id = auth.uid());
CREATE POLICY "Authors or admins delete comments" ON public.comments
  FOR DELETE TO authenticated USING (author_id = auth.uid() OR has_workspace_role(auth.uid(), workspace_id, 'admin'::app_role));

-- ============================================
-- ACTIVITY FEED
-- ============================================
CREATE TABLE public.activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  verb text NOT NULL,
  entity_type entity_type,
  entity_id uuid,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.activity_events(workspace_id, created_at DESC);
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View activity in workspace" ON public.activity_events
  FOR SELECT TO authenticated USING (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Members log activity" ON public.activity_events
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND actor_id = auth.uid());

-- ============================================
-- NOTIFICATIONS
-- ============================================
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL,
  actor_id uuid,
  verb text NOT NULL,
  entity_type entity_type,
  entity_id uuid,
  body text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.notifications(user_id, created_at DESC);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View own notifications" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Members create notifications in workspace" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (is_workspace_member(auth.uid(), workspace_id));
CREATE POLICY "Mark own notifications" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
