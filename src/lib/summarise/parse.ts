/*
 * Minimal, dependency-free readers for the three kinds of public page the news summariser accepts: RSS 2.0, Atom and plain HTML.
 * Pure functions (no I/O) so they are unit tested. They read text only: scripts, styles and markup are dropped, entities decoded.
 *
 * Work is linear in the input: every scan moves forward with indexOf (one search for an opening tag, one for its close), stops
 * at the first element that is never closed, and never uses backtracking patterns over the whole body. The body is cut to
 * MAX_PARSE characters before parsing (on top of the 1.5 MB fetch cap) and items / blocks / tags are capped.
 */

export type DocKind = "rss" | "atom" | "html";

export type DocItem = {
  title: string;
  link: string;
  /** ISO date when the source gives one, else "". */
  date: string;
  /** Plain text of the item (description / summary / content, or a paragraph block for HTML). */
  text: string;
};

export type ParsedDoc = { kind: DocKind; title: string; items: DocItem[] };

export const MAX_PARSE = 512_000;
export const MAX_ITEMS = 200;
export const MAX_BLOCKS = 120;
const MAX_TAG = 4_000;

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", middot: "·", copy: "©" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]{1,8}|#[0-9]{1,8}|[a-zA-Z]{1,12});/g, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

/** Removes every region from `open` to the end of the next `close` (case-insensitive). An unclosed region cuts the rest. */
function cutRegions(s: string, open: string, close: string, toTagEnd = false): string {
  const low = s.toLowerCase();
  let out = "";
  let i = 0;
  for (;;) {
    const a = low.indexOf(open, i);
    if (a < 0) return out + s.slice(i);
    out += `${s.slice(i, a)} `;
    const b = low.indexOf(close, a + open.length);
    if (b < 0) return out;
    i = b + close.length;
    if (toTagEnd) {
      const gt = low.indexOf(">", i);
      if (gt < 0) return out;
      i = gt + 1;
    }
  }
}

const BREAK_TAGS = new Set(["p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section", "article"]);

/** Drops tags in one forward pass; a "<" with no ">" after it ends the text. Closing block tags become sentence breaks. */
function stripTags(s: string): string {
  let out = "";
  let i = 0;
  for (;;) {
    const a = s.indexOf("<", i);
    if (a < 0) return out + s.slice(i);
    out += s.slice(i, a);
    const gt = s.indexOf(">", a + 1);
    if (gt < 0) return out;
    const inner = s.slice(a + 1, Math.min(gt, a + 12)).toLowerCase();
    const name = inner.match(/^\/?([a-z0-9]+)/)?.[1] ?? "";
    out += inner.startsWith("/") && BREAK_TAGS.has(name) ? ". " : " ";
    i = gt + 1;
  }
}

/** Text of an HTML fragment: CDATA unwrapped, scripts/styles/comments removed, tags dropped, entities decoded, spaces collapsed. */
export function textOf(html: string): string {
  let s = html.split("<![CDATA[").join("").split("]]>").join("");
  for (const t of ["script", "style", "noscript", "svg", "template"]) s = cutRegions(s, `<${t}`, `</${t}`, true);
  s = cutRegions(s, "<!--", "-->");
  s = stripTags(s);
  // Feeds often escape their HTML once more: decode, then drop any tags that appear.
  s = decodeEntities(s);
  if (s.includes("<") && s.includes(">")) s = stripTags(s);
  return s
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:!?])/g, "$1")
    .replace(/(\. ?){2,}/g, ". ")
    .trim();
}

const isNameEnd = (c: string | undefined) => c === undefined || c === ">" || c === "/" || c === " " || c === "\n" || c === "\t" || c === "\r";

/** Elements `<name …>inner</name>` in order, at most `max`; stops at the first one that is never closed. */
function elements(s: string, name: string, max: number): { tag: string; inner: string }[] {
  const low = s.toLowerCase();
  const out: { tag: string; inner: string }[] = [];
  const open = `<${name.toLowerCase()}`;
  const close = `</${name.toLowerCase()}`;
  let i = 0;
  while (out.length < max) {
    const a = low.indexOf(open, i);
    if (a < 0) break;
    if (!isNameEnd(low[a + open.length])) {
      i = a + 1;
      continue;
    }
    const gt = low.indexOf(">", a);
    if (gt < 0) break;
    const c = low.indexOf(close, gt);
    if (c < 0) break;
    out.push({ tag: s.slice(a, Math.min(gt + 1, a + MAX_TAG)), inner: s.slice(gt + 1, c) });
    i = c + close.length;
  }
  return out;
}

/** Start tags `<name …>` (for link / meta / time), at most `max`. */
function startTags(s: string, name: string, max: number): string[] {
  const low = s.toLowerCase();
  const out: string[] = [];
  const open = `<${name.toLowerCase()}`;
  let i = 0;
  while (out.length < max) {
    const a = low.indexOf(open, i);
    if (a < 0) break;
    if (!isNameEnd(low[a + open.length])) {
      i = a + 1;
      continue;
    }
    const gt = low.indexOf(">", a);
    if (gt < 0) break;
    out.push(s.slice(a, Math.min(gt + 1, a + MAX_TAG)));
    i = gt + 1;
  }
  return out;
}

function firstTag(block: string, names: string[]): string {
  for (const n of names) {
    const e = elements(block, n, 1)[0];
    if (e) return e.inner;
  }
  return "";
}

function attr(tag: string, name: string): string {
  const m = tag.slice(0, MAX_TAG).match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  return m ? decodeEntities(m[2] ?? m[3] ?? "") : "";
}

function isoDate(raw: string): string {
  const t = Date.parse(textOf(raw).slice(0, 80));
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
}

/** Resolves `href` against `base`; only http(s) results survive. */
export function absolute(href: string, base: string): string {
  try {
    const u = new URL(href.trim().slice(0, 2_000), base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

export function sniffKind(body: string, contentType = ""): DocKind {
  const head = body.slice(0, 2000).toLowerCase();
  if (/<rss[\s>]/.test(head) || /<rdf:rdf[\s>]/.test(head)) return "rss";
  if (/<feed[\s>]/.test(head) && head.includes("xmlns")) return "atom";
  if (/rss\+xml/.test(contentType)) return "rss";
  if (/atom\+xml/.test(contentType)) return "atom";
  return "html";
}

export function parseRss(xml: string, base: string): ParsedDoc {
  const firstItem = xml.toLowerCase().indexOf("<item");
  const channel = firstItem > 0 ? xml.slice(0, firstItem) : xml.slice(0, 20_000);
  const title = textOf(firstTag(channel, ["title"]));
  const items: DocItem[] = elements(xml, "item", MAX_ITEMS).map(({ inner: b }) => ({
    title: textOf(firstTag(b, ["title"])),
    link: absolute(textOf(firstTag(b, ["link", "guid"])), base),
    date: isoDate(firstTag(b, ["pubDate", "dc:date", "date"])),
    text: textOf(firstTag(b, ["content:encoded", "description", "summary"])),
  }));
  return { kind: "rss", title, items };
}

export function parseAtom(xml: string, base: string): ParsedDoc {
  const firstEntry = xml.toLowerCase().indexOf("<entry");
  const head = firstEntry > 0 ? xml.slice(0, firstEntry) : xml.slice(0, 20_000);
  const title = textOf(firstTag(head, ["title"]));
  const items: DocItem[] = elements(xml, "entry", MAX_ITEMS).map(({ inner: b }) => {
    const links = startTags(b, "link", 10);
    const alt = links.find((l) => !/\srel\s*=/i.test(l) || /\srel\s*=\s*["']alternate["']/i.test(l)) ?? links[0] ?? "";
    return {
      title: textOf(firstTag(b, ["title"])),
      link: absolute(attr(alt, "href"), base),
      date: isoDate(firstTag(b, ["updated", "published"])),
      text: textOf(firstTag(b, ["content", "summary"])),
    };
  });
  return { kind: "atom", title, items };
}

const BLOCKS = new Set(["p", "li", "h2", "h3"]);

/** Readable blocks (p, li, h2, h3) in document order, one forward pass; stops at the first block that is never closed. */
function blocks(s: string, max: number): string[] {
  const low = s.toLowerCase();
  const out: string[] = [];
  let i = 0;
  while (out.length < max) {
    const a = low.indexOf("<", i);
    if (a < 0) break;
    const name = low.slice(a + 1, a + 4).match(/^[a-z0-9]+/)?.[0] ?? "";
    if (!BLOCKS.has(name) || !isNameEnd(low[a + 1 + name.length])) {
      i = a + 1;
      continue;
    }
    const gt = low.indexOf(">", a);
    if (gt < 0) break;
    const c = low.indexOf(`</${name}`, gt);
    if (c < 0) break;
    const t = textOf(s.slice(gt + 1, c));
    if (t.length >= 40) out.push(t);
    i = c + name.length + 2;
  }
  return out;
}

/**
 * A plain page: its title, its description meta, and its readable blocks (inside <article>/<main> when present, else the whole
 * body). Every block links back to the page itself.
 */
export function parseHtml(html: string, base: string): ParsedDoc {
  const title = textOf(firstTag(html, ["title"])) || textOf(firstTag(html, ["h1"]));
  const canonical = startTags(html, "link", 200).find((t) => /\srel\s*=\s*["']canonical["']/i.test(t));
  const link = (canonical && absolute(attr(canonical, "href"), base)) || base;
  const metaTag = startTags(html, "meta", 200).find((t) => /\s(name|property)\s*=\s*["'](description|og:description)["']/i.test(t));
  const desc = metaTag ? textOf(attr(metaTag, "content")) : "";
  const timeTag = startTags(html, "time", 50).find((t) => /\sdatetime\s*=/i.test(t));
  const date = timeTag ? isoDate(attr(timeTag, "datetime")) : "";
  const scope = firstTag(html, ["article", "main"]) || firstTag(html, ["body"]) || html;
  const items: DocItem[] = [];
  if (desc) items.push({ title, link, date, text: desc });
  for (const t of blocks(scope, MAX_BLOCKS)) items.push({ title, link, date, text: t });
  return { kind: "html", title, items };
}

export function parseDoc(body: string, url: string, contentType = ""): ParsedDoc {
  const cut = body.length > MAX_PARSE ? body.slice(0, MAX_PARSE) : body;
  const kind = sniffKind(cut, contentType);
  if (kind === "rss") return parseRss(cut, url);
  if (kind === "atom") return parseAtom(cut, url);
  return parseHtml(cut, url);
}
