import { useEffect, useState } from "react";
import { Search, Briefcase, Lightbulb, Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useServerFn } from "@tanstack/react-start";
import { globalSearch } from "@/server/opportunities.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { Link } from "@tanstack/react-router";

export function GlobalSearch() {
  const { workspace } = useWorkspace();
  const search = useServerFn(globalSearch);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<{ opportunities: any[]; ideas: any[]; meetings: any[] }>({
    opportunities: [], ideas: [], meetings: [],
  });

  useEffect(() => {
    if (!workspace || !q.trim()) {
      setResults({ opportunities: [], ideas: [], meetings: [] });
      return;
    }
    const t = setTimeout(async () => {
      const r = await search({ data: { workspaceId: workspace.id, q } });
      setResults(r);
      setOpen(true);
    }, 200);
    return () => clearTimeout(t);
  }, [q, workspace, search]);

  const total = results.opportunities.length + results.ideas.length + results.meetings.length;

  return (
    <Popover open={open && total > 0} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search opportunities, ideas, meetings…"
            className="pl-8 h-9 bg-muted/30 border-transparent focus-visible:bg-background"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => total > 0 && setOpen(true)}
          />
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[420px] p-0 max-h-[60vh] overflow-y-auto">
        {results.opportunities.length > 0 && (
          <div className="p-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2 py-1">Opportunities</p>
            {results.opportunities.map((o) => (
              <Link key={o.id} to="/opportunities/$id" params={{ id: o.id }} onClick={() => { setOpen(false); setQ(""); }}
                    className="flex items-start gap-2 px-2 py-1.5 rounded-md hover:bg-muted text-sm">
                <Briefcase className="h-3.5 w-3.5 mt-0.5 text-muted-foreground" />
                <span className="flex-1 truncate">{o.title}</span>
                <span className="text-[10px] text-muted-foreground capitalize">{o.stage}</span>
              </Link>
            ))}
          </div>
        )}
        {results.ideas.length > 0 && (
          <div className="p-2 border-t">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2 py-1">Ideas</p>
            {results.ideas.map((o) => (
              <Link key={o.id} to="/ideas" onClick={() => { setOpen(false); setQ(""); }}
                    className="flex items-start gap-2 px-2 py-1.5 rounded-md hover:bg-muted text-sm">
                <Lightbulb className="h-3.5 w-3.5 mt-0.5 text-muted-foreground" />
                <span className="flex-1 truncate">{o.title}</span>
              </Link>
            ))}
          </div>
        )}
        {results.meetings.length > 0 && (
          <div className="p-2 border-t">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2 py-1">Meetings</p>
            {results.meetings.map((o) => (
              <Link key={o.id} to="/meetings/$id" params={{ id: o.id }} onClick={() => { setOpen(false); setQ(""); }}
                    className="flex items-start gap-2 px-2 py-1.5 rounded-md hover:bg-muted text-sm">
                <Calendar className="h-3.5 w-3.5 mt-0.5 text-muted-foreground" />
                <span className="flex-1 truncate">{o.title}</span>
              </Link>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}