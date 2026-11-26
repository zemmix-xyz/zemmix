import { test } from "node:test";
import assert from "node:assert/strict";
import { receiptIdOf, splitFee } from "./receipt";

test("receipt id matches the value computed with cast abi-encode + keccak (contract layout)", () => {
  const id = receiptIdOf({
    requestId: 7n,
    listingId: 3n,
    customer: "0x000000000000000000000000000000000000CAFE",
    creator: "0x0000000000000000000000000000000000C0FFEE",
    token: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168",
    gross: 2_500_000n,
    fee: 25_000n,
    net: 2_475_000n,
    inputHash: `0x${"11".repeat(32)}`,
    resultHash: `0x${"22".repeat(32)}`,
    outcome: 1,
  });
  assert.equal(id, "0xa17252eebd21587df1ec51fa7a9bab98da781bac315aa71a9197e5bc58327129");
});

test("fee split rounds the fee down and never loses a unit", () => {
  assert.deepEqual(splitFee(2_500_000n, 100), { fee: 25_000n, net: 2_475_000n });
  assert.deepEqual(splitFee(99n, 100), { fee: 0n, net: 99n });
  for (const g of [0n, 1n, 12345n, 10n ** 24n]) for (const b of [0, 1, 250, 500]) {
    const s = splitFee(g, b);
    assert.equal(s.fee + s.net, g);
  }
});
