import type { DocItem, ParsedDoc } from "./parse";

/*
 * Extractive summary, deterministic: the same documents give the same points. No language model is involved.
 *   1. Split every item's text into sentences (40–320 characters, not boilerplate).
 *   2. Score each sentence: the sum of its words' document frequency across ALL sources (words that several sources and items
 *      repeat are the news), divided by sqrt(length), plus a bonus for words of the item's title, multiplied when it contains the
 *      customer's focus words, scaled by recency (newer items first in a feed, or by date when dates exist).
 *   3. Pick the best sentences, at most `perSource` per source and one per item, skip near-repeats (Jaccard > 0.6),
 *      keep at most `points`. Every point keeps the link of the item it came from.
 * Ties break on source order, then item order, then sentence order, so the result never depends on sort stability.
 */

export type Point = { text: string; url: string; title: string; date: string; source: number; score: number };

export type ExtractOptions = { points: number; perSource: number; focus: string[]; since?: string };

const STOP = new Set(
  "a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its just more most new not of on one or our out over she so than that the their them then there these they this to up us was we were what when which who will with would you your about after all also any because before being both each few further here him just like may me might much must my no nor now off once only other own same should some such too under until very via while why yet use used using via per get got make made".split(
    " ",
  ),
);
const BOILER = /(cookie|subscribe|newsletter|sign up|all rights reserved|privacy policy|terms of service|javascript|click here|read more|follow us)/i;

export function words(s: string): string[] {
  return (s.toLowerCase().match(/[a-z0-9][a-z0-9'’\-]*[a-z0-9]|[a-z0-9]/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
}

/** Release-note noise that is not news: commit hashes, PR numbers, thank-you prefixes, "Patch Changes" headings. */
export function tidy(text: string): string {
  return text
    .replace(/\b(Patch|Minor|Major) Changes\b:?/g, " ")
    .replace(/\b[0-9a-f]{7,40}\b(?=\s)/g, " ")
    .replace(/(^|\s)#\d+\b/g, " ")
    .replace(/Thanks @[\w-]+!\s*-?\s*/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function sentences(text: string): string[] {
  const parts = tidy(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const s = p.length > 320 ? `${p.slice(0, 317).replace(/\s+\S*$/, "")}…` : p;
    if (s.length >= 40 && !BOILER.test(s) && /[a-z]/i.test(s)) out.push(s);
  }
  return out;
}

function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  const uni = A.size + B.size - inter;
  return uni === 0 ? 0 : inter / uni;
}

type Cand = { text: string; ws: string[]; item: DocItem; source: number; itemIdx: number; sentIdx: number; score: number };

export function extract(docs: ParsedDoc[], opt: ExtractOptions): Point[] {
  const since = opt.since ? Date.parse(opt.since) : NaN;
  const focus = new Set(opt.focus.flatMap((f) => words(f)));
  const cands: Cand[] = [];
  docs.forEach((d, source) => {
    d.items.slice(0, 40).forEach((item, itemIdx) => {
      if (Number.isFinite(since) && item.date && Date.parse(item.date) < since) return;
      const body = item.text || item.title;
      sentences(body).forEach((text, sentIdx) => cands.push({ text, ws: words(text), item, source, itemIdx, sentIdx, score: 0 }));
    });
  });
  if (cands.length === 0) return [];
  // Document frequency: in how many (source, item) units each word appears.
  const df = new Map<string, number>();
  const seen = new Set<string>();
  for (const c of cands) {
    const unit = `${c.source}:${c.itemIdx}`;
    for (const w of new Set(c.ws)) {
      const k = `${unit}|${w}`;
      if (seen.has(k)) continue;
      seen.add(k);
      df.set(w, (df.get(w) ?? 0) + 1);
    }
  }
  const dated = cands.filter((c) => c.item.date).map((c) => Date.parse(c.item.date));
  const newest = dated.length ? Math.max(...dated) : 0;
  for (const c of cands) {
    const titleWords = new Set(words(c.item.title));
    let s = 0;
    let hits = 0;
    for (const w of c.ws) {
      s += (df.get(w) ?? 1) - 1 + (titleWords.has(w) ? 0.6 : 0);
      if (focus.has(w)) hits++;
    }
    s = (s + 0.5) / Math.sqrt(Math.max(c.ws.length, 4));
    // Focus words multiply: a sentence about what the customer asked for outranks general news.
    if (hits > 0) s *= 2 + hits;
    // Recency: by date when known (half weight after 30 days), else by position in the source.
    const ageDays = c.item.date && newest ? (newest - Date.parse(c.item.date)) / 86_400_000 : c.itemIdx * 3;
    s *= 1 / (1 + Math.max(0, ageDays) / 30);
    // The lead sentence of an item carries its news.
    if (c.sentIdx === 0) s *= 1.25;
    c.score = Math.round(s * 1e6) / 1e6;
  }
  const ordered = [...cands].sort((a, b) => b.score - a.score || a.source - b.source || a.itemIdx - b.itemIdx || a.sentIdx - b.sentIdx);
  const picked: Cand[] = [];
  const perSource = new Map<number, number>();
  const usedItems = new Set<string>();
  for (const c of ordered) {
    if (picked.length >= opt.points) break;
    const unit = `${c.source}:${c.itemIdx}`;
    if (usedItems.has(unit)) continue;
    if ((perSource.get(c.source) ?? 0) >= opt.perSource) continue;
    if (picked.some((p) => jaccard(p.ws, c.ws) > 0.6)) continue;
    picked.push(c);
    usedItems.add(unit);
    perSource.set(c.source, (perSource.get(c.source) ?? 0) + 1);
  }
  // Present newest first when dated, else in source order.
  picked.sort((a, b) => (Date.parse(b.item.date) || 0) - (Date.parse(a.item.date) || 0) || a.source - b.source || a.itemIdx - b.itemIdx);
  return picked.map((c) => ({ text: c.text, url: c.item.link, title: c.item.title, date: c.item.date, source: c.source, score: c.score }));
}
