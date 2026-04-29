import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Briefcase, Lightbulb, Calendar, AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { dashboardStats } from "@/server/opportunities.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { workspace, members } = useWorkspace();
  const stats = useServerFn(dashboardStats);
  const [data, setData] = useState<{ openOpps: number; stalled: number; ideas: number; upcomingMeetings: number; recentActivity: any[] } | null>(null);

  useEffect(() => {
    if (workspace) stats({ data: { workspaceId: workspace.id } }).then(setData);
  }, [workspace, stats]);

  const memberMap = new Map(members.map((m) => [m.id, m]));

  return (
    <AppShell>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            What's in flight, what needs attention, what's next.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Open opportunities", value: data?.openOpps ?? "—", icon: Briefcase, href: "/opportunities" },
            { label: "Stalled (7+ days)", value: data?.stalled ?? "—", icon: AlertTriangle, href: "/opportunities" },
            { label: "Ideas in pipeline", value: data?.ideas ?? "—", icon: Lightbulb, href: "/ideas" },
            { label: "Upcoming meetings", value: data?.upcomingMeetings ?? "—", icon: Calendar, href: "/meetings" },
          ].map((s) => (
            <Link key={s.label} to={s.href}>
            <Card className="border-border/50 hover:border-border transition-colors cursor-pointer">
              <CardHeader className="pb-2 flex flex-row items-center justify-between">
                <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {s.label}
                </CardTitle>
                <s.icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-semibold">{s.value}</p>
              </CardContent>
            </Card>
            </Link>
          ))}
        </div>

        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-base">Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-3">
            {!data ? (
              <p className="text-muted-foreground">Loading…</p>
            ) : data.recentActivity.length === 0 ? (
              <p className="text-muted-foreground">No activity yet — create your first opportunity to get started.</p>
            ) : (
              data.recentActivity.map((e) => {
                const actor = memberMap.get(e.actor_id);
                return (
                  <div key={e.id} className="flex items-start gap-3 py-1">
                    <div className="h-1.5 w-1.5 rounded-full bg-primary mt-2" />
                    <div className="flex-1">
                      <span className="font-medium">{actor?.display_name ?? "Someone"}</span>{" "}
                      <span className="text-muted-foreground">{verbToText(e.verb)}</span>{" "}
                      <span className="font-medium">{e.metadata?.title}</span>
                      {e.verb === "moved_stage" && (
                        <span className="text-muted-foreground"> ({e.metadata?.from} → {e.metadata?.to})</span>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(e.created_at), { addSuffix: true })}</span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function verbToText(v: string) {
  switch (v) {
    case "created": return "created";
    case "moved_stage": return "moved";
    case "added_note": return "noted on";
    case "promoted_idea": return "promoted to opportunity";
    default: return v.replace(/_/g, " ");
  }
}
