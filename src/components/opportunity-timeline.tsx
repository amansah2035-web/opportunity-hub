import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { format } from "date-fns";
import { ArrowRight, MessageSquare, FileText, CheckSquare, GitBranch } from "lucide-react";

const STAGE_LABELS: Record<string, string> = {
  discover: "Discover", qualify: "Qualify", proposal: "Proposal",
  negotiation: "Negotiation", won: "Won", lost: "Lost",
};

interface Member { id: string; display_name: string | null }

interface Props {
  notes: any[];
  stageEvents: any[];
  tasks: any[];
  comments: any[];
  members: Member[];
}

type Item = {
  id: string;
  at: string;
  actorId: string | null;
  kind: "stage" | "note" | "task" | "comment";
  payload: any;
};

export function OpportunityTimeline({ notes, stageEvents, tasks, comments, members }: Props) {
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const items: Item[] = [
    ...stageEvents.map((s) => ({ id: `s-${s.id}`, at: s.changed_at, actorId: s.changed_by, kind: "stage" as const, payload: s })),
    ...notes.map((n) => ({ id: `n-${n.id}`, at: n.created_at, actorId: n.author_id, kind: "note" as const, payload: n })),
    ...tasks.map((t) => ({ id: `t-${t.id}`, at: t.created_at, actorId: t.created_by, kind: "task" as const, payload: t })),
    ...comments.map((c) => ({ id: `c-${c.id}`, at: c.created_at, actorId: c.author_id, kind: "comment" as const, payload: c })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  if (items.length === 0) {
    return (
      <Card className="p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-3">Timeline</p>
        <p className="text-sm text-muted-foreground">No activity yet.</p>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-4">Timeline</p>
      <ol className="relative border-l border-border ml-3 space-y-5">
        {items.map((it) => {
          const actor = it.actorId ? memberMap.get(it.actorId) : null;
          return (
            <li key={it.id} className="ml-6 relative">
              <span className="absolute -left-9 top-0.5 h-6 w-6 rounded-full bg-background border grid place-items-center">
                <KindIcon kind={it.kind} />
              </span>
              <div className="flex items-baseline gap-2 flex-wrap">
                <Avatar className="h-5 w-5"><AvatarFallback className="text-[10px]">{(actor?.display_name ?? "?").charAt(0).toUpperCase()}</AvatarFallback></Avatar>
                <span className="text-sm font-medium">{actor?.display_name ?? "Someone"}</span>
                <KindLabel item={it} />
                <span className="text-xs text-muted-foreground">{format(new Date(it.at), "MMM d, h:mm a")}</span>
              </div>
              {(it.kind === "note" || it.kind === "comment") && (
                <p className="text-sm mt-1 whitespace-pre-wrap text-foreground/90">{it.payload.body}</p>
              )}
              {it.kind === "task" && (
                <p className="text-sm mt-1">
                  <span className={it.payload.status === "done" ? "line-through text-muted-foreground" : ""}>{it.payload.title}</span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function KindIcon({ kind }: { kind: Item["kind"] }) {
  if (kind === "stage") return <GitBranch className="h-3 w-3 text-violet-500" />;
  if (kind === "note") return <FileText className="h-3 w-3 text-sky-500" />;
  if (kind === "task") return <CheckSquare className="h-3 w-3 text-emerald-500" />;
  return <MessageSquare className="h-3 w-3 text-amber-500" />;
}

function KindLabel({ item }: { item: Item }) {
  if (item.kind === "stage") {
    const from = item.payload.from_stage ? STAGE_LABELS[item.payload.from_stage] : "—";
    const to = STAGE_LABELS[item.payload.to_stage] ?? item.payload.to_stage;
    return (
      <span className="text-sm text-muted-foreground inline-flex items-center gap-1">
        moved stage <span className="text-foreground">{from}</span> <ArrowRight className="h-3 w-3" /> <span className="text-foreground">{to}</span>
      </span>
    );
  }
  if (item.kind === "note") return <span className="text-sm text-muted-foreground">added a note</span>;
  if (item.kind === "task") return <span className="text-sm text-muted-foreground">created a task</span>;
  return <span className="text-sm text-muted-foreground">commented</span>;
}