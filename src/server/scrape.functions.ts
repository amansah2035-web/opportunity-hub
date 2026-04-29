import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const InputSchema = z.object({
  url: z.string().url().max(2000),
  formats: z.array(z.enum(["markdown", "html", "links", "summary"])).min(1).max(4).optional(),
});

type FirecrawlResult = {
  url: string;
  markdown?: string;
  html?: string;
  summary?: string;
  links?: string[];
  metadata?: Record<string, any>;
};

async function callFirecrawl(url: string, formats?: string[]): Promise<FirecrawlResult> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("Scraper is not configured");

  const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      url,
      formats: formats ?? ["markdown", "summary"],
      onlyMainContent: true,
    }),
  });

  const json: any = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error || json?.message || `Scrape failed (${res.status})`;
    throw new Error(msg);
  }
  const root = json?.data ?? json ?? {};
  return {
    url,
    markdown: root.markdown,
    html: root.html,
    summary: root.summary,
    links: root.links,
    metadata: root.metadata,
  };
}

export const scrapeUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => InputSchema.parse(d))
  .handler(async ({ data }) => {
    return callFirecrawl(data.url, data.formats);
  });

const SaveSchema = z.object({
  workspaceId: z.string().uuid(),
  url: z.string().url().max(2000),
  title: z.string().max(500).nullable().optional(),
  summary: z.string().max(20000).nullable().optional(),
  markdown: z.string().max(500000).nullable().optional(),
  links: z.array(z.string().max(2000)).max(2000).optional(),
  formats: z.array(z.string().max(40)).max(10).optional(),
  statusCode: z.number().int().nullable().optional(),
});

export const saveScrape = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SaveSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const byteSize =
      (data.markdown?.length ?? 0) + (data.summary?.length ?? 0);
    const { data: row, error } = await supabase
      .from("scraped_pages")
      .insert({
        workspace_id: data.workspaceId,
        created_by: userId,
        url: data.url,
        title: data.title ?? null,
        summary: data.summary ?? null,
        markdown: data.markdown ?? null,
        links: data.links ?? [],
        formats: data.formats ?? [],
        status_code: data.statusCode ?? null,
        byte_size: byteSize,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { page: row };
  });

export const listScrapes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("scraped_pages")
      .select("id, url, title, summary, formats, byte_size, status_code, created_at, created_by")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { pages: rows ?? [] };
  });

export const getScrape = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("scraped_pages")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Not found");
    return { page: row };
  });

export const deleteScrape = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("scraped_pages").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const rescrapeSaved = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: existing, error: readErr } = await supabase
      .from("scraped_pages")
      .select("id, url, workspace_id")
      .eq("id", data.id)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!existing) throw new Error("Saved page not found");

    const result = await callFirecrawl(existing.url);

    const formats: string[] = [];
    if (result.markdown) formats.push("markdown");
    if (result.summary) formats.push("summary");
    if (result.links?.length) formats.push("links");
    if (result.html) formats.push("html");

    const byteSize = (result.markdown?.length ?? 0) + (result.summary?.length ?? 0);

    const { data: updated, error: updErr } = await supabase
      .from("scraped_pages")
      .update({
        title: (result.metadata?.title as string) ?? null,
        summary: result.summary ?? null,
        markdown: result.markdown ?? null,
        links: result.links ?? [],
        formats,
        status_code: (result.metadata?.statusCode as number) ?? null,
        byte_size: byteSize,
      })
      .eq("id", data.id)
      .select()
      .single();
    if (updErr) throw new Error(updErr.message);
    return { page: updated };
  });