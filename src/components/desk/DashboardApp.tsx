"use client";

import { useState } from "react";
import { fmtUnits } from "@/lib/desk/money";
import { splitFee } from "@/lib/desk/receipt";
import { useDesk, type Mode } from "@/components/desk/useDesk";
import { ChainGate, ModeSwitch, PracticeClock, RequestCard } from "@/components/desk/Parts";
import { Tag } from "@/components/site/Kicker";
import { useChain } from "@/components/site/useChain";
import { explorerTx, shortAddress } from "@/config/brand";

/*
 * Creator: revenue (net of fee) from settled tasks, refunds, open tasks, the creator's own operating cost per task (stated in
 * the listing spec) and the gas of transactions this browser sent, so the margin is shown with its parts. Customer: what was
 * paid, refunded and is still in escrow, with each request's receipt.
 */
export function DashboardApp() {
  const [mode, setMode] = useState<Mode>("practice");
  const [role, setRole] = useState<"creator" | "customer">("creator");
  const desk = useDesk(mode, role);
  const { data: chain } = useChain();
  const ethUsd = chain?.ethUsd?.price ?? null;

  const reqs = desk.requests;
  const settled = reqs.filter((r) => r.status === "Accepted" || r.status === "Released");
  const refunded = reqs.filter((r) => r.status === "Declined" || r.status === "Rejected" || r.status === "Refunded");
  const open = reqs.filter((r) => r.status === "Paid" || r.status === "Delivered");
  const sum = (list: typeof reqs, f: (r: (typeof reqs)[number]) => bigint) => list.reduce((a, r) => a + f(r), 0n);
  const net = sum(settled, (r) => splitFee(r.amount, r.feeBps).net);
  const fees = sum(settled, (r) => splitFee(r.amount, r.feeBps).fee);
  const gross = sum(settled, (r) => r.amount);
  const escrow = sum(open, (r) => r.amount);
  const refundSum = sum(refunded, (r) => r.amount);
  const costPer = (id: number) => desk.listings.find((l) => l.id === id)?.spec?.costPerTask ?? 0;
  const workCost = [...settled, ...reqs.filter((r) => r.status === "Delivered" || r.status === "Rejected")].reduce((a, r) => a + costPer(r.listingId), 0);
  const gasEth = desk.mode === "chain" ? desk.txlog.reduce((a, t) => a + (Number(BigInt(t.gasUsed) * BigInt(t.gasPrice)) / 1e18), 0) : 0;
  const gasUsd = ethUsd !== null ? gasEth * ethUsd : null;
  const netUsd = Number(net) / 1e6;
  const margin = netUsd - workCost - (gasUsd ?? 0);

  return (
    <div className="wrap pb-28" data-testid="dashboard-app">
      <ModeSwitch mode={mode} setMode={setMode} />
      <div className="tabs mt-5" role="tablist" aria-label="Role">
        <button type="button" role="tab" aria-selected={role === "creator"} onClick={() => setRole("creator")} data-testid="role-creator">
          Creator
        </button>
        <button type="button" role="tab" aria-selected={role === "customer"} onClick={() => setRole("customer")} data-testid="role-customer">
          Customer
        </button>
      </div>
      <ChainGate desk={desk} />
      <PracticeClock desk={desk} />
      {desk.error ? (
        <p className="note bad mt-6" role="alert" data-testid="desk-error">
          {desk.error}
        </p>
      ) : null}

      <div className="mt-8 flex items-center gap-3">
        <h2 className="h3 text-[26px]">{role === "creator" ? "Revenue and cost" : "Payments and receipts"}</h2>
        {desk.mode === "practice" ? <Tag kind="sample" /> : <Tag kind="live" />}
      </div>
      {role === "creator" ? (
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="creator-stats">
          <Stat v={`${fmtUnits(net)}`} k="Revenue, net of fee (USDG)" />
          <Stat v={`${fmtUnits(fees)}`} k={`Platform fee paid on ${fmtUnits(gross)}`} />
          <Stat v={`$${workCost.toFixed(2)}`} k="Your stated operating cost" />
          <Stat v={gasUsd === null ? "—" : `$${gasUsd.toFixed(4)}`} k={desk.mode === "chain" ? "Gas sent from this browser" : "Gas (none in practice)"} />
          <Stat v={`$${margin.toFixed(2)}`} k="Margin = revenue − cost − gas" />
          <Stat v={String(open.length)} k={`Open tasks (${fmtUnits(escrow)} in escrow)`} />
          <Stat v={String(refunded.length)} k={`Refunded (${fmtUnits(refundSum)})`} />
          <Stat v={fmtUnits(desk.credit)} k="Credited to withdraw" />
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="customer-stats">
          <Stat v={fmtUnits(gross)} k="Paid for accepted tasks" />
          <Stat v={fmtUnits(escrow)} k={`In escrow (${open.length} open)`} />
          <Stat v={fmtUnits(refundSum)} k={`Refunded (${refunded.length})`} />
          <Stat v={fmtUnits(desk.credit)} k="Refunds to withdraw" />
        </div>
      )}
      <p className="mt-3 text-[12.5px] text-[var(--faint)]">
        Operating cost is the creator&apos;s own figure from the listing spec, counted for every task worked on. USD for USDG is taken as 1:1 here; gas uses Chainlink ETH/USD.
      </p>
      {desk.credit > 0n ? (
        <div className="note good mt-6 flex flex-wrap items-center justify-between gap-3">
          <span>
            {fmtUnits(desk.credit)} USDG credited to {desk.mode === "practice" ? (role === "creator" ? "the practice creator" : "the practice customer") : "this wallet"}.
          </span>
          <button type="button" className="btn btn-mag btn-sm" onClick={desk.withdraw} disabled={desk.busy !== null} data-testid="dash-withdraw">
            Withdraw
          </button>
        </div>
      ) : null}

      <section className="mt-12">
        <h2 className="h3 text-[22px]">{role === "creator" ? "Requests on your listings" : "Your requests"}</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {reqs.length === 0 ? <p className="note">{desk.loading ? "Reading…" : "Nothing yet."}</p> : null}
          {reqs.map((r) => (
            <RequestCard key={r.id} r={r} desk={desk} role={role} />
          ))}
        </div>
      </section>

      {desk.mode === "chain" && desk.txlog.length ? (
        <section className="mt-12">
          <h2 className="h3 text-[22px]">Transactions from this browser</h2>
          <div className="panel rowlist mt-4">
            {desk.txlog.slice(0, 20).map((t) => (
              <div key={t.hash} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
                <span className="mono">{t.label}</span>
                <a className="elink mono" href={explorerTx(t.hash)} target="_blank" rel="noreferrer">
                  {shortAddress(t.hash, 10, 8)}
                </a>
                <span className="mono text-muted">{t.gasUsed} gas</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Stat({ v, k }: { v: string; k: string }) {
  return (
    <div className="stat min-w-0">
      <div className="v truncate">{v}</div>
      <div className="k">{k}</div>
    </div>
  );
}
