import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { deskLive, readReceipt } from "@/lib/server/desk";
import { bad, fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* One request's receipt: the request on chain, its events with transaction hashes, the receipt id recomputed, the stored result. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "receipt", 30, 900))) return tooMany();
  if (!deskLive()) return NextResponse.json({ deployed: false }, { headers: { "cache-control": "no-store" } });
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1 || id > 1e12) return bad("Give ?id=<request number>.");
  try {
    const r = await readReceipt(id);
    if (!r) return NextResponse.json({ error: "No request with this number." }, { status: 404, headers: { "cache-control": "no-store" } });
    return ok({ deployed: true, readAt: Date.now(), ...r }, 5);
  } catch (e) {
    return fail(e);
  }
}
