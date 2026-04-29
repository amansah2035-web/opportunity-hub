import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace-context";
import { useAuth } from "@/lib/auth-context";
import { useState } from "react";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
  head: () => ({ meta: [{ title: "Settings — Cohort" }] }),
});

function SettingsPage() {
  const { workspace } = useWorkspace();
  const { user, signOut } = useAuth();
  const [name, setName] = useState(workspace?.name ?? "");

  return (
    <AppShell>
      <div className="p-6 max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">Workspace and account.</p>
        </div>

        <Card className="p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold mb-1">Workspace</h3>
            <p className="text-xs text-muted-foreground mb-3">Your team's shared space.</p>
          </div>
          <div>
            <Label className="text-xs">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label className="text-xs">Slug</Label>
            <Input value={workspace?.slug ?? ""} readOnly disabled className="mt-1 font-mono text-xs" />
          </div>
          <div>
            <Label className="text-xs">Member cap</Label>
            <Input value={workspace?.member_cap ?? 5} readOnly disabled className="mt-1" />
            <p className="text-[11px] text-muted-foreground mt-1">Workspaces are limited to 5 members in v1.</p>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold mb-1">Account</h3>
            <p className="text-xs text-muted-foreground">Signed in as <span className="font-medium text-foreground">{user?.email}</span></p>
          </div>
          <Button variant="outline" onClick={signOut}>Sign out</Button>
        </Card>

        <Card className="p-5 space-y-2 bg-muted/30">
          <h3 className="text-sm font-semibold">About Cohort</h3>
          <p className="text-xs text-muted-foreground">
            Cohort is a focused workspace for small teams (max 5) to track opportunities,
            share notes, run idea boards, and capture meeting action items — all in one place.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}