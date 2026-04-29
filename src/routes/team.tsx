import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Users } from "lucide-react";
import { useWorkspace } from "@/lib/workspace-context";

export const Route = createFileRoute("/team")({
  component: TeamPage,
  head: () => ({ meta: [{ title: "Team — Cohort" }] }),
});

function TeamPage() {
  const { members } = useWorkspace();

  return (
    <AppShell>
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {members.length} {members.length === 1 ? "member" : "members"} in the public workspace.
          </p>
        </div>

        <Card>
          <div className="flex items-center gap-2 px-4 py-3 border-b">
            <Users className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold">Members</h3>
          </div>
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3 px-4 py-3 border-b last:border-0">
              <Avatar className="h-9 w-9"><AvatarFallback>{(m.display_name ?? "?").charAt(0).toUpperCase()}</AvatarFallback></Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{m.display_name ?? "Unknown"}</p>
                <p className="text-xs text-muted-foreground truncate">{m.email}</p>
              </div>
              <Badge variant={m.role === "admin" ? "default" : "secondary"} className="capitalize">{m.role}</Badge>
            </div>
          ))}
        </Card>
      </div>
    </AppShell>
  );
}