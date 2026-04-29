import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
    const { supabase } = context;
    const { data: m, error } = await supabase.from("meetings").update(data.patch).eq("id", data.id).select().single();
    if (error) throw new Error(error.message);
    return { meeting: m };
  });