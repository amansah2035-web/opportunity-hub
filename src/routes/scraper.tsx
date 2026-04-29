import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Globe, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { scrapeUrl } from "@/server/scrape.functions";

export const Route = createFileRoute("/scraper")({
  component: ScraperPage,
  head: () => ({
    meta: [
      { title: "Web scraper — Cohort" },
      { name: "description", content: "Scrape any URL into clean markdown, summaries, and links." },
    ],
  }),
});

type Result = Awaited<ReturnType<typeof scrapeUrl>>;

function ScraperPage() {
  const scrape = useServerFn(scrapeUrl);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await scrape({ data: { url: url.trim() } });
      setResult(r);
      toast.success("Scrape complete");
    } catch (err: any) {
      toast.error(err?.message ?? "Scrape failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Globe className="h-5 w-5" /> Web scraper
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Pull clean content from any public URL. Powered by Firecrawl.
          </p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <form onSubmit={onSubmit} className="flex gap-2">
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
          </CardContent>
        </Card>

        {result && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base truncate">
                {(result.metadata?.title as string) || result.url}
              </CardTitle>
              <p className="text-xs text-muted-foreground truncate">{result.url}</p>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="markdown">
                <TabsList>
                  <TabsTrigger value="markdown">Markdown</TabsTrigger>
                  <TabsTrigger value="summary">Summary</TabsTrigger>
                  <TabsTrigger value="links">Links</TabsTrigger>
                </TabsList>
                <TabsContent value="markdown">
                  <ScrollArea className="h-[480px] rounded border">
                    <pre className="p-3 text-xs whitespace-pre-wrap font-mono">
                      {result.markdown ?? "No markdown returned."}
                    </pre>
                  </ScrollArea>
                </TabsContent>
                <TabsContent value="summary">
                  <div className="rounded border p-3 text-sm whitespace-pre-wrap">
                    {result.summary ?? "No summary available."}
                  </div>
                </TabsContent>
                <TabsContent value="links">
                  <ScrollArea className="h-[480px] rounded border">
                    <ul className="p-3 space-y-1 text-xs">
                      {(result.links ?? []).length === 0 ? (
                        <li className="text-muted-foreground">No links found.</li>
                      ) : (
                        result.links!.map((l) => (
                          <li key={l} className="truncate">
                            <a className="text-primary hover:underline" href={l} target="_blank" rel="noreferrer">{l}</a>
                          </li>
                        ))
                      )}
                    </ul>
                  </ScrollArea>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}