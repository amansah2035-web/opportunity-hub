import { createMiddleware } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Auth has been removed from this app. This middleware replaces the previous
 * `requireSupabaseAuth` and injects the shared system user + admin Supabase
 * client so all server functions keep working without a logged-in user.
 */
export const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000001";
export const PUBLIC_WORKSPACE_ID = "00000000-0000-0000-0000-000000000002";

export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    return next({
      context: {
        supabase: supabaseAdmin,
        userId: SYSTEM_USER_ID,
        claims: { sub: SYSTEM_USER_ID } as Record<string, unknown>,
      },
    });
  },
);