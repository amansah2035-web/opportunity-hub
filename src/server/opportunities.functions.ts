import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { notifyUsers, resolveMentions } from "./notify.server";

const STAGES = ["discover","qualify","proposal","negotiation","won","lost"] as const;
const HEALTHS = ["on_track","at_risk","blocked"] as const;

export const listOpportunities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: opps, error } = await supabase
      .from("opportunities")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .is("archived_at", null)
      .order("last_activity_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { opportunities: opps ?? [] };
  });

export const createOpportunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        title: z.string().min(1).max(200),
        summary: z.string().max(2000).optional(),
        stage: z.enum(STAGES).optional(),
        value_amount: z.number().nullable().optional(),
        owner_id: z.string().uuid().nullable().optional(),
        tags: z.array(z.string().max(40)).max(20).optional(),
        due_at: z.string().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: opp, error } = await supabase
      .from("opportunities")
      .insert({
        workspace_id: data.workspaceId,
        title: data.title,
        summary: data.summary ?? null,
        stage: data.stage ?? "discover",
        value_amount: data.value_amount ?? null,
        owner_id: data.owner_id ?? userId,
        tags: data.tags ?? [],
        due_at: data.due_at ?? null,
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await supabase.from("activity_events").insert({
      workspace_id: data.workspaceId,
      actor_id: userId,
      verb: "created",
      entity_type: "opportunity",
      entity_id: opp.id,
      metadata: { title: opp.title },
    });
    return { opportunity: opp };
  });

export const getOpportunity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: opp, error } = await supabase
      .from("opportunities").select("*").eq("id", data.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!opp) throw new Error("Not found");

    const [{ data: notes }, { data: stageEvents }, { data: tasks }, { data: comments }] = await Promise.all([
      supabase.from("opportunity_notes").select("*").eq("opportunity_id", opp.id).order("created_at", { ascending: false }),
      supabase.from("opportunity_stage_events").select("*").eq("opportunity_id", opp.id).order("changed_at", { ascending: true }),
      supabase.from("tasks").select("*").eq("parent_type","opportunity").eq("parent_id", opp.id).order("created_at"),
      supabase.from("comments").select("*").eq("parent_type","opportunity").eq("parent_id", opp.id).order("created_at"),
    ]);

    return {
      opportunity: opp,
      notes: notes ?? [],
      stageEvents: stageEvents ?? [],
      tasks: tasks ?? [],
      comments: comments ?? [],
    };
  });

export const updateOpportunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      patch: z.object({
        title: z.string().min(1).max(200).optional(),
        summary: z.string().max(2000).nullable().optional(),
        stage: z.enum(STAGES).optional(),
        health: z.enum(HEALTHS).optional(),
        value_amount: z.number().nullable().optional(),
        owner_id: z.string().uuid().nullable().optional(),
        tags: z.array(z.string().max(40)).max(20).optional(),
        due_at: z.string().nullable().optional(),
        archived_at: z.string().nullable().optional(),
      }),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: prev } = await supabase.from("opportunities").select("stage, workspace_id").eq("id", data.id).single();
    const { data: opp, error } = await supabase
      .from("opportunities")
      .update({ ...data.patch, last_activity_at: new Date().toISOString() })
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);

    if (data.patch.stage && prev && data.patch.stage !== prev.stage) {
      await supabase.from("opportunity_stage_events").insert({
        opportunity_id: data.id,
        workspace_id: prev.workspace_id,
        from_stage: prev.stage,
        to_stage: data.patch.stage,
        changed_by: userId,
      });
      await supabase.from("activity_events").insert({
        workspace_id: prev.workspace_id,
        actor_id: userId,
        verb: "moved_stage",
        entity_type: "opportunity",
        entity_id: data.id,
        metadata: { from: prev.stage, to: data.patch.stage, title: opp.title },
      });
    }
    return { opportunity: opp };
  });

export const addOpportunityNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ opportunityId: z.string().uuid(), body: z.string().min(1).max(5000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: opp } = await supabase.from("opportunities").select("workspace_id, title").eq("id", data.opportunityId).single();
    if (!opp) throw new Error("Opportunity not found");
    const { data: note, error } = await supabase
      .from("opportunity_notes")
      .insert({
        opportunity_id: data.opportunityId,
        workspace_id: opp.workspace_id,
        author_id: userId,
        body: data.body,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    await supabase.from("opportunities").update({ last_activity_at: new Date().toISOString() }).eq("id", data.opportunityId);
    await supabase.from("activity_events").insert({
      workspace_id: opp.workspace_id,
      actor_id: userId,
      verb: "added_note",
      entity_type: "opportunity",
      entity_id: data.opportunityId,
      metadata: { title: opp.title },
    });
    const mentioned = await resolveMentions(supabase, opp.workspace_id, data.body);
    if (mentioned.length > 0) {
      await notifyUsers(supabase, {
        workspaceId: opp.workspace_id,
        actorId: userId,
        userIds: mentioned,
        verb: "mentioned",
        body: `mentioned you in a note on "${opp.title}"`,
        entityType: "opportunity",
        entityId: data.opportunityId,
      });
    }
    return { note };
  });

export const addComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      parentType: z.enum(["opportunity","idea","meeting"]),
      parentId: z.string().uuid(),
      workspaceId: z.string().uuid(),
      body: z.string().min(1).max(5000),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: c, error } = await supabase.from("comments").insert({
      parent_type: data.parentType,
      parent_id: data.parentId,
      workspace_id: data.workspaceId,
      author_id: userId,
      body: data.body,
    }).select().single();
    if (error) throw new Error(error.message);
    const mentioned = await resolveMentions(supabase, data.workspaceId, data.body);
    if (mentioned.length > 0) {
      await notifyUsers(supabase, {
        workspaceId: data.workspaceId,
        actorId: userId,
        userIds: mentioned,
        verb: "mentioned",
        body: `mentioned you in a comment`,
        entityType: data.parentType,
        entityId: data.parentId,
      });
    }
    return { comment: c };
  });

export const upsertTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid().optional(),
      workspaceId: z.string().uuid(),
      title: z.string().min(1).max(300),
      status: z.enum(["todo","in_progress","done"]).optional(),
      assignee_id: z.string().uuid().nullable().optional(),
      due_at: z.string().nullable().optional(),
      parentType: z.enum(["opportunity","idea","meeting"]).nullable().optional(),
      parentId: z.string().uuid().nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.id) {
      const { data: prev } = await supabase.from("tasks").select("assignee_id, workspace_id, parent_type, parent_id").eq("id", data.id).single();
      const { data: t, error } = await supabase.from("tasks").update({
        title: data.title,
        status: data.status,
        assignee_id: data.assignee_id ?? null,
        due_at: data.due_at ?? null,
        completed_at: data.status === "done" ? new Date().toISOString() : null,
      }).eq("id", data.id).select().single();
      if (error) throw new Error(error.message);
      // Notify on new assignment (changed)
      if (data.assignee_id && prev && prev.assignee_id !== data.assignee_id) {
        await notifyUsers(supabase, {
          workspaceId: prev.workspace_id,
          actorId: userId,
          userIds: [data.assignee_id],
          verb: "task_assigned",
          body: `assigned you a task: "${data.title}"`,
          entityType: (prev.parent_type as any) ?? null,
          entityId: prev.parent_id ?? null,
        });
      }
      return { task: t };
    }
    const { data: t, error } = await supabase.from("tasks").insert({
      workspace_id: data.workspaceId,
      title: data.title,
      status: data.status ?? "todo",
      assignee_id: data.assignee_id ?? null,
      due_at: data.due_at ?? null,
      parent_type: data.parentType ?? null,
      parent_id: data.parentId ?? null,
      created_by: userId,
    }).select().single();
    if (error) throw new Error(error.message);
    if (data.assignee_id) {
      await notifyUsers(supabase, {
        workspaceId: data.workspaceId,
        actorId: userId,
        userIds: [data.assignee_id],
        verb: "task_assigned",
        body: `assigned you a task: "${data.title}"`,
        entityType: (data.parentType as any) ?? null,
        entityId: data.parentId ?? null,
      });
    }
    return { task: t };
  });

export const listMyTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: tasks } = await supabase
      .from("tasks").select("*").eq("workspace_id", data.workspaceId)
      .or(`assignee_id.eq.${userId},created_by.eq.${userId}`)
      .order("created_at", { ascending: false }).limit(50);
    return { tasks: tasks ?? [] };
  });

export const dashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const [opps, stalled, ideas, meetings, recentActivity] = await Promise.all([
      supabase.from("opportunities").select("id", { count: "exact", head: true }).eq("workspace_id", data.workspaceId).is("archived_at", null).not("stage","in","(won,lost)"),
      supabase.from("opportunities").select("id", { count: "exact", head: true }).eq("workspace_id", data.workspaceId).is("archived_at", null).lt("last_activity_at", sevenDaysAgo).not("stage","in","(won,lost)"),
      supabase.from("ideas").select("id", { count: "exact", head: true }).eq("workspace_id", data.workspaceId).neq("status","parked"),
      supabase.from("meetings").select("id", { count: "exact", head: true }).eq("workspace_id", data.workspaceId).gte("scheduled_at", new Date().toISOString()),
      supabase.from("activity_events").select("*").eq("workspace_id", data.workspaceId).order("created_at", { ascending: false }).limit(10),
    ]);
    return {
      openOpps: opps.count ?? 0,
      stalled: stalled.count ?? 0,
      ideas: ideas.count ?? 0,
      upcomingMeetings: meetings.count ?? 0,
      recentActivity: recentActivity.data ?? [],
    };
  });

export const globalSearch = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ workspaceId: z.string().uuid(), q: z.string().min(1).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const q = `%${data.q}%`;
    const [opps, ideas, meetings] = await Promise.all([
      supabase.from("opportunities").select("id, title, summary, stage").eq("workspace_id", data.workspaceId).or(`title.ilike.${q},summary.ilike.${q}`).limit(10),
      supabase.from("ideas").select("id, title, description, status").eq("workspace_id", data.workspaceId).or(`title.ilike.${q},description.ilike.${q}`).limit(10),
      supabase.from("meetings").select("id, title, agenda, notes, scheduled_at").eq("workspace_id", data.workspaceId).or(`title.ilike.${q},agenda.ilike.${q},notes.ilike.${q}`).limit(10),
    ]);
    return {
      opportunities: opps.data ?? [],
      ideas: ideas.data ?? [],
      meetings: meetings.data ?? [],
    };
  });