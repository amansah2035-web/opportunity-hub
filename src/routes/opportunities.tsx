import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Briefcase, AlertCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { listOpportunities, createOpportunity } from "@/server/opportunities.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/opportunities")({
  component: OpportunitiesPage,
  head: () => ({ meta: [{ title: "Opportunities — Cohort" }] }),
});

const STAGE_LABELS: Record<string, string> = {
  discover: "Discover", qualify: "Qualify", proposal: "Proposal",
  negotiation: "Negotiation", won: "Won", lost: "Lost",
};

const HEALTH_DOT: Record<string, string> = {
  on_track: "bg-emerald-500", at_risk: "bg-amber-500", blocked: "bg-rose-500",
};

function OpportunitiesPage() {
  const { workspace, members } = useWorkspace();
  const list = useServerFn(listOpportunities);
  const create = useServerFn(createOpportunity);
  const [opps, setOpps] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [stage, setStage] = useState("discover");
  const [filter, setFilter] = useState<string>("all");

  const reload = () => {
    if (workspace) list({ data: { workspaceId: workspace.id } }).then((r) => setOpps(r.opportunities));
  };
  useEffect(reload, [workspace, list]);

  const memberMap = new Map(members.map((m) => [m.id, m]));

  const submit = async () => {
    if (!workspace || !title.trim()) return;
    try {
      await create({ data: { workspaceId: workspace.id, title, summary, stage: stage as any } });
      toast.success("Opportunity created");
      setOpen(false); setTitle(""); setSummary(""); setStage("discover");
      reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to create");
    }
  };

  const filtered = filter === "all" ? opps : opps.filter((o) => o.stage === filter);

  return (
    <AppShell>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Opportunities</h1>
            <p className="text-sm text-muted-foreground mt-1">Everything in your pipeline.</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 mr-1" />New opportunity</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New opportunity</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Title</label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Acme Corp expansion deal" autoFocus />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Summary</label>
                  <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What's this about?" rows={3} />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Stage</label>
                  <Select value={stage} onValueChange={setStage}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STAGE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={submit}>Create</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <div className="flex gap-1 flex-wrap">
          {["all", ...Object.keys(STAGE_LABELS)].map((s) => (
            <button key={s} onClick={() => setFilter(s)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                filter === s ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted border-border"
              }`}>
              {s === "all" ? "All" : STAGE_LABELS[s]}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <Card className="p-12 text-center border-dashed">
            <Briefcase className="h-10 w-10 mx-auto text-muted-foreground/50" />
            <p className="mt-3 text-sm text-muted-foreground">No opportunities yet. Create your first one.</p>
          </Card>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <div className="grid grid-cols-12 px-4 py-2 bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <div className="col-span-5">Title</div>
              <div className="col-span-2">Stage</div>
              <div className="col-span-2">Owner</div>
              <div className="col-span-1">Health</div>
              <div className="col-span-2 text-right">Last activity</div>
            </div>
            {filtered.map((o) => {
              const owner = memberMap.get(o.owner_id);
              const stalled = new Date(o.last_activity_at) < new Date(Date.now() - 7 * 86400000);
              return (
                <Link key={o.id} to="/opportunities/$id" params={{ id: o.id }}
                  className="grid grid-cols-12 px-4 py-3 border-t items-center hover:bg-muted/30 transition-colors text-sm">
                  <div className="col-span-5 font-medium truncate flex items-center gap-2">
                    {stalled && !["won","lost"].includes(o.stage) && <AlertCircle className="h-3.5 w-3.5 text-amber-500" />}
                    {o.title}
                  </div>
                  <div className="col-span-2"><Badge variant="secondary" className="text-xs">{STAGE_LABELS[o.stage]}</Badge></div>
                  <div className="col-span-2 text-muted-foreground truncate">{owner?.display_name ?? "—"}</div>
                  <div className="col-span-1"><div className={`h-2 w-2 rounded-full ${HEALTH_DOT[o.health]}`} /></div>
                  <div className="col-span-2 text-right text-xs text-muted-foreground">{formatDistanceToNow(new Date(o.last_activity_at), { addSuffix: true })}</div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}