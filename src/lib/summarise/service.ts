import { extract, type Point } from "./extract";
import type { DocKind, ParsedDoc } from "./parse";

/*
 * The first Zemmix service: a project-news summariser. Input = up to five public pages or feeds of one project; output = short
 * points, each with the link it came from. This file holds the input rules and the result shape (pure, tested); the server route
 * fetches the pages (src/lib/summarise/fetch.ts) and calls buildResult.
 */

export const SERVICE_ID = "project-news-v1";
export const METHOD = "extractive-v1 (sentence scoring, no language model)";
export const MAX_SOURCES = 5;

export type TaskInput = {
  v: 1;
  kind: "input";
  service: typeof SERVICE_ID;
  /** Public https pages, RSS or Atom feeds of the project (1–5). */
  sources: string[];
  /** Number of points wanted (3–10). */
  points: number;
  /** Optional words the customer cares about (each boosts sentences that contain it). */
  focus: string[];
  /** Optional ISO date: older items are ignored when the source dates them. */
  since?: string;
};

export type SourceReport = {
  url: string;
  finalUrl: string;
  status: "ok" | "error";
  kind: DocKind | null;
  title: string;
  items: number;
  bytes: number;
  /** keccak256 of the bytes that were read, so a later reader can tell whether the page changed. */
  contentHash: string | null;
  error?: string;
};

export type TaskResult = {
  v: 1;
  kind: "result";
  service: typeof SERVICE_ID;
  method: string;
  inputHash: string;
  generatedAt: string;
  sources: SourceReport[];
  points: { text: string; url: string; title: string; date: string }[];
  limits: string;
};

export const RESULT_LIMITS =
  "Points are sentences copied from the sources, chosen by word frequency and recency; nothing is rewritten or checked for truth. A page that changes after the run gives a different result. Pages that need JavaScript to show their text return little or nothing.";

/** Validates and normalises a task input. Returns the clean input or the list of problems. */
export function cleanInput(raw: unknown): { ok: true; input: TaskInput } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const r = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(r.sources) ? r.sources : [];
  const sources: string[] = [];
  for (const s of list) {
    if (typeof s !== "string") continue;
    const t = s.trim();
    if (!t) continue;
    try {
      const u = new URL(t);
      if (u.protocol !== "https:") errors.push(`Only https links are read: ${t.slice(0, 80)}`);
      else if (u.username || u.password) errors.push(`Links with credentials are refused: ${u.host}`);
      else if (u.port && u.port !== "443") errors.push(`Only the standard https port is read: ${u.host}`);
      else {
        u.hash = "";
        if (!sources.includes(u.toString())) sources.push(u.toString());
      }
    } catch {
      errors.push(`Not a link: ${t.slice(0, 80)}`);
    }
  }
  if (sources.length === 0) errors.push("Add at least one public https page or feed.");
  if (sources.length > MAX_SOURCES) errors.push(`At most ${MAX_SOURCES} sources per task.`);
  const points = Number.isInteger(r.points) ? (r.points as number) : 5;
  if (points < 3 || points > 10) errors.push("Points must be between 3 and 10.");
  const focus = (Array.isArray(r.focus) ? r.focus : typeof r.focus === "string" ? r.focus.split(",") : [])
    .filter((f): f is string => typeof f === "string")
    .map((f) => f.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 8);
  let since: string | undefined;
  if (typeof r.since === "string" && r.since.trim()) {
    const t = Date.parse(r.since);
    if (!Number.isFinite(t)) errors.push("The date filter is not a date.");
    else since = new Date(t).toISOString().slice(0, 10);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, input: { v: 1, kind: "input", service: SERVICE_ID, sources, points, focus, ...(since ? { since } : {}) } };
}

/** Points per source: an even share of the points, at least two, so one loud source cannot fill the summary. */
export function perSourceCap(points: number, sources: number): number {
  return Math.max(2, Math.ceil(points / Math.max(1, sources)) + 1);
}

export function buildResult(input: TaskInput, inputHash: string, docs: (ParsedDoc | null)[], reports: SourceReport[], now: Date): TaskResult {
  const ok = docs.map((d) => d ?? { kind: "html" as const, title: "", items: [] });
  const pts: Point[] = extract(ok, { points: input.points, perSource: perSourceCap(input.points, input.sources.length), focus: input.focus, since: input.since });
  return {
    v: 1,
    kind: "result",
    service: SERVICE_ID,
    method: METHOD,
    inputHash,
    generatedAt: now.toISOString(),
    sources: reports,
    points: pts.map((p) => ({ text: p.text, url: p.url, title: p.title, date: p.date })),
    limits: RESULT_LIMITS,
  };
}

/** What a listing says about its task, stored by hash (the listing's specHash on chain). */
export type ListingSpec = {
  v: 1;
  kind: "spec";
  service: string;
  name: string;
  /** The task in the creator's words: what one task does and what it returns. */
  task: string;
  /** What the customer must provide. */
  inputHelp: string;
  /** One example input and the hash of the result it produced when the creator tested it. */
  sample: { input: TaskInput; resultHash: string; points: number } | null;
  /** The creator's own operating cost per task, in USD, for the revenue dashboard (stated by the creator). */
  costPerTask: number;
};

export function specOf(raw: Partial<ListingSpec>): { ok: true; spec: ListingSpec } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const name = String(raw.name ?? "").trim();
  const task = String(raw.task ?? "").trim();
  const inputHelp = String(raw.inputHelp ?? "").trim();
  if (name.length < 3 || name.length > 60) errors.push("Name: 3 to 60 characters.");
  if (task.length < 20 || task.length > 600) errors.push("Task: 20 to 600 characters.");
  if (inputHelp.length > 300) errors.push("Input help: at most 300 characters.");
  const cost = Number(raw.costPerTask ?? 0);
  if (!Number.isFinite(cost) || cost < 0 || cost > 1000) errors.push("Operating cost per task: 0 to 1,000 USD.");
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    spec: { v: 1, kind: "spec", service: raw.service ?? SERVICE_ID, name, task, inputHelp, sample: raw.sample ?? null, costPerTask: Math.round(cost * 100) / 100 },
  };
}
