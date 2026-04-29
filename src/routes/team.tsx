import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Copy, Link2, Users } from "lucide-react";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createInvite } from "@/server/workspaces.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { toast } from "sonner";

export const Route = createFileRoute("/team")({
  component: TeamPage,
  head: () => ({ meta: [{ title: "Team — Cohort" }] }),
});

function TeamPage() {
  const { workspace, members } = useWorkspace();
  const create = useServerFn(createInvite);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const generateInvite = async () => {
    if (!workspace) return;
    setGenerating(true);
    try {
      const r = await create({ data: { workspaceId: workspace.id, expiresInDays: 14 } });
      const url = `${window.location.origin}/invite/${r.invite.token}`;
      setInviteUrl(url);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed");
    } finally { setGenerating(false); }
  };

  const copy = (s: string) => { navigator.clipboard.writeText(s); toast.success("Copied"); };

  return (
    <AppShell>
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {members.length} of {workspace?.member_cap ?? 5} members.
          </p>
        </div>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold flex items-center gap-2"><Link2 className="h-4 w-4" />Invite link</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Generate a 14-day invite link to share with teammates.</p>
            </div>
            <Button onClick={generateInvite} disabled={generating || (members.length >= (workspace?.member_cap ?? 5))}>
              Generate link
            </Button>
          </div>
          {inviteUrl && (
            <div className="flex gap-2">
              <Input readOnly value={inviteUrl} className="font-mono text-xs" />
              <Button variant="outline" size="icon" onClick={() => copy(inviteUrl)}><Copy className="h-4 w-4" /></Button>
            </div>
          )}
          {members.length >= (workspace?.member_cap ?? 5) && (
            <p className="text-xs text-amber-600 mt-2">Workspace is at member capacity.</p>
          )}
        </Card>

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