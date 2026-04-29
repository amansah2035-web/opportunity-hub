import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

function randomToken(): string {
  const arr = new Uint8Array(18);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Create a new workspace, add the creator as Admin, mark it current.
 */
export const createWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ name: z.string().min(1).max(80) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;

    // Generate unique slug
    const base = slugify(data.name) || "workspace";
    let slug = base;
    for (let i = 0; i < 10; i++) {
      const { data: existing } = await supabaseAdmin
        .from("workspaces")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (!existing) break;
      slug = `${base}-${Math.floor(Math.random() * 9000) + 1000}`;
    }

    const { data: ws, error: wsErr } = await supabaseAdmin
      .from("workspaces")
      .insert({ name: data.name, slug, owner_id: userId })
      .select()
      .single();
    if (wsErr) throw new Error(wsErr.message);

    // Clear any prior current flags
    await supabaseAdmin
      .from("workspace_members")
      .update({ is_current: false })
      .eq("user_id", userId);

    const { error: memErr } = await supabaseAdmin
      .from("workspace_members")
      .insert({ workspace_id: ws.id, user_id: userId, is_current: true });
    if (memErr) throw new Error(memErr.message);

    const { error: roleErr } = await supabaseAdmin
      .from("user_roles")
      .insert({ workspace_id: ws.id, user_id: userId, role: "admin" });
    if (roleErr) throw new Error(roleErr.message);

    return { workspace: ws };
  });

/**
 * Get the user's workspaces and current one.
 */
export const getMyWorkspaces = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;

    const { data: memberships, error } = await supabaseAdmin
      .from("workspace_members")
      .select("is_current, workspace:workspaces(id, name, slug, logo_url, owner_id, member_cap)")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);

    const workspaces = (memberships ?? [])
      .map((m) => ({ ...(m.workspace as any), is_current: m.is_current }))
      .filter((w) => w.id);

    const current = workspaces.find((w) => w.is_current) ?? workspaces[0] ?? null;

    return { workspaces, current };
  });

/**
 * Switch the active workspace.
 */
export const switchWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ workspaceId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await supabaseAdmin
      .from("workspace_members")
      .update({ is_current: false })
      .eq("user_id", userId);
    const { error } = await supabaseAdmin
      .from("workspace_members")
      .update({ is_current: true })
      .eq("user_id", userId)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Create an invite link for a workspace (admins only).
 */
export const createInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        maxUses: z.number().int().positive().max(50).optional(),
        expiresInDays: z.number().int().positive().max(365).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;

    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("workspace_id", data.workspaceId)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleRow) throw new Error("Only admins can create invites");

    const expires_at = data.expiresInDays
      ? new Date(Date.now() + data.expiresInDays * 86400000).toISOString()
      : null;

    const { data: invite, error } = await supabaseAdmin
      .from("workspace_invites")
      .insert({
        workspace_id: data.workspaceId,
        token: randomToken(),
        created_by: userId,
        max_uses: data.maxUses ?? null,
        expires_at,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    return { invite };
  });

/**
 * Look up an invite token (public-ish — used on the join page before signin).
 */
export const previewInvite = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().min(8).max(128) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { data: invite } = await supabaseAdmin
      .from("workspace_invites")
      .select("id, workspace_id, expires_at, max_uses, use_count, revoked_at, workspace:workspaces(name, logo_url)")
      .eq("token", data.token)
      .maybeSingle();
    if (!invite) return { invite: null, workspace: null, valid: false, reason: "not_found" as const };
    if (invite.revoked_at) return { invite: null, workspace: null, valid: false, reason: "revoked" as const };
    if (invite.expires_at && new Date(invite.expires_at) < new Date())
      return { invite: null, workspace: null, valid: false, reason: "expired" as const };
    if (invite.max_uses && invite.use_count >= invite.max_uses)
      return { invite: null, workspace: null, valid: false, reason: "exhausted" as const };
    return {
      invite: { id: invite.id, workspace_id: invite.workspace_id },
      workspace: invite.workspace as any,
      valid: true,
      reason: null,
    };
  });

/**
 * Accept an invite — joins the workspace, marks it current.
 */
export const acceptInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().min(8).max(128) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;

    const { data: invite } = await supabaseAdmin
      .from("workspace_invites")
      .select("*")
      .eq("token", data.token)
      .maybeSingle();
    if (!invite) throw new Error("Invite not found");
    if (invite.revoked_at) throw new Error("Invite has been revoked");
    if (invite.expires_at && new Date(invite.expires_at) < new Date())
      throw new Error("Invite has expired");
    if (invite.max_uses && invite.use_count >= invite.max_uses)
      throw new Error("Invite has been fully used");

    // Already a member?
    const { data: existing } = await supabaseAdmin
      .from("workspace_members")
      .select("id")
      .eq("user_id", userId)
      .eq("workspace_id", invite.workspace_id)
      .maybeSingle();

    if (!existing) {
      await supabaseAdmin
        .from("workspace_members")
        .update({ is_current: false })
        .eq("user_id", userId);

      const { error: memErr } = await supabaseAdmin
        .from("workspace_members")
        .insert({ workspace_id: invite.workspace_id, user_id: userId, is_current: true });
      if (memErr) throw new Error(memErr.message);

      await supabaseAdmin
        .from("user_roles")
        .insert({ workspace_id: invite.workspace_id, user_id: userId, role: "member" });

      await supabaseAdmin
        .from("workspace_invites")
        .update({ use_count: invite.use_count + 1 })
        .eq("id", invite.id);
    } else {
      await supabaseAdmin
        .from("workspace_members")
        .update({ is_current: false })
        .eq("user_id", userId);
      await supabaseAdmin
        .from("workspace_members")
        .update({ is_current: true })
        .eq("user_id", userId)
        .eq("workspace_id", invite.workspace_id);
    }

    return { workspaceId: invite.workspace_id };
  });

/**
 * List members of the user's current workspace (with profile info).
 */
export const getWorkspaceMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({ workspaceId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;

    // Verify caller is a member
    const { data: meMember } = await supabaseAdmin
      .from("workspace_members")
      .select("id")
      .eq("user_id", userId)
      .eq("workspace_id", data.workspaceId)
      .maybeSingle();
    if (!meMember) throw new Error("Not a member of this workspace");

    const { data: members, error } = await supabaseAdmin
      .from("workspace_members")
      .select("user_id, joined_at")
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);

    const userIds = (members ?? []).map((m) => m.user_id);
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, display_name, avatar_url, email").in("id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]),
      supabaseAdmin.from("user_roles").select("user_id, role").eq("workspace_id", data.workspaceId),
    ]);

    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    const roleMap = new Map((roles ?? []).map((r) => [r.user_id, r.role as string]));

    return {
      members: (members ?? []).map((m) => {
        const p = profileMap.get(m.user_id);
        return {
          id: m.user_id,
          display_name: p?.display_name ?? null,
          avatar_url: p?.avatar_url ?? null,
          email: p?.email ?? null,
          joined_at: m.joined_at,
          role: roleMap.get(m.user_id) ?? "member",
        };
      }),
    };
  });
