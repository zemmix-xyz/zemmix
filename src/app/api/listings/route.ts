import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { deskLive, readListings } from "@/lib/server/desk";
import { fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* Listings on ZemmixTaskDesk, newest first, each with its stored spec. {deployed:false} until the owner deploys the desk. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "listings", 30, 900))) return tooMany();
  if (!deskLive()) return NextResponse.json({ deployed: false, listings: [] }, { headers: { "cache-control": "public, s-maxage=60" } });
  try {
    return ok({ deployed: true, readAt: Date.now(), ...(await readListings()) });
  } catch (e) {
    return fail(e);
  }
}
