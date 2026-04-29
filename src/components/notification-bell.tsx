import { useEffect, useState, useCallback } from "react";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useServerFn } from "@tanstack/react-start";
import { listNotifications, markNotificationRead } from "@/server/notifications.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

interface Notification {
  id: string;
  workspace_id: string;
  user_id: string;
  actor_id: string | null;
  verb: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export function NotificationBell() {
  const { workspace, members } = useWorkspace();
  const { user } = useAuth();
  const navigate = useNavigate();
  const list = useServerFn(listNotifications);
  const markRead = useServerFn(markNotificationRead);
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);

  const reload = useCallback(async () => {
    if (!workspace) return;
    const r = await list({ data: { workspaceId: workspace.id } });
    setItems(r.notifications as Notification[]);
  }, [workspace, list]);

  useEffect(() => { reload(); }, [reload]);

  // Realtime subscription for this user
  useEffect(() => {
    if (!workspace || !user) return;
    const channel = supabase
      .channel(`notif:${workspace.id}:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => {
          const n = payload.new as Notification;
          if (n.workspace_id !== workspace.id) return;
          setItems((prev) => [n, ...prev].slice(0, 50));
          const actor = members.find((m) => m.id === n.actor_id);
          toast(`${actor?.display_name ?? "Someone"} ${n.body ?? n.verb}`);
        },
      )
      .subscribe();
    return () => { channel.unsubscribe(); };
  }, [workspace, user, members]);

  const unread = items.filter((i) => !i.read_at).length;

  const handleClick = async (n: Notification) => {
    if (!n.read_at) {
      await markRead({ data: { id: n.id } });
      setItems((p) => p.map((x) => x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x));
    }
    setOpen(false);
    if (n.entity_type === "opportunity" && n.entity_id) {
      navigate({ to: "/opportunities/$id", params: { id: n.entity_id } });
    } else if (n.entity_type === "meeting" && n.entity_id) {
      navigate({ to: "/meetings/$id", params: { id: n.entity_id } });
    } else if (n.entity_type === "idea") {
      navigate({ to: "/ideas" });
    }
  };

  const handleMarkAll = async () => {
    if (!workspace) return;
    await markRead({ data: { allWorkspaceId: workspace.id } });
    const now = new Date().toISOString();
    setItems((p) => p.map((x) => x.read_at ? x : { ...x, read_at: now }));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9 relative" aria-label="Notifications">
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-background" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between px-3 py-2 border-b">
          <p className="text-sm font-medium">Notifications</p>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={handleMarkAll}>
              <Check className="h-3 w-3 mr-1" />Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-auto">
          {items.length === 0 && (
            <div className="p-6 text-center text-sm text-muted-foreground">You're all caught up.</div>
          )}
          {items.map((n) => {
            const actor = members.find((m) => m.id === n.actor_id);
            return (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={`w-full flex items-start gap-3 px-3 py-2.5 text-left hover:bg-muted/50 transition-colors border-b last:border-0 ${!n.read_at ? "bg-primary/5" : ""}`}
              >
                <Avatar className="h-7 w-7 mt-0.5">
                  <AvatarFallback className="text-xs">{(actor?.display_name ?? "?").charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm leading-snug">
                    <span className="font-medium">{actor?.display_name ?? "Someone"}</span>{" "}
                    <span className="text-muted-foreground">{n.body ?? n.verb.replace(/_/g, " ")}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                  </p>
                </div>
                {!n.read_at && <span className="h-2 w-2 rounded-full bg-primary mt-2 shrink-0" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}