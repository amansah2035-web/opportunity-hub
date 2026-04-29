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