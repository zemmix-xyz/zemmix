"use client";

import Link from "next/link";
import { CHAIN, explorerAddress, shortAddress } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { ETH_USD_FEED, USDG } from "@/config/dex";
import { useChain } from "@/components/site/useChain";
import { ArrowUpRight, BoltIcon, CodeIcon, GlobeIcon, LockIcon, ReceiptIcon, ServerIcon } from "@/components/site/Icons";

/*
 * The reference's trust table: numbered rows with a hash, a name, a detail, a state that turns from "checking" into a gold
 * "verifiable", and a link to check it yourself. Every chain row here is read live from Robinhood Chain through the site relay.
 */
type Row = { id: string; icon: typeof BoltIcon; name: string; detail: string; small: string; state: "ok" | "wait" | "no"; stateText: string; href: string; link: string };

export function VerifyTable() {
  const { data, error } = useChain();
  const wait = !data && !error;
  const supply = data?.usdg?.supply ? Math.round(Number(BigInt(data.usdg.supply) / 10n ** BigInt(USDG.decimals))).toLocaleString("en-US") : null;
  const rows: Row[] = [
    {
      id: `0x${CHAIN.id.toString(16)}`,
      icon: GlobeIcon,
      name: CHAIN.name,
      detail: data?.block ? `Block ${data.block.toLocaleString("en-US")}` : "Reading the head block",
      small: data?.blockSeconds ? `About ${data.blockSeconds.toFixed(2)} s per block over the last 100,000 blocks` : "chain id 4663, gas in ETH",
      state: wait ? "wait" : data?.block ? "ok" : "no",
      stateText: wait ? "Checking" : data?.block ? "Live" : "Unreachable",
      href: CHAIN.explorer,
      link: "Explorer",
    },
    {
      id: shortAddress(USDG.address, 6, 4),
      icon: LockIcon,
      name: "USDG, the payment token",
      detail: supply ? `${supply} USDG in supply` : "Reading supply and code",
      small: `${USDG.decimals} decimals; one fixed address, lookalikes are not used`,
      state: wait ? "wait" : data?.usdg?.hasCode ? "ok" : "no",
      stateText: wait ? "Checking" : data?.usdg?.hasCode ? "Verifiable" : "No answer",
      href: explorerAddress(USDG.address),
      link: "Token page",
    },
    {
      id: shortAddress(ETH_USD_FEED, 6, 4),
      icon: BoltIcon,
      name: "ETH / USD for gas costs",
      detail: data?.ethUsd ? `$${data.ethUsd.price.toFixed(2)}` : "Reading the Chainlink feed",
      small: data?.ethUsd ? `Chainlink round updated ${new Date(data.ethUsd.updatedAt * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC` : "Used to show gas in dollars",
      state: wait ? "wait" : data?.ethUsd ? "ok" : "no",
      stateText: wait ? "Checking" : data?.ethUsd ? "Verifiable" : "No answer",
      href: explorerAddress(ETH_USD_FEED),
      link: "Feed",
    },
    {
      id: deskLive() ? shortAddress(CONTRACTS.desk, 6, 4) : "not deployed",
      icon: ReceiptIcon,
      name: "ZemmixTaskDesk",
      detail: deskLive() ? (data?.deskCode ? "Contract code found" : "Reading code") : "Built and tested, not deployed yet",
      small: "Escrow per request, refunds, receipt ids; fee fixed at deployment, at most 5 %",
      state: deskLive() ? (wait ? "wait" : data?.deskCode ? "ok" : "no") : "wait",
      stateText: deskLive() ? (wait ? "Checking" : data?.deskCode ? "Verifiable" : "No code") : "Pending deploy",
      href: deskLive() ? explorerAddress(CONTRACTS.desk) : "/method#contract",
      link: deskLive() ? "Contract" : "How to check",
    },
    {
      id: "POST /api/summarise",
      icon: CodeIcon,
      name: "The summariser",
      detail: "Runs on this site and reads up to five public pages",
      small: "Fixed sentence scoring, no language model",
      state: "ok",
      stateText: "Open to test",
      href: "/#test",
      link: "Run it",
    },
    {
      id: "GET /api/blobs/{hash}",
      icon: ServerIcon,
      name: "Stored inputs and results",
      detail: "Kept under the hash the contract holds",
      small: "Anyone can recompute the hash; a mismatch is never served",
      state: "ok",
      stateText: "Verifiable",
      href: "/method#storage",
      link: "How it works",
    },
  ];
  return (
    <div className="vtab mt-12" data-testid="verify-table">
      {rows.map((r, i) => (
        <div key={r.name} className="vrow" data-reveal="" style={{ "--delay": `${i * 70}ms` } as React.CSSProperties}>
          <span className="id">
            <b>#{String(i + 1).padStart(3, "0")}</b>
            {r.id}
          </span>
          <span className="name">
            <span className="ic">
              <r.icon size={18} />
            </span>
            {r.name}
          </span>
          <span className="det">
            {r.detail}
            <small>{r.small}</small>
          </span>
          <span className={`vstate ${r.state === "wait" ? "wait" : r.state === "no" ? "no" : ""}`} data-testid={`verify-state-${i}`}>
            {r.state === "wait" ? <span className="spin" aria-hidden="true" /> : <span aria-hidden="true">✓</span>}
            {r.stateText}
          </span>
          <span className="act">
            {r.href.startsWith("http") ? (
              <a href={r.href} target="_blank" rel="noreferrer" className="btn btn-out btn-sm">
                {r.link} <ArrowUpRight size={12} />
              </a>
            ) : (
              <Link href={r.href} className="btn btn-out btn-sm">
                {r.link} <ArrowUpRight size={12} />
              </Link>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
