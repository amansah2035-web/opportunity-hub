import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return { notifications: rows ?? [] };
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid().optional(), allWorkspaceId: z.string().uuid().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const now = new Date().toISOString();
    if (data.id) {
      const { error } = await supabase.from("notifications").update({ read_at: now }).eq("id", data.id).eq("user_id", userId);
      if (error) throw new Error(error.message);
    } else if (data.allWorkspaceId) {
      const { error } = await supabase.from("notifications").update({ read_at: now })
        .eq("workspace_id", data.allWorkspaceId).eq("user_id", userId).is("read_at", null);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });