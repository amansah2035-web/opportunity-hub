import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getOpportunity, updateOpportunity, addOpportunityNote, addComment, upsertTask,
} from "@/server/opportunities.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Plus, Loader2 } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { OpportunityTimeline } from "@/components/opportunity-timeline";

export const Route = createFileRoute("/opportunities/$id")({
  component: OppDetailPage,
});

const STAGES = ["discover","qualify","proposal","negotiation","won","lost"];
const STAGE_LABELS: Record<string,string> = {
  discover:"Discover", qualify:"Qualify", proposal:"Proposal", negotiation:"Negotiation", won:"Won", lost:"Lost",
};
const HEALTH_OPTS = [
  { v: "on_track", l: "On track", c: "bg-emerald-500" },
  { v: "at_risk", l: "At risk", c: "bg-amber-500" },
  { v: "blocked", l: "Blocked", c: "bg-rose-500" },
];

function OppDetailPage() {
  const { id } = Route.useParams();
  const { workspace, members } = useWorkspace();
  const { user } = useAuth();
  const get = useServerFn(getOpportunity);
  const update = useServerFn(updateOpportunity);
  const addNote = useServerFn(addOpportunityNote);
  const addCmt = useServerFn(addComment);
  const saveTask = useServerFn(upsertTask);

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [noteBody, setNoteBody] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [newTask, setNewTask] = useState("");
  const [presence, setPresence] = useState<string[]>([]);

  const reload = async () => {
    setLoading(true);
    try {
      const r = await get({ data: { id } });
      setData(r);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to load");
    } finally { setLoading(false); }
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [id]);

  // Realtime presence
  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel(`presence:opp:${id}`, { config: { presence: { key: user.id } } });
    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState();
      setPresence(Object.keys(state));
    });
    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({ at: Date.now() });
      }
    });
    return () => { channel.unsubscribe(); };
  }, [id, user]);

  if (loading || !data) {
    return <AppShell><div className="grid place-items-center h-96"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div></AppShell>;
  }

  const opp = data.opportunity;
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const owner = memberMap.get(opp.owner_id);

  const setStage = async (s: string) => {
    setData({ ...data, opportunity: { ...opp, stage: s } });
    try {
      await update({ data: { id, patch: { stage: s as any } } });
      reload();
    } catch (e: any) { toast.error(e?.message ?? "Failed"); reload(); }
  };

  const setHealth = async (h: string) => {
    setData({ ...data, opportunity: { ...opp, health: h } });
    await update({ data: { id, patch: { health: h as any } } });
  };

  const setOwner = async (uid: string) => {
    await update({ data: { id, patch: { owner_id: uid } } });
    reload();
  };

  const submitNote = async () => {
    if (!noteBody.trim()) return;
    await addNote({ data: { opportunityId: id, body: noteBody.trim() } });
    setNoteBody("");
    reload();
  };

  const submitComment = async () => {
    if (!commentBody.trim() || !workspace) return;
    await addCmt({ data: { parentType: "opportunity", parentId: id, workspaceId: workspace.id, body: commentBody.trim() } });
    setCommentBody("");
    reload();
  };

  const submitTask = async () => {
    if (!newTask.trim() || !workspace) return;
    await saveTask({ data: { workspaceId: workspace.id, title: newTask.trim(), parentType: "opportunity", parentId: id } });
    setNewTask("");
    reload();
  };

  const toggleTask = async (t: any) => {
    if (!workspace) return;
    await saveTask({ data: { id: t.id, workspaceId: workspace.id, title: t.title, status: t.status === "done" ? "todo" : "done" } });
    reload();
  };

  const presentMembers = presence.map((uid) => memberMap.get(uid)).filter(Boolean);

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/opportunities" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4 mr-1" />Back to opportunities
          </Link>
          <div className="flex -space-x-2">
            {presentMembers.map((m: any) => (
              <Avatar key={m.id} className="h-7 w-7 border-2 border-background ring-1 ring-emerald-500/40" title={`${m.display_name} is viewing`}>
                <AvatarFallback className="text-xs">{(m.display_name ?? "?").charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
            ))}
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{opp.title}</h1>
          {opp.summary && <p className="text-sm text-muted-foreground mt-1">{opp.summary}</p>}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* LEFT 2 cols */}
          <div className="lg:col-span-2 space-y-6">
            {/* Stage tracker */}
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">Pipeline stage</p>
              <div className="flex gap-1">
                {STAGES.map((s, i) => {
                  const currentIdx = STAGES.indexOf(opp.stage);
                  const reached = i <= currentIdx && !["won","lost"].includes(opp.stage) ? true : i <= currentIdx;
                  return (
                    <button key={s} onClick={() => setStage(s)}
                      className={`flex-1 h-8 rounded text-[11px] font-medium transition-all ${
                        opp.stage === s ? "bg-primary text-primary-foreground" :
                        reached ? "bg-primary/20 text-foreground hover:bg-primary/30" :
                        "bg-muted text-muted-foreground hover:bg-muted/70"
                      }`}>
                      {STAGE_LABELS[s]}
                    </button>
                  );
                })}
              </div>
              {data.stageEvents.length > 0 && (
                <div className="mt-3 text-xs text-muted-foreground">
                  Last move: {STAGE_LABELS[data.stageEvents[data.stageEvents.length-1].from_stage ?? "discover"]} → {STAGE_LABELS[data.stageEvents[data.stageEvents.length-1].to_stage]}
                  {" • "}{formatDistanceToNow(new Date(data.stageEvents[data.stageEvents.length-1].changed_at), { addSuffix: true })}
                </div>
              )}
            </Card>

            {/* Notes journal */}
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">Notes journal</p>
              <div className="space-y-2 mb-4">
                <Textarea value={noteBody} onChange={(e) => setNoteBody(e.target.value)} placeholder="What's the latest?" rows={3} />
                <div className="flex justify-end">
                  <Button size="sm" onClick={submitNote} disabled={!noteBody.trim()}>Post note</Button>
                </div>
              </div>
              <div className="space-y-4">
                {data.notes.length === 0 && <p className="text-sm text-muted-foreground">No notes yet. Start the journal.</p>}
                {data.notes.map((n: any) => {
                  const author = memberMap.get(n.author_id);
                  return (
                    <div key={n.id} className="flex gap-3 pb-4 border-b last:border-0">
                      <Avatar className="h-7 w-7"><AvatarFallback className="text-xs">{(author?.display_name ?? "?").charAt(0).toUpperCase()}</AvatarFallback></Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-medium">{author?.display_name ?? "Unknown"}</span>
                          <span className="text-xs text-muted-foreground">{format(new Date(n.created_at), "MMM d, h:mm a")}</span>
                        </div>
                        <p className="text-sm mt-1 whitespace-pre-wrap">{n.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Timeline */}
            <OpportunityTimeline
              notes={data.notes}
              stageEvents={data.stageEvents}
              tasks={data.tasks}
              comments={data.comments}
              members={members as any}
            />
          </div>

          {/* RIGHT col */}
          <div className="space-y-6">
            {/* Meta */}
            <Card className="p-4 space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Health</p>
                <Select value={opp.health} onValueChange={setHealth}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {HEALTH_OPTS.map((h) => (
                      <SelectItem key={h.v} value={h.v}>
                        <span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${h.c}`}/>{h.l}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Owner</p>
                <Select value={opp.owner_id ?? ""} onValueChange={setOwner}>
                  <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                  <SelectContent>
                    {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.display_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {opp.tags?.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Tags</p>
                  <div className="flex flex-wrap gap-1">
                    {opp.tags.map((t: string) => <Badge key={t} variant="secondary" className="text-xs">{t}</Badge>)}
                  </div>
                </div>
              )}
            </Card>

            {/* Tasks */}
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">Tasks</p>
              <div className="space-y-1.5 mb-3">
                {data.tasks.map((t: any) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm group cursor-pointer">
                    <Checkbox checked={t.status === "done"} onCheckedChange={() => toggleTask(t)} />
                    <span className={t.status === "done" ? "line-through text-muted-foreground" : ""}>{t.title}</span>
                  </label>
                ))}
                {data.tasks.length === 0 && <p className="text-xs text-muted-foreground">No tasks yet.</p>}
              </div>
              <div className="flex gap-2">
                <Input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="New task…" onKeyDown={(e) => e.key === "Enter" && submitTask()} />
                <Button size="icon" variant="outline" onClick={submitTask}><Plus className="h-4 w-4" /></Button>
              </div>
            </Card>

            {/* Comments */}
            <Card className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">Comments</p>
              <div className="space-y-3 mb-3">
                {data.comments.length === 0 && <p className="text-xs text-muted-foreground">No comments yet.</p>}
                {data.comments.map((c: any) => {
                  const author = memberMap.get(c.author_id);
                  return (
                    <div key={c.id} className="flex gap-2">
                      <Avatar className="h-6 w-6"><AvatarFallback className="text-[10px]">{(author?.display_name ?? "?").charAt(0).toUpperCase()}</AvatarFallback></Avatar>
                      <div className="flex-1">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs font-medium">{author?.display_name ?? "Unknown"}</span>
                          <span className="text-[10px] text-muted-foreground">{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</span>
                        </div>
                        <p className="text-sm">{c.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <Textarea value={commentBody} onChange={(e) => setCommentBody(e.target.value)} placeholder="Add a comment…" rows={2} />
              <div className="flex justify-end mt-2">
                <Button size="sm" onClick={submitComment} disabled={!commentBody.trim()}>Comment</Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}