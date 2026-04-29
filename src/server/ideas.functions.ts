import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const STATUSES = ["new","exploring","ready","parked"] as const;

export const listIdeas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: ideas, error } = await supabase
      .from("ideas").select("*").eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { ideas: ideas ?? [] };
  });

export const createIdea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      title: z.string().min(1).max(200),
      description: z.string().max(2000).optional(),
      tags: z.array(z.string().max(40)).max(20).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: idea, error } = await supabase.from("ideas").insert({
      workspace_id: data.workspaceId,
      title: data.title,
      description: data.description ?? null,
      tags: data.tags ?? [],
      created_by: userId,
    }).select().single();
    if (error) throw new Error(error.message);
    return { idea };
  });

export const updateIdeaStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), status: z.enum(STATUSES) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("ideas").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const promoteIdeaToOpportunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: idea } = await supabase.from("ideas").select("*").eq("id", data.id).single();
    if (!idea) throw new Error("Idea not found");
    const { data: opp, error } = await supabase.from("opportunities").insert({
      workspace_id: idea.workspace_id,
      title: idea.title,
      summary: idea.description,
      tags: idea.tags,
      created_by: userId,
      owner_id: userId,
    }).select().single();
    if (error) throw new Error(error.message);
    await supabase.from("ideas").update({
      promoted_to_opportunity_id: opp.id,
      status: "ready",
    }).eq("id", idea.id);
    await supabase.from("activity_events").insert({
      workspace_id: idea.workspace_id,
      actor_id: userId,
      verb: "promoted_idea",
      entity_type: "opportunity",
      entity_id: opp.id,
      metadata: { title: opp.title, ideaId: idea.id },
    });
    return { opportunity: opp };
  });

export const deleteIdea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("ideas").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const bulkCreateIdeas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      workspaceId: z.string().uuid(),
      ideas: z.array(z.object({
        title: z.string().min(1).max(200),
        description: z.string().max(2000).optional(),
      })).min(1).max(100),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const rows = data.ideas.map((i) => ({
      workspace_id: data.workspaceId,
      title: i.title,
      description: i.description ?? null,
      created_by: userId,
    }));
    const { data: created, error } = await supabase.from("ideas").insert(rows).select();
    if (error) throw new Error(error.message);
    return { ideas: created ?? [], count: created?.length ?? 0 };
  });