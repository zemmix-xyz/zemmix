import { ACTION, REQUEST_BITS, ACTION_BITS, type StatusName } from "./bits";
import { receiptIdOf, splitFee } from "./receipt";

/*
 * Practice desk: the same state machine as ZemmixTaskDesk, run in the browser on play money (no wallet, no chain), so the
 * whole flow can be tried before anyone pays. Same reason bits, same windows, same fee split, same receipt id. A practice
 * clock (now + offset) lets a visitor jump past a deadline. practice.test.ts runs it against the contract's rules.
 */

export const PRACTICE_TOKEN = "0x00000000000000000000000000000000000050d0";
export const PRACTICE_CREATOR = "0x00000000000000000000000000000000000c0ffe";
export const PRACTICE_CUSTOMER = "0x000000000000000000000000000000000000cafe";
export const PRACTICE_FEE_RECIPIENT = "0x0000000000000000000000000000000000007ea5";

export type PListing = {
  id: number;
  creator: string;
  price: bigint;
  deliverWindow: number;
  reviewWindow: number;
  maxOpen: number;
  open: number;
  paused: boolean;
  version: number;
  specHash: string;
  paid: number;
  settled: number;
  refunded: number;
  rejected: number;
};

export type PRequest = {
  id: number;
  listingId: number;
  customer: string;
  creator: string;
  amount: bigint;
  feeBps: number;
  listingVersion: number;
  reviewWindow: number;
  inputHash: string;
  resultHash: string;
  paidAt: number;
  deliverBy: number;
  reviewBy: number;
  closedAt: number;
  status: StatusName;
  receipt: string;
  outcome: number;
  fee: bigint;
  net: bigint;
};

export type PDesk = {
  feeBps: number;
  listings: PListing[];
  requests: PRequest[];
  credit: Record<string, bigint>;
  balance: Record<string, bigint>;
  log: { at: number; text: string }[];
};

const ZERO = `0x${"0".repeat(64)}`;
const bit = (table: typeof REQUEST_BITS, key: string) => 1n << BigInt(table.find((b) => b.key === key)!.bit);

export function newDesk(feeBps = 100): PDesk {
  return { feeBps, listings: [], requests: [], credit: {}, balance: { [PRACTICE_CUSTOMER]: 100_000_000n }, log: [] };
}

export function createListing(d: PDesk, creator: string, l: { price: bigint; deliverWindow: number; reviewWindow: number; maxOpen: number; specHash: string }, now: number): number {
  const id = d.listings.length + 1;
  d.listings.push({ id, creator, ...l, open: 0, paused: false, version: 1, paid: 0, settled: 0, refunded: 0, rejected: 0 });
  d.log.push({ at: now, text: `Listing #${id} created` });
  return id;
}

export function checkRequest(d: PDesk, listingId: number, customer: string, inputHash: string, maxAmount: bigint, version: number): bigint {
  let b = 0n;
  if (!inputHash || inputHash === ZERO) b |= bit(REQUEST_BITS, "R_EMPTY_INPUT");
  const l = d.listings[listingId - 1];
  if (!l) return b | bit(REQUEST_BITS, "R_UNKNOWN_LISTING");
  if (l.paused) b |= bit(REQUEST_BITS, "R_PAUSED");
  if (l.price > maxAmount) b |= bit(REQUEST_BITS, "R_PRICE_ABOVE_MAX");
  if (l.version !== version) b |= bit(REQUEST_BITS, "R_VERSION_CHANGED");
  if (l.open >= l.maxOpen) b |= bit(REQUEST_BITS, "R_LISTING_FULL");
  if (customer === l.creator) b |= bit(REQUEST_BITS, "R_SELF_PURCHASE");
  if ((d.balance[customer] ?? 0n) < l.price) b |= bit(REQUEST_BITS, "R_BALANCE_LOW");
  return b;
}

export function pay(d: PDesk, listingId: number, customer: string, inputHash: string, maxAmount: bigint, version: number, now: number): { ok: true; id: number } | { ok: false; bits: bigint } {
  const bits = checkRequest(d, listingId, customer, inputHash, maxAmount, version);
  if (bits !== 0n) return { ok: false, bits };
  const l = d.listings[listingId - 1];
  const id = d.requests.length + 1;
  d.balance[customer] = (d.balance[customer] ?? 0n) - l.price;
  d.requests.push({
    id,
    listingId,
    customer,
    creator: l.creator,
    amount: l.price,
    feeBps: d.feeBps,
    listingVersion: l.version,
    reviewWindow: l.reviewWindow,
    inputHash,
    resultHash: ZERO,
    paidAt: now,
    deliverBy: now + l.deliverWindow,
    reviewBy: 0,
    closedAt: 0,
    status: "Paid",
    receipt: ZERO,
    outcome: 0,
    fee: 0n,
    net: 0n,
  });
  l.open += 1;
  l.paid += 1;
  d.log.push({ at: now, text: `Request #${id} paid into escrow` });
  return { ok: true, id };
}

const abit = (key: string) => 1n << BigInt(ACTION_BITS.find((b) => b.key === key)!.bit);

export function checkAction(d: PDesk, id: number, actor: string, action: number, resultHash: string, now: number): bigint {
  const r = d.requests[id - 1];
  if (!r) return abit("A_UNKNOWN_REQUEST");
  let b = 0n;
  if (action === ACTION.deliver) {
    if (r.status !== "Paid") b |= abit("A_WRONG_STATUS");
    if (actor !== r.creator) b |= abit("A_NOT_CREATOR");
    if (now > r.deliverBy) b |= abit("A_TOO_LATE");
    if (!resultHash || resultHash === ZERO) b |= abit("A_EMPTY_RESULT");
  } else if (action === ACTION.decline) {
    if (r.status !== "Paid") b |= abit("A_WRONG_STATUS");
    if (actor !== r.creator) b |= abit("A_NOT_CREATOR");
  } else if (action === ACTION.accept) {
    if (r.status !== "Delivered") b |= abit("A_WRONG_STATUS");
    if (actor !== r.customer) b |= abit("A_NOT_CUSTOMER");
  } else if (action === ACTION.reject) {
    if (r.status !== "Delivered") b |= abit("A_WRONG_STATUS");
    if (actor !== r.customer) b |= abit("A_NOT_CUSTOMER");
    if (r.status === "Delivered" && now > r.reviewBy) b |= abit("A_TOO_LATE");
  } else if (action === ACTION.release) {
    if (r.status !== "Delivered") b |= abit("A_WRONG_STATUS");
    else if (now <= r.reviewBy) b |= abit("A_TOO_EARLY");
  } else if (action === ACTION.refundLate) {
    if (r.status !== "Paid") b |= abit("A_WRONG_STATUS");
    else if (now <= r.deliverBy) b |= abit("A_TOO_EARLY");
  } else b |= abit("A_UNKNOWN_ACTION");
  return b;
}

function close(d: PDesk, r: PRequest, status: StatusName, outcome: number, now: number, settle: boolean) {
  const l = d.listings[r.listingId - 1];
  r.status = status;
  r.closedAt = now;
  r.outcome = outcome;
  l.open -= 1;
  if (settle) {
    const { fee, net } = splitFee(r.amount, r.feeBps);
    r.fee = fee;
    r.net = net;
    l.settled += 1;
    d.credit[r.creator] = (d.credit[r.creator] ?? 0n) + net;
    if (fee > 0n) d.credit[PRACTICE_FEE_RECIPIENT] = (d.credit[PRACTICE_FEE_RECIPIENT] ?? 0n) + fee;
  } else {
    l.refunded += 1;
    d.credit[r.customer] = (d.credit[r.customer] ?? 0n) + r.amount;
  }
  r.receipt = receiptIdOf({
    requestId: BigInt(r.id),
    listingId: BigInt(r.listingId),
    customer: r.customer,
    creator: r.creator,
    token: PRACTICE_TOKEN,
    gross: r.amount,
    fee: r.fee,
    net: r.net,
    inputHash: r.inputHash,
    resultHash: r.resultHash,
    outcome,
  });
}

/** Applies one action; returns the refusal bits (0n = done). */
export function act(d: PDesk, id: number, actor: string, action: number, now: number, resultHash = ZERO): bigint {
  const bits = checkAction(d, id, actor, action, resultHash, now);
  if (bits !== 0n) return bits;
  const r = d.requests[id - 1];
  if (action === ACTION.deliver) {
    r.status = "Delivered";
    r.resultHash = resultHash;
    r.reviewBy = now + r.reviewWindow;
    d.log.push({ at: now, text: `Request #${id} delivered` });
  } else if (action === ACTION.decline) {
    close(d, r, "Declined", 3, now, false);
    d.log.push({ at: now, text: `Request #${id} declined, refunded` });
  } else if (action === ACTION.accept) {
    close(d, r, "Accepted", 1, now, true);
    d.log.push({ at: now, text: `Request #${id} accepted, payment released` });
  } else if (action === ACTION.reject) {
    d.listings[r.listingId - 1].rejected += 1;
    close(d, r, "Rejected", 4, now, false);
    d.log.push({ at: now, text: `Request #${id} rejected, refunded` });
  } else if (action === ACTION.release) {
    close(d, r, "Released", 2, now, true);
    d.log.push({ at: now, text: `Request #${id} released after the review window` });
  } else if (action === ACTION.refundLate) {
    close(d, r, "Refunded", 5, now, false);
    d.log.push({ at: now, text: `Request #${id} not delivered in time, refunded` });
  }
  return 0n;
}

export function withdraw(d: PDesk, who: string): bigint {
  const v = d.credit[who] ?? 0n;
  d.credit[who] = 0n;
  d.balance[who] = (d.balance[who] ?? 0n) + v;
  return v;
}

/* JSON round trip for localStorage (bigints as strings). */
export function saveDesk(d: PDesk): string {
  return JSON.stringify(d, (_, v) => (typeof v === "bigint" ? `${v}n` : v));
}
export function loadDesk(text: string | null): PDesk | null {
  if (!text) return null;
  try {
    return JSON.parse(text, (_, v) => (typeof v === "string" && /^-?\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v)) as PDesk;
  } catch {
    return null;
  }
}
