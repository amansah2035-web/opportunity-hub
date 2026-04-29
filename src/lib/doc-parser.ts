/**
 * Parses pasted document text into structured ideas or a meeting note.
 *
 * Heuristics:
 * - A "section" begins on a Markdown heading (#, ##, ###) OR a non-empty line followed
 *   by a blank line OR a top-level bullet/numbered list item.
 * - For ideas: each heading or top-level list item becomes one idea title; the lines
 *   following it (until the next heading/top-level item) become the description.
 * - For meeting: detect an "Agenda" section (heading containing "agenda") and a
 *   "Notes" or "Minutes" section. If neither exists, the first heading becomes the
 *   title and the rest becomes notes.
 */

export interface ParsedIdea {
  title: string;
  description?: string;
}

const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/;
const BULLET_RE = /^\s{0,3}([-*+•]|\d+[.)])\s+(.+)$/;

function clean(s: string) {
  return s.replace(/[\r\u00A0]+/g, " ").trim();
}

export function parseIdeas(text: string): ParsedIdea[] {
  const lines = text.split(/\n/);
  const ideas: ParsedIdea[] = [];
  let current: ParsedIdea | null = null;
  const flush = () => {
    if (current && current.title) {
      current.description = current.description?.trim() || undefined;
      ideas.push(current);
    }
    current = null;
  };

  for (const raw of lines) {
    const line = clean(raw);
    if (!line) {
      if (current && current.description) current.description += "\n";
      continue;
    }
    const h = line.match(HEADING_RE);
    const b = line.match(BULLET_RE);
    if (h) {
      flush();
      current = { title: clean(h[2]), description: "" };
    } else if (b && (raw.match(/^\s{0,3}/)?.[0].length ?? 0) <= 1) {
      // Top-level bullet or numbered item — treat as a new idea
      flush();
      current = { title: clean(b[2]), description: "" };
    } else if (current) {
      current.description = (current.description ? current.description + "\n" : "") + line;
    } else {
      // No heading yet — treat first line as the first idea title
      current = { title: line, description: "" };
    }
  }
  flush();

  // Cap title length, drop empty
  return ideas
    .filter((i) => i.title && i.title.length > 0)
    .map((i) => ({
      title: i.title.slice(0, 200),
      description: i.description ? i.description.slice(0, 2000) : undefined,
    }));
}

export interface ParsedMeeting {
  title: string;
  agenda?: string;
  notes?: string;
}

export function parseMeeting(text: string): ParsedMeeting {
  const lines = text.split(/\n/);
  let title = "";
  const sections: { heading: string; body: string[] }[] = [];
  let current: { heading: string; body: string[] } | null = null;

  for (const raw of lines) {
    const line = raw.replace(/\r/g, "");
    const h = clean(line).match(HEADING_RE);
    if (h) {
      const heading = clean(h[2]);
      if (!title) {
        title = heading;
        current = { heading: "_root", body: [] };
        sections.push(current);
        continue;
      }
      current = { heading, body: [] };
      sections.push(current);
    } else {
      if (!current) { current = { heading: "_root", body: [] }; sections.push(current); }
      current.body.push(line);
    }
  }

  const findSection = (re: RegExp) =>
    sections.find((s) => re.test(s.heading))?.body.join("\n").trim();

  const agenda = findSection(/agenda/i);
  const explicitNotes = findSection(/(notes|minutes|discussion|summary)/i);
  const otherSections = sections
    .filter((s) => s.heading !== "_root" && !/agenda/i.test(s.heading))
    .map((s) => `## ${s.heading}\n${s.body.join("\n").trim()}`)
    .join("\n\n")
    .trim();
  const rootBody = sections.find((s) => s.heading === "_root")?.body.join("\n").trim();
  const notes = explicitNotes || otherSections || rootBody;

  return {
    title: (title || "Imported meeting").slice(0, 200),
    agenda: agenda ? agenda.slice(0, 5000) : undefined,
    notes: notes ? notes.slice(0, 20000) : undefined,
  };
}