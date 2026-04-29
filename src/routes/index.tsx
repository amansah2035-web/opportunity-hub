import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Briefcase, Lightbulb, Calendar, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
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
            { label: "Open opportunities", value: "—", icon: Briefcase },
            { label: "Stalled (7+ days)", value: "—", icon: AlertTriangle },
            { label: "Ideas in pipeline", value: "—", icon: Lightbulb },
            { label: "Upcoming meetings", value: "—", icon: Calendar },
          ].map((s) => (
            <Card key={s.label} className="border-border/50">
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
          ))}
        </div>

        <Card className="border-border/50">
          <CardHeader>
            <CardTitle className="text-base">Welcome to your workspace</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>
              Phase 1 is live: auth, workspaces, members, roles, and invites are wired up.
            </p>
            <p>
              Up next: Opportunities (table view, quick capture, detail page).
            </p>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
