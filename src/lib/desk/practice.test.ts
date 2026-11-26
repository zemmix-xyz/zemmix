import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTION } from "./bits";
import { PRACTICE_CREATOR as C, PRACTICE_CUSTOMER as U, PRACTICE_FEE_RECIPIENT as F, act, createListing, loadDesk, newDesk, pay, saveDesk, withdraw } from "./practice";

const H = `0x${"ab".repeat(32)}`;
const R = `0x${"cd".repeat(32)}`;
const T0 = 1_800_000_000;

function setup() {
  const d = newDesk(100);
  const lid = createListing(d, C, { price: 2_500_000n, deliverWindow: 86_400, reviewWindow: 172_800, maxOpen: 2, specHash: H }, T0);
  return { d, lid };
}

test("pay, deliver, accept splits like the contract and writes a receipt id", () => {
  const { d, lid } = setup();
  const p = pay(d, lid, U, H, 2_500_000n, 1, T0);
  assert.ok(p.ok);
  if (!p.ok) return;
  assert.equal(act(d, p.id, C, ACTION.deliver, T0 + 10, R), 0n);
  assert.equal(act(d, p.id, U, ACTION.accept, T0 + 20), 0n);
  assert.equal(d.credit[C], 2_475_000n);
  assert.equal(d.credit[F], 25_000n);
  assert.match(d.requests[0].receipt, /^0x[0-9a-f]{64}$/);
  assert.equal(withdraw(d, C), 2_475_000n);
});

test("same refusals as the contract: price limit, version, full, own listing, deadlines, roles", () => {
  const { d, lid } = setup();
  const bad = pay(d, lid, U, H, 1n, 2, T0);
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.bits, (1n << 2n) | (1n << 3n));
  const own = pay(d, lid, C, H, 2_500_000n, 1, T0);
  assert.equal(own.ok, false);
  const a = pay(d, lid, U, H, 2_500_000n, 1, T0);
  pay(d, lid, U, H, 2_500_000n, 1, T0);
  const full = pay(d, lid, U, H, 2_500_000n, 1, T0);
  assert.equal(full.ok, false);
  if (!full.ok) assert.equal(full.bits & (1n << 4n), 1n << 4n);
  if (!a.ok) return;
  assert.equal(act(d, a.id, U, ACTION.deliver, T0, R), 1n << 2n); // customer cannot deliver
  assert.equal(act(d, a.id, C, ACTION.refundLate, T0 + 86_400), 1n << 5n); // on the deadline second: too early
  assert.equal(act(d, a.id, C, ACTION.deliver, T0 + 86_401, R), 1n << 4n); // too late
  assert.equal(act(d, a.id, C, ACTION.refundLate, T0 + 86_401), 0n);
  assert.equal(d.requests[0].status, "Refunded");
  assert.equal(d.credit[U], 2_500_000n);
});

test("reject inside the window refunds; release after it pays the creator", () => {
  const { d, lid } = setup();
  const a = pay(d, lid, U, H, 2_500_000n, 1, T0);
  const b = pay(d, lid, U, H, 2_500_000n, 1, T0);
  if (!a.ok || !b.ok) return assert.fail("paid");
  act(d, a.id, C, ACTION.deliver, T0 + 5, R);
  act(d, b.id, C, ACTION.deliver, T0 + 5, R);
  assert.equal(act(d, a.id, U, ACTION.reject, T0 + 100), 0n);
  assert.equal(d.listings[0].rejected, 1);
  assert.equal(act(d, b.id, U, ACTION.release, T0 + 100), 1n << 5n); // too early
  assert.equal(act(d, b.id, U, ACTION.release, T0 + 5 + 172_801), 0n);
  assert.equal(d.requests[1].status, "Released");
});

test("survives a localStorage round trip with bigints", () => {
  const { d } = setup();
  const back = loadDesk(saveDesk(d));
  assert.equal(back?.listings[0].price, 2_500_000n);
  assert.equal(loadDesk("{nope"), null);
});
