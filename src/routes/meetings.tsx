import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, Calendar } from "lucide-react";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { listMeetings, createMeeting } from "@/server/meetings.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { format } from "date-fns";
import { toast } from "sonner";
import { DocImporter } from "@/components/doc-importer";

export const Route = createFileRoute("/meetings")({
  component: MeetingsPage,
  head: () => ({ meta: [{ title: "Meetings — Cohort" }] }),
});

function MeetingsPage() {
  const { workspace } = useWorkspace();
  const list = useServerFn(listMeetings);
  const create = useServerFn(createMeeting);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [agenda, setAgenda] = useState("");
  const [when, setWhen] = useState("");

  const reload = () => { if (workspace) list({ data: { workspaceId: workspace.id } }).then((r) => setMeetings(r.meetings)); };
  useEffect(reload, [workspace, list]);

  const submit = async () => {
    if (!workspace || !title.trim()) return;
    await create({ data: { workspaceId: workspace.id, title, agenda, scheduled_at: when ? new Date(when).toISOString() : null } });
    toast.success("Meeting created");
    setOpen(false); setTitle(""); setAgenda(""); setWhen(""); reload();
  };

  const now = new Date();
  const upcoming = meetings.filter((m) => m.scheduled_at && new Date(m.scheduled_at) >= now);
  const past = meetings.filter((m) => !m.scheduled_at || new Date(m.scheduled_at) < now);

  return (
    <AppShell>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Meetings</h1>
            <p className="text-sm text-muted-foreground mt-1">Schedule, run, and capture action items.</p>
          </div>
          <div className="flex items-center gap-2">
          <DocImporter defaultMode="meeting" onImported={reload} />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />New meeting</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New meeting</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><label className="text-xs font-medium text-muted-foreground">Title</label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Weekly sync" autoFocus />
                </div>
                <div><label className="text-xs font-medium text-muted-foreground">When</label>
                  <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
                </div>
                <div><label className="text-xs font-medium text-muted-foreground">Agenda</label>
                  <Textarea value={agenda} onChange={(e) => setAgenda(e.target.value)} rows={4} placeholder="Topics to cover…" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={submit}>Create</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        <Section label="Upcoming" items={upcoming} />
        <Section label="Past & undated" items={past} />

        {meetings.length === 0 && (
          <Card className="p-12 text-center border-dashed">
            <Calendar className="h-10 w-10 mx-auto text-muted-foreground/50" />
            <p className="mt-3 text-sm text-muted-foreground">No meetings yet.</p>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

function Section({ label, items }: { label: string; items: any[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">{label}</h3>
      <div className="space-y-2">
        {items.map((m) => (
          <Link key={m.id} to="/meetings/$id" params={{ id: m.id }}>
            <Card className="p-4 hover:bg-muted/30 transition-colors cursor-pointer">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium">{m.title}</h4>
                  {m.agenda && <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{m.agenda}</p>}
                </div>
                <span className="text-xs text-muted-foreground">
                  {m.scheduled_at ? format(new Date(m.scheduled_at), "MMM d, h:mm a") : "Undated"}
                </span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}