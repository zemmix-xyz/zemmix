import { encodeAbiParameters, keccak256 } from "viem";

/*
 * The receipt id of ZemmixTaskDesk, recomputed off chain (ZemmixFeeMath.parties + receiptId). A receipt shown anywhere can be
 * checked against the id the contract stored for the request. receipt.test.ts compares this with a value from the contract.
 */
export type ReceiptFacts = {
  requestId: bigint;
  listingId: bigint;
  customer: string;
  creator: string;
  token: string;
  gross: bigint;
  fee: bigint;
  net: bigint;
  inputHash: string;
  resultHash: string;
  outcome: number;
};

const lower = (a: string) => a.toLowerCase() as `0x${string}`;

export function receiptIdOf(f: ReceiptFacts): string {
  const parties = keccak256(
    encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }, { type: "address" }, { type: "address" }, { type: "address" }],
      [f.requestId, f.listingId, lower(f.customer), lower(f.creator), lower(f.token)],
    ),
  );
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes32" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes32" }, { type: "bytes32" }, { type: "uint8" }],
      [parties, f.gross, f.fee, f.net, f.inputHash as `0x${string}`, f.resultHash as `0x${string}`, f.outcome],
    ),
  );
}

/** fee + net split exactly as the contract does it (fee rounded down). */
export function splitFee(gross: bigint, feeBps: number): { fee: bigint; net: bigint } {
  const fee = (gross * BigInt(feeBps)) / 10_000n;
  return { fee, net: gross - fee };
}
