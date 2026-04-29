import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileText, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { bulkCreateIdeas } from "@/server/ideas.functions";
import { createMeeting, updateMeeting } from "@/server/meetings.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { parseIdeas, parseMeeting, type ParsedIdea } from "@/lib/doc-parser";
import { toast } from "sonner";

interface Props {
  trigger?: React.ReactNode;
  defaultMode?: "ideas" | "meeting";
  onImported?: () => void;
}

export function DocImporter({ trigger, defaultMode = "ideas", onImported }: Props) {
  const { workspace } = useWorkspace();
  const bulk = useServerFn(bulkCreateIdeas);
  const createMtg = useServerFn(createMeeting);
  const updateMtg = useServerFn(updateMeeting);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"ideas" | "meeting">(defaultMode);
  const [text, setText] = useState("");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const ideasPreview: ParsedIdea[] = useMemo(() => (text ? parseIdeas(text) : []), [text]);
  const meetingPreview = useMemo(() => (text ? parseMeeting(text) : null), [text]);

  const reset = () => { setText(""); setMeetingTitle(""); setBusy(false); };

  const importIdeas = async () => {
    if (!workspace || ideasPreview.length === 0) return;
    setBusy(true);
    try {
      const r = await bulk({ data: { workspaceId: workspace.id, ideas: ideasPreview } });
      toast.success(`Imported ${r.count} idea${r.count === 1 ? "" : "s"}`);
      setOpen(false); reset(); onImported?.();
    } catch (e: any) {
      toast.error(e?.message ?? "Import failed");
    } finally { setBusy(false); }
  };

  const importMeeting = async () => {
    if (!workspace || !meetingPreview) return;
    setBusy(true);
    try {
      const title = (meetingTitle.trim() || meetingPreview.title || "Imported meeting");
      const created = await createMtg({ data: { workspaceId: workspace.id, title, agenda: meetingPreview.agenda } });
      if (meetingPreview.notes) {
        await updateMtg({ data: { id: created.meeting.id, patch: { notes: meetingPreview.notes } } });
      }
      toast.success("Meeting imported");
      setOpen(false); reset(); onImported?.();
    } catch (e: any) {
      toast.error(e?.message ?? "Import failed");
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        {trigger ?? <Button variant="outline"><FileText className="h-4 w-4 mr-1.5" />Import from doc</Button>}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import from a document</DialogTitle>
          <DialogDescription>
            Paste content from Google Docs, Notion, or any text source. We'll structure it into ideas or meeting notes.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={mode} onValueChange={(v) => setMode(v as "ideas" | "meeting")}>
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="ideas">Ideas</TabsTrigger>
            <TabsTrigger value="meeting">Meeting note</TabsTrigger>
          </TabsList>

          <div className="mt-3 space-y-3">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={mode === "ideas"
                ? "# Idea one\nContext for it\n\n# Idea two\nMore context…\n\nor:\n- Idea A\n- Idea B"
                : "# Quarterly review\n\n## Agenda\n- Recap\n- Roadmap\n\n## Notes\nDecisions, blockers…"}
              rows={9}
              className="font-mono text-xs"
            />

            <TabsContent value="ideas" className="m-0">
              <p className="text-xs font-medium text-muted-foreground mb-1.5">
                Preview · {ideasPreview.length} idea{ideasPreview.length === 1 ? "" : "s"} detected
              </p>
              <ScrollArea className="h-44 rounded border">
                <div className="p-2 space-y-1.5">
                  {ideasPreview.length === 0 ? (
                    <p className="text-xs text-muted-foreground p-3">Paste content above to preview.</p>
                  ) : ideasPreview.map((i, idx) => (
                    <div key={idx} className="rounded bg-muted/40 p-2">
                      <p className="text-sm font-medium">{i.title}</p>
                      {i.description && <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5 whitespace-pre-wrap">{i.description}</p>}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="meeting" className="m-0 space-y-2">
              <Input
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder={meetingPreview?.title ?? "Meeting title"}
              />
              <ScrollArea className="h-44 rounded border">
                <div className="p-3 space-y-3 text-sm">
                  {!meetingPreview ? (
                    <p className="text-xs text-muted-foreground">Paste content above to preview.</p>
                  ) : (
                    <>
                      {meetingPreview.agenda && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Agenda</p>
                          <p className="whitespace-pre-wrap text-xs">{meetingPreview.agenda}</p>
                        </div>
                      )}
                      {meetingPreview.notes && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Notes</p>
                          <p className="whitespace-pre-wrap text-xs">{meetingPreview.notes}</p>
                        </div>
                      )}
                      {!meetingPreview.agenda && !meetingPreview.notes && (
                        <p className="text-xs text-muted-foreground">Nothing structured yet — paste with headings like "Agenda" and "Notes" for best results.</p>
                      )}
                    </>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          {mode === "ideas" ? (
            <Button onClick={importIdeas} disabled={busy || ideasPreview.length === 0}>
              {busy && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Import {ideasPreview.length || ""} idea{ideasPreview.length === 1 ? "" : "s"}
            </Button>
          ) : (
            <Button onClick={importMeeting} disabled={busy || !meetingPreview}>
              {busy && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Create meeting
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}