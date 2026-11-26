import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTION_BITS, LISTING_BITS, REQUEST_BITS, STATUS } from "./bits";

const SOL = readFileSync(new URL("../../../contracts/src/ZemmixFeeMath.sol", import.meta.url), "utf8");
const DESK = readFileSync(new URL("../../../contracts/src/ZemmixTaskDesk.sol", import.meta.url), "utf8");

test("every reason bit matches the Solidity constant", () => {
  const consts = new Map<string, number>();
  for (const m of SOL.matchAll(/uint256 internal constant (\w+) = 1 << (\d+);/g)) consts.set(m[1], Number(m[2]));
  const all = [...REQUEST_BITS, ...ACTION_BITS, ...LISTING_BITS];
  assert.equal(all.length, consts.size);
  for (const w of all) assert.equal(consts.get(w.key), w.bit, w.key);
});

test("status names follow the enum order", () => {
  const body = DESK.match(/enum Status \{([^}]+)\}/)?.[1] ?? "";
  assert.deepEqual(body.split(",").map((s) => s.trim()).filter(Boolean), [...STATUS]);
});
