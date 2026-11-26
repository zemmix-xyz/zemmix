/*
 * Reason bits of ZemmixTaskDesk (contracts/src/ZemmixFeeMath.sol), with plain words. bits.test.ts reads the Solidity file and
 * fails when a value here drifts from the contract.
 */

export type BitWord = { bit: number; key: string; label: string; help: string };

export const REQUEST_BITS: BitWord[] = [
  { bit: 0, key: "R_UNKNOWN_LISTING", label: "No such listing", help: "There is no listing with this number on the desk." },
  { bit: 1, key: "R_PAUSED", label: "Listing paused", help: "The creator paused new requests." },
  { bit: 2, key: "R_PRICE_ABOVE_MAX", label: "Price above your limit", help: "The price is higher than the most you agreed to pay." },
  { bit: 3, key: "R_VERSION_CHANGED", label: "Listing changed", help: "The creator changed the listing since you read it. Read it again." },
  { bit: 4, key: "R_LISTING_FULL", label: "Listing full", help: "The creator has as many open tasks as the listing allows." },
  { bit: 5, key: "R_SELF_PURCHASE", label: "Own listing", help: "A creator cannot pay for their own listing." },
  { bit: 6, key: "R_ALLOWANCE_LOW", label: "Allowance too low", help: "Approve the desk for the task price first." },
  { bit: 7, key: "R_BALANCE_LOW", label: "Balance too low", help: "The wallet holds less than the task price." },
  { bit: 8, key: "R_EMPTY_INPUT", label: "No task input", help: "The request has no input hash." },
  { bit: 9, key: "R_ZERO_CUSTOMER", label: "No customer", help: "The customer address is empty." },
];

export const ACTION_BITS: BitWord[] = [
  { bit: 0, key: "A_UNKNOWN_REQUEST", label: "No such request", help: "There is no request with this number." },
  { bit: 1, key: "A_WRONG_STATUS", label: "Wrong step", help: "The request is not at the step this action needs." },
  { bit: 2, key: "A_NOT_CREATOR", label: "Creator only", help: "Only the listing's creator can do this." },
  { bit: 3, key: "A_NOT_CUSTOMER", label: "Customer only", help: "Only the customer who paid can do this." },
  { bit: 4, key: "A_TOO_LATE", label: "Too late", help: "The deadline for this action has passed." },
  { bit: 5, key: "A_TOO_EARLY", label: "Too early", help: "The window for this action has not ended yet." },
  { bit: 6, key: "A_EMPTY_RESULT", label: "No result hash", help: "A delivery needs the hash of the result." },
  { bit: 7, key: "A_UNKNOWN_ACTION", label: "Unknown action", help: "The action number is not one the desk knows." },
];

export const LISTING_BITS: BitWord[] = [
  { bit: 0, key: "L_BAD_PRICE", label: "Price out of range", help: "The price must be above zero and below the desk's ceiling." },
  { bit: 1, key: "L_BAD_DELIVER_WINDOW", label: "Delivery window out of range", help: "Between 5 minutes and 30 days." },
  { bit: 2, key: "L_BAD_REVIEW_WINDOW", label: "Review window out of range", help: "Between 1 hour and 14 days." },
  { bit: 3, key: "L_BAD_MAX_OPEN", label: "Capacity out of range", help: "Between 1 and 1,000 open tasks." },
  { bit: 4, key: "L_TOKEN_NO_CODE", label: "Payment token has no code", help: "The payment token address is not a contract." },
  { bit: 5, key: "L_EMPTY_SPEC", label: "No task description", help: "The listing needs the hash of its task description." },
  { bit: 6, key: "L_NOT_CREATOR", label: "Creator only", help: "Only the listing's creator can change it." },
  { bit: 7, key: "L_UNKNOWN_LISTING", label: "No such listing", help: "There is no listing with this number." },
];

export function namesOf(bits: bigint | number, table: BitWord[]): BitWord[] {
  const b = BigInt(bits);
  return table.filter((w) => (b >> BigInt(w.bit)) & 1n);
}

/** Action numbers of checkAction(...). */
export const ACTION = { deliver: 1, decline: 2, accept: 3, reject: 4, release: 5, refundLate: 6 } as const;

/** Request status numbers of the contract's Status enum. */
export const STATUS = ["None", "Paid", "Delivered", "Accepted", "Released", "Declined", "Rejected", "Refunded"] as const;
export type StatusName = (typeof STATUS)[number];

/** Receipt outcome numbers carried in TaskSettled / TaskRefunded. */
export const OUTCOME: Record<number, string> = { 1: "Accepted by the customer", 2: "Released after the review window", 3: "Declined by the creator (refunded)", 4: "Rejected by the customer (refunded)", 5: "Not delivered in time (refunded)" };
