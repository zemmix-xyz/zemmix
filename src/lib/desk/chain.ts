"use client";

import { encodeFunctionData } from "viem";
import { CONTRACTS } from "@/config/contracts";
import { USDG } from "@/config/dex";
import { DESK_ABI, ERC20_WRITE_ABI, ERC20_ABI } from "@/lib/abi";
import { read } from "@/lib/client";

/* Encoders and reads for ZemmixTaskDesk from the browser. Writes go through the visitor's own wallet (WalletProvider). */

export const desk = () => CONTRACTS.desk as `0x${string}`;

export const enc = {
  createListing: (a: { token: string; price: bigint; deliverWindow: number; reviewWindow: number; maxOpen: number; specHash: string }) =>
    encodeFunctionData({ abi: DESK_ABI, functionName: "createListing", args: [{ token: a.token, price: a.price, deliverWindow: a.deliverWindow, reviewWindow: a.reviewWindow, maxOpen: a.maxOpen, specHash: a.specHash }] }),
  setPaused: (id: number, paused: boolean) => encodeFunctionData({ abi: DESK_ABI, functionName: "setPaused", args: [BigInt(id), paused] }),
  requestTask: (listingId: number, inputHash: string, maxAmount: bigint, version: number) =>
    encodeFunctionData({ abi: DESK_ABI, functionName: "requestTask", args: [BigInt(listingId), inputHash, maxAmount, version] }),
  deliver: (id: number, resultHash: string) => encodeFunctionData({ abi: DESK_ABI, functionName: "deliver", args: [BigInt(id), resultHash] }),
  decline: (id: number, note: string) => encodeFunctionData({ abi: DESK_ABI, functionName: "decline", args: [BigInt(id), note] }),
  accept: (id: number) => encodeFunctionData({ abi: DESK_ABI, functionName: "accept", args: [BigInt(id)] }),
  reject: (id: number, note: string) => encodeFunctionData({ abi: DESK_ABI, functionName: "reject", args: [BigInt(id), note] }),
  release: (id: number) => encodeFunctionData({ abi: DESK_ABI, functionName: "release", args: [BigInt(id)] }),
  refundLate: (id: number) => encodeFunctionData({ abi: DESK_ABI, functionName: "refundLate", args: [BigInt(id)] }),
  withdraw: (token: string, to: string) => encodeFunctionData({ abi: DESK_ABI, functionName: "withdraw", args: [token, to] }),
  approve: (spender: string, amount: bigint) => encodeFunctionData({ abi: ERC20_WRITE_ABI, functionName: "approve", args: [spender as `0x${string}`, amount] }),
};

export const checkRequest = (listingId: number, customer: string, inputHash: string, maxAmount: bigint, version: number) =>
  read<bigint>({ to: desk(), abi: DESK_ABI, fn: "checkRequest", args: [BigInt(listingId), customer, inputHash, maxAmount, version] });

export const checkAction = (id: number, actor: string, action: number, resultHash: string) =>
  read<bigint>({ to: desk(), abi: DESK_ABI, fn: "checkAction", args: [BigInt(id), actor, action, resultHash] });

export const creditOf = (token: string, who: string) => read<bigint>({ to: desk(), abi: DESK_ABI, fn: "credit", args: [token, who] });

export const allowanceOf = (owner: string) => read<bigint>({ to: USDG.address, abi: ERC20_WRITE_ABI, fn: "allowance", args: [owner, desk()] });
export const usdgBalance = (owner: string) => read<bigint>({ to: USDG.address, abi: ERC20_ABI, fn: "balanceOf", args: [owner] });

/** A 32-byte note from short text (decline / reject reasons), right-padded like Solidity's bytes32("text"). */
export function noteBytes(text: string): `0x${string}` {
  const bytes = new TextEncoder().encode(text.slice(0, 31));
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return `0x${hex.padEnd(64, "0")}`;
}

export function noteText(hex: string): string {
  const clean = hex.replace(/^0x/, "").replace(/(00)+$/, "");
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
  try {
    return new TextDecoder().decode(new Uint8Array(out));
  } catch {
    return "";
  }
}
