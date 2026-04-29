import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { notifyUsers } from "./notify.server";

export const listMeetings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: meetings, error } = await supabase
      .from("meetings").select("*").eq("workspace_id", data.workspaceId)
      .order("scheduled_at", { ascending: false, nullsFirst: false });
    if (error) throw new Error(error.message);
    return { meetings: meetings ?? [] };
  });

export const createMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      title: z.string().min(1).max(200),
      agenda: z.string().max(5000).optional(),
      scheduled_at: z.string().nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: m, error } = await supabase.from("meetings").insert({
      workspace_id: data.workspaceId,
      title: data.title,
      agenda: data.agenda ?? null,
      scheduled_at: data.scheduled_at ?? null,
      created_by: userId,
    }).select().single();
    if (error) throw new Error(error.message);
    return { meeting: m };
  });

export const getMeeting = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: m, error } = await supabase.from("meetings").select("*").eq("id", data.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!m) throw new Error("Not found");
    const { data: tasks } = await supabase.from("tasks").select("*")
      .eq("parent_type","meeting").eq("parent_id", m.id).order("created_at");
    return { meeting: m, tasks: tasks ?? [] };
  });

export const updateMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      patch: z.object({
        title: z.string().min(1).max(200).optional(),
        agenda: z.string().max(5000).nullable().optional(),
        notes: z.string().max(20000).nullable().optional(),
        scheduled_at: z.string().nullable().optional(),
      }),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: prev } = await supabase.from("meetings").select("workspace_id, title, scheduled_at").eq("id", data.id).single();
    const { data: m, error } = await supabase.from("meetings").update(data.patch).eq("id", data.id).select().single();
    if (error) throw new Error(error.message);
    // Notify on substantive changes (title, schedule). Skip notes auto-saves.
    const titleChanged = data.patch.title !== undefined && data.patch.title !== prev?.title;
    const scheduleChanged = data.patch.scheduled_at !== undefined && data.patch.scheduled_at !== prev?.scheduled_at;
    if (prev && (titleChanged || scheduleChanged)) {
      const { data: members } = await supabase
        .from("workspace_members").select("user_id").eq("workspace_id", prev.workspace_id);
      await notifyUsers(supabase, {
        workspaceId: prev.workspace_id,
        actorId: userId,
        userIds: (members ?? []).map((x) => x.user_id),
        verb: "meeting_updated",
        body: `updated meeting "${m.title}"`,
        entityType: "meeting",
        entityId: m.id,
      });
    }
    return { meeting: m };
  });