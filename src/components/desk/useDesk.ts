"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { USDG } from "@/config/dex";
import { deskLive } from "@/config/contracts";
import { useWallet } from "@/components/wallet/WalletProvider";
import { usePractice, EXAMPLE_SPEC } from "@/lib/desk/usePractice";
import { act as pAct, pay as pPay, createListing as pCreate, withdraw as pWithdraw, checkAction as pCheckAction, PRACTICE_CREATOR, PRACTICE_CUSTOMER, PRACTICE_FEE_RECIPIENT, PRACTICE_TOKEN } from "@/lib/desk/practice";
import { ACTION, ACTION_BITS, LISTING_BITS, REQUEST_BITS, namesOf, type StatusName } from "@/lib/desk/bits";
import { enc, checkAction, checkRequest, creditOf, desk, allowanceOf, noteBytes } from "@/lib/desk/chain";
import { explain, simulate, waitForReceipt, rpcCall } from "@/lib/client";
import { storageKey } from "@/config/storage";
import type { ListingSpec } from "@/lib/summarise/service";

/*
 * One interface over two desks: the practice desk (play money, this browser, practice clock) and ZemmixTaskDesk on chain
 * (the visitor's wallet signs every step; nothing is signed for them). Pages render ListingView / RequestView and call the
 * same actions in either mode.
 */

export type Mode = "practice" | "chain";

export type ListingView = {
  id: number;
  creator: string;
  token: string;
  price: bigint;
  deliverWindow: number;
  reviewWindow: number;
  maxOpen: number;
  open: number;
  paused: boolean;
  version: number;
  specHash: string;
  spec: ListingSpec | null;
  paid: number;
  settled: number;
  refunded: number;
  rejected: number;
};

export type RequestView = {
  id: number;
  listingId: number;
  status: StatusName;
  customer: string;
  creator: string;
  amount: bigint;
  feeBps: number;
  paidAt: number;
  deliverBy: number;
  reviewBy: number;
  closedAt: number;
  inputHash: string;
  resultHash: string;
  receipt: string;
};

export type TxRecord = { hash: string; label: string; gasUsed: string; gasPrice: string; at: number; ok: boolean };

const TXLOG = storageKey("chain", "txlog");

function readTxLog(): TxRecord[] {
  try {
    return JSON.parse(localStorage.getItem(TXLOG) ?? "[]") as TxRecord[];
  } catch {
    return [];
  }
}

type ChainListing = Omit<ListingView, "price"> & { price: string };
type ChainRequest = Omit<RequestView, "amount"> & { amount: string };

export function useDesk(mode: Mode, role: "customer" | "creator" = "customer") {
  const practice = usePractice();
  const wallet = useWallet();
  const [chainListings, setChainListings] = useState<ListingView[]>([]);
  const [chainRequests, setChainRequests] = useState<RequestView[]>([]);
  const [chainFee, setChainFee] = useState<number | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [credit, setCredit] = useState<bigint>(0n);
  const [tick, setTick] = useState(0);
  /** Chain clock minus this browser's clock (deadlines are judged by block time, not by the visitor's clock). */
  const [skew, setSkew] = useState(0);
  const [txlog, setTxlog] = useState<TxRecord[]>(() => readTxLog());

  const me = mode === "practice" ? (role === "creator" ? PRACTICE_CREATOR : PRACTICE_CUSTOMER) : wallet.address ?? "";

  // ----- chain reads -----
  useEffect(() => {
    if (mode !== "chain" || !deskLive()) return;
    let dead = false;
    const key = `${role}|${wallet.address ?? ""}|${tick}`;
    (async () => {
      try {
        const head = await rpcCall<{ timestamp: string } | null>("eth_getBlockByNumber", ["latest", false]).catch(() => null);
        if (!dead && head?.timestamp) setSkew(Number(BigInt(head.timestamp)) - Math.floor(Date.now() / 1000));
        const l = await fetch("/api/listings", { cache: "no-store" }).then((r) => r.json());
        if (dead) return;
        if (l?.listings) setChainListings((l.listings as ChainListing[]).map((x) => ({ ...x, price: BigInt(x.price) })));
        if (typeof l?.feeBps === "number") setChainFee(l.feeBps);
        if (wallet.address) {
          const q = role === "creator" ? `creator=${wallet.address}` : `customer=${wallet.address}`;
          const a = await fetch(`/api/activity?${q}`, { cache: "no-store" }).then((r) => r.json());
          if (dead) return;
          const reqs = (a?.requests ?? []) as ChainRequest[];
          setChainRequests(reqs.map((x) => ({ ...x, amount: BigInt(x.amount) })));
          if (role === "creator" && a?.listings) setChainListings((cur) => {
            const mine = (a.listings as ChainListing[]).map((x) => ({ ...x, price: BigInt(x.price) }));
            const ids = new Set(mine.map((m) => m.id));
            return [...mine, ...cur.filter((c) => !ids.has(c.id))];
          });
          setCredit(await creditOf(USDG.address, wallet.address).catch(() => 0n));
        } else setChainRequests([]);
        setError(null);
      } catch {
        if (!dead) setError("The desk could not be read just now. Try again in a minute.");
      } finally {
        if (!dead) setLoadedFor(key);
      }
    })();
    return () => {
      dead = true;
    };
  }, [mode, role, wallet.address, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const loading = mode === "chain" && deskLive() && loadedFor !== `${role}|${wallet.address ?? ""}|${tick}`;

  // ----- normalised views -----
  const listings: ListingView[] = useMemo(() => {
    if (mode === "chain") return chainListings;
    const d = practice.desk;
    if (!d) return [];
    return d.listings.map((l) => ({
      ...l,
      token: PRACTICE_TOKEN,
      spec: l.id === 1 ? (EXAMPLE_SPEC as ListingSpec) : (safeSpec(practice.files[l.specHash.toLowerCase()]) ?? null),
    }));
  }, [mode, chainListings, practice.desk, practice.files]);

  const requests: RequestView[] = useMemo(() => {
    if (mode === "chain") return chainRequests;
    const d = practice.desk;
    if (!d) return [];
    return [...d.requests].reverse().map((r) => ({ ...r }));
  }, [mode, chainRequests, practice.desk]);

  const feeBps = mode === "chain" ? chainFee : (practice.desk?.feeBps ?? 100);
  const practiceCredit = mode === "practice" && practice.desk ? (practice.desk.credit[me] ?? 0n) : 0n;
  const practiceBalance = mode === "practice" && practice.desk ? (practice.desk.balance[me] ?? 0n) : 0n;

  // ----- chain tx helper -----
  const send = useCallback(
    async (label: string, to: string, data: string) => {
      if (!wallet.address) throw new Error("Connect a wallet first.");
      if (!wallet.onChain) throw new Error("Switch the wallet to Robinhood Chain first.");
      await simulate(wallet.address, to, data);
      const hash = await wallet.sendTransaction({ to, data });
      const r = await waitForReceipt(hash);
      const rc = await rpcCall<{ gasUsed: string; effectiveGasPrice: string } | null>("eth_getTransactionReceipt", [hash]).catch(() => null);
      const rec: TxRecord = { hash, label, gasUsed: rc ? BigInt(rc.gasUsed).toString() : "0", gasPrice: rc?.effectiveGasPrice ? BigInt(rc.effectiveGasPrice).toString() : "0", at: Math.floor(Date.now() / 1000), ok: r.ok };
      setTxlog((cur) => {
        const next = [rec, ...cur].slice(0, 200);
        try {
          localStorage.setItem(TXLOG, JSON.stringify(next));
        } catch {}
        return next;
      });
      if (!r.ok) throw new Error("The transaction reverted on chain.");
      return hash;
    },
    [wallet],
  );

  const run = useCallback(
    async <T,>(label: string, fn: () => Promise<T>): Promise<T | null> => {
      setBusy(label);
      setError(null);
      try {
        const out = await fn();
        refresh();
        return out;
      } catch (e) {
        setError(explain(e));
        return null;
      } finally {
        setBusy(null);
      }
    },
    [refresh],
  );

  // ----- actions (same signatures in both modes) -----
  const createListing = useCallback(
    (a: { price: bigint; deliverWindow: number; reviewWindow: number; maxOpen: number; specHash: string; specText: string }) =>
      run("Publishing the listing", async () => {
        if (mode === "practice") {
          practice.keepFile(a.specHash, a.specText);
          return practice.mutate((d) => pCreate(d, PRACTICE_CREATOR, a, practice.now()));
        }
        await send("createListing", desk(), enc.createListing({ token: USDG.address, ...a }));
        return 0;
      }),
    [mode, practice, run, send],
  );

  const pay = useCallback(
    (l: ListingView, inputHash: string) =>
      run("Paying for the task", async () => {
        if (mode === "practice") {
          const out = practice.mutate((d) => pPay(d, l.id, PRACTICE_CUSTOMER, inputHash, l.price, l.version, practice.now()));
          if (out && !out.ok) throw new Error(`Refused: ${namesOf(out.bits, REQUEST_BITS).map((b) => b.label).join(", ")}.`);
          return out && out.ok ? out.id : null;
        }
        if (!wallet.address) throw new Error("Connect a wallet first.");
        const allowance = await allowanceOf(wallet.address).catch(() => 0n);
        if (allowance < l.price) await send("approve USDG", USDG.address, enc.approve(desk(), l.price));
        const bits = await checkRequest(l.id, wallet.address, inputHash, l.price, l.version);
        if (bits !== 0n) throw new Error(`Refused before signing: ${namesOf(bits, REQUEST_BITS).map((b) => b.label).join(", ")}.`);
        await send("requestTask", desk(), enc.requestTask(l.id, inputHash, l.price, l.version));
        return 0;
      }),
    [mode, practice, run, send, wallet.address],
  );

  const act = useCallback(
    (id: number, action: number, resultHash = `0x${"0".repeat(64)}`, note = "") =>
      run("Sending", async () => {
        const name = Object.entries(ACTION).find(([, v]) => v === action)?.[0] ?? "action";
        if (mode === "practice") {
          const actor = action === ACTION.deliver || action === ACTION.decline ? PRACTICE_CREATOR : PRACTICE_CUSTOMER;
          const bits = practice.mutate((d) => pAct(d, id, actor, action, practice.now(), resultHash));
          if (bits && bits !== 0n) throw new Error(`Refused: ${namesOf(bits, ACTION_BITS).map((b) => b.label).join(", ")}.`);
          return true;
        }
        if (!wallet.address) throw new Error("Connect a wallet first.");
        const bits = await checkAction(id, wallet.address, action, resultHash);
        if (bits !== 0n) throw new Error(`Refused before signing: ${namesOf(bits, ACTION_BITS).map((b) => b.label).join(", ")}.`);
        const data =
          action === ACTION.deliver
            ? enc.deliver(id, resultHash)
            : action === ACTION.decline
              ? enc.decline(id, noteBytes(note))
              : action === ACTION.accept
                ? enc.accept(id)
                : action === ACTION.reject
                  ? enc.reject(id, noteBytes(note))
                  : action === ACTION.release
                    ? enc.release(id)
                    : enc.refundLate(id);
        await send(name, desk(), data);
        return true;
      }),
    [mode, practice, run, send, wallet.address],
  );

  /** Reason bits for an action now, without sending (practice: same rules locally). */
  const preview = useCallback(
    async (id: number, action: number, resultHash = `0x${"0".repeat(64)}`): Promise<bigint> => {
      if (mode === "practice") {
        if (!practice.desk) return 0n;
        const actor = action === ACTION.deliver || action === ACTION.decline ? PRACTICE_CREATOR : PRACTICE_CUSTOMER;
        return pCheckAction(practice.desk, id, actor, action, resultHash, practice.now());
      }
      if (!wallet.address) return 0n;
      return checkAction(id, wallet.address, action, resultHash).catch(() => 0n);
    },
    [mode, practice, wallet.address],
  );

  const withdraw = useCallback(
    () =>
      run("Withdrawing", async () => {
        if (mode === "practice") {
          practice.mutate((d) => pWithdraw(d, me));
          return true;
        }
        if (!wallet.address) throw new Error("Connect a wallet first.");
        await send("withdraw", desk(), enc.withdraw(USDG.address, wallet.address));
        return true;
      }),
    [mode, practice, run, send, wallet.address, me],
  );

  return {
    mode,
    me,
    live: mode === "practice" || deskLive(),
    listings,
    requests: mode === "practice" ? requests.filter((r) => (role === "creator" ? r.creator === PRACTICE_CREATOR : r.customer === PRACTICE_CUSTOMER)) : requests,
    feeBps,
    credit: mode === "practice" ? practiceCredit : credit,
    feeCredit: mode === "practice" && practice.desk ? (practice.desk.credit[PRACTICE_FEE_RECIPIENT] ?? 0n) : null,
    balance: practiceBalance,
    loading,
    error,
    setError,
    busy,
    refresh,
    createListing,
    pay,
    act,
    preview,
    withdraw,
    txlog,
    practice,
    now: mode === "practice" ? practice.now : () => Math.floor(Date.now() / 1000) + skew,
    listingBits: LISTING_BITS,
  };
}

function safeSpec(text: string | undefined): ListingSpec | null {
  if (!text) return null;
  try {
    const s = JSON.parse(text) as ListingSpec;
    return s.kind === "spec" ? s : null;
  } catch {
    return null;
  }
}
