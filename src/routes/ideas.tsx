import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Plus, Lightbulb, MoreVertical, ArrowUpRight, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { listIdeas, createIdea, updateIdeaStatus, promoteIdeaToOpportunity, deleteIdea } from "@/server/ideas.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { toast } from "sonner";
import { DocImporter } from "@/components/doc-importer";

export const Route = createFileRoute("/ideas")({
  component: IdeasPage,
  head: () => ({ meta: [{ title: "Ideas — Cohort" }] }),
});

const COLUMNS: Array<{ key: "new"|"exploring"|"ready"|"parked"; label: string; tone: string }> = [
  { key: "new", label: "New", tone: "border-l-sky-500" },
  { key: "exploring", label: "Exploring", tone: "border-l-violet-500" },
  { key: "ready", label: "Ready", tone: "border-l-emerald-500" },
  { key: "parked", label: "Parked", tone: "border-l-zinc-400" },
];

function IdeasPage() {
  const { workspace } = useWorkspace();
  const navigate = useNavigate();
  const list = useServerFn(listIdeas);
  const create = useServerFn(createIdea);
  const updateStatus = useServerFn(updateIdeaStatus);
  const promote = useServerFn(promoteIdeaToOpportunity);
  const remove = useServerFn(deleteIdea);
  const [ideas, setIdeas] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");

  const reload = () => { if (workspace) list({ data: { workspaceId: workspace.id } }).then((r) => setIdeas(r.ideas)); };
  useEffect(reload, [workspace, list]);

  const submit = async () => {
    if (!workspace || !title.trim()) return;
    await create({ data: { workspaceId: workspace.id, title, description: desc } });
    toast.success("Idea added");
    setOpen(false); setTitle(""); setDesc(""); reload();
  };

  const move = async (id: string, status: any) => {
    setIdeas((prev) => prev.map((i) => i.id === id ? { ...i, status } : i));
    await updateStatus({ data: { id, status } });
  };

  const doPromote = async (id: string) => {
    const r = await promote({ data: { id } });
    toast.success("Promoted to opportunity");
    navigate({ to: "/opportunities/$id", params: { id: r.opportunity.id } });
  };

  const doDelete = async (id: string) => {
    await remove({ data: { id } });
    reload();
  };

  return (
    <AppShell>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Ideas</h1>
            <p className="text-sm text-muted-foreground mt-1">Capture, explore, promote.</p>
          </div>
          <div className="flex items-center gap-2">
          <DocImporter defaultMode="ideas" onImported={reload} />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />New idea</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add idea</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Idea title" autoFocus />
                <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Describe it…" rows={4} />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button onClick={submit}>Add</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {COLUMNS.map((col) => {
            const items = ideas.filter((i) => i.status === col.key);
            return (
              <div key={col.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{col.label}</h3>
                  <span className="text-xs text-muted-foreground">{items.length}</span>
                </div>
                <div className="space-y-2 min-h-32">
                  {items.length === 0 && (
                    <Card className={`p-4 border-dashed border-l-4 ${col.tone} text-center`}>
                      <Lightbulb className="h-6 w-6 mx-auto text-muted-foreground/40" />
                      <p className="text-xs text-muted-foreground mt-1">Empty</p>
                    </Card>
                  )}
                  {items.map((idea) => (
                    <Card key={idea.id} className={`p-3 border-l-4 ${col.tone}`}>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-medium leading-snug">{idea.title}</h4>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="text-muted-foreground hover:text-foreground"><MoreVertical className="h-3.5 w-3.5" /></button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {COLUMNS.filter((c) => c.key !== idea.status).map((c) => (
                              <DropdownMenuItem key={c.key} onClick={() => move(idea.id, c.key)}>Move to {c.label}</DropdownMenuItem>
                            ))}
                            {!idea.promoted_to_opportunity_id && (
                              <DropdownMenuItem onClick={() => doPromote(idea.id)}>
                                <ArrowUpRight className="h-3.5 w-3.5 mr-2" />Promote to opportunity
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onClick={() => doDelete(idea.id)} className="text-destructive">
                              <Trash2 className="h-3.5 w-3.5 mr-2" />Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      {idea.description && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-3">{idea.description}</p>}
                      {idea.promoted_to_opportunity_id && (
                        <p className="text-[10px] text-emerald-600 mt-2 font-medium">✓ Promoted</p>
                      )}
                    </Card>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}