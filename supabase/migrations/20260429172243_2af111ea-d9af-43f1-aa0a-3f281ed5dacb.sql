
-- Set search_path explicitly on touch_updated_at (was missing)
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Revoke EXECUTE from anon for all helpers (signed-in users still have access via authenticated)
REVOKE EXECUTE ON FUNCTION public.is_workspace_member(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_workspace_role(UUID, UUID, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_workspace_id(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_workspace_ids(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_workspace_member_cap() FROM PUBLIC, anon, authenticated;

-- Re-grant to authenticated on the helpers used in RLS / app code
GRANT EXECUTE ON FUNCTION public.is_workspace_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_workspace_role(UUID, UUID, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_workspace_id(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_workspace_ids(UUID) TO authenticated;
