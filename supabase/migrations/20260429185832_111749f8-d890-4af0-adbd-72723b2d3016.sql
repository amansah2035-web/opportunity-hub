CREATE TABLE public.scraped_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  created_by uuid NOT NULL,
  url text NOT NULL,
  title text,
  summary text,
  markdown text,
  links text[] NOT NULL DEFAULT ARRAY[]::text[],
  formats text[] NOT NULL DEFAULT ARRAY[]::text[],
  status_code integer,
  byte_size integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX scraped_pages_workspace_created_idx
  ON public.scraped_pages (workspace_id, created_at DESC);

ALTER TABLE public.scraped_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View scrapes in workspace"
  ON public.scraped_pages FOR SELECT TO authenticated
  USING (is_workspace_member(auth.uid(), workspace_id));

CREATE POLICY "Members create scrapes"
  ON public.scraped_pages FOR INSERT TO authenticated
  WITH CHECK (is_workspace_member(auth.uid(), workspace_id) AND created_by = auth.uid());

CREATE POLICY "Authors or admins delete scrapes"
  ON public.scraped_pages FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR has_workspace_role(auth.uid(), workspace_id, 'admin'::app_role));