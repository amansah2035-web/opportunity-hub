import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const InputSchema = z.object({
  url: z.string().url().max(2000),
  formats: z.array(z.enum(["markdown", "html", "links", "summary"])).min(1).max(4).optional(),
});

export const scrapeUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => InputSchema.parse(d))
  .handler(async ({ data }) => {
    const apiKey = process.env.FIRECRAWL_API_KEY;
    if (!apiKey) throw new Error("Scraper is not configured");

    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: data.url,
        formats: data.formats ?? ["markdown", "summary"],
        onlyMainContent: true,
      }),
    });

    const json: any = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = json?.error || json?.message || `Scrape failed (${res.status})`;
      throw new Error(msg);
    }

    // SDK v2 returns fields on the result; REST may wrap in `data`.
    const root = json?.data ?? json ?? {};
    return {
      url: data.url,
      markdown: root.markdown as string | undefined,
      html: root.html as string | undefined,
      summary: root.summary as string | undefined,
      links: (root.links as string[] | undefined) ?? undefined,
      metadata: (root.metadata as Record<string, any> | undefined) ?? undefined,
    };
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