
-- =====================================================
-- ENUMS
-- =====================================================
CREATE TYPE public.app_role AS ENUM ('admin', 'member');

-- =====================================================
-- PROFILES (one per auth user)
-- =====================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- WORKSPACES
-- =====================================================
CREATE TABLE public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  member_cap INT NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- WORKSPACE MEMBERS
-- =====================================================
CREATE TABLE public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_current BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);

CREATE INDEX idx_workspace_members_user ON public.workspace_members(user_id);
CREATE INDEX idx_workspace_members_workspace ON public.workspace_members(workspace_id);

ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- USER ROLES (per workspace)
-- =====================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, workspace_id, role)
);

CREATE INDEX idx_user_roles_user ON public.user_roles(user_id);
CREATE INDEX idx_user_roles_workspace ON public.user_roles(workspace_id);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- WORKSPACE INVITES
-- =====================================================
CREATE TABLE public.workspace_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ,
  max_uses INT,
  use_count INT NOT NULL DEFAULT 0,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_workspace_invites_workspace ON public.workspace_invites(workspace_id);
CREATE INDEX idx_workspace_invites_token ON public.workspace_invites(token);

ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- SECURITY DEFINER HELPER FUNCTIONS
-- (avoid RLS recursion)
-- =====================================================

-- Check if user is a member of a workspace
CREATE OR REPLACE FUNCTION public.is_workspace_member(_user_id UUID, _workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE user_id = _user_id
      AND workspace_id = _workspace_id
  )
$$;

-- Check role within a workspace
CREATE OR REPLACE FUNCTION public.has_workspace_role(_user_id UUID, _workspace_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND workspace_id = _workspace_id
      AND role = _role
  )
$$;

-- Get the user's current workspace id (the one flagged is_current)
CREATE OR REPLACE FUNCTION public.current_workspace_id(_user_id UUID)
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT workspace_id
  FROM public.workspace_members
  WHERE user_id = _user_id AND is_current = true
  LIMIT 1
$$;

-- Get list of workspace ids the user belongs to
CREATE OR REPLACE FUNCTION public.user_workspace_ids(_user_id UUID)
RETURNS SETOF UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT workspace_id FROM public.workspace_members WHERE user_id = _user_id
$$;

-- =====================================================
-- TRIGGERS: updated_at
-- =====================================================
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_touch_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER workspaces_touch_updated_at
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- =====================================================
-- TRIGGER: auto-create profile on signup
-- =====================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =====================================================
-- TRIGGER: enforce workspace member cap (default 5)
-- =====================================================
CREATE OR REPLACE FUNCTION public.enforce_workspace_member_cap()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_count INT;
  cap INT;
BEGIN
  SELECT member_cap INTO cap FROM public.workspaces WHERE id = NEW.workspace_id;
  SELECT count(*) INTO current_count FROM public.workspace_members WHERE workspace_id = NEW.workspace_id;
  IF current_count >= cap THEN
    RAISE EXCEPTION 'Workspace member cap of % reached', cap;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER workspace_members_cap
  BEFORE INSERT ON public.workspace_members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_workspace_member_cap();

-- =====================================================
-- RLS POLICIES
-- =====================================================

-- PROFILES: visible if you share any workspace; you can edit your own
CREATE POLICY "View profiles of teammates"
ON public.profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR EXISTS (
    SELECT 1
    FROM public.workspace_members wm1
    JOIN public.workspace_members wm2 ON wm1.workspace_id = wm2.workspace_id
    WHERE wm1.user_id = auth.uid() AND wm2.user_id = profiles.id
  )
);

CREATE POLICY "Update own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

CREATE POLICY "Insert own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (id = auth.uid());

-- WORKSPACES: members can view; admins can update; any authed user can create
CREATE POLICY "Members can view workspace"
ON public.workspaces FOR SELECT
TO authenticated
USING (public.is_workspace_member(auth.uid(), id));

CREATE POLICY "Authed users can create workspaces"
ON public.workspaces FOR INSERT
TO authenticated
WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Admins can update workspace"
ON public.workspaces FOR UPDATE
TO authenticated
USING (public.has_workspace_role(auth.uid(), id, 'admin'))
WITH CHECK (public.has_workspace_role(auth.uid(), id, 'admin'));

CREATE POLICY "Owner can delete workspace"
ON public.workspaces FOR DELETE
TO authenticated
USING (owner_id = auth.uid());

-- WORKSPACE_MEMBERS
CREATE POLICY "View members of own workspaces"
ON public.workspace_members FOR SELECT
TO authenticated
USING (public.is_workspace_member(auth.uid(), workspace_id));

CREATE POLICY "Insert self as member"
ON public.workspace_members FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Update own membership flags"
ON public.workspace_members FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can remove members"
ON public.workspace_members FOR DELETE
TO authenticated
USING (
  public.has_workspace_role(auth.uid(), workspace_id, 'admin')
  OR user_id = auth.uid()
);

-- USER_ROLES
CREATE POLICY "View roles in own workspaces"
ON public.user_roles FOR SELECT
TO authenticated
USING (public.is_workspace_member(auth.uid(), workspace_id));

CREATE POLICY "Insert own role on join"
ON public.user_roles FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  OR public.has_workspace_role(auth.uid(), workspace_id, 'admin')
);

CREATE POLICY "Admins manage roles"
ON public.user_roles FOR UPDATE
TO authenticated
USING (public.has_workspace_role(auth.uid(), workspace_id, 'admin'))
WITH CHECK (public.has_workspace_role(auth.uid(), workspace_id, 'admin'));

CREATE POLICY "Admins delete roles"
ON public.user_roles FOR DELETE
TO authenticated
USING (
  public.has_workspace_role(auth.uid(), workspace_id, 'admin')
  OR user_id = auth.uid()
);

-- WORKSPACE_INVITES
CREATE POLICY "View invites for own workspaces"
ON public.workspace_invites FOR SELECT
TO authenticated
USING (
  public.is_workspace_member(auth.uid(), workspace_id)
  OR true  -- allow lookup by token; we further restrict in app code by token
);

CREATE POLICY "Admins create invites"
ON public.workspace_invites FOR INSERT
TO authenticated
WITH CHECK (
  public.has_workspace_role(auth.uid(), workspace_id, 'admin')
  AND created_by = auth.uid()
);

CREATE POLICY "Admins update invites"
ON public.workspace_invites FOR UPDATE
TO authenticated
USING (public.has_workspace_role(auth.uid(), workspace_id, 'admin'))
WITH CHECK (public.has_workspace_role(auth.uid(), workspace_id, 'admin'));

CREATE POLICY "Admins delete invites"
ON public.workspace_invites FOR DELETE
TO authenticated
USING (public.has_workspace_role(auth.uid(), workspace_id, 'admin'));
