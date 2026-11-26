"use client";

import type { TaskInput, TaskResult } from "./service";

export type RunAnswer = { input: TaskInput; inputHash: string; result: TaskResult; resultHash: string };

/** Runs the summariser on the server (it fetches the pages); throws the server's words on refusal. */
export async function runSummary(input: { sources: string[]; points: number; focus: string[]; since?: string }): Promise<RunAnswer> {
  const res = await fetch("/api/summarise", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input }) });
  const body = (await res.json().catch(() => null)) as (RunAnswer & { error?: string }) | null;
  if (!res.ok || !body || body.error) throw new Error(body?.error ?? `The summariser answered ${res.status}.`);
  return body;
}

/** Stores an object by its hash (input, result or listing spec). Returns the hash the server computed. */
export async function storeBlob(data: unknown): Promise<{ hash: string; configured: boolean }> {
  const res = await fetch("/api/blobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data }) });
  const body = (await res.json().catch(() => null)) as { hash?: string; configured?: boolean; error?: string } | null;
  if (!res.ok || !body?.hash) throw new Error(body?.error ?? `The store answered ${res.status}.`);
  return { hash: body.hash, configured: Boolean(body.configured) };
}

export async function fetchBlob<T>(hash: string): Promise<T | null> {
  const res = await fetch(`/api/blobs/${hash}`);
  if (!res.ok) return null;
  return (await res.json().catch(() => null)) as T | null;
}
