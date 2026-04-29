import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getMeeting, updateMeeting } from "@/server/meetings.functions";
import { upsertTask } from "@/server/opportunities.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Loader2, Plus } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

export const Route = createFileRoute("/meetings/$id")({
  component: MeetingDetail,
});

function MeetingDetail() {
  const { id } = Route.useParams();
  const { workspace } = useWorkspace();
  const get = useServerFn(getMeeting);
  const update = useServerFn(updateMeeting);
  const saveTask = useServerFn(upsertTask);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState("");
  const [newTask, setNewTask] = useState("");
  const saveTimer = useRef<NodeJS.Timeout | null>(null);

  const reload = async () => {
    setLoading(true);
    const r = await get({ data: { id } });
    setData(r);
    setNotes(r.meeting.notes ?? "");
    setLoading(false);
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [id]);

  // Auto-save notes (debounced)
  useEffect(() => {
    if (!data || notes === (data.meeting.notes ?? "")) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await update({ data: { id, patch: { notes } } });
    }, 800);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [notes, data, id, update]);

  const convertToTask = async (line: string) => {
    if (!workspace || !line.trim()) return;
    await saveTask({ data: { workspaceId: workspace.id, title: line.trim(), parentType: "meeting", parentId: id } });
    toast.success("Task created");
    reload();
  };

  const addTask = async () => {
    if (!workspace || !newTask.trim()) return;
    await saveTask({ data: { workspaceId: workspace.id, title: newTask.trim(), parentType: "meeting", parentId: id } });
    setNewTask("");
    reload();
  };

  const toggleTask = async (t: any) => {
    if (!workspace) return;
    await saveTask({ data: { id: t.id, workspaceId: workspace.id, title: t.title, status: t.status === "done" ? "todo" : "done" } });
    reload();
  };

  if (loading || !data) {
    return <AppShell><div className="grid place-items-center h-96"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div></AppShell>;
  }
  const m = data.meeting;

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto p-6 space-y-6">
        <Link to="/meetings" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 mr-1" />Back to meetings
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{m.title}</h1>
          {m.scheduled_at && <p className="text-sm text-muted-foreground mt-1">{format(new Date(m.scheduled_at), "EEEE, MMM d • h:mm a")}</p>}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {m.agenda && (
              <Card className="p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Agenda</p>
                <p className="text-sm whitespace-pre-wrap">{m.agenda}</p>
              </Card>
            )}
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Notes (auto-saved)</p>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={14}
                placeholder="Take notes during the meeting. Tip: use the box below to convert lines into tasks." />
            </Card>
          </div>
          <div className="space-y-6">
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">Action items</p>
              <div className="space-y-1.5 mb-3">
                {data.tasks.map((t: any) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox checked={t.status === "done"} onCheckedChange={() => toggleTask(t)} />
                    <span className={t.status === "done" ? "line-through text-muted-foreground" : ""}>{t.title}</span>
                  </label>
                ))}
                {data.tasks.length === 0 && <p className="text-xs text-muted-foreground">No action items yet.</p>}
              </div>
              <div className="flex gap-2">
                <Input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="New action item…"
                  onKeyDown={(e) => e.key === "Enter" && addTask()} />
                <Button size="icon" variant="outline" onClick={addTask}><Plus className="h-4 w-4" /></Button>
              </div>
            </Card>
            <Card className="p-4 bg-muted/30">
              <p className="text-xs text-muted-foreground">
                💡 To turn a note line into a task, type or copy it into the action items box above.
              </p>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}