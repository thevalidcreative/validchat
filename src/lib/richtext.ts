/**
 * Small, safe formatting for messages and help articles. It returns data, not
 * HTML, and the views render it as elements, so markup in the text stays text.
 */
export type Inline = { text: string; href?: string; bold?: boolean };
export type Block = { type: "p" | "h"; inlines: Inline[] } | { type: "ul" | "ol"; items: Inline[][] };

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/g;

export function linkify(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const match of text.matchAll(URL_RE)) {
    let url = match[0].replace(/[.,;:!?]+$/, "");
    // Keep a closing bracket only if the address opened one.
    while (url.endsWith(")") && url.split(")").length > url.split("(").length) url = url.slice(0, -1);
    if (!URL.canParse(url)) continue;
    if (match.index > at) out.push({ text: text.slice(at, match.index) });
    out.push({ text: url, href: url });
    at = match.index + url.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

function inline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const match of text.matchAll(/\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    out.push(...linkify(text.slice(at, match.index)));
    at = match.index + match[0].length;
    if (match[1]) out.push({ text: match[1], bold: true });
    else if (/^(https?:\/\/|mailto:)/i.test(match[3])) out.push({ text: match[2], href: match[3] });
    else out.push({ text: match[0] });
  }
  out.push(...linkify(text.slice(at)));
  return out;
}

/** Headings (#), lists (- or 1.), **bold**, [links](https://…) and paragraphs. */
export function parseArticle(source: string): Block[] {
  const blocks: Block[] = [];
  let open = false;
  for (const line of source.split(/\r?\n/)) {
    const heading = line.match(/^#{1,4}\s+(.+)/);
    const item = line.match(/^\s*(?:([-*])|\d+[.)])\s+(.+)/);
    const last = blocks.at(-1);
    if (!line.trim()) open = false;
    else if (heading) {
      blocks.push({ type: "h", inlines: inline(heading[1]) });
      open = false;
    } else if (item) {
      const type = item[1] ? "ul" : "ol";
      if (last && "items" in last && last.type === type) last.items.push(inline(item[2]));
      else blocks.push({ type, items: [inline(item[2])] });
      open = false;
    } else if (open && last?.type === "p") last.inlines.push({ text: " " }, ...inline(line));
    else {
      blocks.push({ type: "p", inlines: inline(line) });
      open = true;
    }
  }
  return blocks;
}
