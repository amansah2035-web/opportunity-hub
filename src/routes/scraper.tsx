import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Globe, Loader2, Save, Trash2, CheckCircle2, AlertCircle, FileText, Link2,
  Activity, Database, RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  scrapeUrl, saveScrape, listScrapes, getScrape, deleteScrape, rescrapeSaved,
} from "@/server/scrape.functions";
import { useWorkspace } from "@/lib/workspace-context";
import { formatDistanceToNow } from "date-fns";

export const Route = createFileRoute("/scraper")({
  component: ScraperPage,
  head: () => ({
    meta: [
      { title: "Web scraper — Cohort" },
      { name: "description", content: "Scrape any URL into clean markdown, summaries, and links — and save them to your workspace." },
    ],
  }),
});

type ScrapeResult = Awaited<ReturnType<typeof scrapeUrl>>;
type SavedRow = Awaited<ReturnType<typeof listScrapes>>["pages"][number];

function bytes(n: number) {
  if (!n) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function ScraperPage() {
  const { workspace } = useWorkspace();
  const scrape = useServerFn(scrapeUrl);
  const save = useServerFn(saveScrape);
  const list = useServerFn(listScrapes);
  const getOne = useServerFn(getScrape);
  const del = useServerFn(deleteScrape);
  const rescrape = useServerFn(rescrapeSaved);

  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ScrapeResult | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastLatency, setLastLatency] = useState<number | null>(null);
  const [saved, setSaved] = useState<SavedRow[]>([]);
  const [openSavedId, setOpenSavedId] = useState<string | null>(null);
  const [openSaved, setOpenSaved] = useState<any | null>(null);
  const [rescrapingId, setRescrapingId] = useState<string | null>(null);

  const refresh = async () => {
    if (!workspace) return;
    try {
      const r = await list({ data: { workspaceId: workspace.id } });
      setSaved(r.pages);
    } catch (e: any) { /* silent */ }
  };

  useEffect(() => { refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [workspace?.id]);

  const stats = useMemo(() => {
    const total = saved.length;
    const totalBytes = saved.reduce((s, p) => s + (p.byte_size ?? 0), 0);
    const last = saved[0]?.created_at;
    return { total, totalBytes, last };
  }, [saved]);

  const formatsExported: string[] = useMemo(() => {
    if (!result) return [];
    const f: string[] = [];
    if (result.markdown) f.push("markdown");
    if (result.summary) f.push("summary");
    if (result.links?.length) f.push("links");
    if (result.html) f.push("html");
    return f;
  }, [result]);

  const onScrape = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true); setResult(null); setLastError(null); setLastLatency(null);
    const t0 = performance.now();
    try {
      const r = await scrape({ data: { url: url.trim() } });
      setResult(r);
      setLastLatency(Math.round(performance.now() - t0));
      toast.success("Scrape complete");
    } catch (err: any) {
      const msg = err?.message ?? "Scrape failed";
      setLastError(msg); toast.error(msg);
    } finally { setBusy(false); }
  };

  const onSave = async () => {
    if (!result || !workspace) return;
    setSaving(true);
    try {
      await save({
        data: {
          workspaceId: workspace.id,
          url: result.url,
          title: (result.metadata?.title as string) ?? null,
          summary: result.summary ?? null,
          markdown: result.markdown ?? null,
          links: result.links ?? [],
          formats: formatsExported,
          statusCode: (result.metadata?.statusCode as number) ?? null,
        },
      });
      toast.success("Saved to workspace");
      await refresh();
    } catch (e: any) { toast.error(e?.message ?? "Save failed"); }
    finally { setSaving(false); }
  };

  const openSavedPage = async (id: string) => {
    setOpenSavedId(id); setOpenSaved(null);
    try {
      const r = await getOne({ data: { id } });
      setOpenSaved(r.page);
    } catch (e: any) { toast.error(e?.message ?? "Could not load"); setOpenSavedId(null); }
  };

  const removeSaved = async (id: string) => {
    try {
      await del({ data: { id } });
      toast.success("Removed");
      if (openSavedId === id) { setOpenSavedId(null); setOpenSaved(null); }
      await refresh();
    } catch (e: any) { toast.error(e?.message ?? "Delete failed"); }
  };

  const rescrapeSavedPage = async (id: string) => {
    setRescrapingId(id);
    try {
      const r = await rescrape({ data: { id } });
      toast.success("Re-scraped and updated");
      if (openSavedId === id) setOpenSaved(r.page);
      await refresh();
    } catch (e: any) {
      toast.error(e?.message ?? "Re-scrape failed");
    } finally {
      setRescrapingId(null);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl space-y-6 p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Globe className="h-5 w-5" /> Web scraper
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Pull clean content from any public URL and save it to your workspace.
          </p>
        </div>

        {/* Health / stats */}
        <div className="grid gap-4 sm:grid-cols-4">
          <StatCard
            icon={<Activity className="h-4 w-4" />}
            label="Status"
            value={lastError ? "Error" : busy ? "Running" : result ? "Healthy" : "Idle"}
            tone={lastError ? "danger" : result && !busy ? "success" : "muted"}
            hint={lastError ?? (lastLatency != null ? `Last call ${lastLatency} ms` : "Awaiting first scrape")}
          />
          <StatCard
            icon={<Database className="h-4 w-4" />}
            label="Saved pages"
            value={String(stats.total)}
            tone="muted"
            hint={stats.last ? `Last ${formatDistanceToNow(new Date(stats.last), { addSuffix: true })}` : "None yet"}
          />
          <StatCard
            icon={<FileText className="h-4 w-4" />}
            label="Stored content"
            value={bytes(stats.totalBytes)}
            tone="muted"
            hint="Markdown + summaries"
          />
          <StatCard
            icon={<CheckCircle2 className="h-4 w-4" />}
            label="Last export"
            value={formatsExported.length ? `${formatsExported.length} format${formatsExported.length === 1 ? "" : "s"}` : "—"}
            tone={formatsExported.length ? "success" : "muted"}
            hint={formatsExported.length ? formatsExported.join(", ") : "Run a scrape to see exports"}
          />
        </div>

        {/* Input */}
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={onScrape} className="flex gap-2">
              <Input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/article"
                required
                disabled={busy}
              />
              <Button type="submit" disabled={busy || !url.trim()}>
                {busy && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Scrape
              </Button>
            </form>
            {lastError && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-destructive">
                <AlertCircle className="h-3.5 w-3.5" /> {lastError}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Result */}
        {result && (
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div className="min-w-0">
                <CardTitle className="text-base truncate">
                  {(result.metadata?.title as string) || result.url}
                </CardTitle>
                <p className="text-xs text-muted-foreground truncate">{result.url}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {formatsExported.map((f) => <Badge key={f} variant="secondary">{f}</Badge>)}
                  {typeof result.metadata?.statusCode === "number" && (
                    <Badge variant="outline">HTTP {result.metadata.statusCode as number}</Badge>
                  )}
                </div>
              </div>
              <Button onClick={onSave} disabled={saving || !workspace}>
                {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Save to workspace
              </Button>
            </CardHeader>
            <CardContent>
              <ResultTabs markdown={result.markdown} summary={result.summary} links={result.links} />
            </CardContent>
          </Card>
        )}

        {/* Saved list */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Saved pages</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {saved.length === 0 ? (
              <p className="text-sm text-muted-foreground p-6">Nothing saved yet. Run a scrape and click "Save to workspace".</p>
            ) : (
              <ul className="divide-y">
                {saved.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 p-3 hover:bg-muted/40">
                    <button className="flex-1 min-w-0 text-left" onClick={() => openSavedPage(p.id)}>
                      <p className="text-sm font-medium truncate">{p.title || p.url}</p>
                      <p className="text-xs text-muted-foreground truncate">{p.url}</p>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {(p.formats ?? []).map((f) => (
                          <Badge key={f} variant="secondary" className="text-[10px] px-1.5 py-0">{f}</Badge>
                        ))}
                        <span className="text-[10px] text-muted-foreground ml-1">
                          {bytes(p.byte_size ?? 0)} · {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}
                        </span>
                      </div>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Re-scrape and overwrite"
                      disabled={rescrapingId === p.id}
                      onClick={() => rescrapeSavedPage(p.id)}
                    >
                      {rescrapingId === p.id
                        ? <Loader2 className="h-4 w-4 animate-spin" />
                        : <RefreshCw className="h-4 w-4" />}
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete saved page?</AlertDialogTitle>
                          <AlertDialogDescription>This removes "{p.title || p.url}" from your workspace.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => removeSaved(p.id)}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Saved detail */}
        {openSavedId && (
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div className="min-w-0">
                <CardTitle className="text-base truncate">
                  {openSaved?.title || openSaved?.url || "Loading…"}
                </CardTitle>
                {openSaved?.url && (
                  <a href={openSaved.url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-0.5">
                    <Link2 className="h-3 w-3" /> {openSaved.url}
                  </a>
                )}
              </div>
              <Button variant="ghost" size="sm" onClick={() => { setOpenSavedId(null); setOpenSaved(null); }}>Close</Button>
              {openSaved && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={rescrapingId === openSavedId}
                  onClick={() => openSavedId && rescrapeSavedPage(openSavedId)}
                >
                  {rescrapingId === openSavedId
                    ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    : <RefreshCw className="h-4 w-4 mr-1.5" />}
                  Re-scrape
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {!openSaved ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
              ) : (
                <ResultTabs markdown={openSaved.markdown} summary={openSaved.summary} links={openSaved.links} />
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

function StatCard({ icon, label, value, hint, tone }: {
  icon: React.ReactNode; label: string; value: string; hint?: string;
  tone: "success" | "danger" | "muted";
}) {
  const dot = tone === "success" ? "bg-emerald-500" : tone === "danger" ? "bg-destructive" : "bg-muted-foreground/40";
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
          <span className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} />
          {icon} {label}
        </div>
        <p className="mt-1.5 text-2xl font-semibold">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function ResultTabs({ markdown, summary, links }: {
  markdown?: string | null; summary?: string | null; links?: string[] | null;
}) {
  return (
    <Tabs defaultValue="markdown">
      <TabsList>
        <TabsTrigger value="markdown">Markdown</TabsTrigger>
        <TabsTrigger value="summary">Summary</TabsTrigger>
        <TabsTrigger value="links">Links{links?.length ? ` (${links.length})` : ""}</TabsTrigger>
      </TabsList>
      <TabsContent value="markdown">
        <ScrollArea className="h-[420px] rounded border">
          <pre className="p-3 text-xs whitespace-pre-wrap font-mono">{markdown || "No markdown returned."}</pre>
        </ScrollArea>
      </TabsContent>
      <TabsContent value="summary">
        <div className="rounded border p-3 text-sm whitespace-pre-wrap min-h-[120px]">{summary || "No summary available."}</div>
      </TabsContent>
      <TabsContent value="links">
        <ScrollArea className="h-[420px] rounded border">
          <ul className="p-3 space-y-1 text-xs">
            {(links ?? []).length === 0 ? (
              <li className="text-muted-foreground">No links found.</li>
            ) : links!.map((l) => (
              <li key={l} className="truncate">
                <a className="text-primary hover:underline" href={l} target="_blank" rel="noreferrer">{l}</a>
              </li>
            ))}
          </ul>
        </ScrollArea>
      </TabsContent>
    </Tabs>
  );
}