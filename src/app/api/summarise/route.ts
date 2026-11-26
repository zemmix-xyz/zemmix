import { NextResponse } from "next/server";
import { allowPublic, badBody, readBody, tooLarge, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { fetchSource } from "@/lib/summarise/fetch";
import { hashJson } from "@/lib/summarise/canonical";
import { buildResult, cleanInput } from "@/lib/summarise/service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * Runs the project-news summariser once: POST {"input": {...}} -> {input, inputHash, result, resultHash}. Used by the studio's
 * test run, the practice desk and the creator's agent (examples/agent.mjs). Deterministic extraction, no language model.
 * Each run fetches up to five public pages, so it is limited to 6 runs a minute per IP.
 */
export async function POST(request: Request) {
  if (!(await allowPublic(getStore(), request, "summarise", 6, 120))) return tooMany();
  const body = await readBody<{ input?: unknown }>(request, 4096);
  if (!body.ok) return body.tooLarge ? tooLarge() : badBody();
  const clean = cleanInput(body.value.input);
  if (!clean.ok) return NextResponse.json({ error: clean.errors.join(" ") , errors: clean.errors }, { status: 400 });
  const input = clean.input;
  const inputHash = hashJson(input);
  const fetched = await Promise.all(input.sources.map((s) => fetchSource(s)));
  const result = buildResult(
    input,
    inputHash,
    fetched.map((f) => f.doc),
    fetched.map((f) => f.report),
    new Date(),
  );
  return NextResponse.json({ input, inputHash, result, resultHash: hashJson(result) }, { headers: { "cache-control": "no-store" } });
}
