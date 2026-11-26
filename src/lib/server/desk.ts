import "server-only";
import { decodeEventLog, encodeEventTopics, type Abi } from "viem";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { DESK_ABI } from "@/lib/abi";
import { STATUS } from "@/lib/desk/bits";
import { receiptIdOf } from "@/lib/desk/receipt";
import { headBlock, logReader, reads, type RawLog } from "@/lib/server/chainread";
import { getBlob } from "@/lib/server/blobs";
import { scanBack } from "@/lib/logscan";
import type { ListingSpec } from "@/lib/summarise/service";

/* Server reads of ZemmixTaskDesk: listings with their stored specs, requests by customer or creator, and one receipt. */

const D = () => CONTRACTS.desk as `0x${string}`;
const abi = DESK_ABI as Abi;

export type ListingRow = {
  id: number;
  creator: string;
  token: string;
  price: string;
  deliverWindow: number;
  reviewWindow: number;
  maxOpen: number;
  open: number;
  paused: boolean;
  version: number;
  createdAt: number;
  specHash: string;
  paid: number;
  settled: number;
  refunded: number;
  rejected: number;
  spec: ListingSpec | null;
};

export type RequestRow = {
  id: number;
  listingId: number;
  status: (typeof STATUS)[number];
  customer: string;
  creator: string;
  token: string;
  amount: string;
  feeBps: number;
  listingVersion: number;
  paidAt: number;
  deliverBy: number;
  reviewBy: number;
  closedAt: number;
  reviewWindow: number;
  inputHash: string;
  resultHash: string;
  receipt: string;
};

type RawListing = Record<string, unknown>;

function listingRow(id: number, l: RawListing): ListingRow {
  return {
    id,
    creator: String(l.creator),
    token: String(l.token),
    price: String(l.price),
    deliverWindow: Number(l.deliverWindow),
    reviewWindow: Number(l.reviewWindow),
    maxOpen: Number(l.maxOpen),
    open: Number(l.open),
    paused: Boolean(l.paused),
    version: Number(l.version),
    createdAt: Number(l.createdAt),
    specHash: String(l.specHash),
    paid: Number(l.paid),
    settled: Number(l.settled),
    refunded: Number(l.refunded),
    rejected: Number(l.rejected),
    spec: null,
  };
}

export function requestRow(id: number, r: Record<string, unknown>): RequestRow {
  return {
    id,
    listingId: Number(r.listingId),
    status: STATUS[Number(r.status)] ?? "None",
    customer: String(r.customer),
    creator: String(r.creator),
    token: String(r.token),
    amount: String(r.amount),
    feeBps: Number(r.feeBps),
    listingVersion: Number(r.listingVersion),
    paidAt: Number(r.paidAt),
    deliverBy: Number(r.deliverBy),
    reviewBy: Number(r.reviewBy),
    closedAt: Number(r.closedAt),
    reviewWindow: Number(r.reviewWindow),
    inputHash: String(r.inputHash),
    resultHash: String(r.resultHash),
    receipt: String(r.receipt),
  };
}

const ok = <T,>(a: { kind: string; value?: unknown }): T | null => (a.kind === "ok" ? (a.value as T) : null);

async function specFor(hash: string): Promise<ListingSpec | null> {
  const text = await getBlob(hash).catch(() => null);
  if (!text) return null;
  try {
    const s = JSON.parse(text) as ListingSpec;
    return s.kind === "spec" ? s : null;
  } catch {
    return null;
  }
}

/** Newest listings first (at most `limit`), each with its spec when the store still holds it. */
export async function readListings(limit = 60): Promise<{ count: number; listings: ListingRow[]; feeBps: number; feeRecipient: string }> {
  const [c, fb, fr] = await reads([
    { to: D(), abi, fn: "listingCount" },
    { to: D(), abi, fn: "FEE_BPS" },
    { to: D(), abi, fn: "FEE_RECIPIENT" },
  ]);
  const count = Number(ok<bigint>(c) ?? 0n);
  if (c.kind !== "ok") throw new Error("desk unreadable");
  const ids = Array.from({ length: Math.min(count, limit) }, (_, i) => count - i);
  const answers = ids.length ? await reads(ids.map((id) => ({ to: D(), abi, fn: "getListing", args: [BigInt(id)] }))) : [];
  const rows = answers.map((a, i) => (a.kind === "ok" ? listingRow(ids[i], a.value as RawListing) : null)).filter((x): x is ListingRow => x !== null);
  await Promise.all(rows.map(async (r) => (r.spec = await specFor(r.specHash))));
  return { count, listings: rows, feeBps: Number(ok<number>(fb) ?? 0), feeRecipient: String(ok<string>(fr) ?? "") };
}

export async function readRequests(ids: number[]): Promise<RequestRow[]> {
  if (ids.length === 0) return [];
  const answers = await reads(ids.map((id) => ({ to: D(), abi, fn: "getRequest", args: [BigInt(id)] })));
  return answers.map((a, i) => (a.kind === "ok" ? requestRow(ids[i], a.value as Record<string, unknown>) : null)).filter((x): x is RequestRow => x !== null && x.status !== "None");
}

const MAX_ROWS = 200;

/** Requests a customer paid for (newest 200). */
export async function requestsOfCustomer(customer: string): Promise<RequestRow[]> {
  const [n] = await reads([{ to: D(), abi, fn: "requestsOfCustomerCount", args: [customer] }]);
  const count = Number(ok<bigint>(n) ?? 0n);
  const offset = Math.max(0, count - MAX_ROWS);
  const [ids] = await reads([{ to: D(), abi, fn: "requestsOfCustomer", args: [customer, BigInt(offset), BigInt(MAX_ROWS)] }]);
  return readRequests(((ok<bigint[]>(ids) ?? []) as bigint[]).map(Number).reverse());
}

/** Listings of a creator and the requests on them (newest 200 per listing, at most 20 listings). */
export async function requestsOfCreator(creator: string): Promise<{ listings: ListingRow[]; requests: RequestRow[] }> {
  const [l] = await reads([{ to: D(), abi, fn: "listingsOf", args: [creator] }]);
  const lids = ((ok<bigint[]>(l) ?? []) as bigint[]).map(Number).slice(-20).reverse();
  if (lids.length === 0) return { listings: [], requests: [] };
  const la = await reads(lids.map((id) => ({ to: D(), abi, fn: "getListing", args: [BigInt(id)] })));
  const listings = la.map((a, i) => (a.kind === "ok" ? listingRow(lids[i], a.value as RawListing) : null)).filter((x): x is ListingRow => x !== null);
  await Promise.all(listings.map(async (r) => (r.spec = await specFor(r.specHash))));
  const counts = await reads(lids.map((id) => ({ to: D(), abi, fn: "requestsOfListingCount", args: [BigInt(id)] })));
  const pages = await reads(
    lids.map((id, i) => {
      const n = Number(ok<bigint>(counts[i]) ?? 0n);
      return { to: D(), abi, fn: "requestsOfListing", args: [BigInt(id), BigInt(Math.max(0, n - MAX_ROWS)), BigInt(MAX_ROWS)] };
    }),
  );
  const ids = pages.flatMap((p) => ((ok<bigint[]>(p) ?? []) as bigint[]).map(Number));
  const requests = await readRequests([...new Set(ids)].sort((a, b) => b - a));
  return { listings, requests };
}

const EVENTS = ["TaskPaid", "TaskDelivered", "TaskSettled", "TaskRefunded"] as const;

export type ReceiptView = {
  request: RequestRow;
  listing: ListingRow | null;
  events: { name: string; block: number; tx: string; args: Record<string, string> }[];
  /** The receipt id recomputed here from the request and its outcome event; null until the request is closed. */
  recomputed: string | null;
  matches: boolean | null;
  coverage: { fromBlock: number; toBlock: number; gaps: [number, number][] };
  result: { stored: boolean; text: string | null };
};

const str = (v: unknown) => (typeof v === "bigint" ? v.toString() : String(v));

export async function readReceipt(id: number): Promise<ReceiptView | null> {
  const [req] = await readRequests([id]);
  if (!req) return null;
  const [la] = await reads([{ to: D(), abi, fn: "getListing", args: [BigInt(req.listingId)] }]);
  const listing = la.kind === "ok" ? listingRow(req.listingId, la.value as RawListing) : null;
  const sigs = EVENTS.map((name) => encodeEventTopics({ abi, eventName: name } as never)[0] as string);
  const idTopic = `0x${BigInt(id).toString(16).padStart(64, "0")}`;
  const head = await headBlock();
  const from = Math.max(CONTRACTS.block || 0, req.paidAt ? 0 : 0);
  const scan = await scanBack<RawLog>(logReader({ address: D(), topics: [sigs, idTopic] }), from, head, { maxCalls: 12 });
  const events = scan.logs
    .map((l) => {
      try {
        const d = decodeEventLog({ abi, data: l.data as `0x${string}`, topics: l.topics as [`0x${string}`, ...`0x${string}`[]] }) as unknown as { eventName: string; args: Record<string, unknown> };
        return { name: d.eventName, block: Number(BigInt(l.blockNumber)), tx: l.transactionHash, args: Object.fromEntries(Object.entries(d.args).map(([k, v]) => [k, str(v)])) };
      } catch {
        return null;
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.block - b.block);
  const outcome = events.find((e) => e.name === "TaskSettled" || e.name === "TaskRefunded");
  let recomputed: string | null = null;
  if (outcome) {
    recomputed = receiptIdOf({
      requestId: BigInt(id),
      listingId: BigInt(req.listingId),
      customer: req.customer,
      creator: req.creator,
      token: req.token,
      gross: BigInt(req.amount),
      fee: BigInt(outcome.args.fee ?? "0"),
      net: BigInt(outcome.args.net ?? "0"),
      inputHash: req.inputHash,
      resultHash: req.resultHash,
      outcome: Number(outcome.args.outcome),
    });
  }
  const text = /^0x0{64}$/.test(req.resultHash) ? null : await getBlob(req.resultHash).catch(() => null);
  return {
    request: req,
    listing,
    events,
    recomputed,
    matches: recomputed ? recomputed.toLowerCase() === req.receipt.toLowerCase() : null,
    coverage: { fromBlock: scan.fromBlock, toBlock: scan.toBlock, gaps: scan.gaps },
    result: { stored: text !== null, text },
  };
}

export { deskLive };
