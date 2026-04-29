import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type SB = SupabaseClient<Database>;

/**
 * Insert one notification row per recipient. Skips if recipient === actor.
 */
export async function notifyUsers(
  supabase: SB,
  params: {
    workspaceId: string;
    actorId: string;
    userIds: string[];
    verb: string;
    body?: string | null;
    entityType?: "opportunity" | "idea" | "meeting" | null;
    entityId?: string | null;
  },
) {
  const targets = Array.from(new Set(params.userIds.filter((u) => u && u !== params.actorId)));
  if (targets.length === 0) return;
  const rows = targets.map((uid) => ({
    workspace_id: params.workspaceId,
    user_id: uid,
    actor_id: params.actorId,
    verb: params.verb,
    body: params.body ?? null,
    entity_type: params.entityType ?? null,
    entity_id: params.entityId ?? null,
  }));
  await supabase.from("notifications").insert(rows);
}

/**
 * Resolve @mentions in a body against workspace members.
 * Matches @display_name (case-insensitive, allows letters/numbers/_-).
 */
export async function resolveMentions(
  supabase: SB,
  workspaceId: string,
  body: string,
): Promise<string[]> {
  const tokens = Array.from(body.matchAll(/@([a-zA-Z0-9_\-\.]{2,40})/g)).map((m) => m[1].toLowerCase());
  if (tokens.length === 0) return [];
  const { data: members } = await supabase
    .from("workspace_members")
    .select("user_id")
    .eq("workspace_id", workspaceId);
  const memberIds = (members ?? []).map((m) => m.user_id);
  if (memberIds.length === 0) return [];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, email")
    .in("id", memberIds);
  const matched = new Set<string>();
  for (const p of profiles ?? []) {
    const name = (p.display_name ?? "").toLowerCase().replace(/\s+/g, "");
    const emailLocal = (p.email ?? "").toLowerCase().split("@")[0];
    for (const t of tokens) {
      if (t === name || t === emailLocal) matched.add(p.id);
    }
  }
  return Array.from(matched);
}