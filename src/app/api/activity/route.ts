import { NextResponse } from "next/server";
import { isAddress } from "@/config/brand";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { deskLive, requestsOfCreator, requestsOfCustomer } from "@/lib/server/desk";
import { bad, fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* Requests of one wallet, read from the contract's own indexes: ?customer=0x… (what it paid for) or ?creator=0x… (its listings). */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "activity", 30, 900))) return tooMany();
  if (!deskLive()) return NextResponse.json({ deployed: false }, { headers: { "cache-control": "no-store" } });
  const u = new URL(request.url);
  const customer = u.searchParams.get("customer") ?? "";
  const creator = u.searchParams.get("creator") ?? "";
  if (!isAddress(customer) && !isAddress(creator)) return bad("Give ?customer=0x… or ?creator=0x….");
  try {
    if (isAddress(creator)) return ok({ deployed: true, readAt: Date.now(), ...(await requestsOfCreator(creator)) }, 5);
    return ok({ deployed: true, readAt: Date.now(), requests: await requestsOfCustomer(customer) }, 5);
  } catch (e) {
    return fail(e);
  }
}
