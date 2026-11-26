import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtDuration, fmtUnits, toUnits } from "./money";

test("USDG amounts parse and print without float error", () => {
  assert.equal(toUnits("0.5"), 500_000n);
  assert.equal(toUnits("2.123456"), 2_123_456n);
  assert.equal(toUnits("1.1234567"), null);
  assert.equal(toUnits("-1"), null);
  assert.equal(toUnits("abc"), null);
  assert.equal(fmtUnits(500_000n), "0.50");
  assert.equal(fmtUnits(2_475_000n), "2.475");
  assert.equal(fmtUnits(1_234_000_000n), "1,234.00");
  assert.equal(fmtUnits(1n), "0.000001");
});

test("durations read naturally", () => {
  assert.equal(fmtDuration(86_400), "1 d");
  assert.equal(fmtDuration(93_600), "1 d 2 h");
  assert.equal(fmtDuration(300), "5 min");
  assert.equal(fmtDuration(3_660), "1 h 1 min");
});
